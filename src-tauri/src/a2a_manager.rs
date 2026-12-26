use crate::cli_manager::{augmented_path, find_binary};
use futures_util::StreamExt;
use parking_lot::Mutex;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::fs::{File, OpenOptions};
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::time::Duration;
use tauri::{AppHandle, Emitter};
use walkdir::WalkDir;

const MAX_LOG_BYTES: u64 = 5 * 1024 * 1024; // 5 MB rotation threshold

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct A2AStatus {
    pub running: bool,
    pub base_url: String,
    pub install_dir: String,
    pub installed: bool,
    pub last_error: Option<String>,
    pub log_path: String,
}

pub struct A2AManager {
    child: Arc<Mutex<Option<Child>>>,
    last_error: Arc<Mutex<Option<String>>>,
    sse_running: Arc<AtomicBool>,
    sse_generation: Arc<Mutex<u64>>,
    client: reqwest::Client,
}

impl A2AManager {
    pub fn new() -> Self {
        let client = reqwest::Client::builder()
            .timeout(Duration::from_secs(6))
            .build()
            .unwrap_or_else(|_| reqwest::Client::new());
        Self {
            child: Arc::new(Mutex::new(None)),
            last_error: Arc::new(Mutex::new(None)),
            sse_running: Arc::new(AtomicBool::new(false)),
            sse_generation: Arc::new(Mutex::new(0)),
            client,
        }
    }

    pub fn install_dir(app_data_dir: &Path) -> PathBuf {
        app_data_dir.join("a2a-hub")
    }

    pub fn log_path(app_data_dir: &Path) -> PathBuf {
        app_data_dir.join("logs").join("a2a-hub.log")
    }

    pub fn bundled_source_dir(resource_dir: &Path) -> PathBuf {
        let bundled = resource_dir.join("a2a-hub");
        if bundled.exists() {
            return bundled;
        }
        let dev = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../a2a-hub");
        if dev.exists() {
            return dev;
        }
        bundled
    }

    fn fnv1a_hex(bytes: &[u8]) -> String {
        let mut h: u64 = 0xcbf29ce484222325;
        for &b in bytes {
            h ^= b as u64;
            h = h.wrapping_mul(0x100000001b3);
        }
        format!("{h:016x}")
    }

    fn lockfile_hash(dir: &Path) -> String {
        let lock = dir.join("package-lock.json");
        match std::fs::read(lock) {
            Ok(bytes) => Self::fnv1a_hex(&bytes),
            Err(_) => String::new(),
        }
    }

    fn copy_a2a_source(src: &Path, dst: &Path) -> Result<(), String> {
        std::fs::create_dir_all(dst).map_err(|e| format!("Failed creating {}: {e}", dst.display()))?;
        for entry in WalkDir::new(src).into_iter().filter_map(|e| e.ok()) {
            let rel = entry.path().strip_prefix(src).map_err(|e| e.to_string())?;
            let first = rel.components().next().map(|c| c.as_os_str().to_string_lossy().to_string());
            if matches!(first.as_deref(), Some("node_modules") | Some("data") | Some(".git") | Some("dist")) {
                continue;
            }
            let target = dst.join(rel);
            if entry.file_type().is_dir() {
                std::fs::create_dir_all(&target).map_err(|e| e.to_string())?;
            } else if entry.file_type().is_file() {
                if let Some(p) = target.parent() {
                    std::fs::create_dir_all(p).map_err(|e| e.to_string())?;
                }
                std::fs::copy(entry.path(), &target).map_err(|e| e.to_string())?;
            }
        }
        Ok(())
    }

    fn open_log_file(app_data_dir: &Path) -> Result<File, String> {
        let lp = Self::log_path(app_data_dir);
        if let Some(p) = lp.parent() {
            std::fs::create_dir_all(p).map_err(|e| format!("Failed creating log dir: {e}"))?;
        }
        if let Ok(meta) = std::fs::metadata(&lp) {
            if meta.len() > MAX_LOG_BYTES {
                let _ = std::fs::write(&lp, "");
            }
        }
        OpenOptions::new()
            .create(true)
            .append(true)
            .open(&lp)
            .map_err(|e| format!("Failed opening A2A log file: {e}"))
    }

    fn read_log_tail(app_data_dir: &Path) -> String {
        let lp = Self::log_path(app_data_dir);
        let Ok(raw) = std::fs::read_to_string(&lp) else {
            return String::new();
        };
        raw.lines().rev().take(20).collect::<Vec<_>>().into_iter().rev().collect::<Vec<_>>().join("\n")
    }

    pub async fn health_check(&self, port: u16) -> bool {
        let url = format!("http://127.0.0.1:{port}/api/health");
        match self.client.get(url).send().await {
            Ok(resp) => resp.status().is_success(),
            Err(_) => false,
        }
    }

    pub async fn status(&self, app_data_dir: &Path, port: u16) -> A2AStatus {
        let dir = Self::install_dir(app_data_dir);
        let running = self.health_check(port).await;
        A2AStatus {
            running,
            base_url: format!("http://127.0.0.1:{port}"),
            install_dir: dir.to_string_lossy().to_string(),
            installed: dir.join("dist").join("src").join("cli.js").is_file(),
            last_error: self.last_error.lock().clone(),
            log_path: Self::log_path(app_data_dir).to_string_lossy().to_string(),
        }
    }

    pub fn prepare_install(
        &self,
        app: &AppHandle,
        app_data_dir: &Path,
        resource_dir: &Path,
        force_rebuild: bool,
    ) -> Result<PathBuf, String> {
        let target = Self::install_dir(app_data_dir);
        let src = Self::bundled_source_dir(resource_dir);
        let stamp_path = target.join(".stroke-version");
        let lock_stamp_path = target.join(".stroke-lock-hash");
        let app_version = env!("CARGO_PKG_VERSION");

        let current_stamp = std::fs::read_to_string(&stamp_path).unwrap_or_default();
        let needs_refresh = src.exists()
            && (!target.join("package.json").is_file() || current_stamp.trim() != app_version);

        if needs_refresh {
            let _ = app.emit("setup:log", serde_json::json!({
                "target": "a2a",
                "line": format!("Syncing local A2A Hub v{app_version}..."),
                "done": false,
                "ok": null
            }));
            Self::copy_a2a_source(&src, &target)?;
            let _ = std::fs::write(&stamp_path, app_version);
        }
        if !target.join("package.json").is_file() {
            return Err("A2A Hub source files not found.".into());
        }

        let new_lock_hash = Self::lockfile_hash(&target);
        let old_lock_hash = std::fs::read_to_string(&lock_stamp_path).unwrap_or_default();
        let lock_changed = !new_lock_hash.is_empty() && new_lock_hash != old_lock_hash.trim();

        let need_install = force_rebuild || lock_changed || !target.join("node_modules").is_dir();
        let need_build = force_rebuild
            || needs_refresh
            || lock_changed
            || !target.join("dist").join("src").join("cli.js").is_file();

        if need_install || need_build {
            let npm = find_binary("npm").ok_or_else(|| {
                "Node.js / npm is required to install dependencies for A2A Hub on first run.".to_string()
            })?;
            if need_install {
                let _ = app.emit("setup:log", serde_json::json!({
                    "target": "a2a",
                    "line": "Installing A2A Hub npm dependencies (internet needed once on first launch / lockfile change)...",
                    "done": false,
                    "ok": null
                }));
                let st = Command::new(&npm)
                    .args(["ci", "--no-audit", "--no-fund"])
                    .current_dir(&target)
                    .env("PATH", augmented_path())
                    .stdout(Stdio::null())
                    .stderr(Stdio::piped())
                    .output()
                    .map_err(|e| format!("Failed running npm ci for A2A: {e}"))?;
                if !st.status.success() {
                    // Fallback to npm install if lockfile was updated externally
                    let st2 = Command::new(&npm)
                        .args(["install", "--no-audit", "--no-fund"])
                        .current_dir(&target)
                        .env("PATH", augmented_path())
                        .stdout(Stdio::null())
                        .stderr(Stdio::piped())
                        .output()
                        .map_err(|e| format!("Failed running npm install for A2A: {e}"))?;
                    if !st2.status.success() {
                        let msg = String::from_utf8_lossy(&st2.stderr).trim().to_string();
                        return Err(format!("A2A npm install failed: {msg}"));
                    }
                }
                if !new_lock_hash.is_empty() {
                    let _ = std::fs::write(&lock_stamp_path, &new_lock_hash);
                }
            }
            if need_build {
                let _ = app.emit("setup:log", serde_json::json!({
                    "target": "a2a",
                    "line": "Building A2A Hub...",
                    "done": false,
                    "ok": null
                }));
                let st = Command::new(&npm)
                    .args(["run", "build"])
                    .current_dir(&target)
                    .env("PATH", augmented_path())
                    .stdout(Stdio::null())
                    .stderr(Stdio::piped())
                    .output()
                    .map_err(|e| format!("Failed building A2A Hub: {e}"))?;
                if !st.status.success() {
                    let msg = String::from_utf8_lossy(&st.stderr).trim().to_string();
                    return Err(format!("A2A build failed: {msg}"));
                }
            }
        }
        let _ = app.emit("setup:log", serde_json::json!({
            "target": "a2a",
            "line": "A2A Hub ready.",
            "done": true,
            "ok": true
        }));
        Ok(target)
    }

    pub async fn ensure_started(
        &self,
        app: &AppHandle,
        app_data_dir: &Path,
        resource_dir: &Path,
        port: u16,
    ) -> Result<A2AStatus, String> {
        if self.health_check(port).await {
            self.start_sse_relay(app.clone(), port);
            return Ok(self.status(app_data_dir, port).await);
        }

        let target = self.prepare_install(app, app_data_dir, resource_dir, false)?;
        let node = find_binary("node").ok_or_else(|| "Node.js not found.".to_string())?;
        let cli_js = target.join("dist").join("src").join("cli.js");
        let db_path = app_data_dir.join("a2a-hub.db");

        // Redirect stdout & stderr straight to a bounded log file so pipes can never block Node.
        let log_out = Self::open_log_file(app_data_dir)?;
        let log_err = log_out
            .try_clone()
            .map_err(|e| format!("Failed cloning log handle: {e}"))?;

        let cli_js_str = cli_js.to_string_lossy().to_string();
        let port_str = port.to_string();
        let db_path_str = db_path.to_string_lossy().to_string();

        let spawned = Command::new(&node)
            .args([
                cli_js_str.as_str(),
                "--host",
                "127.0.0.1",
                "--port",
                port_str.as_str(),
                "--db",
                db_path_str.as_str(),
            ])
            .current_dir(&target)
            .env("PATH", augmented_path())
            .stdout(Stdio::from(log_out))
            .stderr(Stdio::from(log_err))
            .spawn()
            .map_err(|e| format!("Failed starting A2A Hub: {e}"))?;

        {
            let mut guard = self.child.lock();
            if let Some(mut prev) = guard.take() {
                let _ = prev.kill();
                let _ = prev.wait();
            }
            *guard = Some(spawned);
        }

        for _ in 0..30 {
            if self.health_check(port).await {
                *self.last_error.lock() = None;
                self.start_sse_relay(app.clone(), port);
                return Ok(self.status(app_data_dir, port).await);
            }
            let exited = {
                let mut guard = self.child.lock();
                guard
                    .as_mut()
                    .and_then(|c| c.try_wait().ok().flatten())
                    .is_some()
            };
            if exited {
                break;
            }
            tokio::time::sleep(Duration::from_millis(200)).await;
        }

        let tail = Self::read_log_tail(app_data_dir);
        let err_msg = if tail.is_empty() {
            format!("A2A Hub failed to start on port {port}.")
        } else {
            format!("A2A Hub failed to start on port {port}:\n{tail}")
        };
        *self.last_error.lock() = Some(err_msg.clone());
        Err(err_msg)
    }

    pub fn stop(&self) {
        {
            let mut gen = self.sse_generation.lock();
            *gen = gen.wrapping_add(1);
        }
        self.sse_running.store(false, Ordering::SeqCst);
        if let Some(mut child) = self.child.lock().take() {
            let _ = child.kill();
            let _ = child.wait();
        }
    }

    pub async fn get_snapshot(&self, port: u16) -> Result<Value, String> {
        let url = format!("http://127.0.0.1:{port}/api/snapshot?messageLimit=80");
        self.client
            .get(url)
            .send()
            .await
            .map_err(|e| format!("A2A Hub unreachable: {e}"))?
            .json::<Value>()
            .await
            .map_err(|e| format!("Invalid A2A snapshot JSON: {e}"))
    }

    pub async fn post_json(&self, port: u16, path: &str, body: Value) -> Result<Value, String> {
        let url = format!("http://127.0.0.1:{port}{path}");
        self.client
            .post(url)
            .json(&body)
            .send()
            .await
            .map_err(|e| format!("A2A POST failed: {e}"))?
            .json::<Value>()
            .await
            .map_err(|e| format!("Invalid A2A response JSON: {e}"))
    }

    pub async fn patch_json(&self, port: u16, path: &str, body: Value) -> Result<Value, String> {
        let url = format!("http://127.0.0.1:{port}{path}");
        self.client
            .patch(url)
            .json(&body)
            .send()
            .await
            .map_err(|e| format!("A2A PATCH failed: {e}"))?
            .json::<Value>()
            .await
            .map_err(|e| format!("Invalid A2A response JSON: {e}"))
    }

    pub async fn update_from_github(
        &self,
        app: &AppHandle,
        app_data_dir: &Path,
        resource_dir: &Path,
        port: u16,
    ) -> Result<String, String> {
        self.stop();
        let target = Self::install_dir(app_data_dir);
        let git = find_binary("git")
            .ok_or_else(|| "git is required to update A2A Hub from GitHub.".to_string())?;
        let out = if target.join(".git").is_dir() {
            Command::new(&git)
                .args(["pull", "--ff-only"])
                .current_dir(&target)
                .env("PATH", augmented_path())
                .output()
                .map_err(|e| format!("git pull failed: {e}"))?
        } else {
            let staging = app_data_dir.join("a2a-hub-update-tmp");
            let _ = std::fs::remove_dir_all(&staging);
            let staging_str = staging.to_string_lossy().to_string();
            let clone = Command::new(&git)
                .args([
                    "clone",
                    "--depth",
                    "1",
                    "https://github.com/AyanshShrivastava/A2A.git",
                    staging_str.as_str(),
                ])
                .env("PATH", augmented_path())
                .output()
                .map_err(|e| format!("git clone failed: {e}"))?;
            if clone.status.success() {
                let _ = Self::copy_a2a_source(&staging, &target);
            }
            let _ = std::fs::remove_dir_all(&staging);
            clone
        };
        if !out.status.success() {
            return Err(String::from_utf8_lossy(&out.stderr).trim().to_string());
        }
        self.prepare_install(app, app_data_dir, resource_dir, true)?;
        let _ = self.ensure_started(app, app_data_dir, resource_dir, port).await?;
        Ok("Updated and restarted A2A Hub from AyanshShrivastava/A2A.".into())
    }

    fn start_sse_relay(&self, app: AppHandle, port: u16) {
        let my_gen = {
            let mut g = self.sse_generation.lock();
            *g = g.wrapping_add(1);
            *g
        };
        self.sse_running.store(true, Ordering::SeqCst);

        let running_flag = Arc::clone(&self.sse_running);
        let gen_arc = Arc::clone(&self.sse_generation);

        tauri::async_runtime::spawn(async move {
            let stream_client = reqwest::Client::new();
            loop {
                if *gen_arc.lock() != my_gen || !running_flag.load(Ordering::SeqCst) {
                    break;
                }
                let url = format!("http://127.0.0.1:{port}/api/events");
                let Ok(resp) = stream_client.get(url).send().await else {
                    tokio::time::sleep(Duration::from_secs(3)).await;
                    continue;
                };
                let mut bytes_stream = resp.bytes_stream();
                let mut buffer = String::new();
                loop {
                    if *gen_arc.lock() != my_gen || !running_flag.load(Ordering::SeqCst) {
                        return;
                    }
                    // Recover cleanly from stalled SSE connections (A2A sends keepalive every 20s)
                    match tokio::time::timeout(Duration::from_secs(60), bytes_stream.next()).await {
                        Ok(Some(Ok(bytes))) => {
                            buffer.push_str(&String::from_utf8_lossy(&bytes));
                            while let Some(pos) = buffer.find("\n\n") {
                                let frame = buffer[..pos].to_string();
                                buffer.drain(..pos + 2);
                                let mut event_name = "message";
                                let mut data_line = None;
                                for line in frame.lines() {
                                    if let Some(ev) = line.strip_prefix("event:") {
                                        event_name = ev.trim();
                                    } else if let Some(d) = line.strip_prefix("data:") {
                                        data_line = Some(d.trim());
                                    }
                                }
                                if let Some(data) = data_line {
                                    if let Ok(json) = serde_json::from_str::<Value>(data) {
                                        let snapshot = if event_name == "hub_event" {
                                            json.get("snapshot").cloned().unwrap_or(json)
                                        } else {
                                            json
                                        };
                                        let _ = app.emit("a2a:snapshot", snapshot);
                                    }
                                }
                            }
                        }
                        Ok(Some(Err(_))) | Ok(None) | Err(_) => {
                            // Stream dropped or stalled; reconnect shortly
                            break;
                        }
                    }
                }
                tokio::time::sleep(Duration::from_secs(2)).await;
            }
            if *gen_arc.lock() == my_gen {
                running_flag.store(false, Ordering::SeqCst);
            }
        });
    }
}
