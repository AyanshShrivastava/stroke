use futures_util::StreamExt;
use serde::{Deserialize, Serialize};
use std::io::Write;
use std::path::PathBuf;
use std::time::Duration;
use tauri::{AppHandle, Emitter};

const REPO_LATEST_URL: &str =
    "https://api.github.com/repos/AyanshShrivastava/stroke/releases/latest";

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateInfo {
    pub current_version: String,
    pub latest_version: String,
    pub update_available: bool,
    pub release_url: String,
    pub asset_name: Option<String>,
    pub asset_url: Option<String>,
    pub asset_size_bytes: Option<u64>,
    pub notes: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateProgressEvent {
    pub downloaded_bytes: u64,
    pub total_bytes: u64,
    pub percent: u8,
    pub done: bool,
    pub path: Option<String>,
}

#[derive(Deserialize)]
struct GhRelease {
    tag_name: String,
    html_url: String,
    body: Option<String>,
    assets: Vec<GhAsset>,
}

#[derive(Deserialize)]
struct GhAsset {
    name: String,
    browser_download_url: String,
    size: u64,
}

pub fn parse_semver(raw: &str) -> Option<(u64, u64, u64)> {
    let clean = raw.trim().trim_start_matches('v').trim_start_matches('V');
    let core = clean.split(['-', '+']).next()?;
    let mut parts = core.split('.');
    let major = parts.next()?.parse().ok()?;
    let minor = parts.next().unwrap_or("0").parse().ok()?;
    let patch = parts.next().unwrap_or("0").parse().ok()?;
    Some((major, minor, patch))
}

pub fn is_newer(latest: &str, current: &str) -> bool {
    match (parse_semver(latest), parse_semver(current)) {
        (Some(l), Some(c)) => l > c,
        _ => latest.trim() != current.trim(),
    }
}

fn match_asset_for_platform(assets: &[GhAsset]) -> Option<&GhAsset> {
    let os = std::env::consts::OS;
    let arch = std::env::consts::ARCH;

    let preferred_patterns: Vec<&str> = match (os, arch) {
        ("macos", "aarch64") => vec!["aarch64.dmg", "arm64.dmg"],
        ("macos", "x86_64") => vec!["x64.dmg", "x86_64.dmg"],
        ("windows", _) => vec!["-setup.exe", ".msi"],
        ("linux", _) => vec![".AppImage", ".deb", ".rpm"],
        _ => vec![],
    };

    for pat in preferred_patterns {
        if let Some(a) = assets.iter().find(|x| x.name.ends_with(pat)) {
            return Some(a);
        }
    }
    None
}

pub async fn check_for_updates() -> Result<UpdateInfo, String> {
    let current = env!("CARGO_PKG_VERSION").to_string();
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(12))
        .user_agent(format!("Stroke-Desktop/{current}"))
        .build()
        .map_err(|e| format!("Failed creating HTTP client: {e}"))?;

    let rel: GhRelease = client
        .get(REPO_LATEST_URL)
        .send()
        .await
        .map_err(|e| format!("Failed checking GitHub releases: {e}"))?
        .error_for_status()
        .map_err(|e| format!("GitHub release check returned error: {e}"))?
        .json()
        .await
        .map_err(|e| format!("Failed parsing release JSON: {e}"))?;

    let latest = rel.tag_name.trim_start_matches('v').to_string();
    let available = is_newer(&latest, &current);
    let matched = match_asset_for_platform(&rel.assets);

    Ok(UpdateInfo {
        current_version: current,
        latest_version: latest,
        update_available: available,
        release_url: rel.html_url,
        asset_name: matched.map(|a| a.name.clone()),
        asset_url: matched.map(|a| a.browser_download_url.clone()),
        asset_size_bytes: matched.map(|a| a.size),
        notes: rel.body.unwrap_or_default().chars().take(1200).collect(),
    })
}

pub async fn download_and_launch_update(app: &AppHandle, info: &UpdateInfo) -> Result<String, String> {
    let url = info
        .asset_url
        .as_deref()
        .ok_or_else(|| "No matching installer found for this OS/architecture.".to_string())?;
    let name = info
        .asset_name
        .as_deref()
        .ok_or_else(|| "Missing installer filename.".to_string())?;

    // Strict host check — only download from GitHub release hosts
    if !url.starts_with("https://github.com/AyanshShrivastava/stroke/") {
        return Err("Refusing update download from unexpected origin.".into());
    }

    let safe_name: String = name
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '-' | '_'))
        .collect();
    if safe_name.is_empty() || safe_name.contains("..") {
        return Err("Invalid update filename.".into());
    }

    let dir: PathBuf = dirs::download_dir()
        .unwrap_or_else(std::env::temp_dir);
    let target = dir.join(&safe_name);

    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(300))
        .user_agent(format!("Stroke-Desktop/{}", env!("CARGO_PKG_VERSION")))
        .build()
        .map_err(|e| format!("Failed creating downloader: {e}"))?;

    let resp = client
        .get(url)
        .send()
        .await
        .map_err(|e| format!("Update download failed: {e}"))?
        .error_for_status()
        .map_err(|e| format!("Update server error: {e}"))?;

    let total = resp.content_length().or(info.asset_size_bytes).unwrap_or(0);
    let mut file = std::fs::File::create(&target)
        .map_err(|e| format!("Failed creating {}: {e}", target.display()))?;

    let mut downloaded = 0u64;
    let mut stream = resp.bytes_stream();
    while let Some(chunk) = stream.next().await {
        let bytes = chunk.map_err(|e| format!("Download interrupted: {e}"))?;
        file.write_all(&bytes)
            .map_err(|e| format!("Failed writing update file: {e}"))?;
        downloaded += bytes.len() as u64;
        let pct = if total > 0 {
            ((downloaded as f64 / total as f64) * 100.0).min(100.0) as u8
        } else {
            0
        };
        let _ = app.emit(
            "update:progress",
            UpdateProgressEvent {
                downloaded_bytes: downloaded,
                total_bytes: total,
                percent: pct,
                done: false,
                path: None,
            },
        );
    }
    file.flush().map_err(|e| e.to_string())?;

    let path_str = target.to_string_lossy().to_string();
    let _ = app.emit(
        "update:progress",
        UpdateProgressEvent {
            downloaded_bytes: downloaded,
            total_bytes: total.max(downloaded),
            percent: 100,
            done: true,
            path: Some(path_str.clone()),
        },
    );

    // Open downloaded installer with the OS default handler so the user installs cleanly
    #[cfg(target_os = "macos")]
    {
        let _ = std::process::Command::new("open").arg(&target).spawn();
    }
    #[cfg(target_os = "windows")]
    {
        let _ = std::process::Command::new("cmd")
            .args(["/C", "start", "", &path_str])
            .spawn();
    }
    #[cfg(target_os = "linux")]
    {
        use std::os::unix::fs::PermissionsExt;
        if safe_name.ends_with(".AppImage") {
            let _ = std::fs::set_permissions(&target, std::fs::Permissions::from_mode(0o755));
        }
        let _ = std::process::Command::new("xdg-open").arg(&target).spawn();
    }

    Ok(path_str)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn compares_semver_versions_accurately() {
        assert!(is_newer("1.1.0", "1.0.1"));
        assert!(is_newer("v2.0.0", "1.9.9"));
        assert!(!is_newer("1.0.1", "1.0.1"));
        assert!(!is_newer("1.0.0", "1.0.1"));
    }
}
