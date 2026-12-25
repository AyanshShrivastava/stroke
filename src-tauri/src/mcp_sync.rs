use crate::cli_manager::home_dir;
use regex::Regex;
use serde::{Deserialize, Serialize};
use serde_json::{json, Map, Value};
use std::collections::{BTreeMap, HashMap};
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

enum TargetFormat {
    /// { "mcpServers": { "<id>": { "type": "http", "url": ... } | { "command": ..., "args": ..., "env": ... } } }
    McpServers { is_freepi: bool },
    /// { "mcp": { "<id>": { "type": "remote", "url": ..., "enabled": ... } | { "type": "local", "command": [...], "environment": ..., "enabled": ... } } }
    OpenCodeStyle,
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
            format: TargetFormat::OpenCodeStyle,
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
            format: TargetFormat::OpenCodeStyle,
        },
    ]
}

fn validate_server_id(id: &str) -> Result<String, String> {
    let trimmed = id.trim();
    let re = Regex::new(r"^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$").unwrap();
    if !re.is_match(trimmed) {
        return Err("Server ID must start with a letter/number and contain only letters, numbers, '.', '_', or '-'.".into());
    }
    Ok(trimmed.to_string())
}

/// Strips // line comments and /* block comments */ outside JSON strings so .jsonc files parse cleanly.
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
    // Strip trailing commas before } or ]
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

fn encode_entry(server: &UnifiedMcpServer, client_id: &str, format: &TargetFormat) -> Result<Value, String> {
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
                if *is_freepi && u.to_lowercase().contains("/sse") {
                    return Err("Freepi requires Streamable HTTP endpoints and rejects legacy SSE URLs.".into());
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
        TargetFormat::OpenCodeStyle => {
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

fn decode_entry(id: &str, client_id: &str, val: &Value) -> Option<UnifiedMcpServer> {
    let obj = val.as_object()?;
    let is_a2a = id == "a2a-hub";
    let t = obj.get("type").and_then(|v| v.as_str()).unwrap_or("");
    let enabled = obj
        .get("enabled")
        .and_then(|v| v.as_bool())
        .or_else(|| obj.get("disabled").and_then(|v| v.as_bool()).map(|d| !d))
        .unwrap_or(true);

    let mut headers = BTreeMap::new();
    if let Some(hmap) = obj.get("headers").and_then(|v| v.as_object()) {
        for (k, v) in hmap {
            if let Some(s) = v.as_str() {
                headers.insert(k.clone(), s.to_string());
            }
        }
    }

    let mut env = BTreeMap::new();
    if let Some(emap) = obj
        .get("env")
        .or_else(|| obj.get("environment"))
        .and_then(|v| v.as_object())
    {
        for (k, v) in emap {
            if let Some(s) = v.as_str() {
                env.insert(k.clone(), s.to_string());
            }
        }
    }

    if t == "http" || t == "remote" || obj.get("url").is_some() {
        let mut url = obj.get("url").and_then(|v| v.as_str()).map(|s| s.to_string());
        if is_a2a {
            if let Some(u) = &url {
                if let Some(idx) = u.find("/mcp/") {
                    url = Some(u[..idx].to_string());
                }
            }
        }
        return Some(UnifiedMcpServer {
            id: id.to_string(),
            transport: "http".into(),
            url,
            command: None,
            args: vec![],
            env,
            headers,
            enabled,
            synced_clients: vec![client_id.to_string()],
            is_managed_a2a: is_a2a,
        });
    }

    if let Some(cmd_val) = obj.get("command") {
        let (command, args) = if let Some(s) = cmd_val.as_str() {
            let a = obj
                .get("args")
                .and_then(|v| v.as_array())
                .map(|arr| {
                    arr.iter()
                        .filter_map(|x| x.as_str().map(|s| s.to_string()))
                        .collect()
                })
                .unwrap_or_default();
            (s.to_string(), a)
        } else if let Some(arr) = cmd_val.as_array() {
            let mut it = arr.iter().filter_map(|x| x.as_str().map(|s| s.to_string()));
            let first = it.next()?;
            (first, it.collect())
        } else {
            return None;
        };

        return Some(UnifiedMcpServer {
            id: id.to_string(),
            transport: "stdio".into(),
            url: None,
            command: Some(command),
            args,
            env,
            headers,
            enabled,
            synced_clients: vec![client_id.to_string()],
            is_managed_a2a: is_a2a,
        });
    }

    None
}

pub fn list_unified_mcp_servers() -> Vec<UnifiedMcpServer> {
    let mut merged: HashMap<String, UnifiedMcpServer> = HashMap::new();
    for target in targets() {
        let Ok(doc) = read_json_object(&target.path) else {
            continue;
        };
        let key = match target.format {
            TargetFormat::McpServers { .. } => "mcpServers",
            TargetFormat::OpenCodeStyle => "mcp",
        };
        let Some(entries) = doc.get(key).and_then(|v| v.as_object()) else {
            continue;
        };
        for (id, val) in entries {
            if let Some(mut srv) = decode_entry(id, target.client_id, val) {
                if let Some(existing) = merged.get_mut(id) {
                    if !existing.synced_clients.contains(&target.client_id.to_string()) {
                        existing.synced_clients.push(target.client_id.to_string());
                    }
                    if existing.url.is_none() {
                        existing.url = srv.url.take();
                    }
                } else {
                    merged.insert(id.clone(), srv);
                }
            }
        }
    }
    let mut out: Vec<UnifiedMcpServer> = merged.into_values().collect();
    out.sort_by(|a, b| b.is_managed_a2a.cmp(&a.is_managed_a2a).then_with(|| a.id.cmp(&b.id)));
    out
}

pub fn upsert_mcp_all_clients(server: UnifiedMcpServer) -> Result<McpSyncSummary, String> {
    let server_id = validate_server_id(&server.id)?;
    let normalized = UnifiedMcpServer {
        id: server_id.clone(),
        ..server
    };

    let mut results = Vec::new();
    for target in targets() {
        let res = (|| -> Result<(), String> {
            let entry = encode_entry(&normalized, target.client_id, &target.format)?;
            let mut doc = read_json_object(&target.path)?;
            let root = doc.as_object_mut().unwrap();
            let key = match target.format {
                TargetFormat::McpServers { .. } => "mcpServers",
                TargetFormat::OpenCodeStyle => "mcp",
            };
            if !root.contains_key(key) || !root.get(key).unwrap().is_object() {
                root.insert(key.to_string(), Value::Object(Map::new()));
            }
            root.get_mut(key)
                .unwrap()
                .as_object_mut()
                .unwrap()
                .insert(server_id.clone(), entry);
            write_atomic_with_backup(&target.path, &doc)
        })();
        results.push(ClientSyncResult {
            client_id: target.client_id.to_string(),
            client_name: target.client_name.to_string(),
            config_path: target.path.to_string_lossy().to_string(),
            ok: res.is_ok(),
            message: res.err().unwrap_or_else(|| "Synced".into()),
        });
    }
    Ok(McpSyncSummary { server_id, results })
}

pub fn remove_mcp_all_clients(server_id: &str) -> Result<McpSyncSummary, String> {
    let id = validate_server_id(server_id)?;
    let mut results = Vec::new();
    for target in targets() {
        let res = (|| -> Result<(), String> {
            if !target.path.exists() {
                return Ok(());
            }
            let mut doc = read_json_object(&target.path)?;
            let key = match target.format {
                TargetFormat::McpServers { .. } => "mcpServers",
                TargetFormat::OpenCodeStyle => "mcp",
            };
            if let Some(map) = doc.get_mut(key).and_then(|v| v.as_object_mut()) {
                map.remove(&id);
                write_atomic_with_backup(&target.path, &doc)?;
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
    Ok(McpSyncSummary {
        server_id: id,
        results,
    })
}

pub fn ensure_a2a_mcp_registered(base_url: &str) -> Result<McpSyncSummary, String> {
    upsert_mcp_all_clients(UnifiedMcpServer {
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
    })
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
        assert!(validate_server_id("Roblox_Studio.1").is_ok());
        assert!(validate_server_id("../bad").is_err());
        assert!(validate_server_id("has space").is_err());
        assert!(validate_server_id("").is_err());
    }

    #[test]
    fn encodes_all_four_client_formats_and_blocks_freepi_sse() {
        let a2a = UnifiedMcpServer {
            id: "a2a-hub".into(),
            transport: "http".into(),
            url: Some("http://127.0.0.1:4310".into()),
            command: None,
            args: vec![],
            env: BTreeMap::new(),
            headers: BTreeMap::new(),
            enabled: true,
            synced_clients: vec![],
            is_managed_a2a: true,
        };
        let fb = encode_entry(&a2a, "freebuff", &TargetFormat::McpServers { is_freepi: false }).unwrap();
        assert_eq!(fb["type"], "http");
        assert_eq!(fb["url"], "http://127.0.0.1:4310/mcp/freebuff");

        let oc = encode_entry(&a2a, "opencode", &TargetFormat::OpenCodeStyle).unwrap();
        assert_eq!(oc["type"], "remote");
        assert_eq!(oc["url"], "http://127.0.0.1:4310/mcp/opencode");
        assert_eq!(oc["enabled"], true);

        let sse = UnifiedMcpServer {
            id: "legacy".into(),
            transport: "http".into(),
            url: Some("https://example.com/sse".into()),
            is_managed_a2a: false,
            ..a2a.clone()
        };
        assert!(encode_entry(&sse, "freepi", &TargetFormat::McpServers { is_freepi: true }).is_err());

        let stdio = UnifiedMcpServer {
            id: "blender".into(),
            transport: "stdio".into(),
            url: None,
            command: Some("uvx".into()),
            args: vec!["blender-mcp".into()],
            is_managed_a2a: false,
            ..a2a
        };
        let kilo = encode_entry(&stdio, "kilo", &TargetFormat::OpenCodeStyle).unwrap();
        assert_eq!(kilo["type"], "local");
        assert_eq!(kilo["command"], json!(["uvx", "blender-mcp"]));
    }
}
