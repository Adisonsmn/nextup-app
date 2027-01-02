use serde_json::Value;
use std::{fs, sync::Mutex};
use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Emitter, Manager, PhysicalPosition, WebviewUrl, WebviewWindowBuilder, WindowEvent,
};

#[repr(C)]
struct LastInput {
    size: u32,
    tick: u32,
}

#[link(name = "user32")]
unsafe extern "system" {
    fn GetLastInputInfo(input: *mut LastInput) -> i32;
}

#[link(name = "kernel32")]
unsafe extern "system" {
    fn GetTickCount64() -> u64;
    fn QueryUnbiasedInterruptTime(value: *mut u64) -> i32;
}

fn idle_ms(uptime: u64, last: u32) -> u64 {
    (uptime as u32).wrapping_sub(last).into()
}

#[tauri::command]
pub fn clock_sample() -> [u64; 3] {
    let mut input = LastInput {
        size: std::mem::size_of::<LastInput>() as u32,
        tick: 0,
    };
    let mut unbiased = 0;
    // SAFETY: Windows owns no buffers here. Both output pointers remain valid
    // for the entire call and LastInput has the LASTINPUTINFO C layout.
    unsafe {
        let has_input = GetLastInputInfo(&mut input) != 0;
        let has_awake = QueryUnbiasedInterruptTime(&mut unbiased) != 0;
        let uptime = GetTickCount64();
        [
            uptime,
            if has_awake { unbiased / 10_000 } else { uptime },
            if has_input {
                idle_ms(uptime, input.tick)
            } else {
                0
            },
        ]
    }
}

struct Desktop {
    snapshot: Mutex<Value>,
    toggle: MenuItem<tauri::Wry>,
    finish: MenuItem<tauri::Wry>,
}

fn reveal(app: &AppHandle) -> tauri::Result<()> {
    if let Some(main) = app.get_webview_window("main") {
        main.show()?;
        main.unminimize()?;
        main.set_focus()?;
    }
    Ok(())
}

fn dispatch(app: &AppHandle, action: &str) -> tauri::Result<()> {
    match action {
        "open" => reveal(app),
        "toggle" | "finish" | "widget" | "exit" => app.emit_to("main", "timer-action", action),
        _ => Ok(()),
    }
}

pub fn starts_in_tray(args: impl IntoIterator<Item = String>) -> bool {
    args.into_iter().any(|arg| arg == "--tray")
}

pub fn setup(app: &mut tauri::App) -> tauri::Result<()> {
    let item = |id, title, enabled| MenuItem::with_id(app, id, title, enabled, None::<&str>);
    let open = item("open", "Open NextUp", true)?;
    let widget = item("widget", "Show Widget", true)?;
    let toggle = item("toggle", "Resume", false)?;
    let finish = item("finish", "Finish Session", false)?;
    let exit = item("exit", "Exit Application", true)?;
    let menu = Menu::with_items(app, &[&open, &widget, &toggle, &finish, &exit])?;
    let mut tray = TrayIconBuilder::with_id("focus")
        .menu(&menu)
        .tooltip("NextUp")
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| {
            let _ = dispatch(app, event.id().as_ref());
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                let _ = reveal(tray.app_handle());
            }
        });
    if let Some(icon) = app.default_window_icon() {
        tray = tray.icon(icon.clone());
    }
    tray.build(app)?;
    app.manage(Desktop {
        snapshot: Mutex::new(Value::Null),
        toggle,
        finish,
    });
    if starts_in_tray(std::env::args()) {
        if let Some(main) = app.get_webview_window("main") {
            let _ = main.hide();
        }
    }
    Ok(())
}

#[tauri::command]
pub async fn show_main(app: AppHandle) -> tauri::Result<()> {
    reveal(&app)
}

#[tauri::command]
pub async fn hide_main(app: AppHandle) -> tauri::Result<()> {
    if let Some(main) = app.get_webview_window("main") {
        main.hide()?;
    }
    Ok(())
}

#[tauri::command]
pub fn desktop_action(app: AppHandle, action: String) -> tauri::Result<()> {
    dispatch(&app, &action)
}

#[tauri::command]
pub fn timer_snapshot(app: AppHandle) -> Value {
    app.state::<Desktop>().snapshot.lock().unwrap().clone()
}

fn timer_labels(running: bool, review: bool, phase: &str) -> (&'static str, String) {
    let (action, state) = if review {
        ("Review in Focus", "Review")
    } else if running {
        ("Pause", "Running")
    } else {
        ("Resume", "Paused")
    };
    (action, format!("{phase} · {state}"))
}

#[tauri::command]
pub fn publish_timer(app: AppHandle, mut info: Value) -> tauri::Result<()> {
    let review = info["review"] == true;
    let (action, status) = timer_labels(
        info["running"] == true,
        review,
        info["phase"].as_str().unwrap_or("Focus"),
    );
    let Some(snapshot) = info.as_object_mut() else {
        return Ok(());
    };
    snapshot.insert("action".into(), action.into());
    snapshot.insert("status".into(), status.clone().into());
    let state = app.state::<Desktop>();
    let previous = std::mem::replace(&mut *state.snapshot.lock().unwrap(), info.clone());
    if previous == info {
        return Ok(());
    }
    let active = info["active"] == true;
    if info["active"] != previous["active"] || info["action"] != previous["action"] {
        state.toggle.set_enabled(active)?;
        state.toggle.set_text(action)?;
        state.finish.set_enabled(active && !review)?;
    }
    if let Some(widget) = app.get_webview_window("widget") {
        if let Some(top) = info["top"]
            .as_bool()
            .filter(|_| previous["top"] != info["top"])
        {
            widget.set_always_on_top(top)?;
        }
        widget.emit_to("widget", "timer-info", &info)?;
    }
    if let Some(tray) = app.tray_by_id("focus") {
        let tooltip = if active {
            let title: String = info["title"]
                .as_str()
                .unwrap_or("Focus")
                .chars()
                .take(42)
                .collect();
            let time = info["time"].as_str().unwrap_or("");
            format!("{status} · {time} · {title}")
        } else {
            "NextUp".to_string()
        };
        tray.set_tooltip(Some(tooltip))?;
    }
    Ok(())
}

fn fits(position: (i32, i32), window: (u32, u32), origin: (i32, i32), area: (u32, u32)) -> bool {
    let inside = |p: i32, size: u32, start: i32, available: u32| {
        p >= start && i64::from(p) + i64::from(size) <= i64::from(start) + i64::from(available)
    };
    inside(position.0, window.0, origin.0, area.0) && inside(position.1, window.1, origin.1, area.1)
}

#[tauri::command]
pub async fn show_widget(app: AppHandle, top: bool) -> tauri::Result<()> {
    if let Some(widget) = app.get_webview_window("widget") {
        widget.set_always_on_top(top)?;
        widget.show()?;
        widget.unminimize()?;
        return widget.set_focus();
    }
    let widget =
        WebviewWindowBuilder::new(&app, "widget", WebviewUrl::App("index.html?widget".into()))
            .title("NextUp · Focus")
            .visible(false)
            .inner_size(360., 186.)
            .resizable(false)
            .skip_taskbar(true)
            .always_on_top(top)
            .center()
            .build()?;
    #[cfg(not(feature = "smoke"))]
    let dir = app.path().app_local_data_dir()?;
    #[cfg(feature = "smoke")]
    let dir = std::env::temp_dir().join(format!(
        "nextup-test-{}",
        std::env::var("NEXTUP_TEST_ID")
            .unwrap_or_default()
            .parse::<u128>()
            .unwrap_or_default()
    ));
    let file = dir.join("widget-position.json");
    let saved = fs::read(&file)
        .ok()
        .and_then(|bytes| serde_json::from_slice::<(i32, i32)>(&bytes).ok());
    if let Some((x, y)) = saved {
        let size = widget.outer_size()?;
        if widget.available_monitors()?.iter().any(|m| {
            let a = m.work_area();
            fits(
                (x, y),
                (size.width, size.height),
                (a.position.x, a.position.y),
                (a.size.width, a.size.height),
            )
        }) {
            widget.set_position(PhysicalPosition::new(x, y))?;
        }
    }
    let position = std::cell::Cell::new(widget.outer_position()?);
    widget.on_window_event(move |event| match event {
        WindowEvent::Moved(p) if p.x > -32000 && p.y > -32000 => position.set(*p),
        WindowEvent::Destroyed => {
            let p = position.get();
            let _ = fs::write(&file, format!("[{},{}]", p.x, p.y));
        }
        _ => {}
    });
    widget.show()?;
    widget.set_focus()
}

#[tauri::command]
pub async fn close_widget(app: AppHandle) -> tauri::Result<()> {
    if let Some(widget) = app.get_webview_window("widget") {
        widget.destroy()?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn review_cannot_resume_and_breaks_identify_their_phase() {
        assert_eq!(timer_labels(false, true, "Focus").0, "Review in Focus");
        assert_eq!(
            timer_labels(false, true, "Long Break").1,
            "Long Break · Review"
        );
        assert_eq!(
            timer_labels(true, false, "Short Break").1,
            "Short Break · Running"
        );
        assert_eq!(timer_labels(false, false, "Focus").0, "Resume");
        assert_eq!(timer_labels(true, false, "Focus").0, "Pause");
    }

    #[test]
    fn idle_survives_windows_tick_rollover() {
        assert_eq!(idle_ms(200, 140), 60);
        assert_eq!(idle_ms((1 << 32) + 50, u32::MAX - 49), 100);
    }

    #[test]
    fn position_respects_secondary_screens_and_display_changes() {
        let origin = (-1920, 0);
        let area = (1920, 1040);
        let size = (360, 196);
        assert!(fits((-1920, 0), size, origin, area));
        assert!(fits((-360, 844), size, origin, area));
        assert!(!fits((-360, 845), size, origin, area));
        assert!(!fits((i32::MAX, 10), size, origin, area));
        assert!(!fits((-500, 10), size, (0, 0), area));
    }

    #[test]
    fn starts_in_tray_detects_flag() {
        assert!(!starts_in_tray(["nextup.exe".into()]));
        assert!(starts_in_tray(["nextup.exe".into(), "--tray".into()]));
        assert!(!starts_in_tray([
            "nextup.exe".into(),
            "--tray-other".into()
        ]));
    }
}
