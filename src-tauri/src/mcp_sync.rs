use crate::cli_manager::home_dir;
use regex::Regex;
use serde::{Deserialize, Serialize};
use serde_json::{json, Map, Value};
use std::collections::BTreeMap;
use std::path::{Path, PathBuf};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UnifiedMcpServer {
    pub id: String,
    pub transport: String, // "http" | "stdio"
    pub url: Option<String>,
    pub command: Option<String>,
    pub args: Vec<String>,
    pub env: BTreeMap<String, String>,
    pub headers: BTreeMap<String, String>,
    pub enabled: bool,
    pub synced_clients: Vec<String>,
    pub is_managed_a2a: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ClientSyncResult {
    pub client_id: String,
    pub client_name: String,
    pub config_path: String,
    pub ok: bool,
    pub message: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct McpSyncSummary {
    pub server_id: String,
    pub results: Vec<ClientSyncResult>,
}

struct TargetConfig {
    client_id: &'static str,
    client_name: &'static str,
    path: PathBuf,
    format: TargetFormat,
}

#[derive(Debug, Clone, Copy)]
enum TargetFormat {
    /// Freebuff / Freepi: { "mcpServers": { "<id>": { "type": "http"|"stdio", ... } } }
    McpServers { is_freepi: bool },
    /// OpenCode V2: { "mcp": { "servers": { "<id>": { "type": "remote"|"local", "disabled": bool, ... } } } }
    OpenCodeV2,
    /// Kilo CLI: { "mcp": { "<id>": { "type": "remote"|"local", "enabled": bool, ... } } }
    KiloDirect,
}

fn targets() -> Vec<TargetConfig> {
    let home = home_dir();
    vec![
        TargetConfig {
            client_id: "freebuff",
            client_name: "Freebuff",
            path: home.join(".agents").join("mcp.json"),
            format: TargetFormat::McpServers { is_freepi: false },
        },
        TargetConfig {
            client_id: "opencode",
            client_name: "OpenCode",
            path: home.join(".config").join("opencode").join("opencode.json"),
            format: TargetFormat::OpenCodeV2,
        },
        TargetConfig {
            client_id: "freepi",
            client_name: "Freepi",
            path: home.join(".free-pi").join("agent").join("mcp.json"),
            format: TargetFormat::McpServers { is_freepi: true },
        },
        TargetConfig {
            client_id: "kilo",
            client_name: "Kilo",
            path: home.join(".config").join("kilo").join("kilo.jsonc"),
            format: TargetFormat::KiloDirect,
        },
    ]
}

fn registry_path(app_data_dir: &Path) -> PathBuf {
    app_data_dir.join("mcp-servers.json")
}

fn load_registry(app_data_dir: &Path) -> Vec<UnifiedMcpServer> {
    let path = registry_path(app_data_dir);
    if let Ok(raw) = std::fs::read_to_string(path) {
        if let Ok(list) = serde_json::from_str::<Vec<UnifiedMcpServer>>(&raw) {
            return list;
        }
    }
    // Always start from 0 MCP servers — never import pre-existing servers from user configs.
    vec![]
}

fn save_registry(app_data_dir: &Path, list: &[UnifiedMcpServer]) -> Result<(), String> {
    std::fs::create_dir_all(app_data_dir)
        .map_err(|e| format!("Failed creating app data dir: {e}"))?;
    let json = serde_json::to_string_pretty(list)
        .map_err(|e| format!("Failed serializing MCP registry: {e}"))?;
    let tmp = registry_path(app_data_dir).with_extension("json.tmp");
    std::fs::write(&tmp, json).map_err(|e| format!("Failed writing temp MCP registry: {e}"))?;
    std::fs::rename(&tmp, registry_path(app_data_dir))
        .map_err(|e| format!("Failed committing MCP registry: {e}"))?;
    Ok(())
}

fn validate_server_id(id: &str) -> Result<String, String> {
    let trimmed = id.trim();
    let re = Regex::new(r"^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$").unwrap();
    if !re.is_match(trimmed) {
        return Err("Server ID must start with a letter/number and contain only letters, numbers, '.', '_', or '-'.".into());
    }
    Ok(trimmed.to_string())
}

fn strip_jsonc_comments(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    let mut chars = input.chars().peekable();
    let mut in_str = false;
    let mut escaped = false;
    while let Some(c) = chars.next() {
        if in_str {
            out.push(c);
            if escaped {
                escaped = false;
            } else if c == '\\' {
                escaped = true;
            } else if c == '"' {
                in_str = false;
            }
            continue;
        }
        if c == '"' {
            in_str = true;
            out.push(c);
        } else if c == '/' && chars.peek() == Some(&'/') {
            chars.next();
            while let Some(&nc) = chars.peek() {
                chars.next();
                if nc == '\n' {
                    out.push('\n');
                    break;
                }
            }
        } else if c == '/' && chars.peek() == Some(&'*') {
            chars.next();
            let mut prev = '\0';
            for nc in chars.by_ref() {
                if prev == '*' && nc == '/' {
                    break;
                }
                prev = nc;
            }
        } else {
            out.push(c);
        }
    }
    let trailing_re = Regex::new(r",(\s*[}\]])").unwrap();
    trailing_re.replace_all(&out, "$1").to_string()
}

fn read_json_object(path: &Path) -> Result<Value, String> {
    if !path.exists() {
        return Ok(Value::Object(Map::new()));
    }
    let raw = std::fs::read_to_string(path)
        .map_err(|e| format!("Failed reading {}: {e}", path.display()))?;
    if raw.trim().is_empty() {
        return Ok(Value::Object(Map::new()));
    }
    let clean = strip_jsonc_comments(&raw);
    let parsed: Value = serde_json::from_str(&clean)
        .map_err(|e| format!("Failed parsing {}: {e}", path.display()))?;
    if !parsed.is_object() {
        return Err(format!("Expected JSON object in {}", path.display()));
    }
    Ok(parsed)
}

fn write_atomic_with_backup(path: &Path, value: &Value) -> Result<(), String> {
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent)
            .map_err(|e| format!("Failed creating {}: {e}", parent.display()))?;
    }
    if path.exists() {
        let backup = path.with_extension(format!(
            "{}.stroke.bak",
            path.extension().and_then(|s| s.to_str()).unwrap_or("json")
        ));
        if !backup.exists() {
            let _ = std::fs::copy(path, backup);
        }
    }
    let serialized = serde_json::to_string_pretty(value)
        .map_err(|e| format!("Failed serializing config: {e}"))?;
    let tmp = path.with_extension("stroke.tmp");
    std::fs::write(&tmp, format!("{serialized}\n"))
        .map_err(|e| format!("Failed writing temp config {}: {e}", tmp.display()))?;
    std::fs::rename(&tmp, path)
        .map_err(|e| format!("Failed committing config {}: {e}", path.display()))?;
    Ok(())
}

fn encode_entry(server: &UnifiedMcpServer, client_id: &str, format: TargetFormat) -> Result<Value, String> {
    let url = if server.is_managed_a2a {
        let base = server
            .url
            .clone()
            .unwrap_or_else(|| "http://127.0.0.1:4310".into());
        let trimmed = base.trim_end_matches('/');
        Some(format!("{trimmed}/mcp/{client_id}"))
    } else {
        server.url.clone()
    };

    match format {
        TargetFormat::McpServers { is_freepi } => {
            if server.transport == "http" {
                let u = url.ok_or_else(|| "HTTP MCP server requires a URL.".to_string())?;
                if is_freepi && u.to_lowercase().contains("/sse") {
                    return Err("Freepi requires Streamable HTTP endpoints and rejects legacy /sse URLs.".into());
                }
                let mut obj = Map::new();
                obj.insert("type".into(), json!("http"));
                obj.insert("url".into(), json!(u));
                if !server.headers.is_empty() {
                    obj.insert("headers".into(), json!(server.headers));
                }
                if !server.enabled {
                    obj.insert("disabled".into(), json!(true));
                }
                Ok(Value::Object(obj))
            } else {
                let cmd = server
                    .command
                    .clone()
                    .filter(|s| !s.trim().is_empty())
                    .ok_or_else(|| "Stdio MCP server requires a command.".to_string())?;
                let mut obj = Map::new();
                obj.insert("type".into(), json!("stdio"));
                obj.insert("command".into(), json!(cmd));
                obj.insert("args".into(), json!(server.args));
                if !server.env.is_empty() {
                    obj.insert("env".into(), json!(server.env));
                }
                if !server.enabled {
                    obj.insert("disabled".into(), json!(true));
                }
                Ok(Value::Object(obj))
            }
        }
        TargetFormat::OpenCodeV2 => {
            // Current OpenCode V2 places servers under `mcp.servers` and uses `disabled: true` rather than `enabled`.
            if server.transport == "http" {
                let u = url.ok_or_else(|| "HTTP MCP server requires a URL.".to_string())?;
                let mut obj = Map::new();
                obj.insert("type".into(), json!("remote"));
                obj.insert("url".into(), json!(u));
                if !server.enabled {
                    obj.insert("disabled".into(), json!(true));
                }
                if !server.headers.is_empty() {
                    obj.insert("headers".into(), json!(server.headers));
                }
                Ok(Value::Object(obj))
            } else {
                let cmd = server
                    .command
                    .clone()
                    .filter(|s| !s.trim().is_empty())
                    .ok_or_else(|| "Stdio MCP server requires a command.".to_string())?;
                let mut cmd_arr = vec![cmd];
                cmd_arr.extend(server.args.clone());
                let mut obj = Map::new();
                obj.insert("type".into(), json!("local"));
                obj.insert("command".into(), json!(cmd_arr));
                if !server.enabled {
                    obj.insert("disabled".into(), json!(true));
                }
                if !server.env.is_empty() {
                    obj.insert("environment".into(), json!(server.env));
                }
                Ok(Value::Object(obj))
            }
        }
        TargetFormat::KiloDirect => {
            // Kilo CLI keeps direct `mcp.<id>` map and `enabled: true/false`.
            if server.transport == "http" {
                let u = url.ok_or_else(|| "HTTP MCP server requires a URL.".to_string())?;
                let mut obj = Map::new();
                obj.insert("type".into(), json!("remote"));
                obj.insert("url".into(), json!(u));
                obj.insert("enabled".into(), json!(server.enabled));
                if !server.headers.is_empty() {
                    obj.insert("headers".into(), json!(server.headers));
                }
                Ok(Value::Object(obj))
            } else {
                let cmd = server
                    .command
                    .clone()
                    .filter(|s| !s.trim().is_empty())
                    .ok_or_else(|| "Stdio MCP server requires a command.".to_string())?;
                let mut cmd_arr = vec![cmd];
                cmd_arr.extend(server.args.clone());
                let mut obj = Map::new();
                obj.insert("type".into(), json!("local"));
                obj.insert("command".into(), json!(cmd_arr));
                obj.insert("enabled".into(), json!(server.enabled));
                if !server.env.is_empty() {
                    obj.insert("environment".into(), json!(server.env));
                }
                Ok(Value::Object(obj))
            }
        }
    }
}

fn ensure_server_container_mut(root: &mut Map<String, Value>, format: TargetFormat) -> &mut Map<String, Value> {
    match format {
        TargetFormat::McpServers { .. } => {
            if !root.get("mcpServers").map(|v| v.is_object()).unwrap_or(false) {
                root.insert("mcpServers".into(), Value::Object(Map::new()));
            }
            root.get_mut("mcpServers").unwrap().as_object_mut().unwrap()
        }
        TargetFormat::OpenCodeV2 => {
            if !root.get("mcp").map(|v| v.is_object()).unwrap_or(false) {
                root.insert("mcp".into(), Value::Object(Map::new()));
            }
            let mcp = root.get_mut("mcp").unwrap().as_object_mut().unwrap();
            if !mcp.get("servers").map(|v| v.is_object()).unwrap_or(false) {
                mcp.insert("servers".into(), Value::Object(Map::new()));
            }
            mcp.get_mut("servers").unwrap().as_object_mut().unwrap()
        }
        TargetFormat::KiloDirect => {
            if !root.get("mcp").map(|v| v.is_object()).unwrap_or(false) {
                root.insert("mcp".into(), Value::Object(Map::new()));
            }
            root.get_mut("mcp").unwrap().as_object_mut().unwrap()
        }
    }
}

fn get_server_container_mut(doc: &mut Value, format: TargetFormat) -> Option<&mut Map<String, Value>> {
    let root = doc.as_object_mut()?;
    match format {
        TargetFormat::McpServers { .. } => root.get_mut("mcpServers")?.as_object_mut(),
        TargetFormat::OpenCodeV2 => root.get_mut("mcp")?.as_object_mut()?.get_mut("servers")?.as_object_mut(),
        TargetFormat::KiloDirect => root.get_mut("mcp")?.as_object_mut(),
    }
}

/// Returns ONLY MCP servers added by the user through Stroke — never scrapes pre-existing CLI configs.
pub fn list_unified_mcp_servers(app_data_dir: &Path) -> Vec<UnifiedMcpServer> {
    let mut list = load_registry(app_data_dir);
    list.sort_by(|a, b| b.is_managed_a2a.cmp(&a.is_managed_a2a).then_with(|| a.id.cmp(&b.id)));
    list
}

pub fn upsert_mcp_all_clients(app_data_dir: &Path, server: UnifiedMcpServer) -> Result<McpSyncSummary, String> {
    let server_id = validate_server_id(&server.id)?;
    let mut normalized = UnifiedMcpServer {
        id: server_id.clone(),
        synced_clients: vec![],
        ..server
    };

    let mut results = Vec::new();
    for target in targets() {
        let res = (|| -> Result<(), String> {
            let entry = encode_entry(&normalized, target.client_id, target.format)?;
            let mut doc = read_json_object(&target.path)?;
            let container = ensure_server_container_mut(doc.as_object_mut().unwrap(), target.format);
            container.insert(server_id.clone(), entry);
            write_atomic_with_backup(&target.path, &doc)
        })();
        if res.is_ok() {
            normalized.synced_clients.push(target.client_id.to_string());
        }
        results.push(ClientSyncResult {
            client_id: target.client_id.to_string(),
            client_name: target.client_name.to_string(),
            config_path: target.path.to_string_lossy().to_string(),
            ok: res.is_ok(),
            message: res.err().unwrap_or_else(|| "Synced".into()),
        });
    }

    let mut list = load_registry(app_data_dir);
    if let Some(existing) = list.iter_mut().find(|s| s.id == server_id) {
        *existing = normalized;
    } else {
        list.push(normalized);
    }
    save_registry(app_data_dir, &list)?;

    Ok(McpSyncSummary { server_id, results })
}

pub fn remove_mcp_all_clients(app_data_dir: &Path, server_id: &str) -> Result<McpSyncSummary, String> {
    let id = validate_server_id(server_id)?;
    let mut results = Vec::new();
    for target in targets() {
        let res = (|| -> Result<(), String> {
            if !target.path.exists() {
                return Ok(());
            }
            let mut doc = read_json_object(&target.path)?;
            if let Some(container) = get_server_container_mut(&mut doc, target.format) {
                if container.remove(&id).is_some() {
                    write_atomic_with_backup(&target.path, &doc)?;
                }
            }
            Ok(())
        })();
        results.push(ClientSyncResult {
            client_id: target.client_id.to_string(),
            client_name: target.client_name.to_string(),
            config_path: target.path.to_string_lossy().to_string(),
            ok: res.is_ok(),
            message: res.err().unwrap_or_else(|| "Removed".into()),
        });
    }

    let mut list = load_registry(app_data_dir);
    list.retain(|s| s.id != id);
    save_registry(app_data_dir, &list)?;

    Ok(McpSyncSummary {
        server_id: id,
        results,
    })
}

pub fn ensure_a2a_mcp_registered(app_data_dir: &Path, base_url: &str) -> Result<McpSyncSummary, String> {
    upsert_mcp_all_clients(
        app_data_dir,
        UnifiedMcpServer {
            id: "a2a-hub".into(),
            transport: "http".into(),
            url: Some(base_url.trim_end_matches('/').to_string()),
            command: None,
            args: vec![],
            env: BTreeMap::new(),
            headers: BTreeMap::new(),
            enabled: true,
            synced_clients: vec![],
            is_managed_a2a: true,
        },
    )
}

pub fn update_managed_a2a_url_if_present(app_data_dir: &Path, base_url: &str) -> Result<(), String> {
    let list = load_registry(app_data_dir);
    if list.iter().any(|s| s.is_managed_a2a && s.id == "a2a-hub") {
        let _ = ensure_a2a_mcp_registered(app_data_dir, base_url)?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn strips_jsonc_comments_and_trailing_commas() {
        let raw = r#"{
            // line comment
            "url": "https://example.com//not-a-comment",
            /* block comment */
            "mcp": { "a": 1, },
        }"#;
        let parsed: Value = serde_json::from_str(&strip_jsonc_comments(raw)).unwrap();
        assert_eq!(parsed["url"], "https://example.com//not-a-comment");
        assert_eq!(parsed["mcp"]["a"], 1);
    }

    #[test]
    fn validates_server_ids_strictly() {
        assert!(validate_server_id("a2a-hub").is_ok());
        assert!(validate_server_id("my-mcp.1").is_ok());
        assert!(validate_server_id("../bad").is_err());
        assert!(validate_server_id("has space").is_err());
        assert!(validate_server_id("").is_err());
    }

    #[test]
    fn separates_opencode_v2_and_kilo_formats() {
        let srv = UnifiedMcpServer {
            id: "a2a-hub".into(),
            transport: "http".into(),
            url: Some("http://127.0.0.1:4310".into()),
            command: None,
            args: vec![],
            env: BTreeMap::new(),
            headers: BTreeMap::new(),
            enabled: false,
            synced_clients: vec![],
            is_managed_a2a: true,
        };

        // OpenCode V2: mcp.servers.<id> with `disabled: true` (no `enabled`)
        let oc = encode_entry(&srv, "opencode", TargetFormat::OpenCodeV2).unwrap();
        assert_eq!(oc["type"], "remote");
        assert_eq!(oc["url"], "http://127.0.0.1:4310/mcp/opencode");
        assert_eq!(oc["disabled"], true);
        assert!(oc.get("enabled").is_none());

        let mut oc_root = Map::new();
        let oc_container = ensure_server_container_mut(&mut oc_root, TargetFormat::OpenCodeV2);
        oc_container.insert("a2a-hub".into(), oc);
        assert!(oc_root["mcp"]["servers"]["a2a-hub"].is_object());

        // Kilo: direct mcp.<id> with `enabled: false` (no `disabled`)
        let kilo = encode_entry(&srv, "kilo", TargetFormat::KiloDirect).unwrap();
        assert_eq!(kilo["type"], "remote");
        assert_eq!(kilo["url"], "http://127.0.0.1:4310/mcp/kilo");
        assert_eq!(kilo["enabled"], false);
        assert!(kilo.get("disabled").is_none());

        let mut kilo_root = Map::new();
        let kilo_container = ensure_server_container_mut(&mut kilo_root, TargetFormat::KiloDirect);
        kilo_container.insert("a2a-hub".into(), kilo);
        assert!(kilo_root["mcp"]["a2a-hub"].is_object());

        // Freepi rejects legacy /sse URLs
        let sse = UnifiedMcpServer {
            id: "legacy".into(),
            url: Some("https://example.com/sse".into()),
            is_managed_a2a: false,
            enabled: true,
            ..srv
        };
        assert!(encode_entry(&sse, "freepi", TargetFormat::McpServers { is_freepi: true }).is_err());
    }
}
