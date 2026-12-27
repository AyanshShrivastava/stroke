mod a2a_manager;
mod api_keys;
mod cli_manager;
mod commands;
mod mcp_sync;
mod orchestrator;
mod pty_manager;
mod skills_manager;
mod state;
mod updater;
mod workspace_store;

use a2a_manager::A2AManager;
use orchestrator::Orchestrator;
use parking_lot::Mutex;
use pty_manager::PtyManager;
use state::AppState;
use std::sync::Arc;
use tauri::menu::{Menu, MenuItem};
use tauri::tray::TrayIconBuilder;
use tauri::{Manager, RunEvent};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_store::Builder::new().build())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_window_state::Builder::new().build())
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(win) = app.get_webview_window("main") {
                let _ = win.show();
                let _ = win.set_focus();
            }
        }))
        .setup(|app| {
            let app_data_dir = app
                .path()
                .app_data_dir()
                .unwrap_or_else(|_| dirs::data_local_dir().unwrap_or_default().join("stroke"));
            let resource_dir = app
                .path()
                .resource_dir()
                .unwrap_or_else(|_| std::env::current_dir().unwrap_or_default());
            let _ = std::fs::create_dir_all(&app_data_dir);
            cli_manager::set_bundled_node_dir(&resource_dir);

            let settings = AppState::load_settings(&app_data_dir);
            let pty = Arc::new(PtyManager::new());
            let stored_keys = api_keys::load_api_keys(&app_data_dir);
            pty.set_extra_env(api_keys::to_env_map(&stored_keys));

            let state = AppState {
                pty,
                a2a: Arc::new(A2AManager::new()),
                orchestrator: Arc::new(Orchestrator::new()),
                settings: Arc::new(Mutex::new(settings)),
                app_data_dir,
                resource_dir,
            };

            app.manage(state);

            let show_item = MenuItem::with_id(app, "show", "Open Stroke", true, None::<&str>)?;
            let quit_item = MenuItem::with_id(app, "quit", "Quit Stroke", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&show_item, &quit_item])?;
            let mut tray = TrayIconBuilder::new()
                .menu(&menu)
                .tooltip("Stroke")
                .on_menu_event(|app_handle, event| match event.id.as_ref() {
                    "show" => {
                        if let Some(win) = app_handle.get_webview_window("main") {
                            let _ = win.show();
                            let _ = win.set_focus();
                        }
                    }
                    "quit" => {
                        app_handle.exit(0);
                    }
                    _ => {}
                });
            if let Some(icon) = app.default_window_icon() {
                tray = tray.icon(icon.clone());
            }
            let _ = tray.build(app)?;

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::get_settings,
            commands::save_settings,
            commands::check_environment,
            commands::upgrade_node,
            commands::start_fresh_oauth,
            commands::mark_cli_oauth_done,
            commands::install_cli_tool,
            commands::bootstrap_stroke,
            commands::apply_a2a_port,
            commands::pty_list,
            commands::pty_spawn_agent,
            commands::pty_spawn_shell,
            commands::pty_write,
            commands::pty_resize,
            commands::pty_kill,
            commands::pty_history,
            commands::open_terminal_window,
            commands::a2a_status,
            commands::a2a_start,
            commands::a2a_stop,
            commands::a2a_snapshot,
            commands::a2a_update_charter,
            commands::a2a_create_task,
            commands::a2a_post_message,
            commands::a2a_update_from_github,
            commands::mcp_list,
            commands::mcp_upsert_all,
            commands::mcp_remove_all,
            commands::mcp_sync_a2a,
            commands::skills_list,
            commands::skills_read,
            commands::skills_sync_all,
            commands::skills_create_custom,
            commands::chat_submit,
            commands::chat_cancel,
            commands::workspace_load,
            commands::workspace_save,
            commands::attach_image_png,
            commands::update_check,
            commands::update_download_and_open,
            commands::get_api_keys_status,
            commands::save_api_keys,
        ])
        .build(tauri::generate_context!())
        .expect("error while building Stroke desktop app")
        .run(|app_handle, event| {
            if let RunEvent::ExitRequested { .. } | RunEvent::Exit = event {
                let state = app_handle.state::<AppState>();
                state.pty.kill_all();
                state.a2a.stop();
            }
        });
}
