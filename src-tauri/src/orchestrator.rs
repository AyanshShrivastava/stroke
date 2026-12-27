use crate::a2a_manager::A2AManager;
use crate::api_keys::{load_api_keys, to_env_map};
use crate::cli_manager::{best_runtime_path, find_binary};
use crate::pty_manager::PtyManager;
use crate::workspace_store::SavedAttachment;
use parking_lot::Mutex;
use regex::Regex;
use serde::{Deserialize, Serialize};
use std::path::Path;
use std::process::Stdio;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::time::Duration;
use tauri::{AppHandle, Emitter};
use tokio::sync::broadcast::error::RecvError;

// Safety ceiling only — real completion tracks prompt return / explicit user cancel.
const MAX_TURN_DURATION: Duration = Duration::from_secs(30 * 60);
const POST_RESPONSE_IDLE_SECS: u64 = 12;
const FREEBUFF_FIRST_RESPONSE_TIMEOUT_SECS: u64 = 16;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ChatRouteResult {
    pub message_id: String,
    pub mode: String, // "simple" | "team"
    pub escalated: bool,
    pub primary_agent: String,
    pub active_agents: Vec<String>,
    pub a2a_active: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ChatStreamEvent {
    pub message_id: String,
    pub agent_id: String,
    pub active_agents: Vec<String>,
    pub a2a_active: bool,
    pub text: String,
    pub raw_activity: String,
    pub mode: String,
    pub escalated: bool,
    pub auth_required: bool,
    pub cancelled: bool,
    pub done: bool,
}

pub struct Orchestrator {
    ansi_re: Regex,
    spinner_re: Regex,
    busy: Arc<Mutex<bool>>,
    cancel_flag: Arc<AtomicBool>,
    active_primary_pty: Arc<Mutex<Option<String>>>,
}

impl Orchestrator {
    pub fn new() -> Self {
        let ansi_re = Regex::new(
            r"\x1B(?:[@-Z\\-_]|\[[0-?]*[ -/]*[@-~]|\][^\x07\x1B]*(?:\x07|\x1B\\))",
        )
        .unwrap();
        let spinner_re = Regex::new(r"[⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏⣾⣽⣻⢿⡿⣟⣯⣷]").unwrap();
        Self {
            ansi_re,
            spinner_re,
            busy: Arc::new(Mutex::new(false)),
            cancel_flag: Arc::new(AtomicBool::new(false)),
            active_primary_pty: Arc::new(Mutex::new(None)),
        }
    }

    /// Deterministic complexity classifier owned by Stroke (no fragile marker scraping).
    pub fn is_likely_complex(prompt: &str, attachments: &[SavedAttachment]) -> bool {
        if !attachments.is_empty() {
            return true;
        }
        let lower = prompt.to_lowercase();
        if prompt.trim().len() > 220 {
            return true;
        }
        let build_verbs = [
            "build ", "create ", "implement", "refactor", "fix ", "debug", "architect",
            "design ", "add a ", "make a ", "write a ", "audit", "optimize", "migrate",
        ];
        let domain_nouns = [
            "roblox", "blender", "unity", "godot", "unreal", "game", "vfx", "animation",
            "rig", "system", "datastore", "combat", "inventory", "ui", "hud", "script",
            "shader", "map", "level", "multi-file", "backend", "api", "mcp", "pipeline",
            "repo", "project", "feature", "module", "boss", "enemy", "physics",
        ];
        let verb_hit = build_verbs.iter().any(|v| lower.contains(v));
        let noun_hits = domain_nouns.iter().filter(|n| lower.contains(*n)).count();
        (verb_hit && noun_hits >= 1) || noun_hits >= 2
    }

    pub fn cancel_active(&self, pty: &PtyManager) {
        self.cancel_flag.store(true, Ordering::SeqCst);
        if let Some(pty_id) = self.active_primary_pty.lock().clone() {
            // Send Ctrl+C to interrupt the running CLI turn honestly
            let _ = pty.write(&pty_id, "\x03");
        }
    }

    fn format_attachments(attachments: &[SavedAttachment]) -> String {
        if attachments.is_empty() {
            return String::new();
        }
        let mut lines = vec!["\nAttached context:".to_string()];
        for att in attachments {
            lines.push(format!("- [{}] {} -> {}", att.kind, att.name, att.path));
        }
        lines.join("\n")
    }

    fn sanitize_terminal_stream(raw: &str) -> String {
        // Run all escape-stripping on the FULL accumulated stream so split chunks never leak fragments.
        let osc_re = Regex::new(r"\x1B\][^\x07\x1B]*(?:\x07|\x1B\\)").unwrap();
        let dcs_re = Regex::new(r"\x1B[P_^][\s\S]*?(?:\x1B\\|\x07)").unwrap();
        let csi_re = Regex::new(r"\x1B\[[0-?]*[ -/]*[@-~]").unwrap();
        let esc_re = Regex::new(r"\x1B[@-Z\\-_]").unwrap();
        // OpenTUI / Kitty / iTerm2 leaked queries when ESC/BEL are split or echoed by PTY
        let opentui_re = Regex::new(
            r"(?i)(?:10;\?|11;\?|12;\?|99;i=opentui[^\s\n]*|1337;Capabilities[^\s\n]*|opentui-notifications[^\s\n]*|\d+;w=\d+;\s*\d+;s=\d+;)"
        ).unwrap();
        // Orphaned CSI SGR / cursor sequences missing their leading ESC byte
        let orphan_sgr_re = Regex::new(r"(?:\[|\?|\u{FFFD})?(?:[0-9]{1,3};){1,6}[0-9]{0,3}[mKHJABCDEFGsu]").unwrap();
        let orphan_tail_re = Regex::new(r"(?:^|[\s;])(?:[0-9]{1,3};){1,4}[0-9]{1,3}m").unwrap();
        let box_art_re = Regex::new(r"[█▀▄▌▐░▒▓─│┌┐└┘├┤┬┴┼╭╮╯╰═║╔╗╚╝━┃📁📂]+").unwrap();

        let s = osc_re.replace_all(raw, "");
        let s = dcs_re.replace_all(&s, "");
        let s = csi_re.replace_all(&s, "");
        let s = esc_re.replace_all(&s, "");
        let s = opentui_re.replace_all(&s, "");
        let s = orphan_sgr_re.replace_all(&s, " ");
        let s = orphan_tail_re.replace_all(&s, " ");
        let s = box_art_re.replace_all(&s, " ");

        s.replace('\r', "\n")
            .chars()
            .filter(|c| *c == '\n' || *c == '\t' || !c.is_control())
            .collect::<String>()
            .lines()
            .map(|l| l.split_whitespace().collect::<Vec<_>>().join(" "))
            .filter(|l| !l.is_empty())
            .collect::<Vec<_>>()
            .join("\n")
    }

    fn is_directory_picker(cleaned: &str) -> bool {
        let lower = cleaned.to_lowercase();
        lower.contains("navigate to your project folder")
            || lower.contains("select project directory")
    }

    fn extract_readable_response(cleaned: &str, prompt: &str, spinner_re: &Regex) -> String {
        let prompt_head = prompt.trim().lines().next().unwrap_or("").trim();
        let noise_substrings = [
            "ask freebuff",
            "type a message",
            "press ctrl",
            "ctrl+c",
            "shift+tab",
            "navigate to your project folder",
            "select project directory",
            "opentui-notifications",
            "capabilities66",
        ];
        let lines: Vec<&str> = cleaned
            .lines()
            .map(|l| l.trim())
            .filter(|l| {
                if l.is_empty() {
                    return false;
                }
                let lower = l.to_lowercase();
                if noise_substrings.iter().any(|n| lower.contains(n)) {
                    return false;
                }
                if !prompt_head.is_empty() && lower.contains(&prompt_head.to_lowercase()) && l.len() < prompt_head.len() + 30 {
                    return false;
                }
                if spinner_re.is_match(l) && l.len() < 40 {
                    return false;
                }
                // Drop orphaned numeric/punctuation fragments (e.g. "9m", "35;39m", "31H|", "5;39m", "| Open |")
                if *l == "| Open |" || *l == "Open" {
                    return false;
                }
                let alpha_count = l.chars().filter(|c| c.is_ascii_alphabetic()).count();
                let total = l.chars().count();
                if total >= 2 && (alpha_count == 0 || (alpha_count * 100 / total) < 35) {
                    return false;
                }
                true
            })
            .collect();

        // Deduplicate consecutive repeated lines caused by TUI redraws
        let mut dedup: Vec<&str> = Vec::new();
        for l in lines {
            if dedup.last().copied() != Some(l) {
                dedup.push(l);
            }
        }
        let joined = dedup.join("\n");
        if joined.len() > 16000 {
            let start = joined.len() - 16000;
            let safe_start = joined.char_indices().find(|(i, _)| *i >= start).map(|(i, _)| i).unwrap_or(0);
            joined[safe_start..].to_string()
        } else {
            joined
        }
    }

    fn looks_like_prompt_return(chunk: &str) -> bool {
        let trimmed = chunk.trim();
        trimmed == ">"
            || trimmed == "❯"
            || trimmed.ends_with("\n>")
            || trimmed.ends_with("\n❯")
            || trimmed.contains("Type a message")
            || trimmed.contains("Ask Freebuff")
    }

    fn build_peer_brief(agent_id: &str, role: &str, user_prompt: &str, a2a_url: &str, att_block: &str) -> String {
        format!(
            "Stroke A2A team task — you are peer `{agent_id}` ({role}).\nShared A2A Hub HTTP API: {a2a_url} (GET {a2a_url}/api/snapshot, POST {a2a_url}/api/messages, POST {a2a_url}/api/tasks).\nCoordinate cleanly with the other active peers and focus on your specialty without duplicating edits.\n\nGoal:\n{user_prompt}{att_block}"
        )
    }

    async fn run_headless_fallback(
        prompt: &str,
        cwd: &str,
        app_data_dir: &Path,
        cancel_flag: &AtomicBool,
    ) -> Option<(String, String)> {
        let extra_env = to_env_map(&load_api_keys(app_data_dir));
        let path_env = best_runtime_path();

        for (agent_id, bin_name, args) in [
            ("opencode", "opencode", vec!["run", "--auto", prompt]),
            ("kilo", "kilo", vec!["run", prompt]),
        ] {
            if cancel_flag.load(Ordering::SeqCst) {
                return None;
            }
            let Some(bin) = find_binary(bin_name) else {
                continue;
            };
            let mut cmd = tokio::process::Command::new(bin);
            cmd.args(&args)
                .env("PATH", &path_env)
                .env("NO_COLOR", "1")
                .stdin(Stdio::null())
                .stdout(Stdio::piped())
                .stderr(Stdio::piped());
            if Path::new(cwd).is_dir() {
                cmd.current_dir(cwd);
            }
            for (k, v) in &extra_env {
                cmd.env(k, v);
            }
            let Ok(child) = cmd.spawn() else {
                continue;
            };
            let Ok(Ok(out)) =
                tokio::time::timeout(Duration::from_secs(90), child.wait_with_output()).await
            else {
                continue;
            };
            let raw = String::from_utf8_lossy(&out.stdout).to_string();
            let cleaned = Self::sanitize_terminal_stream(&raw);
            if out.status.success() && !cleaned.trim().is_empty() {
                return Some((agent_id.to_string(), cleaned));
            }
        }
        None
    }

    #[allow(clippy::too_many_arguments)]
    pub async fn submit_request(
        &self,
        app: AppHandle,
        pty: Arc<PtyManager>,
        a2a: Arc<A2AManager>,
        app_data_dir: &Path,
        resource_dir: &Path,
        cwd: String,
        a2a_port: u16,
        message_id: String,
        prompt: String,
        routing_mode: String,
        attachments: Vec<SavedAttachment>,
    ) -> Result<ChatRouteResult, String> {
        {
            let mut b = self.busy.lock();
            if *b {
                return Err("An agent turn is already running. Click Stop first to send a new request.".into());
            }
            *b = true;
        }
        self.cancel_flag.store(false, Ordering::SeqCst);

        let busy_guard = Arc::clone(&self.busy);
        let cancel_flag = Arc::clone(&self.cancel_flag);
        let active_pty_ref = Arc::clone(&self.active_primary_pty);
        let a2a_url = format!("http://127.0.0.1:{a2a_port}");
        let att_block = Self::format_attachments(&attachments);

        // Deterministic routing owned by Stroke (never relies on scraping special markers!)
        let escalated = match routing_mode.as_str() {
            "team" => true,
            "solo" => false,
            _ => Self::is_likely_complex(&prompt, &attachments),
        };

        // Ensure Freebuff PTY runs in a real project directory (never bare ~) so it skips the folder picker
        let effective_cwd = {
            let home = dirs::home_dir().map(|p| p.to_string_lossy().to_string());
            if cwd.trim().is_empty() || home.as_deref() == Some(cwd.trim_end_matches('/')) {
                let fallback = crate::state::default_workspace_dir();
                fallback.to_string_lossy().to_string()
            } else {
                cwd
            }
        };

        let fb_pty = match pty.find_running_agent("freebuff") {
            Some(existing) => existing,
            None => match pty.spawn_agent_pty(&app, "freebuff", &effective_cwd, vec![], Some("Freebuff".into())) {
                Ok(spawned) => {
                    // Wait for OpenTUI startup queries to finish before writing the prompt
                    tokio::time::sleep(Duration::from_millis(2400)).await;
                    spawned
                }
                Err(e) => {
                    *busy_guard.lock() = false;
                    return Err(e);
                }
            },
        };
        *active_pty_ref.lock() = Some(fb_pty.id.clone());

        let mut active_agents = vec!["freebuff".to_string()];
        let mut a2a_active = false;

        if escalated {
            if a2a.ensure_started(&app, app_data_dir, resource_dir, a2a_port).await.is_ok() {
                a2a_active = true;
                let _ = a2a
                    .patch_json(
                        a2a_port,
                        "/api/charter",
                        serde_json::json!({
                            "goal": prompt,
                            "targetWorkspace": effective_cwd,
                            "updatedBy": "stroke"
                        }),
                    )
                    .await;
                let _ = a2a
                    .post_json(
                        a2a_port,
                        "/api/tasks",
                        serde_json::json!({
                            "title": prompt.chars().take(72).collect::<String>(),
                            "description": format!("{prompt}{att_block}"),
                            "priority": "high",
                            "createdBy": "stroke"
                        }),
                    )
                    .await;
            }
            for (aid, role) in [
                ("opencode", "Multi-File Engineer & Reviewer"),
                ("freepi", "Systems & Game-Logic Peer"),
                ("kilo", "Architect & QA Verifier"),
            ] {
                let info = match pty.find_running_agent(aid) {
                    Some(i) => Ok(i),
                    None => pty.spawn_agent_pty(&app, aid, &effective_cwd, vec![], None),
                };
                if let Ok(i) = info {
                    tokio::time::sleep(Duration::from_millis(350)).await;
                    let brief = Self::build_peer_brief(aid, role, &prompt, &a2a_url, &att_block);
                    if pty.write(&i.id, &format!("{brief}\r")).is_ok() {
                        active_agents.push(aid.to_string());
                    }
                }
            }
        }

        // Subscribe BEFORE writing to Freebuff so we never miss early output
        let mut rx = pty.subscribe();
        let fb_prompt = if escalated {
            format!(
                "You are collaborating with {} via A2A Hub at {a2a_url}. Lead the plan, inspect files, and answer directly.\n\n{prompt}{att_block}",
                active_agents.join(", ")
            )
        } else {
            format!("{prompt}{att_block}")
        };

        // Send using bracketed paste so OpenTUI accepts multi-line prompts cleanly
        let wrapped = format!("\x1b[200~{fb_prompt}\x1b[201~\r");
        if let Err(e) = pty.write(&fb_pty.id, &wrapped) {
            *active_pty_ref.lock() = None;
            *busy_guard.lock() = false;
            return Err(e);
        }

        let _ = app.emit(
            "chat:stream",
            ChatStreamEvent {
                message_id: message_id.clone(),
                agent_id: "freebuff".into(),
                active_agents: active_agents.clone(),
                a2a_active,
                text: String::new(),
                raw_activity: if escalated {
                    format!("Dispatched to {} with A2A Hub.", active_agents.join(", "))
                } else {
                    "Sent to Freebuff.".into()
                },
                mode: if escalated { "team".into() } else { "simple".into() },
                escalated,
                auth_required: false,
                cancelled: false,
                done: false,
            },
        );

        let _ = &self.ansi_re;
        let spinner_re = self.spinner_re.clone();
        let fb_id = fb_pty.id.clone();
        let msg_id = message_id.clone();
        let app_clone = app.clone();
        let pty_clone = Arc::clone(&pty);
        let prompt_owned = prompt.clone();
        let fb_prompt_owned = fb_prompt.clone();
        let cwd_for_fallback = effective_cwd.clone();
        let app_data_for_fallback = app_data_dir.to_path_buf();
        let agents_owned = active_agents.clone();

        tauri::async_runtime::spawn(async move {
            let mut raw_stream = String::new();
            let mut auth_required = false;
            let mut folder_picker_blocked = false;
            let mut cancelled = false;
            let mut saw_substantive_output = false;
            let mut quiet_seconds = 0u64;
            let mut elapsed_without_prose = 0u64;
            let mut last_spinner_at = tokio::time::Instant::now();
            let hard_deadline = tokio::time::Instant::now() + MAX_TURN_DURATION;

            loop {
                if cancel_flag.load(Ordering::SeqCst) {
                    cancelled = true;
                    break;
                }
                if tokio::time::Instant::now() >= hard_deadline {
                    break;
                }
                if !saw_substantive_output && elapsed_without_prose >= FREEBUFF_FIRST_RESPONSE_TIMEOUT_SECS {
                    break;
                }
                if pty_clone.find_running_agent("freebuff").map(|s| s.id) != Some(fb_id.clone())
                    && saw_substantive_output
                {
                    break;
                }

                match tokio::time::timeout(Duration::from_secs(1), rx.recv()).await {
                    Ok(Ok((id, _agent, chunk))) if id == fb_id => {
                        quiet_seconds = 0;
                        raw_stream.push_str(&chunk);
                        if raw_stream.len() > 256 * 1024 {
                            let start = raw_stream.len() - 256 * 1024;
                            let safe = raw_stream
                                .char_indices()
                                .find(|(i, _)| *i >= start)
                                .map(|(i, _)| i)
                                .unwrap_or(0);
                            raw_stream = raw_stream[safe..].to_string();
                        }

                        if spinner_re.is_match(&chunk) {
                            last_spinner_at = tokio::time::Instant::now();
                        }

                        // Sanitize the FULL accumulated stream so split escape codes never leak!
                        let sanitized = Self::sanitize_terminal_stream(&raw_stream);
                        if sanitized.is_empty() {
                            elapsed_without_prose += 1;
                            continue;
                        }

                        let lower = sanitized.to_lowercase();
                        if !saw_substantive_output
                            && (lower.contains("freebuff login")
                                || lower.contains("device code")
                                || lower.contains("sign in to continue")
                                || lower.contains("open browser to login"))
                        {
                            auth_required = true;
                            let _ = app_clone.emit(
                                "chat:stream",
                                ChatStreamEvent {
                                    message_id: msg_id.clone(),
                                    agent_id: "freebuff".into(),
                                    active_agents: agents_owned.clone(),
                                    a2a_active,
                                    text: "Freebuff needs a brand-new OAuth sign-in before it can reply. Click **Complete Freebuff Sign-In** below, finish login in your browser/terminal, and resend your prompt.".into(),
                                    raw_activity: sanitized.chars().rev().take(2400).collect::<String>().chars().rev().collect(),
                                    mode: if escalated { "team".into() } else { "simple".into() },
                                    escalated,
                                    auth_required: true,
                                    cancelled: false,
                                    done: true,
                                },
                            );
                            break;
                        }

                        if !saw_substantive_output && Self::is_directory_picker(&sanitized) {
                            folder_picker_blocked = true;
                            break;
                        }

                        let readable = Self::extract_readable_response(&sanitized, &prompt_owned, &spinner_re);
                        if readable.len() > 12 {
                            saw_substantive_output = true;
                        } else {
                            elapsed_without_prose += 1;
                        }

                        if !readable.is_empty() {
                            let _ = app_clone.emit(
                                "chat:stream",
                                ChatStreamEvent {
                                    message_id: msg_id.clone(),
                                    agent_id: "freebuff".into(),
                                    active_agents: agents_owned.clone(),
                                    a2a_active,
                                    text: readable,
                                    raw_activity: sanitized.chars().rev().take(2400).collect::<String>().chars().rev().collect(),
                                    mode: if escalated { "team".into() } else { "simple".into() },
                                    escalated,
                                    auth_required: false,
                                    cancelled: false,
                                    done: false,
                                },
                            );
                        }

                        if saw_substantive_output
                            && Self::looks_like_prompt_return(&sanitized)
                            && last_spinner_at.elapsed() >= Duration::from_secs(3)
                        {
                            break;
                        }
                    }
                    Ok(Ok(_)) => {}
                    Ok(Err(RecvError::Lagged(_))) => {
                        continue;
                    }
                    Ok(Err(RecvError::Closed)) => break,
                    Err(_) => {
                        quiet_seconds += 1;
                        if !saw_substantive_output {
                            elapsed_without_prose += 1;
                        } else if quiet_seconds >= POST_RESPONSE_IDLE_SECS
                            && last_spinner_at.elapsed() >= Duration::from_secs(POST_RESPONSE_IDLE_SECS)
                        {
                            break;
                        }
                    }
                }
            }

            if !auth_required {
                let sanitized = Self::sanitize_terminal_stream(&raw_stream);
                let readable = Self::extract_readable_response(&sanitized, &prompt_owned, &spinner_re);

                // If Freebuff TUI stalled or opened a folder picker, automatically run clean headless `opencode run` or `kilo run`!
                let mut final_agent = "freebuff".to_string();
                let mut final_agents = agents_owned.clone();
                let mut final_text = String::new();
                let mut final_activity: String = sanitized.chars().rev().take(3200).collect::<String>().chars().rev().collect();

                if cancelled {
                    final_text = if readable.is_empty() {
                        "Stopped.".into()
                    } else {
                        format!("{readable}\n\n*(Stopped)*")
                    };
                } else if !readable.is_empty() && !folder_picker_blocked {
                    final_text = readable;
                } else {
                    let _ = app_clone.emit(
                        "chat:stream",
                        ChatStreamEvent {
                            message_id: msg_id.clone(),
                            agent_id: "opencode".into(),
                            active_agents: agents_owned.clone(),
                            a2a_active,
                            text: String::new(),
                            raw_activity: "Freebuff TUI returned no readable reply — switching to headless OpenCode/Kilo...".into(),
                            mode: if escalated { "team".into() } else { "simple".into() },
                            escalated,
                            auth_required: false,
                            cancelled: false,
                            done: false,
                        },
                    );
                    if let Some((agent_used, reply)) = Self::run_headless_fallback(
                        &fb_prompt_owned,
                        &cwd_for_fallback,
                        &app_data_for_fallback,
                        &cancel_flag,
                    )
                    .await
                    {
                        final_agent = agent_used.clone();
                        if escalated {
                            if !final_agents.contains(&agent_used) {
                                final_agents.push(agent_used.clone());
                            }
                        } else {
                            final_agents = vec![agent_used.clone()];
                        }
                        final_text = reply;
                        final_activity = format!(
                            "Freebuff TUI produced no readable reply (folder_picker={folder_picker_blocked}). Answered via headless `{agent_used} run`.\n{final_activity}"
                        );
                    } else if escalated {
                        final_text = format!(
                            "Team collaboration started across {}. Check live progress in Swarm Board or expand Activity.",
                            agents_owned.join(", ")
                        );
                    } else {
                        final_text = "No agent returned a readable response. Check OAuth status in Settings → Agents & OAuth or open Settings → Terminals.".into();
                    }
                }

                let _ = app_clone.emit(
                    "chat:stream",
                    ChatStreamEvent {
                        message_id: msg_id,
                        agent_id: final_agent,
                        active_agents: final_agents,
                        a2a_active,
                        text: final_text,
                        raw_activity: final_activity,
                        mode: if escalated { "team".into() } else { "simple".into() },
                        escalated,
                        auth_required: false,
                        cancelled,
                        done: true,
                    },
                );
            }

            *active_pty_ref.lock() = None;
            *busy_guard.lock() = false;
        });

        Ok(ChatRouteResult {
            message_id,
            mode: if escalated { "team".into() } else { "simple".into() },
            escalated,
            primary_agent: "freebuff".into(),
            active_agents,
            a2a_active,
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn complexity_classifier_routes_simple_vs_complex_deterministically() {
        assert!(!Orchestrator::is_likely_complex("What is a closure in Lua?", &[]));
        assert!(Orchestrator::is_likely_complex("Build a Roblox combat system with VFX", &[]));
        assert!(Orchestrator::is_likely_complex(
            "Look at this",
            &[SavedAttachment {
                id: "1".into(),
                kind: "screen".into(),
                name: "screen.png".into(),
                path: "/tmp/screen.png".into(),
                preview_data_url: None,
            }]
        ));
    }

    #[test]
    fn sanitizes_opentui_escapes_and_detects_folder_picker() {
        let noisy = "10;?11;?99;i=opentui-notifications:p=?;1337;Capabilities66;w=1; 66;s=2;\n\x1b[38;2;241;245;249m████\nNavigate to your project folder and press Open.\n[48;2;32;35;39m Select project directory...\n";
        let sanitized = Orchestrator::sanitize_terminal_stream(noisy);
        assert!(!sanitized.contains("opentui-notifications"));
        assert!(!sanitized.contains("241;245;249m"));
        assert!(!sanitized.contains("████"));
        assert!(Orchestrator::is_directory_picker(&sanitized));
    }
}
