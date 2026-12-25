use crate::a2a_manager::A2AStatus;
use crate::cli_manager::{detect_environment, install_cli, CliStatus, RuntimeEnvironment};
use crate::mcp_sync::{
    ensure_a2a_mcp_registered, list_unified_mcp_servers, remove_mcp_all_clients,
    upsert_mcp_all_clients, McpSyncSummary, UnifiedMcpServer,
};
use crate::orchestrator::ChatRouteResult;
use crate::pty_manager::PtySessionInfo;
use crate::skills_manager::{
    create_custom_skill, list_skills, read_skill_markdown, sync_skills_to_all_clis, SkillSummary,
    SkillSyncReport,
};
use crate::state::{AppState, StrokeSettings};
use serde_json::Value;
use std::sync::Arc;
use tauri::{AppHandle, Manager, State, WebviewUrl, WebviewWindowBuilder};
use uuid::Uuid;

#[tauri::command]
pub fn get_settings(state: State<'_, AppState>) -> StrokeSettings {
    state.settings.lock().clone()
}

#[tauri::command]
pub fn save_settings(state: State<'_, AppState>, settings: StrokeSettings) -> Result<StrokeSettings, String> {
    state.save_settings(&settings)?;
    Ok(settings)
}

#[tauri::command]
pub async fn check_environment() -> Result<RuntimeEnvironment, String> {
    tauri::async_runtime::spawn_blocking(detect_environment)
        .await
        .map_err(|e| format!("Failed checking environment: {e}"))
}

#[tauri::command]
pub async fn install_cli_tool(app: AppHandle, cli_id: String) -> Result<CliStatus, String> {
    tauri::async_runtime::spawn_blocking(move || install_cli(&app, &cli_id))
        .await
        .map_err(|e| format!("Install task failed: {e}"))?
}

#[tauri::command]
pub async fn bootstrap_stroke(app: AppHandle, state: State<'_, AppState>) -> Result<Value, String> {
    let settings = state.settings.lock().clone();
    let app_data = state.app_data_dir.clone();
    let res_dir = state.resource_dir.clone();

    let skills_report = tauri::async_runtime::spawn_blocking({
        let r = res_dir.clone();
        move || sync_skills_to_all_clis(&r)
    })
    .await
    .map_err(|e| e.to_string())??;

    let mcp_summary = if settings.auto_sync_a2a_mcp {
        ensure_a2a_mcp_registered(&state.a2a_base_url())?
    } else {
        McpSyncSummary {
            server_id: "a2a-hub".into(),
            results: vec![],
        }
    };

    let a2a_status = if settings.auto_start_a2a {
        state
            .a2a
            .ensure_started(&app, &app_data, &res_dir, settings.a2a_port)
            .await
            .ok()
    } else {
        Some(state.a2a.status(&app_data, settings.a2a_port).await)
    };

    let mut next_settings = settings;
    next_settings.setup_completed = true;
    let _ = state.save_settings(&next_settings);

    Ok(serde_json::json!({
        "skills": skills_report,
        "mcp": mcp_summary,
        "a2a": a2a_status,
        "settings": next_settings,
    }))
}

#[tauri::command]
pub fn pty_list(state: State<'_, AppState>) -> Vec<PtySessionInfo> {
    state.pty.list()
}

#[tauri::command]
pub fn pty_spawn_agent(
    app: AppHandle,
    state: State<'_, AppState>,
    agent_id: String,
    cwd: Option<String>,
    extra_args: Option<Vec<String>>,
    title: Option<String>,
) -> Result<PtySessionInfo, String> {
    let dir = cwd.unwrap_or_else(|| state.settings.lock().workspace_dir.clone());
    state
        .pty
        .spawn_agent_pty(&app, &agent_id, &dir, extra_args.unwrap_or_default(), title)
}

#[tauri::command]
pub fn pty_spawn_shell(
    app: AppHandle,
    state: State<'_, AppState>,
    cwd: Option<String>,
    title: Option<String>,
) -> Result<PtySessionInfo, String> {
    let dir = cwd.unwrap_or_else(|| state.settings.lock().workspace_dir.clone());
    state.pty.spawn_shell_pty(&app, &dir, title)
}

#[tauri::command]
pub fn pty_write(state: State<'_, AppState>, id: String, data: String) -> Result<(), String> {
    state.pty.write(&id, &data)
}

#[tauri::command]
pub fn pty_resize(state: State<'_, AppState>, id: String, cols: u16, rows: u16) -> Result<(), String> {
    state.pty.resize(&id, cols, rows)
}

#[tauri::command]
pub fn pty_kill(state: State<'_, AppState>, id: String) -> Result<(), String> {
    state.pty.kill(&id)
}

#[tauri::command]
pub fn pty_history(state: State<'_, AppState>, id: String) -> Result<String, String> {
    state.pty.read_history(&id)
}

#[tauri::command]
pub async fn open_terminal_window(
    app: AppHandle,
    pty_id: String,
    agent_id: String,
    title: String,
) -> Result<String, String> {
    let label = format!("term-{}", pty_id.chars().take(16).collect::<String>());
    if let Some(existing) = app.get_webview_window(&label) {
        let _ = existing.show();
        let _ = existing.set_focus();
        return Ok(label);
    }
    let query = format!(
        "index.html?window=terminal&pty={}&agent={}",
        encode_query_component(&pty_id),
        encode_query_component(&agent_id)
    );
    WebviewWindowBuilder::new(&app, &label, WebviewUrl::App(query.into()))
        .title(format!("Stroke — {title}"))
        .inner_size(940.0, 620.0)
        .min_inner_size(520.0, 340.0)
        .center()
        .build()
        .map_err(|e| format!("Failed opening terminal window: {e}"))?;
    Ok(label)
}

fn encode_query_component(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    for b in s.bytes() {
        if b.is_ascii_alphanumeric() || matches!(b, b'-' | b'_' | b'.') {
            out.push(b as char);
        } else {
            out.push_str(&format!("%{b:02X}"));
        }
    }
    out
}

#[tauri::command]
pub async fn a2a_status(state: State<'_, AppState>) -> Result<A2AStatus, String> {
    let port = state.settings.lock().a2a_port;
    Ok(state.a2a.status(&state.app_data_dir, port).await)
}

#[tauri::command]
pub async fn a2a_start(app: AppHandle, state: State<'_, AppState>) -> Result<A2AStatus, String> {
    let port = state.settings.lock().a2a_port;
    state
        .a2a
        .ensure_started(&app, &state.app_data_dir, &state.resource_dir, port)
        .await
}

#[tauri::command]
pub fn a2a_stop(state: State<'_, AppState>) -> Result<(), String> {
    state.a2a.stop();
    Ok(())
}

#[tauri::command]
pub async fn a2a_snapshot(state: State<'_, AppState>) -> Result<Value, String> {
    let port = state.settings.lock().a2a_port;
    state.a2a.get_snapshot(port).await
}

#[tauri::command]
pub async fn a2a_update_charter(
    state: State<'_, AppState>,
    project_name: Option<String>,
    goal: Option<String>,
    notes: Option<String>,
    target_workspace: Option<String>,
) -> Result<Value, String> {
    let port = state.settings.lock().a2a_port;
    let body = serde_json::json!({
        "projectName": project_name,
        "goal": goal,
        "notes": notes,
        "targetWorkspace": target_workspace,
        "updatedBy": "human"
    });
    state.a2a.patch_json(port, "/api/charter", body).await
}

#[tauri::command]
pub async fn a2a_create_task(
    state: State<'_, AppState>,
    title: String,
    description: String,
    priority: Option<String>,
    tags: Option<Vec<String>>,
) -> Result<Value, String> {
    let port = state.settings.lock().a2a_port;
    let body = serde_json::json!({
        "title": title,
        "description": description,
        "priority": priority.unwrap_or_else(|| "medium".into()),
        "tags": tags.unwrap_or_default(),
        "createdBy": "human"
    });
    state.a2a.post_json(port, "/api/tasks", body).await
}

#[tauri::command]
pub async fn a2a_post_message(
    state: State<'_, AppState>,
    body: String,
    to_agent: Option<String>,
    kind: Option<String>,
) -> Result<Value, String> {
    let port = state.settings.lock().a2a_port;
    let payload = serde_json::json!({
        "fromAgent": "human",
        "toAgent": to_agent,
        "kind": kind.unwrap_or_else(|| "human_note".into()),
        "body": body
    });
    state.a2a.post_json(port, "/api/messages", payload).await
}

#[tauri::command]
pub async fn a2a_update_from_github(app: AppHandle, state: State<'_, AppState>) -> Result<String, String> {
    let port = state.settings.lock().a2a_port;
    state
        .a2a
        .update_from_github(&app, &state.app_data_dir, &state.resource_dir, port)
        .await
}

#[tauri::command]
pub fn mcp_list() -> Vec<UnifiedMcpServer> {
    list_unified_mcp_servers()
}

#[tauri::command]
pub fn mcp_upsert_all(server: UnifiedMcpServer) -> Result<McpSyncSummary, String> {
    upsert_mcp_all_clients(server)
}

#[tauri::command]
pub fn mcp_remove_all(server_id: String) -> Result<McpSyncSummary, String> {
    remove_mcp_all_clients(&server_id)
}

#[tauri::command]
pub fn mcp_sync_a2a(state: State<'_, AppState>) -> Result<McpSyncSummary, String> {
    ensure_a2a_mcp_registered(&state.a2a_base_url())
}

#[tauri::command]
pub fn skills_list(state: State<'_, AppState>) -> Vec<SkillSummary> {
    list_skills(&state.resource_dir)
}

#[tauri::command]
pub fn skills_read(state: State<'_, AppState>, skill_id: String) -> Result<String, String> {
    read_skill_markdown(&state.resource_dir, &skill_id)
}

#[tauri::command]
pub async fn skills_sync_all(state: State<'_, AppState>) -> Result<SkillSyncReport, String> {
    let res_dir = state.resource_dir.clone();
    tauri::async_runtime::spawn_blocking(move || sync_skills_to_all_clis(&res_dir))
        .await
        .map_err(|e| format!("Skill sync task failed: {e}"))?
}

#[tauri::command]
pub fn skills_create_custom(
    id: String,
    name: String,
    description: String,
    body: String,
) -> Result<SkillSummary, String> {
    create_custom_skill(&id, &name, &description, &body)
}

#[tauri::command]
pub async fn chat_submit(
    app: AppHandle,
    state: State<'_, AppState>,
    prompt: String,
    routing_mode: Option<String>,
) -> Result<ChatRouteResult, String> {
    let settings = state.settings.lock().clone();
    let mode = routing_mode.unwrap_or(settings.routing_mode);
    let message_id = format!("msg-{}", Uuid::new_v4().simple());
    state
        .orchestrator
        .submit_request(
            app,
            Arc::clone(&state.pty),
            Arc::clone(&state.a2a),
            &state.app_data_dir,
            &state.resource_dir,
            settings.workspace_dir,
            settings.a2a_port,
            message_id,
            prompt,
            mode,
        )
        .await
}
