#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod backup;
mod desktop;
mod owner;
mod resources;
mod storage;
use tauri::Manager;

pub struct DataDir(pub std::path::PathBuf);
#[tauri::command]
fn timer_sound() {
    #[link(name = "user32")]
    extern "system" {
        fn MessageBeep(kind: u32) -> i32;
    }
    // Standard Windows information sound, no multimedia assets.
    unsafe {
        MessageBeep(0x40);
    }
}
fn main() {
    tauri::Builder::default()
        .setup(|app| {
            #[cfg(not(feature = "smoke"))]
            let dir = app.path().app_local_data_dir()?;
            #[cfg(feature = "smoke")]
            let dir = std::env::temp_dir().join(format!(
                "nextup-test-{}",
                std::env::var("NEXTUP_TEST_ID")?.parse::<u128>()?
            ));
            std::fs::create_dir_all(&dir)?;
            app.manage(owner::acquire(&dir)?);
            app.manage(DataDir(dir.clone()));
            desktop::setup(app)?;
            app.manage(
                storage::Store::open(&dir.join("workspace.sqlite"))
                    .map_err(std::io::Error::other)?,
            );
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            storage::read_workspace,
            desktop::clock_sample,
            timer_sound,
            desktop::show_widget,
            desktop::publish_timer,
            desktop::desktop_action,
            desktop::show_main,
            desktop::hide_main,
            desktop::close_widget,
            desktop::timer_snapshot,
            resources::pick_resource,
            resources::open_resource,
            storage::save_workspace,
            backup::default_backup_dir,
            backup::pick_backup_folder,
            backup::pick_backup_file,
            backup::create_backup,
            backup::list_backups,
            backup::restore_backup,
            backup::check_missing_resources,
            backup::get_startup_mode,
            backup::set_startup_mode
        ])
        .run(tauri::generate_context!())
        .expect("Cannot start NextUp");
}
