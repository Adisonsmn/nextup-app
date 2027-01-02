use std::path::Path;

fn extension(target: &str) -> String {
    let trimmed = target.trim_end_matches(['.', ' ']);
    Path::new(trimmed)
        .extension()
        .and_then(|s| s.to_str())
        .unwrap_or_default()
        .to_ascii_lowercase()
}

fn authorized(kind: &str, target: &str, confirm: impl FnOnce(&str) -> bool) -> bool {
    match kind {
        "Folder" | "URL" => true,
        "File"
            if matches!(
                extension(target).as_str(),
                "txt" | "pdf" | "docx" | "xlsx" | "pptx" | "png" | "jpg" | "jpeg" | "gif" | "webp"
            ) =>
        {
            true
        }
        "File" | "Application" => confirm(target),
        _ => false,
    }
}

fn checked_target(kind: &str, target: &str) -> Result<String, String> {
    if target.chars().any(char::is_control) {
        return Err("Invalid shortcut.".into());
    }
    if kind == "URL" {
        let url = tauri::Url::parse(target).map_err(|_| "Enter a valid web address.")?;
        if matches!(url.scheme(), "http" | "https")
            && url.has_host()
            && url.username().is_empty()
            && url.password().is_none()
        {
            return Ok(url.to_string());
        }
        return Err("Use an HTTP or HTTPS address without credentials.".into());
    }
    let path = Path::new(target);
    if !path.is_absolute()
        || target.starts_with(['\\', '/'])
        || target.chars().skip(2).any(|c| c == ':')
    {
        return Err("Choose a local drive path.".into());
    }
    let extension = extension(target);
    let valid = match kind {
        "Folder" => path.is_dir(),
        "Application" => extension == "exe" && path.is_file(),
        "File" => {
            !matches!(
                extension.as_str(),
                "exe"
                    | "com"
                    | "cmd"
                    | "bat"
                    | "ps1"
                    | "vbs"
                    | "js"
                    | "lnk"
                    | "url"
                    | "hta"
                    | "scr"
                    | "msi"
                    | "reg"
            ) && path.is_file()
        }
        _ => false,
    };
    if !valid {
        return Err("Target missing or unsupported. Relink Resource or Remove Shortcut.".into());
    }
    Ok(target.into())
}

#[tauri::command]
pub async fn pick_resource(
    window: tauri::WebviewWindow,
    kind: String,
) -> Result<Option<String>, String> {
    let dialog = rfd::AsyncFileDialog::new().set_parent(&window);
    let selection = match kind.as_str() {
        "Folder" => dialog.pick_folder().await,
        "Application" => {
            dialog
                .add_filter("Applications", &["exe"])
                .pick_file()
                .await
        }
        "File" => dialog.pick_file().await,
        _ => return Err("Unknown shortcut type.".into()),
    };
    selection
        .map(|file| checked_target(&kind, file.path().to_str().ok_or("Invalid path.")?))
        .transpose()
}

#[tauri::command]
pub async fn open_resource(
    window: tauri::WebviewWindow,
    kind: String,
    target: String,
) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        let target = checked_target(&kind, &target)?;
        if !authorized(&kind, &target, |path| {
            rfd::MessageDialog::new()
                .set_parent(&window)
                .set_title("Open shortcut?")
                .set_level(rfd::MessageLevel::Warning)
                .set_description(format!("This shortcut can run software. Open it only if you trust the source.\n\n{path}"))
                .set_buttons(rfd::MessageButtons::YesNo)
                .show() == rfd::MessageDialogResult::Yes
        }) {
            return Ok(());
        }
        open::that(target).map_err(|error| format!("Could not open shortcut. {error}"))
    })
    .await
    .map_err(|error| error.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn requires_consent_for_apps_and_unrecognized_files() {
        for kind in ["Application", "File"] {
            let target = r"C:\Kuliah 明\Source.unknown";
            assert!(!authorized(kind, target, |_| false));
            assert!(authorized(kind, target, |shown| shown == target));
        }
        for target in ["notes.PDF", "essay.docx", "notes.txt", "image.jpg"] {
            assert!(authorized("File", target, |_| panic!("Unexpected prompt")));
        }
    }

    #[test]
    fn validates_one_local_target_and_preserves_unicode() {
        let temp = tempfile::tempdir().unwrap();
        let path = temp.path().join("Catatan 週 1 & 2.txt");
        let target = path.to_str().unwrap();
        assert!(checked_target("File", target).is_err());
        std::fs::write(&path, "test").unwrap();
        assert_eq!(checked_target("File", target).unwrap(), target);
        assert!(checked_target("Folder", target).is_err());
        assert!(checked_target("Application", target).is_err());
        assert!(checked_target("Folder", temp.path().to_str().unwrap()).is_ok());
        assert!(checked_target("File", "Cargo.toml").is_err());
        let app = temp.path().join("Tools.EXE");
        std::fs::write(&app, "").unwrap();
        assert!(checked_target("Application", app.to_str().unwrap()).is_ok());
        assert!(checked_target("File", app.to_str().unwrap()).is_err());
    }

    #[test]
    fn permits_only_web_links_as_urls() {
        let url = "https://example.org/?a=1&b=2";
        assert_eq!(checked_target("URL", url).unwrap(), url);
        for bad in [
            "file:///C:/Documents",
            "javascript:void(0)",
            "https://",
            "https://example.org/\nother",
            "https://me:secret@example.org",
        ] {
            assert!(checked_target("URL", bad).is_err());
        }
    }
}
