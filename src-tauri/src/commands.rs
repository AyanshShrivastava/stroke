use crate::a2a_manager::A2AStatus;
use crate::api_keys::{load_api_keys, save_api_keys as persist_api_keys, status_from_keys, to_env_map, ApiKeysStatus};
use crate::cli_manager::{
    clear_oauth_completed, cli_auth_file_updated_since, detect_cli_real_auth,
    detect_environment_with_auth, freepi_ready_for_login_command, install_cli,
    logout_cli_silently, mark_oauth_completed, parse_oauth_success_text, upgrade_node_latest,
    CliStatus, RuntimeEnvironment,
};
use crate::mcp_sync::{
    ensure_a2a_mcp_registered, list_unified_mcp_servers, remove_mcp_all_clients,
    update_managed_a2a_url_if_present, upsert_mcp_all_clients, McpSyncSummary, UnifiedMcpServer,
};
use crate::orchestrator::ChatRouteResult;
use crate::pty_manager::PtySessionInfo;
use crate::skills_manager::{
    create_custom_skill, list_skills, read_skill_markdown, sync_skills_to_all_clis, SkillSummary,
    SkillSyncReport,
};
use crate::state::{AppState, StrokeSettings};
use crate::updater::{check_for_updates, download_and_launch_update, UpdateInfo};
use crate::workspace_store::{
    load_workspace, save_attachment_png, save_workspace, SavedAttachment, WorkspaceData,
};
use serde_json::Value;
use std::sync::Arc;
use tauri::{AppHandle, Emitter, Manager, State, WebviewUrl, WebviewWindowBuilder};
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
pub async fn check_environment(state: State<'_, AppState>) -> Result<RuntimeEnvironment, String> {
    let app_data = state.app_data_dir.clone();
    tauri::async_runtime::spawn_blocking(move || detect_environment_with_auth(Some(&app_data)))
        .await
        .map_err(|e| format!("Failed checking environment: {e}"))
}

#[tauri::command]
pub async fn upgrade_node(app: AppHandle, state: State<'_, AppState>) -> Result<RuntimeEnvironment, String> {
    let app_data = state.app_data_dir.clone();
    tauri::async_runtime::spawn_blocking(move || {
        upgrade_node_latest(&app)?;
        Ok::<RuntimeEnvironment, String>(detect_environment_with_auth(Some(&app_data)))
    })
    .await
    .map_err(|e| format!("Node upgrade task failed: {e}"))?
}

/// Starts a brand-new OAuth sign-in flow for a CLI, then automatically watches until sign-in
/// completes and emits `oauth:updated` so the UI flips to Ready with zero extra clicks.
#[tauri::command]
pub async fn start_fresh_oauth(
    app: AppHandle,
    state: State<'_, AppState>,
    cli_id: String,
) -> Result<PtySessionInfo, String> {
    let app_data = state.app_data_dir.clone();
    let cwd = state.settings.lock().workspace_dir.clone();
    let started_at = std::time::SystemTime::now();
    clear_oauth_completed(&app_data, &cli_id)?;

    let cli_for_logout = cli_id.clone();
    let _ = tauri::async_runtime::spawn_blocking(move || logout_cli_silently(&cli_for_logout)).await;

    let extra_args: Vec<String> = match cli_id.as_str() {
        "freebuff" => vec!["login".into()],
        "opencode" => vec!["auth".into(), "login".into()],
        "kilo" => vec!["account".into(), "login".into()],
        "freepi" => vec!["--new".into()],
        _ => vec![],
    };
    let title = format!(
        "{} Fresh OAuth Sign-In",
        cli_id.chars().next().map(|c| c.to_ascii_uppercase()).unwrap_or('C').to_string()
            + cli_id.get(1..).unwrap_or("")
    );
    let session = state
        .pty
        .spawn_agent_pty(&app, &cli_id, &cwd, extra_args, Some(title))?;

    // Background watcher: automatically detects OAuth completion via PTY output, credential file mtime,
    // or real CLI status command — persists in oauth-state.json and pushes `oauth:updated` to UI.
    let watch_app = app.clone();
    let watch_pty = Arc::clone(&state.pty);
    let watch_pty_id = session.id.clone();
    let watch_cli = cli_id.clone();
    let watch_data = app_data.clone();
    let mut rx = state.pty.subscribe();

    tauri::async_runtime::spawn(async move {
        let deadline = tokio::time::Instant::now() + std::time::Duration::from_secs(300);
        let mut saw_output = String::new();
        let mut poll_ticks = 0u32;
        let mut sent_freepi_login = false;

        loop {
            if tokio::time::Instant::now() >= deadline {
                break;
            }
            // Drain any live PTY output for up to 2 seconds
            if let Ok(Ok((id, _, chunk))) =
                tokio::time::timeout(std::time::Duration::from_secs(2), rx.recv()).await
            {
                if id == watch_pty_id {
                    saw_output.push_str(&chunk);
                    if saw_output.len() > 16384 {
                        let start = saw_output.len() - 16384;
                        let safe = saw_output
                            .char_indices()
                            .find(|(i, _)| *i >= start)
                            .map(|(i, _)| i)
                            .unwrap_or(0);
                        saw_output = saw_output[safe..].to_string();
                    }
                }
            }
            poll_ticks += 1;

            let still_running = watch_pty
                .list()
                .iter()
                .any(|s| s.id == watch_pty_id && s.running);
            let exit_ok = watch_pty
                .list()
                .iter()
                .find(|s| s.id == watch_pty_id)
                .map(|s| !s.running && s.exit_code == Some(0))
                .unwrap_or(false);

            let text_ok = parse_oauth_success_text(&saw_output);
            let file_ok = cli_auth_file_updated_since(&watch_cli, started_at);

            let cli_check_ok = if watch_cli == "freepi"
                || !still_running
                || text_ok
                || file_ok
                || poll_ticks % 2 == 0
            {
                let cid = watch_cli.clone();
                tauri::async_runtime::spawn_blocking(move || detect_cli_real_auth(&cid))
                    .await
                    .unwrap_or(false)
            } else {
                false
            };

            // `free-pi-cli --new` starts a guest trial when credentials are missing instead of
            // opening OAuth directly. Once the user clears consent/Secret Shield and the TUI
            // editor mounts, send `/login` once (after the 350ms startup newline guard expires).
            if watch_cli == "freepi"
                && still_running
                && !sent_freepi_login
                && !cli_check_ok
                && freepi_ready_for_login_command(&saw_output)
            {
                sent_freepi_login = true;
                tokio::time::sleep(std::time::Duration::from_millis(600)).await;
                let still_alive = watch_pty
                    .list()
                    .iter()
                    .any(|s| s.id == watch_pty_id && s.running);
                if still_alive {
                    let _ = watch_pty.write(&watch_pty_id, "/login");
                    tokio::time::sleep(std::time::Duration::from_millis(120)).await;
                    let _ = watch_pty.write(&watch_pty_id, "\r");
                }
            }

            // Flip to Ready automatically as soon as fresh sign-in succeeds
            let verified = if watch_cli == "freepi" {
                // Guest trials also write `credentials.json`, so require a real non-guest,
                // non-expired JWT from `detect_cli_real_auth("freepi")`.
                cli_check_ok
            } else if matches!(watch_cli.as_str(), "opencode" | "kilo") {
                // We ran logout first, so real auth == true proves a brand-new OAuth succeeded!
                cli_check_ok || text_ok || file_ok
            } else {
                text_ok || file_ok || (exit_ok && cli_check_ok)
            };

            if verified {
                let _ = mark_oauth_completed(&watch_data, &watch_cli);
                let data_for_env = watch_data.clone();
                if let Ok(env) = tauri::async_runtime::spawn_blocking(move || {
                    detect_environment_with_auth(Some(&data_for_env))
                })
                .await
                {
                    let _ = watch_app.emit("oauth:updated", env);
                }
                break;
            }

            if !still_running {
                // Final check once PTY closes in case user finished right before exiting
                let cid = watch_cli.clone();
                let final_ok = tauri::async_runtime::spawn_blocking(move || detect_cli_real_auth(&cid))
                    .await
                    .unwrap_or(false);
                if final_ok {
                    let _ = mark_oauth_completed(&watch_data, &watch_cli);
                    let data_for_env = watch_data.clone();
                    if let Ok(env) = tauri::async_runtime::spawn_blocking(move || {
                        detect_environment_with_auth(Some(&data_for_env))
                    })
                    .await
                    {
                        let _ = watch_app.emit("oauth:updated", env);
                    }
                }
                break;
            }
        }
    });

    Ok(session)
}

#[tauri::command]
pub async fn mark_cli_oauth_done(
    state: State<'_, AppState>,
    cli_id: String,
) -> Result<RuntimeEnvironment, String> {
    let app_data = state.app_data_dir.clone();
    mark_oauth_completed(&app_data, &cli_id)?;
    tauri::async_runtime::spawn_blocking(move || detect_environment_with_auth(Some(&app_data)))
        .await
        .map_err(|e| format!("Failed refreshing environment: {e}"))
}

/// Installs a CLI package AND automatically syncs bundled skills (never MCP servers!).
#[tauri::command]
pub async fn install_cli_tool(
    app: AppHandle,
    state: State<'_, AppState>,
    cli_id: String,
) -> Result<CliStatus, String> {
    let res_dir = state.resource_dir.clone();
    let app_data = state.app_data_dir.clone();
    let auto_sync_skills = state.settings.lock().auto_sync_skills;
    let status = tauri::async_runtime::spawn_blocking(move || {
        let _ = clear_oauth_completed(&app_data, &cli_id);
        let installed = install_cli(&app, &cli_id)?;
        if auto_sync_skills {
            let _ = sync_skills_to_all_clis(&res_dir);
        }
        Ok::<CliStatus, String>(installed)
    })
    .await
    .map_err(|e| format!("Install task failed: {e}"))??;
    Ok(status)
}

#[tauri::command]
pub async fn bootstrap_stroke(app: AppHandle, state: State<'_, AppState>) -> Result<Value, String> {
    let app_data = state.app_data_dir.clone();
    let app_data_check = app_data.clone();
    // Require Freebuff installed AND authenticated via Stroke OAuth before completing setup.
    let env = tauri::async_runtime::spawn_blocking(move || detect_environment_with_auth(Some(&app_data_check)))
        .await
        .map_err(|e| e.to_string())?;
    let fb = env.clis.iter().find(|c| c.id == "freebuff");
    if !fb.map(|c| c.installed).unwrap_or(false) {
        return Err("Please install Freebuff before completing setup (it is Stroke's primary agent).".into());
    }
    if !fb.map(|c| c.authenticated).unwrap_or(false) {
        return Err("Freebuff is not signed in. Click \"Sign In (OAuth)\" on Freebuff and finish browser sign-in before launching Stroke.".into());
    }

    let settings = state.settings.lock().clone();
    let res_dir = state.resource_dir.clone();

    let skills_report = if settings.auto_sync_skills {
        Some(
            tauri::async_runtime::spawn_blocking({
                let r = res_dir.clone();
                move || sync_skills_to_all_clis(&r)
            })
            .await
            .map_err(|e| e.to_string())??,
        )
    } else {
        None
    };

    // Never auto-inject MCP servers on bootstrap unless user explicitly enabled auto_sync_a2a_mcp.
    let mcp_summary = if settings.auto_sync_a2a_mcp {
        Some(ensure_a2a_mcp_registered(&app_data, &state.a2a_base_url())?)
    } else {
        None
    };

    let a2a_status = if settings.auto_start_a2a {
        Some(
            state
                .a2a
                .ensure_started(&app, &app_data, &res_dir, settings.a2a_port)
                .await?,
        )
    } else {
        Some(state.a2a.status(&app_data, settings.a2a_port).await)
    };

    let mut next_settings = settings;
    next_settings.setup_completed = true;
    state.save_settings(&next_settings)?;

    Ok(serde_json::json!({
        "skills": skills_report,
        "mcp": mcp_summary,
        "a2a": a2a_status,
        "settings": next_settings,
    }))
}

/// Atomically stops old A2A, updates settings & managed MCP URL (if registered), restarts on new port, and verifies health.
#[tauri::command]
pub async fn apply_a2a_port(
    app: AppHandle,
    state: State<'_, AppState>,
    new_port: u16,
) -> Result<Value, String> {
    if !(1024..=65535).contains(&new_port) {
        return Err("A2A port must be between 1024 and 65535.".into());
    }
    let old_port = state.settings.lock().a2a_port;
    let was_running = state.a2a.health_check(old_port).await;
    state.a2a.stop();

    let mut next = state.settings.lock().clone();
    next.a2a_port = new_port;
    state.save_settings(&next)?;

    let new_url = format!("http://127.0.0.1:{new_port}");
    update_managed_a2a_url_if_present(&state.app_data_dir, &new_url)?;

    let status = if was_running || next.auto_start_a2a {
        state
            .a2a
            .ensure_started(&app, &state.app_data_dir, &state.resource_dir, new_port)
            .await?
    } else {
        state.a2a.status(&state.app_data_dir, new_port).await
    };

    Ok(serde_json::json!({
        "settings": next,
        "a2a": status,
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
pub fn mcp_list(state: State<'_, AppState>) -> Vec<UnifiedMcpServer> {
    list_unified_mcp_servers(&state.app_data_dir)
}

#[tauri::command]
pub fn mcp_upsert_all(
    state: State<'_, AppState>,
    server: UnifiedMcpServer,
) -> Result<McpSyncSummary, String> {
    upsert_mcp_all_clients(&state.app_data_dir, server)
}

#[tauri::command]
pub fn mcp_remove_all(
    state: State<'_, AppState>,
    server_id: String,
) -> Result<McpSyncSummary, String> {
    remove_mcp_all_clients(&state.app_data_dir, &server_id)
}

#[tauri::command]
pub fn mcp_sync_a2a(state: State<'_, AppState>) -> Result<McpSyncSummary, String> {
    ensure_a2a_mcp_registered(&state.app_data_dir, &state.a2a_base_url())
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
    attachments: Option<Vec<SavedAttachment>>,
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
            attachments.unwrap_or_default(),
        )
        .await
}

#[tauri::command]
pub fn chat_cancel(state: State<'_, AppState>) {
    state.orchestrator.cancel_active(&state.pty);
}

#[tauri::command]
pub fn workspace_load(state: State<'_, AppState>) -> WorkspaceData {
    let ws_dir = state.settings.lock().workspace_dir.clone();
    load_workspace(&state.app_data_dir, &ws_dir)
}

#[tauri::command]
pub fn workspace_save(state: State<'_, AppState>, data: WorkspaceData) -> Result<(), String> {
    let ws_dir = state.settings.lock().workspace_dir.clone();
    save_workspace(&state.app_data_dir, &ws_dir, &data)
}

#[tauri::command]
pub fn attach_image_png(
    state: State<'_, AppState>,
    data_url: String,
    label: String,
) -> Result<SavedAttachment, String> {
    let ws_dir = state.settings.lock().workspace_dir.clone();
    save_attachment_png(&ws_dir, &state.app_data_dir, &data_url, &label)
}

#[tauri::command]
pub async fn update_check() -> Result<UpdateInfo, String> {
    check_for_updates().await
}

#[tauri::command]
pub async fn update_download_and_open(app: AppHandle, info: UpdateInfo) -> Result<String, String> {
    download_and_launch_update(&app, &info).await
}

#[tauri::command]
pub fn get_api_keys_status(state: State<'_, AppState>) -> ApiKeysStatus {
    let keys = load_api_keys(&state.app_data_dir);
    status_from_keys(&state.app_data_dir, &keys)
}

#[tauri::command]
pub fn save_api_keys(
    state: State<'_, AppState>,
    fal_api_key: Option<String>,
    elevenlabs_api_key: Option<String>,
) -> Result<ApiKeysStatus, String> {
    let saved = persist_api_keys(&state.app_data_dir, fal_api_key, elevenlabs_api_key)?;
    state.pty.set_extra_env(to_env_map(&saved));
    Ok(status_from_keys(&state.app_data_dir, &saved))
}
