use serde::Serialize;
use std::path::PathBuf;
use std::process::{Child, Command, Stdio};
use std::sync::Mutex;
use tauri::{AppHandle, Emitter, Manager, PhysicalPosition, PhysicalSize, RunEvent, State, WebviewUrl, WebviewWindowBuilder};

#[cfg(target_os = "windows")]
use std::os::windows::process::CommandExt;

struct ServerProcess(Mutex<Option<Child>>);

#[derive(Serialize, Clone)]
struct MonitorSummary {
    count: usize,
    has_secondary: bool,
    monitors: Vec<String>,
}

fn kill_child_tree(child_opt: &mut Option<Child>) {
    if let Some(mut child) = child_opt.take() {
        let pid = child.id();
        #[cfg(target_os = "windows")]
        {
            const CREATE_NO_WINDOW: u32 = 0x08000000;
            let _ = Command::new("taskkill")
                .args(["/F", "/T", "/PID", &pid.to_string()])
                .creation_flags(CREATE_NO_WINDOW)
                .stdout(Stdio::null())
                .stderr(Stdio::null())
                .status();
        }
        let _ = child.kill();
        let _ = child.wait();
    }
}

fn resolve_server_paths(app: &AppHandle) -> (String, PathBuf, Option<PathBuf>) {
    if let Ok(res_dir) = app.path().resource_dir() {
        let bundled_root = res_dir.join("resources");
        let bundled_node = bundled_root.join("node.exe");
        let bundled_entry = bundled_root.join("server").join("dist").join("index.js");
        if bundled_node.exists() && bundled_entry.exists() {
            return (
                bundled_node.to_string_lossy().to_string(),
                bundled_entry,
                Some(bundled_root),
            );
        }
    }

    let dev_entry = if PathBuf::from("../../server/dist/index.js").exists() {
        PathBuf::from("../../server/dist/index.js")
    } else {
        PathBuf::from("../server/dist/index.js")
    };
    ("node".to_string(), dev_entry, None)
}

#[tauri::command]
async fn start_lan_server(app: AppHandle, state: State<'_, ServerProcess>) -> Result<String, String> {
    {
        let mut guard = state.0.lock().map_err(|e| e.to_string())?;
        if let Some(child) = guard.as_mut() {
            if child.try_wait().map_err(|e| e.to_string())?.is_none() {
                return Ok("already_running".to_string());
            }
        }
    }

    let (node_bin, entry_js, bundled_root) = resolve_server_paths(&app);
    let mut cmd = Command::new(&node_bin);
    cmd.arg(&entry_js).stdin(Stdio::piped());

    if let Ok(app_data) = app.path().app_data_dir() {
        let _ = std::fs::create_dir_all(&app_data);
        cmd.env("LAN_QUIZ_DB_PATH", app_data.join("lan-quiz.db"));
        if let Ok(out_file) = std::fs::OpenOptions::new()
            .create(true)
            .append(true)
            .open(app_data.join("node_stdio.log"))
        {
            if let Ok(err_file) = out_file.try_clone() {
                cmd.stdout(Stdio::from(out_file));
                cmd.stderr(Stdio::from(err_file));
            }
        }
    }

    if let Some(root) = bundled_root {
        cmd.current_dir(&root);
        cmd.env("NODE_PATH", root.join("node_modules"));
        cmd.env("LAN_QUIZ_WEB_DIST", root.join("web").join("dist"));
        cmd.env("LAN_QUIZ_MINIGAMES_DIR", root.join("minigames"));
        cmd.env("LAN_QUIZ_SHARED_DIR", root.join("shared"));
        cmd.env("LAN_QUIZ_DOCS_DIR", root.join("docs"));
    }

    #[cfg(target_os = "windows")]
    {
        const CREATE_NO_WINDOW: u32 = 0x08000000;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }

    let child = cmd
        .spawn()
        .map_err(|e| format!("Không thể khởi chạy server ({}): {}", node_bin, e))?;

    let mut guard = state.0.lock().map_err(|e| e.to_string())?;
    *guard = Some(child);
    Ok("started".to_string())
}

#[tauri::command]
async fn stop_lan_server(state: State<'_, ServerProcess>) -> Result<String, String> {
    let mut guard = state.0.lock().map_err(|e| e.to_string())?;
    kill_child_tree(&mut guard);
    Ok("stopped".to_string())
}

#[tauri::command]
async fn get_monitors_info(app: AppHandle) -> Result<MonitorSummary, String> {
    let list = app.available_monitors().map_err(|e| e.to_string())?;
    let count = list.len();
    let names = list
        .iter()
        .enumerate()
        .map(|(i, m)| {
            m.name()
                .cloned()
                .unwrap_or_else(|| format!("Màn hình {}", i + 1))
        })
        .collect();
    Ok(MonitorSummary {
        count,
        has_secondary: count >= 2,
        monitors: names,
    })
}

#[tauri::command]
async fn save_text_file(app: AppHandle, filename: String, content: String) -> Result<String, String> {
    let safe_name = filename.replace(['/', '\\', ':', '*', '?', '"', '<', '>', '|'], "_");
    let target_dir = app
        .path()
        .download_dir()
        .or_else(|_| app.path().document_dir())
        .or_else(|_| app.path().app_data_dir())
        .map_err(|e| e.to_string())?;
    std::fs::create_dir_all(&target_dir).map_err(|e| e.to_string())?;
    let target_path = target_dir.join(&safe_name);
    std::fs::write(&target_path, content.as_bytes()).map_err(|e| e.to_string())?;
    Ok(target_path.to_string_lossy().to_string())
}

#[tauri::command]
async fn open_stage_window(
    app: AppHandle,
    allow_windowed: Option<bool>,
    prefer_fullscreen: Option<bool>,
) -> Result<(), String> {
    let monitors = app.available_monitors().map_err(|e| e.to_string())?;
    let use_windowed_fallback = allow_windowed.unwrap_or(false);
    let want_fullscreen = prefer_fullscreen.unwrap_or(true);

    if monitors.len() < 2 && !use_windowed_fallback {
        return Err("Cần kết nối màn hình phụ (TV / Máy chiếu) hoặc bật chế độ Transcreen trong Cài đặt.".to_string());
    }

    let url = if cfg!(dev) {
        WebviewUrl::App("/stage".into())
    } else {
        WebviewUrl::External(
            "http://127.0.0.1:3001/stage"
                .parse()
                .map_err(|e: url::ParseError| e.to_string())?,
        )
    };

    if monitors.len() >= 2 {
        let secondary = &monitors[1];
        let pos = secondary.position();
        let size = secondary.size();

        if let Some(win) = app.get_webview_window("stage") {
            let _ = win.set_position(PhysicalPosition::new(pos.x, pos.y));
            let _ = win.set_size(PhysicalSize::new(size.width, size.height));
            let _ = win.set_fullscreen(want_fullscreen);
            let _ = win.show();
            let _ = win.set_focus();
            return Ok(());
        }

        let win = WebviewWindowBuilder::new(&app, "stage", url)
            .title("Lớp Học Vui — Màn hình chiếu")
            .position(pos.x as f64, pos.y as f64)
            .inner_size(size.width as f64, size.height as f64)
            .fullscreen(want_fullscreen)
            .build()
            .map_err(|e| e.to_string())?;

        let _ = win.set_position(PhysicalPosition::new(pos.x, pos.y));
        return Ok(());
    }

    // Single-screen windowed mode for Transcreen / wireless window capture
    if let Some(win) = app.get_webview_window("stage") {
        let _ = win.set_fullscreen(false);
        let _ = win.show();
        let _ = win.set_focus();
        return Ok(());
    }

    WebviewWindowBuilder::new(&app, "stage", url)
        .title("Lớp Học Vui — Màn hình chiếu (Transcreen)")
        .inner_size(1100.0, 680.0)
        .fullscreen(false)
        .build()
        .map_err(|e| e.to_string())?;

    Ok(())
}

#[tauri::command]
async fn close_stage_window(app: AppHandle) -> Result<(), String> {
    if let Some(win) = app.get_webview_window("stage") {
        let _ = win.close();
    }
    Ok(())
}

#[tauri::command]
async fn open_lan_firewall(app: AppHandle, port: u16) -> Result<String, String> {
    #[cfg(target_os = "windows")]
    {
        let (node_bin, _, _) = resolve_server_paths(&app);
        let escaped_node = node_bin.replace('\'', "''");
        let inner = format!(
            "Get-NetFirewallApplicationFilter -Program '*node.exe' -ErrorAction SilentlyContinue | Get-NetFirewallRule -ErrorAction SilentlyContinue | Where-Object {{ $_.Action -eq 'Block' }} | Remove-NetFirewallRule -ErrorAction SilentlyContinue; netsh advfirewall firewall delete rule name='LANQuiz-{p}' | Out-Null; netsh advfirewall firewall add rule name='LANQuiz-{p}' dir=in action=allow protocol=TCP localport={p} profile=any | Out-Null; if (Test-Path '{n}') {{ netsh advfirewall firewall delete rule name='LANQuiz-Node' | Out-Null; netsh advfirewall firewall add rule name='LANQuiz-Node' dir=in action=allow program='{n}' profile=any | Out-Null }}",
            p = port,
            n = escaped_node
        );
        let escaped_inner = inner.replace('"', "`\"");
        let mut cmd = Command::new("powershell");
        cmd.args([
            "-NoProfile",
            "-NonInteractive",
            "-Command",
            &format!(
                "Start-Process powershell -Verb RunAs -Wait -WindowStyle Hidden -ArgumentList '-NoProfile -ExecutionPolicy Bypass -Command \"{}\"'" ,
                escaped_inner
            ),
        ]);
        const CREATE_NO_WINDOW: u32 = 0x08000000;
        cmd.creation_flags(CREATE_NO_WINDOW);
        let status = cmd
            .status()
            .map_err(|e| format!("Không thể mở hộp thoại cấp quyền: {}", e))?;
        if !status.success() {
            return Err("Người dùng đã hủy hoặc không đủ quyền Quản trị.".to_string());
        }
        return Ok("ok".to_string());
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = (app, port);
        Ok("unsupported".to_string())
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let app = tauri::Builder::default()
        .manage(ServerProcess(Mutex::new(None)))
        .invoke_handler(tauri::generate_handler![
            start_lan_server,
            stop_lan_server,
            get_monitors_info,
            save_text_file,
            open_stage_window,
            close_stage_window,
            open_lan_firewall
        ])
        .on_window_event(|window, event| {
            if window.label() == "teacher" {
                if let tauri::WindowEvent::Destroyed = event {
                    let state = window.state::<ServerProcess>();
                    if let Ok(mut guard) = state.0.lock() {
                        kill_child_tree(&mut guard);
                    };
                }
            } else if window.label() == "stage" {
                if let tauri::WindowEvent::Destroyed = event {
                    let _ = window.app_handle().emit("stage-closed", ());
                }
            }
        })
        .build(tauri::generate_context!())
        .expect("error while building tauri application");

    app.run(|app_handle, event| {
        if let RunEvent::Exit = event {
            let state = app_handle.state::<ServerProcess>();
            if let Ok(mut guard) = state.0.lock() {
                kill_child_tree(&mut guard);
            };
        }
    });
}
