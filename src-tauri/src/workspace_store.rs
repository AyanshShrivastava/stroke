use base64::engine::general_purpose::STANDARD as BASE64;
use base64::Engine;
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use uuid::Uuid;

const MAX_ATTACHMENT_BYTES: usize = 15 * 1024 * 1024; // 15 MB

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct WorkspaceProject {
    pub id: String,
    pub name: String,
    pub path: String,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SavedAttachment {
    pub id: String,
    pub kind: String, // "file" | "folder" | "image" | "screen"
    pub name: String,
    pub path: String,
    pub preview_data_url: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SavedChatMessage {
    pub id: String,
    pub role: String, // "user" | "assistant"
    pub text: String,
    pub raw_activity: Option<String>,
    pub agent_id: Option<String>,
    pub active_agents: Option<Vec<String>>,
    pub escalated: Option<bool>,
    pub auth_required: Option<bool>,
    pub timestamp: String,
    pub skills_mentioned: Option<Vec<String>>,
    pub attachments: Option<Vec<SavedAttachment>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SavedConversation {
    pub id: String,
    pub project_id: Option<String>,
    pub title: String,
    pub messages: Vec<SavedChatMessage>,
    pub updated_at: String,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct WorkspaceData {
    pub projects: Vec<WorkspaceProject>,
    pub conversations: Vec<SavedConversation>,
    pub active_project_id: Option<String>,
    pub active_conversation_id: Option<String>,
}

fn write_atomic_json(target: &Path, data: &WorkspaceData) -> Result<(), String> {
    if let Some(parent) = target.parent() {
        std::fs::create_dir_all(parent)
            .map_err(|e| format!("Failed creating {}: {e}", parent.display()))?;
    }
    let json = serde_json::to_string_pretty(data)
        .map_err(|e| format!("Failed serializing workspace data: {e}"))?;
    let tmp = target.with_extension("json.tmp");
    std::fs::write(&tmp, json).map_err(|e| format!("Failed writing temp workspace file: {e}"))?;
    std::fs::rename(&tmp, target).map_err(|e| format!("Failed committing workspace file: {e}"))?;
    Ok(())
}

pub fn load_workspace(app_data_dir: &Path, workspace_dir: &str) -> WorkspaceData {
    let primary = app_data_dir.join("workspace.json");
    if let Ok(raw) = std::fs::read_to_string(&primary) {
        if let Ok(parsed) = serde_json::from_str::<WorkspaceData>(&raw) {
            return parsed;
        }
    }
    // Fallback check inside active workspace `.stroke/workspace.json`
    let mirror = Path::new(workspace_dir).join(".stroke").join("workspace.json");
    if let Ok(raw) = std::fs::read_to_string(&mirror) {
        if let Ok(parsed) = serde_json::from_str::<WorkspaceData>(&raw) {
            return parsed;
        }
    }
    WorkspaceData::default()
}

pub fn save_workspace(
    app_data_dir: &Path,
    workspace_dir: &str,
    data: &WorkspaceData,
) -> Result<(), String> {
    let primary = app_data_dir.join("workspace.json");
    write_atomic_json(&primary, data)?;

    // Mirror into project workspace directory so chats & projects live with the user's workspace
    let ws = Path::new(workspace_dir);
    if ws.is_dir() {
        let mirror = ws.join(".stroke").join("workspace.json");
        let _ = write_atomic_json(&mirror, data);
    }
    Ok(())
}

pub fn save_attachment_png(workspace_dir: &str, app_data_dir: &Path, data_url: &str, label: &str) -> Result<SavedAttachment, String> {
    let b64 = data_url
        .split_once(",")
        .map(|(_, rest)| rest)
        .unwrap_or(data_url);
    let bytes = BASE64
        .decode(b64.trim())
        .map_err(|e| format!("Invalid image data: {e}"))?;
    if bytes.is_empty() || bytes.len() > MAX_ATTACHMENT_BYTES {
        return Err("Image attachment must be between 1 byte and 15 MB.".into());
    }

    let base_dir = if Path::new(workspace_dir).is_dir() {
        PathBuf::from(workspace_dir).join(".stroke").join("attachments")
    } else {
        app_data_dir.join("attachments")
    };
    std::fs::create_dir_all(&base_dir)
        .map_err(|e| format!("Failed creating attachments dir: {e}"))?;

    let id = format!("att-{}", Uuid::new_v4().simple());
    let file_path = base_dir.join(format!("{id}.png"));
    std::fs::write(&file_path, &bytes)
        .map_err(|e| format!("Failed saving attachment PNG: {e}"))?;

    Ok(SavedAttachment {
        id,
        kind: if label.to_lowercase().contains("screen") {
            "screen".into()
        } else {
            "image".into()
        },
        name: label.to_string(),
        path: file_path.to_string_lossy().to_string(),
        preview_data_url: Some(data_url.to_string()),
    })
}
