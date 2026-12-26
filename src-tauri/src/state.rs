use crate::a2a_manager::A2AManager;
use crate::orchestrator::Orchestrator;
use crate::pty_manager::PtyManager;
use parking_lot::Mutex;
use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use std::sync::Arc;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StrokeSettings {
    pub workspace_dir: String,
    pub a2a_port: u16,
    pub auto_start_a2a: bool,
    pub auto_sync_skills: bool,
    pub auto_sync_a2a_mcp: bool,
    pub auto_check_updates: bool,
    pub auto_download_updates: bool,
    pub routing_mode: String, // "auto" | "solo" | "team"
    pub theme: String,        // "dark" | "light"
    pub setup_completed: bool,
}

pub fn default_workspace_dir() -> PathBuf {
    let ws = dirs::home_dir()
        .unwrap_or_else(|| PathBuf::from("."))
        .join("StrokeProjects");
    let _ = std::fs::create_dir_all(&ws);
    ws
}

impl Default for StrokeSettings {
    fn default() -> Self {
        let default_ws = default_workspace_dir().to_string_lossy().to_string();
        Self {
            workspace_dir: default_ws,
            a2a_port: 4310,
            auto_start_a2a: true,
            auto_sync_skills: true,
            // Users start from 0 MCP servers; Stroke never auto-imports or pre-fills MCP configs.
            auto_sync_a2a_mcp: false,
            auto_check_updates: true,
            auto_download_updates: false,
            routing_mode: "auto".to_string(),
            theme: "dark".to_string(),
            setup_completed: false,
        }
    }
}

pub struct AppState {
    pub pty: Arc<PtyManager>,
    pub a2a: Arc<A2AManager>,
    pub orchestrator: Arc<Orchestrator>,
    pub settings: Arc<Mutex<StrokeSettings>>,
    pub app_data_dir: PathBuf,
    pub resource_dir: PathBuf,
}

impl AppState {
    pub fn settings_path(&self) -> PathBuf {
        self.app_data_dir.join("settings.json")
    }

    pub fn load_settings(app_data_dir: &PathBuf) -> StrokeSettings {
        let path = app_data_dir.join("settings.json");
        if let Ok(raw) = std::fs::read_to_string(path) {
            if let Ok(mut parsed) = serde_json::from_str::<StrokeSettings>(&raw) {
                // Upgrade bare home dir default from earlier versions so Freebuff never hits its folder picker
                let home = dirs::home_dir().map(|p| p.to_string_lossy().to_string());
                if parsed.workspace_dir.trim().is_empty()
                    || home.as_deref() == Some(parsed.workspace_dir.trim_end_matches('/'))
                {
                    parsed.workspace_dir = default_workspace_dir().to_string_lossy().to_string();
                }
                return parsed;
            }
        }
        StrokeSettings::default()
    }

    pub fn save_settings(&self, next: &StrokeSettings) -> Result<(), String> {
        if !(1024..=65535).contains(&next.a2a_port) {
            return Err("A2A port must be between 1024 and 65535.".into());
        }
        std::fs::create_dir_all(&self.app_data_dir)
            .map_err(|e| format!("Failed to create app data dir: {e}"))?;
        let json = serde_json::to_string_pretty(next)
            .map_err(|e| format!("Failed to serialize settings: {e}"))?;
        let tmp = self.app_data_dir.join("settings.json.tmp");
        let target = self.settings_path();
        std::fs::write(&tmp, json)
            .map_err(|e| format!("Failed to write temp settings: {e}"))?;
        std::fs::rename(&tmp, &target)
            .map_err(|e| format!("Failed to commit settings: {e}"))?;
        *self.settings.lock() = next.clone();
        Ok(())
    }

    pub fn a2a_base_url(&self) -> String {
        let port = self.settings.lock().a2a_port;
        format!("http://127.0.0.1:{port}")
    }
}
