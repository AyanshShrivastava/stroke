use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::{Path, PathBuf};

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StoredApiKeys {
    pub fal_api_key: String,
    pub elevenlabs_api_key: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ApiKeysStatus {
    pub has_fal_key: bool,
    pub fal_key_masked: Option<String>,
    pub has_elevenlabs_key: bool,
    pub elevenlabs_key_masked: Option<String>,
    pub storage_path: String,
}

pub fn keys_path(app_data_dir: &Path) -> PathBuf {
    app_data_dir.join("api-keys.json")
}

pub fn mask_secret(raw: &str) -> Option<String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return None;
    }
    let chars: Vec<char> = trimmed.chars().collect();
    if chars.len() <= 8 {
        return Some("••••••••".to_string());
    }
    let head: String = chars[..4].iter().collect();
    let tail: String = chars[chars.len() - 4..].iter().collect();
    Some(format!("{head}…{tail}"))
}

fn validate_secret_value(label: &str, value: &str) -> Result<String, String> {
    let trimmed = value.trim();
    if trimmed.chars().any(|c| c.is_control()) {
        return Err(format!("{label} cannot contain line breaks or control characters."));
    }
    if trimmed.len() > 512 {
        return Err(format!("{label} looks unexpectedly long (max 512 characters)."));
    }
    Ok(trimmed.to_string())
}

pub fn load_api_keys(app_data_dir: &Path) -> StoredApiKeys {
    let path = keys_path(app_data_dir);
    if let Ok(raw) = std::fs::read_to_string(path) {
        if let Ok(parsed) = serde_json::from_str::<StoredApiKeys>(&raw) {
            return parsed;
        }
    }
    StoredApiKeys::default()
}

pub fn save_api_keys(
    app_data_dir: &Path,
    fal_api_key: Option<String>,
    elevenlabs_api_key: Option<String>,
) -> Result<StoredApiKeys, String> {
    std::fs::create_dir_all(app_data_dir)
        .map_err(|e| format!("Failed creating app data directory: {e}"))?;

    let mut current = load_api_keys(app_data_dir);
    if let Some(fal) = fal_api_key {
        current.fal_api_key = validate_secret_value("fal.ai API key", &fal)?;
    }
    if let Some(el) = elevenlabs_api_key {
        current.elevenlabs_api_key = validate_secret_value("ElevenLabs API key", &el)?;
    }

    let path = keys_path(app_data_dir);
    let tmp = path.with_extension("json.tmp");
    let json = serde_json::to_string_pretty(&current)
        .map_err(|e| format!("Failed serializing API keys: {e}"))?;

    std::fs::write(&tmp, json).map_err(|e| format!("Failed writing API keys temp file: {e}"))?;

    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = std::fs::set_permissions(&tmp, std::fs::Permissions::from_mode(0o600));
    }

    std::fs::rename(&tmp, &path).map_err(|e| format!("Failed saving API keys file: {e}"))?;

    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = std::fs::set_permissions(&path, std::fs::Permissions::from_mode(0o600));
    }

    Ok(current)
}

pub fn status_from_keys(app_data_dir: &Path, keys: &StoredApiKeys) -> ApiKeysStatus {
    let fal_masked = mask_secret(&keys.fal_api_key);
    let el_masked = mask_secret(&keys.elevenlabs_api_key);
    ApiKeysStatus {
        has_fal_key: fal_masked.is_some(),
        fal_key_masked: fal_masked,
        has_elevenlabs_key: el_masked.is_some(),
        elevenlabs_key_masked: el_masked,
        storage_path: keys_path(app_data_dir).to_string_lossy().to_string(),
    }
}

/// Converts stored API keys into environment variables injected into every CLI PTY.
pub fn to_env_map(keys: &StoredApiKeys) -> HashMap<String, String> {
    let mut env = HashMap::new();
    let fal = keys.fal_api_key.trim();
    if !fal.is_empty() {
        env.insert("FAL_KEY".to_string(), fal.to_string());
    }
    let el = keys.elevenlabs_api_key.trim();
    if !el.is_empty() {
        env.insert("ELEVENLABS_API_KEY".to_string(), el.to_string());
    }
    env
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn masks_secrets_without_leaking_middle() {
        assert_eq!(mask_secret(""), None);
        assert_eq!(mask_secret("short"), Some("••••••••".to_string()));
        assert_eq!(mask_secret("sk_1234567890abcd"), Some("sk_1…abcd".to_string()));
    }

    #[test]
    fn rejects_control_characters_in_keys() {
        assert!(validate_secret_value("test", "abc\ndef").is_err());
        assert_eq!(validate_secret_value("test", "  ok_key_123  ").unwrap(), "ok_key_123");
    }

    #[test]
    fn builds_standard_env_vars_only_when_non_empty() {
        let keys = StoredApiKeys {
            fal_api_key: "fal_abc123".to_string(),
            elevenlabs_api_key: "".to_string(),
        };
        let env = to_env_map(&keys);
        assert_eq!(env.get("FAL_KEY").map(String::as_str), Some("fal_abc123"));
        assert!(!env.contains_key("ELEVENLABS_API_KEY"));
    }
}
