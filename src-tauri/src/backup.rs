use crate::{storage::Store, DataDir};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::{
    fmt::Write as _,
    fs,
    io::{Read, Write},
    path::{Path, PathBuf},
    sync::atomic::{AtomicU64, Ordering},
    time::{SystemTime, UNIX_EPOCH},
};
use tauri::{State, WebviewWindow};

const BACKUP_FORMAT: &str = "nextup-backup";
const BACKUP_SCHEMA_VERSION: u32 = 1;
const MAX_LISTED_BACKUPS: usize = 50;
const MAX_BACKUP_BYTES: u64 = 64 * 1024 * 1024;
const MAX_SAFE_INTEGER: i64 = (1i64 << 53) - 1;
const STARTUP_MODES: &[&str] = &["dashboard", "tray", "manual"];
const CLOSE_BEHAVIORS: &[&str] = &["tray", "exit", "ask"];
const BACKUP_SCHEDULES: &[&str] = &["manual", "daily", "weekly"];
const REMINDER_TYPES: &[&str] = &[
    "deadline",
    "overdue",
    "teaching",
    "attendance",
    "followUp",
    "focus",
    "dailyPlan",
    "inactiveProject",
];
#[cfg(not(feature = "smoke"))]
const RUN_SUBKEY: &str = r"Software\Microsoft\Windows\CurrentVersion\Run";
#[cfg(not(feature = "smoke"))]
const RUN_VALUE_NAME: &str = "NextUp";

static BACKUP_SEQ: AtomicU64 = AtomicU64::new(0);
#[cfg(feature = "smoke")]
static SMOKE_STARTUP_MODE: std::sync::atomic::AtomicU8 = std::sync::atomic::AtomicU8::new(0);

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct BackupEnvelope {
    pub format: String,
    pub schema_version: u32,
    pub created_at: String,
    pub kind: String,
    pub checksum: String,
    pub data: String,
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
pub struct BackupResult {
    pub path: String,
    pub created_at: String,
    pub pruned: usize,
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
pub struct BackupEntry {
    pub path: String,
    pub name: String,
    pub kind: String,
    pub created_at: String,
    pub size_bytes: u64,
    pub valid: bool,
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
pub struct RestoreResult {
    pub revision: i64,
    pub safety_backup_path: Option<String>,
    pub data: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct ResourceCheckItem {
    pub id: String,
    pub kind: String,
    pub target: String,
}

/// Computes the lowercase hex SHA-256 digest of `input` (FIPS 180-4).
pub fn sha256_hex(input: &[u8]) -> String {
    const K: [u32; 64] = [
        0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4,
        0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe,
        0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f,
        0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7,
        0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc,
        0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b,
        0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116,
        0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
        0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7,
        0xc67178f2,
    ];
    let mut h: [u32; 8] = [
        0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab,
        0x5be0cd19,
    ];
    let bit_len = (input.len() as u64).wrapping_mul(8);
    let mut msg = Vec::with_capacity(input.len() + 72);
    msg.extend_from_slice(input);
    msg.push(0x80);
    while msg.len() % 64 != 56 {
        msg.push(0);
    }
    msg.extend_from_slice(&bit_len.to_be_bytes());
    for block in msg.as_chunks::<64>().0 {
        let mut w = [0u32; 64];
        for (i, chunk) in block.as_chunks::<4>().0.iter().enumerate() {
            w[i] = u32::from_be_bytes(*chunk);
        }
        for i in 16..64 {
            let s0 = w[i - 15].rotate_right(7) ^ w[i - 15].rotate_right(18) ^ (w[i - 15] >> 3);
            let s1 = w[i - 2].rotate_right(17) ^ w[i - 2].rotate_right(19) ^ (w[i - 2] >> 10);
            w[i] = w[i - 16]
                .wrapping_add(s0)
                .wrapping_add(w[i - 7])
                .wrapping_add(s1);
        }
        let [mut a, mut b, mut c, mut d, mut e, mut f, mut g, mut hh] = h;
        for i in 0..64 {
            let s1 = e.rotate_right(6) ^ e.rotate_right(11) ^ e.rotate_right(25);
            let ch = (e & f) ^ ((!e) & g);
            let t1 = hh
                .wrapping_add(s1)
                .wrapping_add(ch)
                .wrapping_add(K[i])
                .wrapping_add(w[i]);
            let s0 = a.rotate_right(2) ^ a.rotate_right(13) ^ a.rotate_right(22);
            let maj = (a & b) ^ (a & c) ^ (b & c);
            let t2 = s0.wrapping_add(maj);
            hh = g;
            g = f;
            f = e;
            e = d.wrapping_add(t1);
            d = c;
            c = b;
            b = a;
            a = t1.wrapping_add(t2);
        }
        for (acc, val) in h.iter_mut().zip([a, b, c, d, e, f, g, hh]) {
            *acc = acc.wrapping_add(val);
        }
    }
    let mut out = String::with_capacity(64);
    for word in h {
        let _ = write!(out, "{word:08x}");
    }
    out
}

fn utc_timestamp(now: SystemTime) -> (String, u128) {
    let dur = now.duration_since(UNIX_EPOCH).unwrap_or_default();
    let secs = dur.as_secs();
    let days = (secs / 86_400) as i64;
    let rem = secs % 86_400;
    let hour = rem / 3600;
    let min = (rem % 3600) / 60;
    let sec = rem % 60;
    let z = days + 719_468;
    let era = if z >= 0 { z } else { z - 146_096 } / 146_097;
    let doe = (z - era * 146_097) as u64;
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let y = (yoe as i64) + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    let y = y + if m <= 2 { 1 } else { 0 };
    (
        format!("{y:04}-{m:02}-{d:02}T{hour:02}:{min:02}:{sec:02}Z"),
        dur.as_millis(),
    )
}

fn is_safe_local_path(target: &str) -> bool {
    !target.trim().is_empty()
        && !target.chars().any(char::is_control)
        && !target.starts_with(['\\', '/'])
        && Path::new(target).is_absolute()
        && !target.chars().skip(2).any(|c| c == ':')
}

fn validate_local_folder(folder: &str) -> Result<PathBuf, String> {
    if folder.chars().any(char::is_control) {
        return Err("Backup folder path contains invalid characters.".into());
    }
    let trimmed = folder.trim();
    if !is_safe_local_path(trimmed) {
        return Err("Choose a local drive folder for backups.".into());
    }
    let path = PathBuf::from(trimmed);
    if path.exists() && !path.is_dir() {
        return Err("Selected backup path is a file, not a folder.".into());
    }
    Ok(path)
}

fn resolve_backup_dir(data_dir: &Path, folder: &str) -> Result<PathBuf, String> {
    if folder.trim().is_empty() {
        Ok(data_dir.join("backups"))
    } else {
        validate_local_folder(folder)
    }
}

fn invalid_workspace_err() -> String {
    "Backup workspace data has an invalid structure. Your current data has not been changed.".into()
}

fn is_valid_clock(value: &str) -> bool {
    let b = value.as_bytes();
    b.len() == 5
        && b[2] == b':'
        && ((matches!(b[0], b'0' | b'1') && b[1].is_ascii_digit())
            || (b[0] == b'2' && matches!(b[1], b'0'..=b'3')))
        && matches!(b[3], b'0'..=b'5')
        && b[4].is_ascii_digit()
}

fn is_valid_enum_field(obj: &serde_json::Map<String, Value>, key: &str, allowed: &[&str]) -> bool {
    obj.get(key)
        .is_none_or(|v| v.as_str().is_some_and(|s| allowed.contains(&s)))
}

fn is_valid_bool_field(obj: &serde_json::Map<String, Value>, key: &str) -> bool {
    obj.get(key).is_none_or(Value::is_boolean)
}

fn is_valid_string_field(obj: &serde_json::Map<String, Value>, key: &str) -> bool {
    obj.get(key).is_none_or(Value::is_string)
}

fn is_valid_clock_field(obj: &serde_json::Map<String, Value>, key: &str) -> bool {
    obj.get(key)
        .is_none_or(|v| v.as_str().is_some_and(is_valid_clock))
}

fn is_valid_int_range_field(
    obj: &serde_json::Map<String, Value>,
    key: &str,
    min: i64,
    max: i64,
) -> bool {
    obj.get(key)
        .is_none_or(|v| v.as_i64().is_some_and(|n| (min..=max).contains(&n)))
}

fn is_valid_minutes(value: &Value) -> bool {
    value.as_f64().is_some_and(|v| {
        let ms = v * 60_000.0;
        ms.is_finite() && ms >= 1.0
    })
}

fn is_valid_preset(value: &Value) -> bool {
    let Some(p) = value.as_object() else {
        return false;
    };
    let has_non_blank = |key: &str| {
        p.get(key)
            .and_then(Value::as_str)
            .is_some_and(|s| !s.trim().is_empty())
    };
    has_non_blank("id")
        && has_non_blank("name")
        && p.get("focus").is_some_and(is_valid_minutes)
        && p.get("short").is_some_and(is_valid_minutes)
        && p.get("long").is_some_and(is_valid_minutes)
        && p.get("interval")
            .and_then(Value::as_i64)
            .is_some_and(|n| n > 0 && n <= MAX_SAFE_INTEGER)
        && p.get("auto").is_some_and(Value::is_boolean)
        && p.get("sound").is_some_and(Value::is_boolean)
}

fn is_valid_settings(value: &Value) -> bool {
    if value.is_null() {
        return true;
    }
    let Some(obj) = value.as_object() else {
        return false;
    };
    if !is_valid_enum_field(obj, "startup", STARTUP_MODES)
        || !is_valid_enum_field(obj, "close", CLOSE_BEHAVIORS)
    {
        return false;
    }
    if let Some(notifications) = obj.get("notifications") {
        let Some(n) = notifications.as_object() else {
            return false;
        };
        if !is_valid_bool_field(n, "enabled")
            || !is_valid_bool_field(n, "sound")
            || !is_valid_bool_field(n, "quietEnabled")
            || !is_valid_clock_field(n, "quietStart")
            || !is_valid_clock_field(n, "quietEnd")
            || !is_valid_clock_field(n, "dailyPlanTime")
            || !is_valid_int_range_field(n, "teachingLeadMinutes", 5, 180)
            || !is_valid_int_range_field(n, "inactiveDays", 1, 90)
        {
            return false;
        }
        if let Some(types) = n.get("types") {
            let Some(t) = types.as_object() else {
                return false;
            };
            if !REMINDER_TYPES.iter().all(|key| is_valid_bool_field(t, key)) {
                return false;
            }
        }
    }
    if let Some(backup) = obj.get("backup") {
        let Some(b) = backup.as_object() else {
            return false;
        };
        if !is_valid_string_field(b, "folder")
            || !is_valid_enum_field(b, "schedule", BACKUP_SCHEDULES)
            || !is_valid_int_range_field(b, "retention", 1, 100)
            || !is_valid_string_field(b, "lastBackupAt")
        {
            return false;
        }
    }
    true
}

fn validate_workspace_structure(data: &str) -> Result<(), String> {
    let value: Value = serde_json::from_str(data)
        .map_err(|_| "Backup workspace data is damaged. Your current data has not been changed.")?;
    let Some(obj) = value.as_object() else {
        return Err(invalid_workspace_err());
    };
    if !obj.get("tasks").is_some_and(Value::is_array)
        || !obj.get("categories").is_some_and(Value::is_array)
    {
        return Err(invalid_workspace_err());
    }
    for key in ["projects", "goals", "ideas", "sessions"] {
        if obj.get(key).is_some_and(|val| !val.is_array()) {
            return Err(invalid_workspace_err());
        }
    }
    if let Some(lab) = obj.get("lab") {
        let Some(lab_obj) = lab.as_object() else {
            return Err(invalid_workspace_err());
        };
        if !lab_obj.get("rules").is_some_and(Value::is_array)
            || !lab_obj.get("sessions").is_some_and(Value::is_array)
        {
            return Err(invalid_workspace_err());
        }
    }
    if let Some(reminders) = obj.get("reminders") {
        if !reminders
            .as_array()
            .is_some_and(|arr| arr.iter().all(Value::is_string))
        {
            return Err(invalid_workspace_err());
        }
    }
    if let Some(focus) = obj.get("focus") {
        let Some(focus_obj) = focus.as_object() else {
            return Err(invalid_workspace_err());
        };
        if let Some(presets) = focus_obj.get("presets") {
            if !presets
                .as_array()
                .is_some_and(|arr| arr.iter().all(is_valid_preset))
            {
                return Err(invalid_workspace_err());
            }
        }
        if let Some(idle_minutes) = focus_obj.get("idleMinutes") {
            if !idle_minutes
                .as_f64()
                .is_some_and(|v| v.is_finite() && v >= 0.0)
            {
                return Err(invalid_workspace_err());
            }
        }
        if let Some(mode) = focus_obj.get("mode") {
            if !mode
                .as_str()
                .is_some_and(|v| matches!(v, "Stopwatch" | "Countdown" | "Pomodoro"))
            {
                return Err(invalid_workspace_err());
            }
        }
        if let Some(top) = focus_obj.get("top") {
            if !top.is_boolean() {
                return Err(invalid_workspace_err());
            }
        }
        if let Some(active) = focus_obj.get("active") {
            if !active.is_null() {
                let Some(active_obj) = active.as_object() else {
                    return Err(invalid_workspace_err());
                };
                if !active_obj.get("timer").is_some_and(Value::is_object) {
                    return Err(invalid_workspace_err());
                }
            }
        }
    }
    if let Some(settings) = obj.get("settings") {
        if !is_valid_settings(settings) {
            return Err(invalid_workspace_err());
        }
    }
    Ok(())
}

/// Validates backup JSON envelope, schema version, SHA-256 checksum, and workspace payload.
pub fn validate_backup_bytes(bytes: &[u8]) -> Result<BackupEnvelope, String> {
    let envelope: BackupEnvelope = serde_json::from_slice(bytes).map_err(|_| {
        "Backup file is damaged or not valid JSON. Your current data has not been changed."
            .to_string()
    })?;
    if envelope.format != BACKUP_FORMAT {
        return Err(
            "Unsupported backup file format. Your current data has not been changed.".into(),
        );
    }
    if envelope.schema_version != BACKUP_SCHEMA_VERSION {
        return Err(
            "Unsupported backup schema version. Your current data has not been changed.".into(),
        );
    }
    if envelope.checksum != sha256_hex(envelope.data.as_bytes()) {
        return Err(
            "Backup integrity check failed (checksum mismatch). Your current data has not been changed."
                .into(),
        );
    }
    validate_workspace_structure(&envelope.data)?;
    Ok(envelope)
}

fn read_backup_file_bounded(path: &Path) -> Result<(u64, Vec<u8>), String> {
    let file = fs::File::open(path).map_err(|e| format!("Could not read backup file: {e}"))?;
    let meta = file
        .metadata()
        .map_err(|e| format!("Could not read backup file: {e}"))?;
    if !meta.is_file() {
        return Err("Select a valid local backup file.".into());
    }
    let size = meta.len();
    if size > MAX_BACKUP_BYTES {
        return Err(
            "Backup file exceeds the 64 MiB size limit. Your current data has not been changed."
                .into(),
        );
    }
    let mut bytes = Vec::with_capacity(size.min(MAX_BACKUP_BYTES) as usize);
    file.take(MAX_BACKUP_BYTES + 1)
        .read_to_end(&mut bytes)
        .map_err(|e| format!("Could not read backup file: {e}"))?;
    if bytes.len() as u64 > MAX_BACKUP_BYTES {
        return Err(
            "Backup file exceeds the 64 MiB size limit. Your current data has not been changed."
                .into(),
        );
    }
    Ok((size, bytes))
}

fn write_atomic(target: &Path, bytes: &[u8]) -> Result<(), String> {
    let tmp = target.with_extension("json.tmp");
    let write_res = (|| -> std::io::Result<()> {
        let mut file = fs::File::create(&tmp)?;
        file.write_all(bytes)?;
        file.sync_all()?;
        Ok(())
    })();
    if let Err(e) = write_res {
        let _ = fs::remove_file(&tmp);
        return Err(format!("Could not write backup file: {e}"));
    }
    if let Err(e) = fs::rename(&tmp, target) {
        let _ = fs::remove_file(&tmp);
        return Err(format!("Could not finalize backup file: {e}"));
    }
    Ok(())
}

fn write_backup_envelope(
    dir: &Path,
    kind: &str,
    data: String,
) -> Result<(PathBuf, String), String> {
    fs::create_dir_all(dir)
        .map_err(|e| format!("Backup folder is unavailable or not writable: {e}"))?;
    let (created_at, epoch_ms) = utc_timestamp(SystemTime::now());
    let seq = BACKUP_SEQ.fetch_add(1, Ordering::Relaxed);
    let prefix = match kind {
        "scheduled" => "auto",
        "safety" => "safety",
        _ => "manual",
    };
    let target = dir.join(format!("nextup-{prefix}-{epoch_ms:013}-{seq:04}.json"));
    let envelope = BackupEnvelope {
        format: BACKUP_FORMAT.into(),
        schema_version: BACKUP_SCHEMA_VERSION,
        created_at: created_at.clone(),
        kind: kind.into(),
        checksum: sha256_hex(data.as_bytes()),
        data,
    };
    let bytes = serde_json::to_vec_pretty(&envelope)
        .map_err(|e| format!("Could not serialize backup: {e}"))?;
    write_atomic(&target, &bytes)?;
    Ok((target, created_at))
}

/// Removes old scheduled (`nextup-auto-*.json`) backups beyond `retention.max(1)`.
pub fn prune_scheduled_backups(dir: &Path, retention: usize) -> Result<usize, String> {
    if !dir.exists() {
        return Ok(0);
    }
    let mut files: Vec<(String, PathBuf)> = Vec::new();
    let entries = fs::read_dir(dir)
        .map_err(|e| format!("Could not read backup folder for retention cleanup: {e}"))?;
    for entry in entries.flatten() {
        let path = entry.path();
        if !path.is_file() {
            continue;
        }
        let Some(name) = path.file_name().and_then(|n| n.to_str()) else {
            continue;
        };
        if name.starts_with("nextup-auto-") && name.ends_with(".json") {
            files.push((name.to_string(), path));
        }
    }
    files.sort_by(|a, b| b.0.cmp(&a.0));
    let keep = retention.max(1);
    let mut pruned = 0usize;
    for (_, path) in files.into_iter().skip(keep) {
        fs::remove_file(&path).map_err(|e| format!("Could not prune old backup: {e}"))?;
        pruned += 1;
    }
    Ok(pruned)
}

fn infer_kind_from_name(name: &str) -> String {
    if name.starts_with("nextup-auto-") {
        "scheduled".into()
    } else if name.starts_with("nextup-safety-") {
        "safety".into()
    } else {
        "manual".into()
    }
}

pub fn create_backup_with_store(
    store: &Store,
    data_dir: &Path,
    folder: &str,
    scheduled: bool,
    retention: usize,
) -> Result<BackupResult, String> {
    let dir = resolve_backup_dir(data_dir, folder)?;
    let (_, snapshot) = store.read()?;
    let data = snapshot.unwrap_or_else(|| r#"{"tasks":[],"categories":[]}"#.to_string());
    let kind = if scheduled { "scheduled" } else { "manual" };
    let (target, created_at) = write_backup_envelope(&dir, kind, data)?;
    let pruned = if scheduled {
        prune_scheduled_backups(&dir, retention)?
    } else {
        0
    };
    Ok(BackupResult {
        path: target.to_string_lossy().into_owned(),
        created_at,
        pruned,
    })
}

pub fn list_backups_in_dir(data_dir: &Path, folder: &str) -> Result<Vec<BackupEntry>, String> {
    let dir = resolve_backup_dir(data_dir, folder)?;
    if !dir.exists() {
        return Ok(Vec::new());
    }
    let entries = fs::read_dir(&dir)
        .map_err(|e| format!("Backup folder is unavailable or unreadable: {e}"))?;
    let mut items: Vec<(SystemTime, BackupEntry)> = Vec::new();
    for entry in entries.flatten() {
        let path = entry.path();
        if !path.is_file() {
            continue;
        }
        let is_json = path
            .extension()
            .and_then(|e| e.to_str())
            .is_some_and(|e| e.eq_ignore_ascii_case("json"));
        if !is_json {
            continue;
        }
        let Some(name) = path
            .file_name()
            .and_then(|n| n.to_str())
            .map(ToString::to_string)
        else {
            continue;
        };
        let meta = match fs::metadata(&path) {
            Ok(m) => m,
            Err(_) => continue,
        };
        let size_bytes = meta.len();
        let modified = meta.modified().unwrap_or(UNIX_EPOCH);
        let (valid, kind, created_at) = if size_bytes > MAX_BACKUP_BYTES {
            (false, infer_kind_from_name(&name), String::new())
        } else {
            match read_backup_file_bounded(&path) {
                Ok((_, bytes)) => match validate_backup_bytes(&bytes) {
                    Ok(env) => (true, env.kind, env.created_at),
                    Err(_) => (false, infer_kind_from_name(&name), String::new()),
                },
                Err(_) => (false, infer_kind_from_name(&name), String::new()),
            }
        };
        items.push((
            modified,
            BackupEntry {
                path: path.to_string_lossy().into_owned(),
                name,
                kind,
                created_at,
                size_bytes,
                valid,
            },
        ));
    }
    items.sort_by(|a, b| {
        b.1.created_at
            .cmp(&a.1.created_at)
            .then_with(|| b.0.cmp(&a.0))
            .then_with(|| b.1.name.cmp(&a.1.name))
    });
    Ok(items
        .into_iter()
        .take(MAX_LISTED_BACKUPS)
        .map(|(_, entry)| entry)
        .collect())
}

fn restore_backup_with_hook<F: FnOnce()>(
    store: &Store,
    data_dir: &Path,
    path: &str,
    before_replace: F,
) -> Result<RestoreResult, String> {
    if !is_safe_local_path(path) {
        return Err("Select a valid local backup file.".into());
    }
    let (_, bytes) = read_backup_file_bounded(Path::new(path))?;
    let envelope = validate_backup_bytes(&bytes)?;
    let (expected_revision, current_snapshot) = store.read()?;
    let safety_backup_path = match current_snapshot {
        Some(current_data) => {
            let safety_dir = data_dir.join("safety-backups");
            let (safety_path, _) =
                write_backup_envelope(&safety_dir, "safety", current_data.clone()).map_err(|e| {
                    format!("Could not create safety backup before restore. Your current data has not been changed. ({e})")
                })?;
            let safety_bytes = fs::read(&safety_path).map_err(|e| {
                format!("Could not verify safety backup before restore. Your current data has not been changed. ({e})")
            })?;
            let verified = validate_backup_bytes(&safety_bytes).map_err(|e| {
                format!("Could not verify safety backup before restore. Your current data has not been changed. ({e})")
            })?;
            if verified.data != current_data {
                return Err(
                    "Could not verify safety backup before restore. Your current data has not been changed."
                        .into(),
                );
            }
            Some(safety_path.to_string_lossy().into_owned())
        }
        None => None,
    };
    before_replace();
    let revision = store.replace_from_restore(expected_revision, &envelope.data)?;
    Ok(RestoreResult {
        revision,
        safety_backup_path,
        data: envelope.data,
    })
}

pub fn restore_backup_with_store(
    store: &Store,
    data_dir: &Path,
    path: &str,
) -> Result<RestoreResult, String> {
    restore_backup_with_hook(store, data_dir, path, || {})
}

#[tauri::command]
pub fn default_backup_dir(data_dir: State<DataDir>) -> Result<String, String> {
    Ok(data_dir.0.join("backups").to_string_lossy().into_owned())
}

#[tauri::command]
pub async fn pick_backup_folder(window: WebviewWindow) -> Result<Option<String>, String> {
    let selection = rfd::AsyncFileDialog::new()
        .set_parent(&window)
        .pick_folder()
        .await;
    selection
        .map(|folder| {
            let raw = folder.path().to_str().ok_or("Invalid folder path.")?;
            let valid = validate_local_folder(raw)?;
            Ok(valid.to_string_lossy().into_owned())
        })
        .transpose()
}

#[tauri::command]
pub async fn pick_backup_file(window: WebviewWindow) -> Result<Option<String>, String> {
    let selection = rfd::AsyncFileDialog::new()
        .set_parent(&window)
        .add_filter("NextUp Backup", &["json"])
        .pick_file()
        .await;
    selection
        .map(|file| {
            file.path()
                .to_str()
                .map(ToString::to_string)
                .ok_or_else(|| "Invalid file path.".to_string())
        })
        .transpose()
}

#[tauri::command]
pub fn create_backup(
    store: State<Store>,
    data_dir: State<DataDir>,
    folder: String,
    scheduled: bool,
    retention: usize,
) -> Result<BackupResult, String> {
    create_backup_with_store(&store, &data_dir.0, &folder, scheduled, retention)
}

#[tauri::command]
pub fn list_backups(data_dir: State<DataDir>, folder: String) -> Result<Vec<BackupEntry>, String> {
    list_backups_in_dir(&data_dir.0, &folder)
}

#[tauri::command]
pub fn restore_backup(
    store: State<Store>,
    data_dir: State<DataDir>,
    path: String,
) -> Result<RestoreResult, String> {
    restore_backup_with_store(&store, &data_dir.0, &path)
}

#[tauri::command]
pub fn check_missing_resources(items: Vec<ResourceCheckItem>) -> Vec<String> {
    items
        .into_iter()
        .filter(|item| match item.kind.as_str() {
            "URL" => false,
            "Folder" => !is_safe_local_path(&item.target) || !Path::new(&item.target).is_dir(),
            "File" | "Application" => {
                !is_safe_local_path(&item.target) || !Path::new(&item.target).is_file()
            }
            _ => false,
        })
        .map(|item| item.id)
        .collect()
}

/// Builds the Windows Run registry command string for the requested startup mode.
pub fn startup_registry_value(exe: &Path, mode: &str) -> Result<Option<String>, String> {
    match mode {
        "manual" => Ok(None),
        "dashboard" => {
            let exe_str = exe.to_str().ok_or("Executable path is not valid UTF-8.")?;
            Ok(Some(format!("\"{exe_str}\"")))
        }
        "tray" => {
            let exe_str = exe.to_str().ok_or("Executable path is not valid UTF-8.")?;
            Ok(Some(format!("\"{exe_str}\" --tray")))
        }
        _ => Err("Unsupported startup mode.".into()),
    }
}

/// Parses a Windows Run registry value back into `"manual"`, `"dashboard"`, or `"tray"`.
pub fn parse_startup_mode(value: Option<&str>) -> String {
    match value.map(str::trim).filter(|v| !v.is_empty()) {
        None => "manual".into(),
        Some(v) if v.split_whitespace().last() == Some("--tray") => "tray".into(),
        Some(_) => "dashboard".into(),
    }
}

#[tauri::command]
pub fn set_startup_mode(mode: String) -> Result<String, String> {
    #[cfg(feature = "smoke")]
    {
        startup_registry_value(Path::new("nextup.exe"), &mode)?;
        let code = match mode.as_str() {
            "dashboard" => 1,
            "tray" => 2,
            _ => 0,
        };
        SMOKE_STARTUP_MODE.store(code, Ordering::Relaxed);
        Ok(mode)
    }
    #[cfg(not(feature = "smoke"))]
    {
        let exe = std::env::current_exe()
            .map_err(|e| format!("Could not resolve application path: {e}"))?;
        let reg_value = startup_registry_value(&exe, &mode)?;
        let hkcu = winreg::RegKey::predef(winreg::enums::HKEY_CURRENT_USER);
        let (key, _) = hkcu
            .create_subkey(RUN_SUBKEY)
            .map_err(|e| format!("Could not open Windows startup registry: {e}"))?;
        match reg_value {
            Some(val) => key
                .set_value(RUN_VALUE_NAME, &val)
                .map_err(|e| format!("Could not update Windows startup setting: {e}"))?,
            None => match key.delete_value(RUN_VALUE_NAME) {
                Ok(()) => {}
                Err(e) if e.kind() == std::io::ErrorKind::NotFound => {}
                Err(e) => return Err(format!("Could not remove Windows startup setting: {e}")),
            },
        }
        Ok(mode)
    }
}

#[tauri::command]
pub fn get_startup_mode() -> Result<String, String> {
    #[cfg(feature = "smoke")]
    {
        let reg = match SMOKE_STARTUP_MODE.load(Ordering::Relaxed) {
            1 => Some("\"nextup.exe\""),
            2 => Some("\"nextup.exe\" --tray"),
            _ => None,
        };
        Ok(parse_startup_mode(reg))
    }
    #[cfg(not(feature = "smoke"))]
    {
        let hkcu = winreg::RegKey::predef(winreg::enums::HKEY_CURRENT_USER);
        let Ok(key) = hkcu.open_subkey(RUN_SUBKEY) else {
            return Ok("manual".into());
        };
        match key.get_value::<String, _>(RUN_VALUE_NAME) {
            Ok(val) => Ok(parse_startup_mode(Some(&val))),
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok("manual".into()),
            Err(e) => Err(format!("Could not read Windows startup setting: {e}")),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample_workspace(title: &str) -> String {
        format!(
            r#"{{"tasks":[{{"id":"t1","title":"{title}"}}],"categories":[{{"id":"c1","name":"Study"}}],"projects":[],"goals":[],"ideas":[],"sessions":[],"lab":{{"rules":[],"sessions":[]}},"focus":{{"preset":"focus"}}}}"#
        )
    }

    #[test]
    fn sha256_matches_nist_vectors() {
        assert_eq!(
            sha256_hex(b""),
            "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
        );
        assert_eq!(
            sha256_hex(b"abc"),
            "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
        );
        assert_eq!(
            sha256_hex(b"abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq"),
            "248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1"
        );
    }

    #[test]
    fn backup_roundtrip_and_sha256_verification() {
        let dir = tempfile::tempdir().unwrap();
        let store = Store::open(&dir.path().join("workspace.sqlite")).unwrap();
        let initial = sample_workspace("Original Task");
        store.save(0, &initial).unwrap();

        let created = create_backup_with_store(&store, dir.path(), "", false, 7).unwrap();
        let bytes = fs::read(&created.path).unwrap();
        let envelope = validate_backup_bytes(&bytes).unwrap();
        assert_eq!(envelope.format, "nextup-backup");
        assert_eq!(envelope.schema_version, 1);
        assert_eq!(envelope.kind, "manual");
        assert_eq!(envelope.data, initial);
        assert_eq!(envelope.checksum, sha256_hex(initial.as_bytes()));
    }

    #[test]
    fn invalid_backups_are_rejected_without_touching_store() {
        let dir = tempfile::tempdir().unwrap();
        let store = Store::open(&dir.path().join("workspace.sqlite")).unwrap();
        let current = sample_workspace("Keep Intact");
        let rev = store.save(0, &current).unwrap();

        let valid_backup = create_backup_with_store(&store, dir.path(), "", false, 7).unwrap();
        let valid_bytes = fs::read(&valid_backup.path).unwrap();
        let mut envelope: BackupEnvelope = serde_json::from_slice(&valid_bytes).unwrap();

        // 1. Corrupt JSON
        let corrupt_path = dir.path().join("corrupt.json");
        fs::write(&corrupt_path, b"{not valid json").unwrap();
        let err = restore_backup_with_store(&store, dir.path(), corrupt_path.to_str().unwrap())
            .unwrap_err();
        assert!(err.contains("damaged or not valid JSON"));

        // 2. Tampered payload (checksum mismatch)
        let mut tampered = envelope.clone();
        tampered.data = sample_workspace("Tampered");
        let tampered_path = dir.path().join("tampered.json");
        fs::write(&tampered_path, serde_json::to_vec(&tampered).unwrap()).unwrap();
        let err = restore_backup_with_store(&store, dir.path(), tampered_path.to_str().unwrap())
            .unwrap_err();
        assert!(err.contains("checksum mismatch"));

        // 3. Unsupported schemaVersion
        let mut wrong_ver = envelope.clone();
        wrong_ver.schema_version = 99;
        let wrong_ver_path = dir.path().join("wrong_ver.json");
        fs::write(&wrong_ver_path, serde_json::to_vec(&wrong_ver).unwrap()).unwrap();
        assert!(
            restore_backup_with_store(&store, dir.path(), wrong_ver_path.to_str().unwrap())
                .is_err()
        );

        // 4. Invalid workspace structure (valid checksum, bad structure)
        let bad_workspace = r#"{"tasks":"not-an-array","categories":[]}"#.to_string();
        envelope.checksum = sha256_hex(bad_workspace.as_bytes());
        envelope.data = bad_workspace;
        let bad_ws_path = dir.path().join("bad_ws.json");
        fs::write(&bad_ws_path, serde_json::to_vec(&envelope).unwrap()).unwrap();
        assert!(
            restore_backup_with_store(&store, dir.path(), bad_ws_path.to_str().unwrap()).is_err()
        );

        // 5. Invalid lab structure
        let bad_lab =
            r#"{"tasks":[],"categories":[],"lab":{"rules":"bad","sessions":[]}}"#.to_string();
        envelope.checksum = sha256_hex(bad_lab.as_bytes());
        envelope.data = bad_lab;
        let bad_lab_path = dir.path().join("bad_lab.json");
        fs::write(&bad_lab_path, serde_json::to_vec(&envelope).unwrap()).unwrap();
        assert!(
            restore_backup_with_store(&store, dir.path(), bad_lab_path.to_str().unwrap()).is_err()
        );

        // Store and safety-backups remain untouched
        assert_eq!(store.read().unwrap(), (rev, Some(current)));
        assert!(!dir.path().join("safety-backups").exists());
    }

    #[test]
    fn restore_creates_safety_backup_and_updates_store_atomically() {
        let dir = tempfile::tempdir().unwrap();
        let store = Store::open(&dir.path().join("workspace.sqlite")).unwrap();
        let first = sample_workspace("First");
        store.save(0, &first).unwrap();
        let backup = create_backup_with_store(&store, dir.path(), "", false, 7).unwrap();

        let second = sample_workspace("Second Before Restore");
        store.save(1, &second).unwrap();

        let restored = restore_backup_with_store(&store, dir.path(), &backup.path).unwrap();
        assert_eq!(restored.revision, 3);
        assert_eq!(restored.data, first);
        let safety_path = restored.safety_backup_path.unwrap();
        assert!(Path::new(&safety_path).is_file());
        assert!(Path::new(&safety_path)
            .file_name()
            .unwrap()
            .to_str()
            .unwrap()
            .starts_with("nextup-safety-"));
        let safety_env = validate_backup_bytes(&fs::read(&safety_path).unwrap()).unwrap();
        assert_eq!(safety_env.kind, "safety");
        assert_eq!(safety_env.data, second);
        assert_eq!(store.read().unwrap(), (3, Some(first)));
    }

    #[test]
    fn retention_keeps_newest_scheduled_and_preserves_manual_and_safety() {
        let dir = tempfile::tempdir().unwrap();
        let store = Store::open(&dir.path().join("workspace.sqlite")).unwrap();
        store.save(0, &sample_workspace("Data")).unwrap();

        let manual = create_backup_with_store(&store, dir.path(), "", false, 2).unwrap();
        let safety_dir = dir.path().join("backups");
        write_backup_envelope(&safety_dir, "safety", sample_workspace("Safety")).unwrap();

        let mut scheduled_paths = Vec::new();
        for i in 0..5 {
            let res = create_backup_with_store(&store, dir.path(), "", true, 10).unwrap();
            scheduled_paths.push((i, res.path));
        }
        let pruned = prune_scheduled_backups(&safety_dir, 2).unwrap();
        assert_eq!(pruned, 3);
        assert!(Path::new(&manual.path).is_file());
        let listed = list_backups_in_dir(dir.path(), "").unwrap();
        let auto_count = listed.iter().filter(|b| b.kind == "scheduled").count();
        let manual_count = listed.iter().filter(|b| b.kind == "manual").count();
        let safety_count = listed.iter().filter(|b| b.kind == "safety").count();
        assert_eq!(auto_count, 2);
        assert_eq!(manual_count, 1);
        assert_eq!(safety_count, 1);
        assert!(!Path::new(&scheduled_paths[0].1).exists());
        assert!(Path::new(&scheduled_paths[3].1).exists());
        assert!(Path::new(&scheduled_paths[4].1).exists());
    }

    #[test]
    fn check_missing_resources_handles_unicode_spaces_and_urls() {
        let dir = tempfile::tempdir().unwrap();
        let existing_file = dir.path().join("Catatan 明 週1.txt");
        fs::write(&existing_file, "ok").unwrap();
        let existing_folder = dir.path().join("Folder Tugas");
        fs::create_dir_all(&existing_folder).unwrap();
        let existing_app = dir.path().join("App Tool.exe");
        fs::write(&existing_app, "bin").unwrap();

        let missing_file = dir.path().join("Hilang 明.pdf");
        let missing_folder = dir.path().join("Folder Hilang");
        let missing_app = dir.path().join("Missing App.exe");

        let missing = check_missing_resources(vec![
            ResourceCheckItem {
                id: "1".into(),
                kind: "File".into(),
                target: existing_file.to_string_lossy().into_owned(),
            },
            ResourceCheckItem {
                id: "2".into(),
                kind: "File".into(),
                target: missing_file.to_string_lossy().into_owned(),
            },
            ResourceCheckItem {
                id: "3".into(),
                kind: "Folder".into(),
                target: existing_folder.to_string_lossy().into_owned(),
            },
            ResourceCheckItem {
                id: "4".into(),
                kind: "Folder".into(),
                target: missing_folder.to_string_lossy().into_owned(),
            },
            ResourceCheckItem {
                id: "5".into(),
                kind: "Application".into(),
                target: existing_app.to_string_lossy().into_owned(),
            },
            ResourceCheckItem {
                id: "6".into(),
                kind: "Application".into(),
                target: missing_app.to_string_lossy().into_owned(),
            },
            ResourceCheckItem {
                id: "7".into(),
                kind: "URL".into(),
                target: "https://example.invalid/never-flagged".into(),
            },
        ]);
        assert_eq!(missing, vec!["2", "4", "6"]);
    }

    #[test]
    fn startup_registry_value_and_parser_roundtrip() {
        let exe = Path::new(r"C:\Program Files\NextUp\nextup.exe");
        assert_eq!(startup_registry_value(exe, "manual").unwrap(), None);
        let dash = startup_registry_value(exe, "dashboard").unwrap().unwrap();
        assert_eq!(dash, r#""C:\Program Files\NextUp\nextup.exe""#);
        let tray = startup_registry_value(exe, "tray").unwrap().unwrap();
        assert_eq!(tray, r#""C:\Program Files\NextUp\nextup.exe" --tray"#);
        assert!(startup_registry_value(exe, "unknown").is_err());

        assert_eq!(parse_startup_mode(None), "manual");
        assert_eq!(parse_startup_mode(Some("")), "manual");
        assert_eq!(parse_startup_mode(Some(&dash)), "dashboard");
        assert_eq!(parse_startup_mode(Some(&tray)), "tray");
        assert_eq!(
            parse_startup_mode(Some(r#""C:\Program Files\NextUp\nextup.exe" --foo--tray"#)),
            "dashboard"
        );
        assert_eq!(
            parse_startup_mode(Some(r#""C:\Program Files\NextUp\nextup--tray""#)),
            "dashboard"
        );
        assert_eq!(
            parse_startup_mode(Some(r#""C:\Program Files\NextUp\nextup.exe" --tray   "#)),
            "tray"
        );
    }

    fn write_signed_backup(dir: &Path, name: &str, data: &str) -> PathBuf {
        let env = BackupEnvelope {
            format: BACKUP_FORMAT.into(),
            schema_version: BACKUP_SCHEMA_VERSION,
            created_at: "2026-12-31T00:00:00Z".into(),
            kind: "manual".into(),
            checksum: sha256_hex(data.as_bytes()),
            data: data.to_string(),
        };
        let path = dir.join(name);
        fs::write(&path, serde_json::to_vec(&env).unwrap()).unwrap();
        path
    }

    #[test]
    fn valid_sha256_with_invalid_settings_reminders_or_focus_is_rejected() {
        let dir = tempfile::tempdir().unwrap();
        let store = Store::open(&dir.path().join("workspace.sqlite")).unwrap();
        let current = sample_workspace("Keep Safe");
        let rev = store.save(0, &current).unwrap();

        let invalid_cases = [
            // reminders
            r#"{"tasks":[],"categories":[],"reminders":"bad"}"#,
            r#"{"tasks":[],"categories":[],"reminders":["ok",123]}"#,
            // focus
            r#"{"tasks":[],"categories":[],"focus":null}"#,
            r#"{"tasks":[],"categories":[],"focus":{"mode":42}}"#,
            r#"{"tasks":[],"categories":[],"focus":{"idleMinutes":-1}}"#,
            r#"{"tasks":[],"categories":[],"focus":{"idleMinutes":"10"}}"#,
            r#"{"tasks":[],"categories":[],"focus":{"presets":"bad"}}"#,
            r#"{"tasks":[],"categories":[],"focus":{"presets":[{"id":" ","name":"Classic","focus":25,"short":5,"long":15,"interval":4,"auto":false,"sound":true}]}}"#,
            r#"{"tasks":[],"categories":[],"focus":{"presets":[{"id":"p1","name":"","focus":25,"short":5,"long":15,"interval":4,"auto":false,"sound":true}]}}"#,
            r#"{"tasks":[],"categories":[],"focus":{"presets":[{"id":"p1","name":"Zero","focus":0,"short":5,"long":15,"interval":4,"auto":false,"sound":true}]}}"#,
            r#"{"tasks":[],"categories":[],"focus":{"presets":[{"id":"p1","name":"Overflow","focus":1e308,"short":5,"long":15,"interval":4,"auto":false,"sound":true}]}}"#,
            r#"{"tasks":[],"categories":[],"focus":{"presets":[{"id":"p1","name":"BadInt","focus":25,"short":5,"long":15,"interval":0,"auto":false,"sound":true}]}}"#,
            r#"{"tasks":[],"categories":[],"focus":{"presets":[{"id":"p1","name":"FloatInt","focus":25,"short":5,"long":15,"interval":2.5,"auto":false,"sound":true}]}}"#,
            r#"{"tasks":[],"categories":[],"focus":{"presets":[{"id":"p1","name":"UnsafeInt","focus":25,"short":5,"long":15,"interval":9007199254740992,"auto":false,"sound":true}]}}"#,
            r#"{"tasks":[],"categories":[],"focus":{"presets":[{"id":"p1","name":"NoAuto","focus":25,"short":5,"long":15,"interval":4,"auto":"no","sound":true}]}}"#,
            r#"{"tasks":[],"categories":[],"focus":{"presets":[{"id":"p1","name":"MissingSound","focus":25,"short":5,"long":15,"interval":4,"auto":false}]}}"#,
            // settings
            r#"{"tasks":[],"categories":[],"settings":"bad"}"#,
            r#"{"tasks":[],"categories":[],"settings":{"startup":"always"}}"#,
            r#"{"tasks":[],"categories":[],"settings":{"close":null}}"#,
            r#"{"tasks":[],"categories":[],"settings":{"notifications":[]}}"#,
            r#"{"tasks":[],"categories":[],"settings":{"notifications":{"enabled":"yes"}}}"#,
            r#"{"tasks":[],"categories":[],"settings":{"notifications":{"sound":1}}}"#,
            r#"{"tasks":[],"categories":[],"settings":{"notifications":{"quietEnabled":"true"}}}"#,
            r#"{"tasks":[],"categories":[],"settings":{"notifications":{"quietStart":"24:00"}}}"#,
            r#"{"tasks":[],"categories":[],"settings":{"notifications":{"quietEnd":"9:00"}}}"#,
            r#"{"tasks":[],"categories":[],"settings":{"notifications":{"dailyPlanTime":"12:60"}}}"#,
            r#"{"tasks":[],"categories":[],"settings":{"notifications":{"teachingLeadMinutes":4}}}"#,
            r#"{"tasks":[],"categories":[],"settings":{"notifications":{"teachingLeadMinutes":181}}}"#,
            r#"{"tasks":[],"categories":[],"settings":{"notifications":{"teachingLeadMinutes":15.5}}}"#,
            r#"{"tasks":[],"categories":[],"settings":{"notifications":{"inactiveDays":0}}}"#,
            r#"{"tasks":[],"categories":[],"settings":{"notifications":{"inactiveDays":91}}}"#,
            r#"{"tasks":[],"categories":[],"settings":{"notifications":{"types":null}}}"#,
            r#"{"tasks":[],"categories":[],"settings":{"notifications":{"types":{"deadline":"yes"}}}}"#,
            r#"{"tasks":[],"categories":[],"settings":{"notifications":{"types":{"inactiveProject":0}}}}"#,
            r#"{"tasks":[],"categories":[],"settings":{"backup":null}}"#,
            r#"{"tasks":[],"categories":[],"settings":{"backup":{"folder":123}}}"#,
            r#"{"tasks":[],"categories":[],"settings":{"backup":{"schedule":"hourly"}}}"#,
            r#"{"tasks":[],"categories":[],"settings":{"backup":{"retention":0}}}"#,
            r#"{"tasks":[],"categories":[],"settings":{"backup":{"retention":101}}}"#,
            r#"{"tasks":[],"categories":[],"settings":{"backup":{"lastBackupAt":999}}}"#,
        ];

        for (i, payload) in invalid_cases.iter().enumerate() {
            let path = write_signed_backup(dir.path(), &format!("bad-{i}.json"), payload);
            assert!(
                restore_backup_with_store(&store, dir.path(), path.to_str().unwrap()).is_err(),
                "expected case {i} to fail: {payload}"
            );
        }

        // Valid full settings, reminders, focus, and null settings must pass validation.
        let valid_full = r#"{"tasks":[],"categories":[],"reminders":["r1"],"focus":{"mode":"Pomodoro","idleMinutes":0,"presets":[{"id":"classic","name":"Classic","focus":25,"short":5,"long":15,"interval":4,"auto":false,"sound":true}]},"settings":{"startup":"tray","close":"exit","notifications":{"enabled":true,"sound":false,"quietEnabled":true,"quietStart":"22:30","quietEnd":"06:45","teachingLeadMinutes":5,"dailyPlanTime":"00:00","inactiveDays":90,"types":{"deadline":true,"overdue":false,"teaching":true,"attendance":true,"followUp":false,"focus":true,"dailyPlan":true,"inactiveProject":false}},"backup":{"folder":"","schedule":"weekly","retention":100,"lastBackupAt":"2026-12-31T00:00:00Z"}}}"#;
        let valid_path = write_signed_backup(dir.path(), "valid-full.json", valid_full);
        assert!(validate_backup_bytes(&fs::read(&valid_path).unwrap()).is_ok());

        let null_settings = r#"{"tasks":[],"categories":[],"settings":null}"#;
        let null_path = write_signed_backup(dir.path(), "null-settings.json", null_settings);
        assert!(validate_backup_bytes(&fs::read(&null_path).unwrap()).is_ok());

        assert_eq!(store.read().unwrap(), (rev, Some(current)));
        assert!(!dir.path().join("safety-backups").exists());
    }

    #[test]
    fn check_missing_resources_blocks_unsafe_paths_and_keeps_composite_ids() {
        let dir = tempfile::tempdir().unwrap();
        let existing = dir.path().join("real.txt");
        fs::write(&existing, "ok").unwrap();
        let ads_target = format!("{}:secret", existing.to_string_lossy());

        assert!(!is_safe_local_path(""));
        assert!(!is_safe_local_path("   "));
        assert!(!is_safe_local_path("relative\\file.txt"));
        assert!(!is_safe_local_path(r"\\server\share\file.txt"));
        assert!(!is_safe_local_path(r"//server/share/file.txt"));
        assert!(!is_safe_local_path(r"\Windows\win.ini"));
        assert!(!is_safe_local_path(r"/etc/passwd"));
        assert!(!is_safe_local_path(r"C:\a.txt:stream"));
        assert!(!is_safe_local_path("C:\\a.txt\0bad"));
        assert!(is_safe_local_path(existing.to_str().unwrap()));

        let missing = check_missing_resources(vec![
            ResourceCheckItem {
                id: "Task:t1:r1".into(),
                kind: "File".into(),
                target: existing.to_string_lossy().into_owned(),
            },
            ResourceCheckItem {
                id: "Task:t2:r1".into(),
                kind: "File".into(),
                target: r"\\server\share\file.txt".into(),
            },
            ResourceCheckItem {
                id: "Project:p1:r1".into(),
                kind: "Folder".into(),
                target: r"\\server\share\folder".into(),
            },
            ResourceCheckItem {
                id: "Idea:i1:r1".into(),
                kind: "Application".into(),
                target: r"relative\app.exe".into(),
            },
            ResourceCheckItem {
                id: "Task:t3:r1".into(),
                kind: "File".into(),
                target: ads_target,
            },
            ResourceCheckItem {
                id: "Task:t4:r1".into(),
                kind: "URL".into(),
                target: r"\\server\share\ignored".into(),
            },
        ]);
        assert_eq!(
            missing,
            vec!["Task:t2:r1", "Project:p1:r1", "Idea:i1:r1", "Task:t3:r1"]
        );
    }

    #[test]
    fn restore_rejects_unsafe_paths_oversized_files_and_revision_mismatch() {
        let dir = tempfile::tempdir().unwrap();
        let store = Store::open(&dir.path().join("workspace.sqlite")).unwrap();
        let current = sample_workspace("Current");
        store.save(0, &current).unwrap();

        for unsafe_path in [
            "",
            r"\\server\share\backup.json",
            r"relative\backup.json",
            r"C:\backup.json:stream",
            "C:\\backup.json\n",
        ] {
            assert!(
                restore_backup_with_store(&store, dir.path(), unsafe_path).is_err(),
                "expected unsafe path to fail: {unsafe_path}"
            );
        }

        let oversized = dir.path().join("oversized.json");
        let file = fs::File::create(&oversized).unwrap();
        file.set_len(MAX_BACKUP_BYTES + 1).unwrap();
        drop(file);
        let err =
            restore_backup_with_store(&store, dir.path(), oversized.to_str().unwrap()).unwrap_err();
        assert!(err.contains("64 MiB"));

        let listed = list_backups_in_dir(dir.path(), dir.path().to_str().unwrap()).unwrap();
        let oversized_entry = listed.iter().find(|e| e.name == "oversized.json").unwrap();
        assert!(!oversized_entry.valid);
        assert_eq!(oversized_entry.size_bytes, MAX_BACKUP_BYTES + 1);

        // Simulate concurrent save between safety backup and SQLite replace.
        let candidate = sample_workspace("Candidate");
        let candidate_path = write_signed_backup(dir.path(), "candidate.json", &candidate);
        let concurrent = sample_workspace("Concurrent Edit");
        let mismatch_err =
            restore_backup_with_hook(&store, dir.path(), candidate_path.to_str().unwrap(), || {
                store.save(1, &concurrent).unwrap();
            })
            .unwrap_err();
        assert_eq!(
            mismatch_err,
            "Workspace changed during restore. Please try again."
        );
        assert_eq!(store.read().unwrap(), (2, Some(concurrent)));
    }

    #[test]
    fn empty_db_restore_retention_zero_mixed_listing_and_unicode_folder() {
        let dir = tempfile::tempdir().unwrap();
        let unicode_folder = dir.path().join("Backup 明 週1");
        let store = Store::open(&dir.path().join("workspace.sqlite")).unwrap();
        assert_eq!(store.read().unwrap(), (0, None));

        // Restore onto empty DB skips safety backup and sets revision to 1.
        let seed = sample_workspace("Seed");
        let seed_path = write_signed_backup(dir.path(), "seed.json", &seed);
        let restored =
            restore_backup_with_store(&store, dir.path(), seed_path.to_str().unwrap()).unwrap();
        assert_eq!(restored.revision, 1);
        assert_eq!(restored.safety_backup_path, None);
        assert_eq!(store.read().unwrap(), (1, Some(seed)));

        // Retention == 0 clamps to keeping 1 newest scheduled backup.
        let folder_str = unicode_folder.to_str().unwrap();
        create_backup_with_store(&store, dir.path(), folder_str, true, 0).unwrap();
        create_backup_with_store(&store, dir.path(), folder_str, true, 0).unwrap();
        let res = create_backup_with_store(&store, dir.path(), folder_str, true, 0).unwrap();
        assert_eq!(res.pruned, 1);

        // Mixed valid + corrupt files in Unicode folder.
        fs::write(unicode_folder.join("corrupt.json"), b"{bad").unwrap();
        let listed = list_backups_in_dir(dir.path(), folder_str).unwrap();
        assert_eq!(listed.len(), 2);
        assert_eq!(listed.iter().filter(|e| e.valid).count(), 1);
        assert_eq!(listed.iter().filter(|e| !e.valid).count(), 1);
    }
}
