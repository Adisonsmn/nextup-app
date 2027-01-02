use rusqlite::{params, Connection, OptionalExtension};
use std::{
    path::{Path, PathBuf},
    sync::{
        atomic::{AtomicU64, Ordering},
        Mutex,
    },
    time::{SystemTime, UNIX_EPOCH},
};

const CURRENT_VERSION: i32 = 1;
static MIGRATION_BACKUP_SEQ: AtomicU64 = AtomicU64::new(0);

pub struct Store(Mutex<Connection>);
type Snapshot = (i64, Option<String>);
type Result<T> = std::result::Result<T, String>;
fn error(e: impl std::fmt::Display) -> String {
    e.to_string()
}

fn validate_workspace_json(data: &str) -> Result<()> {
    let value: serde_json::Value = serde_json::from_str(data).map_err(error)?;
    if !value["tasks"].is_array() || !value["categories"].is_array() {
        return Err("Invalid workspace.".into());
    }
    Ok(())
}

/// Copies an existing SQLite database file to `safety_dir/nextup-migration-<epoch_ms>-<seq>.sqlite`.
pub fn backup_db_file(path: &Path, safety_dir: &Path) -> Result<Option<PathBuf>> {
    if !path.exists() {
        return Ok(None);
    }
    std::fs::create_dir_all(safety_dir).map_err(error)?;
    let epoch_ms = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_err(error)?
        .as_millis();
    let seq = MIGRATION_BACKUP_SEQ.fetch_add(1, Ordering::Relaxed);
    let dest = safety_dir.join(format!("nextup-migration-{epoch_ms}-{seq:04}.sqlite"));
    let mut src = std::fs::File::open(path).map_err(error)?;
    let mut out = std::fs::File::create(&dest).map_err(error)?;
    if let Err(e) = std::io::copy(&mut src, &mut out).and_then(|_| out.sync_all()) {
        drop(out);
        let _ = std::fs::remove_file(&dest);
        return Err(error(e));
    }
    Ok(Some(dest))
}

impl Store {
    pub fn open(path: &Path) -> Result<Self> {
        let mut db = Connection::open(path).map_err(error)?;
        let tx = db
            .transaction_with_behavior(rusqlite::TransactionBehavior::Immediate)
            .map_err(error)?;
        let version: i32 = tx
            .query_row("PRAGMA user_version", [], |row| row.get(0))
            .map_err(error)?;
        if (1..CURRENT_VERSION).contains(&version) {
            let safety_dir = path
                .parent()
                .unwrap_or_else(|| Path::new("."))
                .join("safety-backups");
            backup_db_file(path, &safety_dir)?;
        }
        match version {
            0 => tx
                .execute_batch(
                    "CREATE TABLE workspace(
                id INTEGER PRIMARY KEY CHECK(id=1),
                revision INTEGER NOT NULL,
                data TEXT NOT NULL CHECK(json_valid(data)));
                PRAGMA user_version=1;",
                )
                .map_err(error)?,
            1 => {}
            _ => {
                return Err("Unsupported database version. Your data has not been modified.".into())
            }
        }
        tx.commit().map_err(error)?;
        Ok(Self(Mutex::new(db)))
    }
    pub fn read(&self) -> Result<Snapshot> {
        let db = self.0.lock().map_err(error)?;
        db.query_row("SELECT revision,data FROM workspace WHERE id=1", [], |r| {
            Ok((r.get(0)?, Some(r.get(1)?)))
        })
        .optional()
        .map_err(error)
        .map(|v| v.unwrap_or((0, None)))
    }
    pub fn save(&self, version: i64, data: &str) -> Result<i64> {
        validate_workspace_json(data)?;
        let mut db = self.0.lock().map_err(error)?;
        let tx = db
            .transaction_with_behavior(rusqlite::TransactionBehavior::Immediate)
            .map_err(error)?;
        let revision: i64 = tx
            .query_row("SELECT coalesce(max(revision),0) FROM workspace", [], |r| {
                r.get(0)
            })
            .map_err(error)?;
        if version != revision {
            return Err("Workspace changed in another window. Reopen NextUp.".into());
        }
        tx.execute(
            "INSERT OR REPLACE INTO workspace VALUES(1,?1,?2)",
            params![revision + 1, data],
        )
        .map_err(error)?;
        tx.commit().map_err(error)?;
        Ok(revision + 1)
    }

    /// Atomically replaces the stored workspace snapshot during backup restore if revision matches.
    pub fn replace_from_restore(&self, expected_revision: i64, data: &str) -> Result<i64> {
        validate_workspace_json(data)?;
        let mut db = self.0.lock().map_err(error)?;
        let tx = db
            .transaction_with_behavior(rusqlite::TransactionBehavior::Immediate)
            .map_err(error)?;
        let revision: i64 = tx
            .query_row("SELECT coalesce(max(revision),0) FROM workspace", [], |r| {
                r.get(0)
            })
            .map_err(error)?;
        if revision != expected_revision {
            return Err("Workspace changed during restore. Please try again.".into());
        }
        let next_revision = revision + 1;
        tx.execute(
            "INSERT OR REPLACE INTO workspace VALUES(1,?1,?2)",
            params![next_revision, data],
        )
        .map_err(error)?;
        tx.commit().map_err(error)?;
        Ok(next_revision)
    }
}
#[tauri::command]
pub fn read_workspace(store: tauri::State<Store>) -> Result<Snapshot> {
    store.read()
}
#[tauri::command]
pub fn save_workspace(store: tauri::State<Store>, version: i64, data: String) -> Result<i64> {
    store.save(version, &data)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn concurrent_initialization() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("workspace.sqlite");
        std::thread::scope(|scope| {
            for _ in 0..4 {
                scope.spawn(|| assert_eq!(Store::open(&path).unwrap().read().unwrap(), (0, None)));
            }
        });
    }
    #[test]
    fn restart_and_conflict() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("data.sqlite");
        let db = Store::open(&path).unwrap();
        assert_eq!(db.read().unwrap(), (0, None));
        let data = r#"{"tasks":[{"title":"Kuliah"}],"categories":[]}"#;
        assert_eq!(db.save(0, data).unwrap(), 1);
        drop(db);
        let reopened = Store::open(&path).unwrap();
        assert!(reopened.save(0, data).is_err());
        assert!(reopened.save(1, "broken").is_err());
        assert_eq!(reopened.read().unwrap(), (1, Some(data.into())));
    }
    #[test]
    fn newer_database_is_untouched() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("data.sqlite");
        rusqlite::Connection::open(&path)
            .unwrap()
            .execute_batch("pragma user_version=99")
            .unwrap();
        assert!(Store::open(&path).is_err());
    }
    #[test]
    fn replace_from_restore_updates_atomically_and_rejects_invalid_or_stale_revision() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("data.sqlite");
        let db = Store::open(&path).unwrap();
        let initial = r#"{"tasks":[{"title":"Before"}],"categories":[]}"#;
        assert_eq!(db.save(0, initial).unwrap(), 1);
        assert!(db.replace_from_restore(1, "not json").is_err());
        assert!(db
            .replace_from_restore(1, r#"{"tasks":{},"categories":[]}"#)
            .is_err());
        let stale_err = db
            .replace_from_restore(0, r#"{"tasks":[{"title":"Stale"}],"categories":[]}"#)
            .unwrap_err();
        assert_eq!(
            stale_err,
            "Workspace changed during restore. Please try again."
        );
        assert_eq!(db.read().unwrap(), (1, Some(initial.into())));

        let restored = r#"{"tasks":[{"title":"Restored"}],"categories":[{"id":"c1"}]}"#;
        assert_eq!(db.replace_from_restore(1, restored).unwrap(), 2);
        assert_eq!(db.read().unwrap(), (2, Some(restored.into())));
    }
    #[test]
    fn replace_from_restore_on_empty_db_succeeds_with_revision_zero() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("empty.sqlite");
        let db = Store::open(&path).unwrap();
        assert_eq!(db.read().unwrap(), (0, None));
        let restored = r#"{"tasks":[{"title":"Seeded"}],"categories":[]}"#;
        assert!(db.replace_from_restore(1, restored).is_err());
        assert_eq!(db.replace_from_restore(0, restored).unwrap(), 1);
        assert_eq!(db.read().unwrap(), (1, Some(restored.into())));
    }
    #[test]
    fn backup_db_file_creates_unique_migration_safety_copies() {
        let dir = tempfile::tempdir().unwrap();
        let db_path = dir.path().join("workspace.sqlite");
        let safety_dir = dir.path().join("safety-backups");
        assert_eq!(backup_db_file(&db_path, &safety_dir).unwrap(), None);

        let db = Store::open(&db_path).unwrap();
        db.save(0, r#"{"tasks":[],"categories":[]}"#).unwrap();
        drop(db);

        let copied1 = backup_db_file(&db_path, &safety_dir).unwrap().unwrap();
        let copied2 = backup_db_file(&db_path, &safety_dir).unwrap().unwrap();
        assert_ne!(copied1, copied2);
        assert!(copied1.is_file());
        assert!(copied2.is_file());
        let name1 = copied1.file_name().unwrap().to_str().unwrap();
        let name2 = copied2.file_name().unwrap().to_str().unwrap();
        assert!(name1.starts_with("nextup-migration-"));
        assert!(name1.ends_with(".sqlite"));
        assert!(name2.starts_with("nextup-migration-"));
        assert!(name2.ends_with(".sqlite"));
        let original = std::fs::read(&db_path).unwrap();
        assert_eq!(std::fs::read(&copied1).unwrap(), original);
        assert_eq!(std::fs::read(&copied2).unwrap(), original);
    }
}
