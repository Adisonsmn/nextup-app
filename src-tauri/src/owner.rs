pub fn acquire(dir: &std::path::Path) -> std::io::Result<std::fs::File> {
    let file = std::fs::File::options()
        .create(true)
        .truncate(false)
        .write(true)
        .open(dir.join("nextup.lock"))?;
    file.try_lock().map_err(|_| {
        std::io::Error::other("NextUp is already running. Open it from the system tray.")
    })?;
    Ok(file)
}

#[cfg(test)]
mod tests {
    #[test]
    fn one_timer_owner_per_profile() {
        let dir = tempfile::tempdir().unwrap();
        let guard = super::acquire(dir.path()).unwrap();
        assert!(super::acquire(dir.path()).is_err());
        drop(guard);
        assert!(super::acquire(dir.path()).is_ok());
    }
}
