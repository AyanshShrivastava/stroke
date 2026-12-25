use crate::a2a_manager::A2AManager;
use crate::pty_manager::PtyManager;
use parking_lot::Mutex;
use regex::Regex;
use serde::{Deserialize, Serialize};
use std::path::Path;
use std::sync::Arc;
use std::time::Duration;
use tauri::{AppHandle, Emitter};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ChatRouteResult {
    pub message_id: String,
    pub mode: String, // "simple" | "team" | "auth_required"
    pub escalated: bool,
    pub primary_agent: String,
    pub active_agents: Vec<String>,
    pub reply_preview: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ChatStreamEvent {
    pub message_id: String,
    pub agent_id: String,
    pub text: String,
    pub mode: String,
    pub escalated: bool,
    pub auth_required: bool,
    pub done: bool,
}

pub struct Orchestrator {
    ansi_re: Regex,
    busy: Arc<Mutex<bool>>,
}

impl Orchestrator {
    pub fn new() -> Self {
        let ansi_re = Regex::new(r"\x1B(?:[@-Z\\-_]|\[[0-?]*[ -/]*[@-~]|\][^\x07]*\x07)").unwrap();
        Self {
            ansi_re,
            busy: Arc::new(Mutex::new(false)),
        }
    }

    #[allow(dead_code)]
    pub fn strip_ansi(&self, s: &str) -> String {
        self.ansi_re.replace_all(s, "").replace('\r', "")
    }

    /// Lightweight fallback heuristic for optional auto-badges/tests.
    #[allow(dead_code)]
    pub fn is_likely_complex(prompt: &str) -> bool {
        let lower = prompt.to_lowercase();
        if prompt.len() > 240 {
            return true;
        }
        let complex_markers = [
            "build a", "create a", "implement", "refactor", "architecture", "multi-file",
            "roblox", "blender", "unity", "godot", "unreal", "game", "vfx", "animation",
            "rig", "system", "datastore", "combat", "inventory", "ui", "mcp", "debug",
            "review", "optimize", "full stack", "pipeline",
        ];
        complex_markers.iter().filter(|m| lower.contains(*m)).count() >= 2
    }

    fn build_freebuff_prompt(user_prompt: &str, a2a_url: &str, routing_mode: &str) -> String {
        if routing_mode == "team" {
            return format!(
                "[STROKE TEAM MODE]\nYou are peer `freebuff` collaborating with `opencode`, `freepi`, and `kilo` through A2A Hub ({a2a_url}).\n1. Call `hub_get_workspace_snapshot` and `a2a_register_peer` (`agent_id: \"freebuff\"`, `status: \"active\"`).\n2. Create/claim tasks on the A2A board, acquire locks before editing shared files, and broadcast coordination notes.\n3. Begin your response with `STROKE_TEAM:` followed by your plan.\n\nUser request:\n{user_prompt}"
            );
        }
        if routing_mode == "solo" {
            return format!(
                "Answer this directly in plain, concise text starting with `STROKE_SIMPLE:`.\n\nUser request:\n{user_prompt}"
            );
        }
        // Auto (Freebuff-first routing -> conditional A2A escalation)
        format!(
            "[STROKE AUTO ROUTER]\nIf this is a simple question or quick single-step reply, answer normally starting with `STROKE_SIMPLE:` without starting A2A.\nIf this is a complex multi-file, game-development, architecture, or team task, start your reply with `STROKE_TEAM:`, create a task on A2A Hub ({a2a_url}/mcp/freebuff via your `a2a-hub` MCP tools), and collaborate with `opencode`, `freepi`, and `kilo`.\n\nUser request:\n{user_prompt}"
        )
    }

    fn build_peer_brief(agent_id: &str, role: &str, user_prompt: &str, a2a_url: &str) -> String {
        format!(
            "[STROKE A2A COLLABORATION]\nYou are equal peer `{agent_id}` ({role}).\nConnect to A2A Hub at {a2a_url}/mcp/{agent_id} using your `a2a-hub` MCP tools:\n1. Call `hub_get_workspace_snapshot` and `a2a_register_peer` (`agent_id: \"{agent_id}\"`, `status: \"active\"`).\n2. Claim an open task or propose a subtask (`board_claim_task` / `board_create_task`) — never duplicate `freebuff`'s locked files (`lock_acquire` first).\n3. Collaborate via `a2a_send_message`, record shared decisions via `blackboard_record_decision`, and submit completed work for mutual peer review (`board_submit_for_review`).\n\nActive goal:\n{user_prompt}"
        )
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
    ) -> Result<ChatRouteResult, String> {
        {
            let mut b = self.busy.lock();
            if *b {
                // Allow queueing without deadlocking UI by clearing only after current turn
                return Err("An agent request is currently dispatching. Wait a moment or open a separate terminal window.".into());
            }
            *b = true;
        }
        let busy_guard = Arc::clone(&self.busy);
        let a2a_url = format!("http://127.0.0.1:{a2a_port}");

        // Ensure Freebuff PTY is running in active workspace
        let fb_pty = match pty.find_running_agent("freebuff") {
            Some(existing) => existing,
            None => match pty.spawn_agent_pty(&app, "freebuff", &cwd, vec![], Some("Freebuff".into())) {
                Ok(spawned) => {
                    // Give interactive TUI a brief beat to render before writing
                    tokio::time::sleep(Duration::from_millis(900)).await;
                    spawned
                }
                Err(e) => {
                    *busy_guard.lock() = false;
                    return Err(e);
                }
            },
        };

        let force_team = routing_mode == "team";
        let mut active_agents = vec!["freebuff".to_string()];
        let escalated = force_team;

        if force_team {
            let _ = a2a.ensure_started(&app, app_data_dir, resource_dir, a2a_port).await;
            let _ = a2a
                .patch_json(
                    a2a_port,
                    "/api/charter",
                    serde_json::json!({
                        "goal": prompt,
                        "targetWorkspace": cwd,
                        "updatedBy": "stroke"
                    }),
                )
                .await;
            self.dispatch_peers(&app, &pty, &cwd, &prompt, &a2a_url, &mut active_agents).await;
        }

        let baseline_tasks: u64 = if !escalated && a2a.health_check(a2a_port).await {
            a2a.get_snapshot(a2a_port)
                .await
                .ok()
                .and_then(|s| {
                    let st = s.get("stats")?;
                    Some(
                        st.get("openTasks").and_then(|v| v.as_u64()).unwrap_or(0)
                            + st.get("inProgressTasks").and_then(|v| v.as_u64()).unwrap_or(0),
                    )
                })
                .unwrap_or(0)
        } else {
            0
        };

        // Subscribe BEFORE writing so we don't miss fast tokens
        let mut rx = pty.subscribe();
        let wrapped = Self::build_freebuff_prompt(&prompt, &a2a_url, &routing_mode);
        let payload = format!("{wrapped}\r");
        if let Err(e) = pty.write(&fb_pty.id, &payload) {
            *busy_guard.lock() = false;
            return Err(e);
        }

        let _ = app.emit(
            "chat:stream",
            ChatStreamEvent {
                message_id: message_id.clone(),
                agent_id: "freebuff".into(),
                text: if escalated {
                    "Team Mode active — coordinating Freebuff, OpenCode, Freepi, and Kilo via A2A Hub…".into()
                } else {
                    "Thinking via Freebuff…".into()
                },
                mode: if escalated { "team".into() } else { "simple".into() },
                escalated,
                auth_required: false,
                done: false,
            },
        );

        let ansi_re = self.ansi_re.clone();
        let fb_id = fb_pty.id.clone();
        let msg_id = message_id.clone();
        let app_clone = app.clone();
        let pty_clone = Arc::clone(&pty);
        let a2a_clone = Arc::clone(&a2a);
        let app_data_owned = app_data_dir.to_path_buf();
        let res_dir_owned = resource_dir.to_path_buf();
        let prompt_owned = prompt.clone();
        let cwd_owned = cwd.clone();
        let rmode = routing_mode.clone();

        // Watch Freebuff PTY stream briefly in background to detect auth prompt, clean reply, or A2A escalation
        tauri::async_runtime::spawn(async move {
            let mut collected = String::new();
            let mut auth_required = false;
            let mut did_escalate = escalated;
            let mut team_agents = vec!["freebuff".to_string()];
            let deadline = tokio::time::Instant::now() + Duration::from_secs(20);
            let mut quiet_ticks = 0u32;

            loop {
                let remaining = deadline.saturating_duration_since(tokio::time::Instant::now());
                if remaining.is_zero() {
                    break;
                }
                match tokio::time::timeout(Duration::from_millis(900).min(remaining), rx.recv()).await {
                    Ok(Ok((id, _agent, chunk))) if id == fb_id => {
                        quiet_ticks = 0;
                        let clean = ansi_re.replace_all(&chunk, "").replace('\r', "");
                        collected.push_str(&clean);
                        let lower = collected.to_lowercase();

                        if lower.contains("freebuff login")
                            || lower.contains("sign in")
                            || lower.contains("device code")
                            || lower.contains("authenticate")
                            || lower.contains("open browser to login")
                        {
                            auth_required = true;
                            let _ = app_clone.emit(
                                "chat:stream",
                                ChatStreamEvent {
                                    message_id: msg_id.clone(),
                                    agent_id: "freebuff".into(),
                                    text: "Freebuff needs one-time sign-in in its terminal window. Click **Open Freebuff Sign-In** below, complete login, then resend your request.".into(),
                                    mode: "auth_required".into(),
                                    escalated: false,
                                    auth_required: true,
                                    done: true,
                                },
                            );
                            break;
                        }

                        let mut a2a_task_added = false;
                        if !did_escalate && rmode == "auto" && quiet_ticks == 0 && collected.len() > 24 {
                            if let Ok(snap) = a2a_clone.get_snapshot(a2a_port).await {
                                if let Some(st) = snap.get("stats") {
                                    let active_now = st.get("openTasks").and_then(|v| v.as_u64()).unwrap_or(0)
                                        + st.get("inProgressTasks").and_then(|v| v.as_u64()).unwrap_or(0);
                                    if active_now > baseline_tasks {
                                        a2a_task_added = true;
                                    }
                                }
                            }
                        }

                        if !did_escalate
                            && rmode == "auto"
                            && (a2a_task_added
                                || collected.contains("STROKE_TEAM:")
                                || collected.contains("board_create_task")
                                || collected.contains("a2a-hub")
                                || collected.contains("127.0.0.1:4310"))
                        {
                            did_escalate = true;
                            let _ = a2a_clone.ensure_started(&app_clone, &app_data_owned, &res_dir_owned, a2a_port).await;
                            let _ = a2a_clone
                                .patch_json(
                                    a2a_port,
                                    "/api/charter",
                                    serde_json::json!({
                                        "goal": prompt_owned,
                                        "targetWorkspace": cwd_owned,
                                        "updatedBy": "freebuff"
                                    }),
                                )
                                .await;
                            for (aid, role) in [
                                ("opencode", "Multi-File Engineer & Reviewer"),
                                ("freepi", "Systems & Game-Logic Peer"),
                                ("kilo", "Architect & QA Verifier"),
                            ] {
                                let info = match pty_clone.find_running_agent(aid) {
                                    Some(i) => Ok(i),
                                    None => pty_clone.spawn_agent_pty(&app_clone, aid, &cwd_owned, vec![], None),
                                };
                                if let Ok(i) = info {
                                    tokio::time::sleep(Duration::from_millis(600)).await;
                                    let brief = Self::build_peer_brief(aid, role, &prompt_owned, &a2a_url);
                                    let _ = pty_clone.write(&i.id, &format!("{brief}\r"));
                                    team_agents.push(aid.to_string());
                                }
                            }
                        }

                        let preview = if let Some(idx) = collected.find("STROKE_SIMPLE:") {
                            collected[idx + "STROKE_SIMPLE:".len()..].trim().to_string()
                        } else if let Some(idx) = collected.find("STROKE_TEAM:") {
                            collected[idx + "STROKE_TEAM:".len()..].trim().to_string()
                        } else if did_escalate {
                            format!(
                                "Escalated to A2A peer team ({}). Collaborating quietly in background — click **Swarm Board** to inspect tasks, locks, and peer messages.",
                                team_agents.join(", ")
                            )
                        } else {
                            "Freebuff is responding in its live session… Open the Terminal drawer if you want to watch the raw CLI output.".into()
                        };

                        let _ = app_clone.emit(
                            "chat:stream",
                            ChatStreamEvent {
                                message_id: msg_id.clone(),
                                agent_id: "freebuff".into(),
                                text: preview,
                                mode: if did_escalate { "team".into() } else { "simple".into() },
                                escalated: did_escalate,
                                auth_required: false,
                                done: false,
                            },
                        );
                    }
                    Ok(Ok(_)) => {}
                    Ok(Err(_)) => break,
                    Err(_) => {
                        quiet_ticks += 1;
                        if quiet_ticks >= 4 && !collected.is_empty() {
                            break;
                        }
                    }
                }
            }

            if !auth_required {
                let final_text = if let Some(idx) = collected.find("STROKE_SIMPLE:") {
                    collected[idx + "STROKE_SIMPLE:".len()..].trim().chars().take(4000).collect()
                } else if let Some(idx) = collected.find("STROKE_TEAM:") {
                    collected[idx + "STROKE_TEAM:".len()..].trim().chars().take(4000).collect()
                } else if did_escalate {
                    format!(
                        "Team collaboration launched across {}. Monitor progress in **Swarm Board** or pop out any agent's terminal window.",
                        team_agents.join(", ")
                    )
                } else {
                    "Request delivered to Freebuff. Open the Terminal drawer (or pop out Freebuff) to view the full interactive TUI response and approve any prompts.".into()
                };

                let _ = app_clone.emit(
                    "chat:stream",
                    ChatStreamEvent {
                        message_id: msg_id,
                        agent_id: "freebuff".into(),
                        text: final_text,
                        mode: if did_escalate { "team".into() } else { "simple".into() },
                        escalated: did_escalate,
                        auth_required: false,
                        done: true,
                    },
                );
            }
            *busy_guard.lock() = false;
        });

        Ok(ChatRouteResult {
            message_id,
            mode: if escalated { "team".into() } else { "simple".into() },
            escalated,
            primary_agent: "freebuff".into(),
            active_agents,
            reply_preview: if escalated {
                "Team collaboration started on A2A Hub.".into()
            } else {
                "Dispatched to Freebuff.".into()
            },
        })
    }

    async fn dispatch_peers(
        &self,
        app: &AppHandle,
        pty: &Arc<PtyManager>,
        cwd: &str,
        prompt: &str,
        a2a_url: &str,
        active_agents: &mut Vec<String>,
    ) {
        for (aid, role) in [
            ("opencode", "Multi-File Engineer & Reviewer"),
            ("freepi", "Systems & Game-Logic Peer"),
            ("kilo", "Architect & QA Verifier"),
        ] {
            let info = match pty.find_running_agent(aid) {
                Some(i) => Ok(i),
                None => pty.spawn_agent_pty(app, aid, cwd, vec![], None),
            };
            if let Ok(i) = info {
                tokio::time::sleep(Duration::from_millis(500)).await;
                let brief = Self::build_peer_brief(aid, role, prompt, a2a_url);
                if pty.write(&i.id, &format!("{brief}\r")).is_ok() {
                    active_agents.push(aid.to_string());
                }
            }
        }
    }
}
