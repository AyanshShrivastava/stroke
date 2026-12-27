use crate::cli_manager::{best_runtime_path, resolve_cli_launch};
use parking_lot::Mutex;
use portable_pty::{native_pty_system, Child, CommandBuilder, MasterPty, PtySize};
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, VecDeque};
use std::io::{Read, Write};
use std::path::Path;
use std::sync::Arc;
use std::thread;
use tauri::{AppHandle, Emitter};
use tokio::sync::broadcast;
use uuid::Uuid;

const MAX_BUFFER_BYTES: usize = 512 * 1024; // 512 KB rolling ring buffer per PTY
pub const DEFAULT_PTY_ROWS: u16 = 34;
pub const DEFAULT_PTY_COLS: u16 = 120;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PtySessionInfo {
    pub id: String,
    pub agent_id: String, // "freebuff" | "opencode" | "freepi" | "kilo" | "shell"
    pub title: String,
    pub cwd: String,
    pub running: bool,
    pub exit_code: Option<u32>,
    pub command: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PtyOutputEvent {
    pub id: String,
    pub agent_id: String,
    pub data: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PtyExitEvent {
    pub id: String,
    pub agent_id: String,
    pub exit_code: Option<u32>,
}

struct PtyEntry {
    info: PtySessionInfo,
    master: Box<dyn MasterPty + Send>,
    writer: Arc<Mutex<Box<dyn Write + Send>>>,
    child: Arc<Mutex<Box<dyn Child + Send + Sync>>>,
    history: Arc<Mutex<VecDeque<u8>>>,
}

pub struct PtyManager {
    sessions: Arc<Mutex<HashMap<String, PtyEntry>>>,
    extra_env: Arc<Mutex<HashMap<String, String>>>,
    tx: broadcast::Sender<(String, String, String)>, // (id, agent_id, chunk)
}

impl PtyManager {
    pub fn new() -> Self {
        let (tx, _) = broadcast::channel(512);
        Self {
            sessions: Arc::new(Mutex::new(HashMap::new())),
            extra_env: Arc::new(Mutex::new(HashMap::new())),
            tx,
        }
    }

    /// Replaces dynamic env vars (e.g., FAL_KEY, ELEVENLABS_API_KEY) injected into spawned CLIs & shells.
    pub fn set_extra_env(&self, vars: HashMap<String, String>) {
        *self.extra_env.lock() = vars;
    }

    pub fn subscribe(&self) -> broadcast::Receiver<(String, String, String)> {
        self.tx.subscribe()
    }

    pub fn list(&self) -> Vec<PtySessionInfo> {
        let map = self.sessions.lock();
        let mut out: Vec<PtySessionInfo> = map.values().map(|e| e.info.clone()).collect();
        out.sort_by(|a, b| a.agent_id.cmp(&b.agent_id).then_with(|| a.id.cmp(&b.id)));
        out
    }

    pub fn is_auth_session(info: &PtySessionInfo) -> bool {
        let t = info.title.to_lowercase();
        let c = info.command.to_lowercase();
        t.contains("oauth")
            || t.contains("sign-in")
            || c.contains(" login")
            || c.contains(" auth ")
            || c.contains(" account login")
    }

    /// Finds a running interactive chat PTY for an agent — never hijacks OAuth/login windows.
    pub fn find_running_agent(&self, agent_id: &str) -> Option<PtySessionInfo> {
        let map = self.sessions.lock();
        map.values()
            .find(|e| {
                e.info.agent_id == agent_id && e.info.running && !Self::is_auth_session(&e.info)
            })
            .map(|e| e.info.clone())
    }

    pub fn read_history_bytes(&self, id: &str) -> Result<Vec<u8>, String> {
        let map = self.sessions.lock();
        let entry = map.get(id).ok_or_else(|| format!("PTY session not found: {id}"))?;
        let buf = entry.history.lock();
        Ok(buf.iter().copied().collect())
    }

    pub fn read_history(&self, id: &str) -> Result<String, String> {
        let bytes = self.read_history_bytes(id)?;
        Ok(String::from_utf8_lossy(&bytes).to_string())
    }

    pub fn spawn_agent_pty(
        &self,
        app: &AppHandle,
        agent_id: &str,
        cwd: &str,
        extra_args: Vec<String>,
        title: Option<String>,
    ) -> Result<PtySessionInfo, String> {
        let (program, mut args) = resolve_cli_launch(agent_id)?;
        let is_subcmd = extra_args
            .first()
            .map(|a| matches!(a.as_str(), "login" | "doctor" | "auth" | "account"))
            .unwrap_or(false);
        // Always pass --cwd to Freebuff during interactive work so it skips the folder picker
        if agent_id == "freebuff" && !is_subcmd && !cwd.trim().is_empty() && Path::new(cwd).is_dir() {
            args.push("--cwd".into());
            args.push(cwd.to_string());
        }
        args.extend(extra_args);
        let display_title = title.unwrap_or_else(|| match agent_id {
            "freebuff" => "Freebuff".into(),
            "opencode" => "OpenCode".into(),
            "freepi" => "Freepi".into(),
            "kilo" => "Kilo".into(),
            other => other.to_string(),
        });
        self.spawn_raw(app, agent_id, &program, &args, cwd, &display_title)
    }

    pub fn spawn_shell_pty(
        &self,
        app: &AppHandle,
        cwd: &str,
        title: Option<String>,
    ) -> Result<PtySessionInfo, String> {
        #[cfg(target_os = "windows")]
        let (program, args) = ("powershell.exe".to_string(), vec!["-NoLogo".to_string()]);
        #[cfg(not(target_os = "windows"))]
        let (program, args) = (
            std::env::var("SHELL").unwrap_or_else(|_| "/bin/zsh".to_string()),
            vec!["-l".to_string()],
        );
        let display_title = title.unwrap_or_else(|| "Terminal".into());
        self.spawn_raw(app, "shell", &program, &args, cwd, &display_title)
    }

    pub fn spawn_raw(
        &self,
        app: &AppHandle,
        agent_id: &str,
        program: &str,
        args: &[String],
        cwd: &str,
        title: &str,
    ) -> Result<PtySessionInfo, String> {
        let cwd_path = if Path::new(cwd).is_dir() {
            cwd.to_string()
        } else {
            dirs::home_dir()
                .unwrap_or_else(|| std::path::PathBuf::from("."))
                .to_string_lossy()
                .to_string()
        };

        let pty_system = native_pty_system();
        let pair = pty_system
            .openpty(PtySize {
                rows: DEFAULT_PTY_ROWS,
                cols: DEFAULT_PTY_COLS,
                pixel_width: 0,
                pixel_height: 0,
            })
            .map_err(|e| format!("Failed to allocate PTY: {e}"))?;

        let mut cmd = CommandBuilder::new(program);
        for arg in args {
            cmd.arg(arg);
        }
        cmd.cwd(&cwd_path);
        cmd.env("PATH", best_runtime_path());
        cmd.env("TERM", "xterm-256color");
        cmd.env("COLORTERM", "truecolor");
        cmd.env("FORCE_COLOR", "1");
        for (k, v) in self.extra_env.lock().iter() {
            cmd.env(k, v);
        }

        let child = pair
            .slave
            .spawn_command(cmd)
            .map_err(|e| format!("Failed to start {program}: {e}"))?;
        drop(pair.slave);

        let reader = pair
            .master
            .try_clone_reader()
            .map_err(|e| format!("Failed to clone PTY reader: {e}"))?;
        let writer = pair
            .master
            .take_writer()
            .map_err(|e| format!("Failed to take PTY writer: {e}"))?;

        let id = format!("pty-{}", Uuid::new_v4().simple());
        let cmd_str = if args.is_empty() {
            program.to_string()
        } else {
            format!("{program} {}", args.join(" "))
        };
        let info = PtySessionInfo {
            id: id.clone(),
            agent_id: agent_id.to_string(),
            title: title.to_string(),
            cwd: cwd_path,
            running: true,
            exit_code: None,
            command: cmd_str,
        };

        let history = Arc::new(Mutex::new(VecDeque::with_capacity(64 * 1024)));
        let child_arc = Arc::new(Mutex::new(child));
        let writer_arc = Arc::new(Mutex::new(writer));

        self.sessions.lock().insert(
            id.clone(),
            PtyEntry {
                info: info.clone(),
                master: pair.master,
                writer: writer_arc,
                child: Arc::clone(&child_arc),
                history: Arc::clone(&history),
            },
        );

        let app_clone = app.clone();
        let id_clone = id.clone();
        let agent_clone = agent_id.to_string();
        let tx_clone = self.tx.clone();
        let sessions_clone = Arc::clone(&self.sessions);

        thread::spawn(move || {
            let mut rdr = reader;
            let mut buf = [0u8; 4096];
            loop {
                match rdr.read(&mut buf) {
                    Ok(0) => break,
                    Ok(n) => {
                        let slice = &buf[..n];
                        {
                            let mut h = history.lock();
                            for &b in slice {
                                if h.len() >= MAX_BUFFER_BYTES {
                                    h.pop_front();
                                }
                                h.push_back(b);
                            }
                        }
                        let text = String::from_utf8_lossy(slice).to_string();
                        let _ = tx_clone.send((id_clone.clone(), agent_clone.clone(), text.clone()));
                        let _ = app_clone.emit(
                            "pty:output",
                            PtyOutputEvent {
                                id: id_clone.clone(),
                                agent_id: agent_clone.clone(),
                                data: text,
                            },
                        );
                    }
                    Err(_) => break,
                }
            }

            let exit_code = child_arc
                .lock()
                .wait()
                .ok()
                .map(|status| status.exit_code());
            {
                let mut map = sessions_clone.lock();
                if let Some(entry) = map.get_mut(&id_clone) {
                    entry.info.running = false;
                    entry.info.exit_code = exit_code;
                }
            }
            let _ = app_clone.emit(
                "pty:exit",
                PtyExitEvent {
                    id: id_clone,
                    agent_id: agent_clone,
                    exit_code,
                },
            );
        });

        Ok(info)
    }

    pub fn write(&self, id: &str, data: &str) -> Result<(), String> {
        let writer = {
            let map = self.sessions.lock();
            let entry = map.get(id).ok_or_else(|| format!("PTY session not found: {id}"))?;
            Arc::clone(&entry.writer)
        };
        let mut guard = writer.lock();
        guard
            .write_all(data.as_bytes())
            .map_err(|e| format!("Failed writing to PTY: {e}"))?;
        let _ = guard.flush();
        Ok(())
    }

    pub fn resize(&self, id: &str, cols: u16, rows: u16) -> Result<(), String> {
        let map = self.sessions.lock();
        let entry = map.get(id).ok_or_else(|| format!("PTY session not found: {id}"))?;
        entry
            .master
            .resize(PtySize {
                rows: rows.max(4),
                cols: cols.max(16),
                pixel_width: 0,
                pixel_height: 0,
            })
            .map_err(|e| format!("Failed resizing PTY: {e}"))
    }

    pub fn kill(&self, id: &str) -> Result<(), String> {
        let entry = self.sessions.lock().remove(id);
        if let Some(e) = entry {
            let _ = e.child.lock().kill();
        }
        Ok(())
    }

    pub fn kill_all(&self) {
        let drained: Vec<PtyEntry> = self.sessions.lock().drain().map(|(_, v)| v).collect();
        for e in drained {
            let _ = e.child.lock().kill();
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn distinguishes_oauth_sessions_from_chat_sessions() {
        let oauth = PtySessionInfo {
            id: "1".into(),
            agent_id: "freebuff".into(),
            title: "Freebuff Fresh OAuth Sign-In".into(),
            cwd: "/tmp".into(),
            running: true,
            exit_code: None,
            command: "/Users/a/.local/node/bin/freebuff login".into(),
        };
        let chat = PtySessionInfo {
            id: "2".into(),
            agent_id: "freebuff".into(),
            title: "Freebuff".into(),
            cwd: "/tmp/proj".into(),
            running: true,
            exit_code: None,
            command: "/Users/a/.local/node/bin/freebuff --cwd /tmp/proj".into(),
        };
        assert!(PtyManager::is_auth_session(&oauth));
        assert!(!PtyManager::is_auth_session(&chat));
    }
}
