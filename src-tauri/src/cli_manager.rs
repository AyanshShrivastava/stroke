use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use base64::Engine;
use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, HashSet};
use std::io::{BufRead, BufReader};
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::OnceLock;
use std::thread;
use tauri::{AppHandle, Emitter};

pub const FREEPI_MIN_NODE: (u64, u64, u64) = (22, 15, 0);
pub const RECOMMENDED_NODE_MAJOR: u64 = 24;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CliSpec {
    pub id: String,
    pub name: String,
    pub npm_package: String,
    pub binary_names: Vec<String>,
    pub description: String,
    pub role: String,
    pub config_path: String,
    pub skills_path: String,
    pub login_command: Vec<String>,
    pub docs_url: String,
    pub fallback_npx: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CliStatus {
    pub id: String,
    pub name: String,
    pub npm_package: String,
    pub role: String,
    pub description: String,
    pub installed: bool,
    pub authenticated: bool,
    pub binary_path: Option<String>,
    pub version: Option<String>,
    pub config_path: String,
    pub skills_path: String,
    pub docs_url: String,
    pub login_command: Vec<String>,
    pub has_npx_fallback: bool,
    pub min_node_version: Option<String>,
    pub node_compatible: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RuntimeEnvironment {
    pub os: String,
    pub arch: String,
    pub node_installed: bool,
    pub node_version: Option<String>,
    pub node_path: Option<String>,
    pub node_meets_freepi: bool,
    pub node_is_latest_lts: bool,
    pub npm_installed: bool,
    pub npm_version: Option<String>,
    pub npm_path: Option<String>,
    pub npx_path: Option<String>,
    pub git_installed: bool,
    pub brew_installed: bool,
    pub winget_installed: bool,
    pub clis: Vec<CliStatus>,
}

pub fn home_dir() -> PathBuf {
    dirs::home_dir().unwrap_or_else(|| PathBuf::from("."))
}

pub fn parse_node_semver(raw: &str) -> Option<(u64, u64, u64)> {
    let trimmed = raw.trim().trim_start_matches('v').trim_start_matches('V');
    let core = trimmed.split(['-', '+']).next()?;
    let mut parts = core.split('.');
    let major = parts.next()?.parse().ok()?;
    let minor = parts.next().unwrap_or("0").parse().ok()?;
    let patch = parts.next().unwrap_or("0").parse().ok()?;
    Some((major, minor, patch))
}

pub fn meets_version(raw: Option<&str>, min: (u64, u64, u64)) -> bool {
    raw.and_then(parse_node_semver).map(|v| v >= min).unwrap_or(false)
}

pub fn cli_specs() -> Vec<CliSpec> {
    let home = home_dir();
    let freebuff_cfg = home.join(".agents").join("mcp.json").to_string_lossy().to_string();
    let agents_skills = home.join(".agents").join("skills").to_string_lossy().to_string();
    let opencode_cfg = home.join(".config").join("opencode").join("opencode.json").to_string_lossy().to_string();
    let opencode_skills = home.join(".config").join("opencode").join("skills").to_string_lossy().to_string();
    let freepi_cfg = home.join(".free-pi").join("agent").join("mcp.json").to_string_lossy().to_string();
    let kilo_cfg = home.join(".config").join("kilo").join("kilo.jsonc").to_string_lossy().to_string();
    // Documented Kilo global skills directory is ~/.kilo/skills (and Kilo also reads ~/.agents/skills)
    let kilo_skills = home.join(".kilo").join("skills").to_string_lossy().to_string();

    vec![
        CliSpec {
            id: "freebuff".into(),
            name: "Freebuff".into(),
            npm_package: "freebuff".into(),
            binary_names: vec!["freebuff".into()],
            description: "Primary lead agent — answers simple prompts directly and joins A2A on complex builds.".into(),
            role: "Lead Agent & Fast Builder".into(),
            config_path: freebuff_cfg,
            skills_path: agents_skills.clone(),
            login_command: vec!["freebuff".into(), "login".into()],
            docs_url: "https://freebuff.com".into(),
            fallback_npx: None,
        },
        CliSpec {
            id: "opencode".into(),
            name: "OpenCode".into(),
            npm_package: "@opencode/cli".into(),
            binary_names: vec!["opencode".into(), "opencode2".into()],
            description: "MIT terminal coding agent with rotating free hosted models, 200+ providers, and local models.".into(),
            role: "Multi-File Engineer & Reviewer".into(),
            config_path: opencode_cfg,
            skills_path: opencode_skills,
            login_command: vec!["opencode".into(), "auth".into(), "login".into()],
            docs_url: "https://opencode.ai".into(),
            fallback_npx: None,
        },
        CliSpec {
            id: "freepi".into(),
            name: "Freepi".into(),
            npm_package: "free-pi-cli".into(),
            binary_names: vec!["free-pi-cli".into()],
            description: "MIT terminal-first agent with free-tier allowances and Streamable HTTP MCP support (requires Node 22.15+).".into(),
            role: "Systems & Game-Logic Peer".into(),
            config_path: freepi_cfg,
            skills_path: agents_skills,
            login_command: vec!["free-pi-cli".into(), "--new".into()],
            docs_url: "https://freepi.ai/download".into(),
            fallback_npx: Some("free-pi-cli@latest".into()),
        },
        CliSpec {
            id: "kilo".into(),
            name: "Kilo".into(),
            npm_package: "@kilocode/cli".into(),
            binary_names: vec!["kilo".into(), "kilocode".into()],
            description: "Open-source CLI/IDE agent with Kilo Auto Free routing and BYOK workflows.".into(),
            role: "Architect & QA Verifier".into(),
            config_path: kilo_cfg,
            skills_path: kilo_skills,
            login_command: vec!["kilo".into(), "account".into(), "login".into()],
            docs_url: "https://kilo.ai".into(),
            fallback_npx: None,
        },
    ]
}

pub fn spec_by_id(id: &str) -> Option<CliSpec> {
    cli_specs().into_iter().find(|s| s.id == id)
}

/// Captures the user's real interactive login-shell PATH once so GUI-launched apps match Terminal.
fn login_shell_path() -> Option<&'static str> {
    static CACHED: OnceLock<Option<String>> = OnceLock::new();
    CACHED
        .get_or_init(|| {
            #[cfg(target_os = "windows")]
            {
                return None;
            }
            #[cfg(not(target_os = "windows"))]
            {
                let shell = std::env::var("SHELL").unwrap_or_else(|_| {
                    if Path::new("/bin/zsh").exists() {
                        "/bin/zsh".to_string()
                    } else {
                        "/bin/bash".to_string()
                    }
                });
                let output = Command::new(&shell)
                    .args(["-ilc", "printf '%s' \"$PATH\""])
                    .stdin(Stdio::null())
                    .stderr(Stdio::null())
                    .output()
                    .ok()?;
                if !output.status.success() {
                    return None;
                }
                let raw = String::from_utf8_lossy(&output.stdout).trim().to_string();
                let last_line = raw.lines().last().unwrap_or("").trim().to_string();
                if last_line.contains('/') {
                    Some(last_line)
                } else {
                    None
                }
            }
        })
        .as_deref()
}

#[cfg(not(target_os = "windows"))]
fn push_opt_node_bins(root: &Path, push_dir: &mut impl FnMut(PathBuf)) {
    let opt = root.join("opt");
    if let Ok(entries) = std::fs::read_dir(opt) {
        let mut node_dirs: Vec<PathBuf> = entries
            .flatten()
            .filter(|e| e.file_name().to_string_lossy().starts_with("node"))
            .map(|e| e.path().join("bin"))
            .filter(|p| p.exists())
            .collect();
        node_dirs.sort();
        node_dirs.reverse();
        for p in node_dirs {
            push_dir(p);
        }
    }
}

static BUNDLED_NODE_DIR: OnceLock<PathBuf> = OnceLock::new();

/// Registers Stroke's bundled Node.js 24 LTS bin directory (if shipped inside resources/node).
pub fn set_bundled_node_dir(resource_dir: &Path) {
    #[cfg(target_os = "windows")]
    let candidate = resource_dir.join("node");
    #[cfg(not(target_os = "windows"))]
    let candidate = resource_dir.join("node").join("bin");

    #[cfg(target_os = "windows")]
    let node_exe = candidate.join("node.exe");
    #[cfg(not(target_os = "windows"))]
    let node_exe = candidate.join("node");

    if node_exe.is_file() {
        let _ = BUNDLED_NODE_DIR.set(candidate);
    }
}

pub fn bundled_node_dir() -> Option<&'static Path> {
    BUNDLED_NODE_DIR.get().map(PathBuf::as_path)
}

/// Builds an augmented PATH string so GUI-launched apps find Stroke's bundled Node 24 LTS,
/// login-shell PATH, Homebrew (including opt/node@*), nvm, fnm, volta, mise, asdf, nodenv, and local node.
pub fn augmented_path() -> String {
    let mut dirs: Vec<PathBuf> = Vec::new();
    let mut seen: HashSet<String> = HashSet::new();

    let mut push_dir = |p: PathBuf| {
        let s = p.to_string_lossy().to_string();
        if !s.is_empty() && seen.insert(s) && p.exists() {
            dirs.push(p);
        }
    };

    // Always put Stroke's bundled Node.js 24 LTS first when shipped
    if let Some(bundled) = bundled_node_dir() {
        push_dir(bundled.to_path_buf());
    }

    // Include the user's real login-shell PATH so user-level brew & terminal tools work
    if let Some(shell_path) = login_shell_path() {
        for p in std::env::split_paths(shell_path) {
            push_dir(p);
        }
    }

    if let Some(current) = std::env::var_os("PATH") {
        for p in std::env::split_paths(&current) {
            push_dir(p);
        }
    }

    let home = home_dir();
    #[cfg(not(target_os = "windows"))]
    {
        // Homebrew keg-only node@22 / node@24 formulas first
        for root in [PathBuf::from("/opt/homebrew"), PathBuf::from("/usr/local"), home.join("homebrew")] {
            push_opt_node_bins(&root, &mut push_dir);
            push_dir(root.join("bin"));
        }
        for rel in [
            ".local/bin",
            ".volta/bin",
            ".bun/bin",
            ".asdf/shims",
            ".nodenv/shims",
            ".local/share/mise/shims",
            ".npm-global/bin",
            ".local/node/bin",
            ".opencode/bin",
        ] {
            push_dir(home.join(rel));
        }
        for base in [
            home.join(".nvm/versions/node"),
            home.join(".fnm/node-versions"),
            home.join(".local/share/fnm/node-versions"),
        ] {
            if let Ok(entries) = std::fs::read_dir(base) {
                let mut vers: Vec<PathBuf> = entries
                    .flatten()
                    .flat_map(|e| vec![e.path().join("bin"), e.path().join("installation/bin")])
                    .filter(|p| p.exists())
                    .collect();
                vers.sort();
                vers.reverse();
                for p in vers {
                    push_dir(p);
                }
            }
        }
        for abs in ["/usr/bin", "/bin", "/usr/sbin", "/sbin"] {
            push_dir(PathBuf::from(abs));
        }
    }

    #[cfg(target_os = "windows")]
    {
        if let Ok(appdata) = std::env::var("APPDATA") {
            push_dir(PathBuf::from(appdata).join("npm"));
        }
        if let Ok(local) = std::env::var("LOCALAPPDATA") {
            push_dir(PathBuf::from(&local).join("Programs").join("nodejs"));
            push_dir(PathBuf::from(&local).join("Volta").join("bin"));
            push_dir(PathBuf::from(&local).join("fnm_multishells"));
        }
        push_dir(home.join(".volta").join("bin"));
        push_dir(PathBuf::from(r"C:\Program Files\nodejs"));
        push_dir(PathBuf::from(r"C:\Program Files\Git\cmd"));
    }

    std::env::join_paths(dirs)
        .unwrap_or_else(|_| std::env::var_os("PATH").unwrap_or_default())
        .to_string_lossy()
        .to_string()
}

pub fn find_all_binaries(name: &str) -> Vec<PathBuf> {
    let path_var = augmented_path();
    #[cfg(target_os = "windows")]
    let exts = vec![".cmd", ".exe", ".bat", ""];
    #[cfg(not(target_os = "windows"))]
    let exts = vec![""];

    let mut out = Vec::new();
    let mut seen = HashSet::new();
    for dir in std::env::split_paths(&path_var) {
        for ext in &exts {
            let candidate = dir.join(format!("{name}{ext}"));
            if is_executable(&candidate) && seen.insert(candidate.to_string_lossy().to_string()) {
                out.push(candidate);
            }
        }
    }
    out
}

pub fn select_highest_semver(candidates: Vec<(PathBuf, Option<String>)>) -> Option<(PathBuf, Option<String>)> {
    candidates.into_iter().max_by(|a, b| {
        let va = a.1.as_deref().and_then(parse_node_semver).unwrap_or((0, 0, 0));
        let vb = b.1.as_deref().and_then(parse_node_semver).unwrap_or((0, 0, 0));
        va.cmp(&vb)
    })
}

pub fn find_best_node() -> Option<(PathBuf, Option<String>)> {
    let candidates: Vec<(PathBuf, Option<String>)> = find_all_binaries("node")
        .into_iter()
        .map(|p| {
            let v = read_version(&p, &["--version"]);
            (p, v)
        })
        .collect();
    select_highest_semver(candidates)
}

pub fn find_binary(name: &str) -> Option<PathBuf> {
    find_all_binaries(name).into_iter().next()
}

// ---------- Per-CLI Fresh OAuth State (tracked explicitly by Stroke) ----------

fn oauth_state_path(app_data_dir: &Path) -> PathBuf {
    app_data_dir.join("oauth-state.json")
}

pub fn load_oauth_state(app_data_dir: &Path) -> BTreeMap<String, String> {
    let path = oauth_state_path(app_data_dir);
    if let Ok(raw) = std::fs::read_to_string(path) {
        if let Ok(parsed) = serde_json::from_str::<BTreeMap<String, String>>(&raw) {
            return parsed;
        }
    }
    BTreeMap::new()
}

pub fn mark_oauth_completed(app_data_dir: &Path, cli_id: &str) -> Result<(), String> {
    std::fs::create_dir_all(app_data_dir)
        .map_err(|e| format!("Failed creating app data dir: {e}"))?;
    let mut map = load_oauth_state(app_data_dir);
    let stamp = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs().to_string())
        .unwrap_or_else(|_| "1".into());
    map.insert(cli_id.to_string(), stamp);
    let json = serde_json::to_string_pretty(&map).map_err(|e| e.to_string())?;
    std::fs::write(oauth_state_path(app_data_dir), json).map_err(|e| e.to_string())
}

pub fn clear_oauth_completed(app_data_dir: &Path, cli_id: &str) -> Result<(), String> {
    let mut map = load_oauth_state(app_data_dir);
    map.remove(cli_id);
    std::fs::create_dir_all(app_data_dir)
        .map_err(|e| format!("Failed creating app data dir: {e}"))?;
    let json = serde_json::to_string_pretty(&map).map_err(|e| e.to_string())?;
    std::fs::write(oauth_state_path(app_data_dir), json).map_err(|e| e.to_string())
}

/// Logs out of any stale session (where supported) so the next OAuth run is brand new.
pub fn logout_cli_silently(cli_id: &str) {
    let args: &[&str] = match cli_id {
        "opencode" => &["auth", "logout"],
        "kilo" => &["account", "logout"],
        "freepi" => &["logout"],
        _ => return,
    };
    let bin = spec_by_id(cli_id)
        .and_then(|spec| spec.binary_names.iter().find_map(|b| find_binary(b)));
    if let Some(bin) = bin {
        let _ = Command::new(bin)
            .args(args)
            .env("PATH", best_runtime_path())
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .status();
    } else if cli_id == "freepi" {
        // npx fallback: no local binary to run `free-pi-cli logout`, so clear stale credentials directly.
        let agent_dir = home_dir().join(".free-pi/agent");
        let _ = std::fs::remove_file(agent_dir.join("credentials.json"));
        let _ = std::fs::remove_file(agent_dir.join("pending-login.json"));
    }
}

/// Validates a Freepi `credentials.json` payload without exposing or logging the token.
/// Rejects guest trial tokens (`claims.guest == true`) and expired tokens (`claims.exp <= now_unix_secs`).
pub fn is_valid_freepi_credentials_json(raw: &str, now_unix_secs: i64) -> bool {
    let Ok(root) = serde_json::from_str::<serde_json::Value>(raw) else {
        return false;
    };
    let Some(token) = root.get("token").and_then(|v| v.as_str()) else {
        return false;
    };
    if token.trim().is_empty() {
        return false;
    }
    let mut parts = token.split('.');
    let (Some(header), Some(payload), Some(sig), None) =
        (parts.next(), parts.next(), parts.next(), parts.next())
    else {
        return false;
    };
    if header.is_empty() || payload.is_empty() || sig.is_empty() {
        return false;
    }
    let Ok(decoded) = URL_SAFE_NO_PAD.decode(payload.trim_end_matches('=')) else {
        return false;
    };
    let Ok(claims) = serde_json::from_slice::<serde_json::Value>(&decoded) else {
        return false;
    };
    let Some(obj) = claims.as_object() else {
        return false;
    };
    if obj.get("guest").and_then(|v| v.as_bool()) == Some(true) {
        return false;
    }
    if let Some(exp_val) = obj.get("exp") {
        let exp_secs = exp_val
            .as_i64()
            .or_else(|| exp_val.as_f64().filter(|f| f.is_finite()).map(|f| f as i64));
        match exp_secs {
            Some(exp) if exp > now_unix_secs => {}
            _ => return false,
        }
    }
    true
}

/// Strips common ANSI CSI, OSC, and 2-byte escape sequences for lightweight prompt matching.
pub fn strip_ansi_basic(raw: &str) -> String {
    let mut out = String::with_capacity(raw.len());
    let mut chars = raw.chars().peekable();
    while let Some(c) = chars.next() {
        if c == '\x1b' {
            match chars.peek().copied() {
                Some('[') => {
                    chars.next();
                    for nc in chars.by_ref() {
                        if ('@'..='~').contains(&nc) {
                            break;
                        }
                    }
                }
                Some(']') => {
                    chars.next();
                    while let Some(nc) = chars.next() {
                        if nc == '\x07' {
                            break;
                        }
                        if nc == '\x1b' && chars.peek() == Some(&'\\') {
                            chars.next();
                            break;
                        }
                    }
                }
                Some(_) => {
                    chars.next();
                }
                None => {}
            }
        } else {
            out.push(c);
        }
    }
    out
}

/// Returns true once `free-pi-cli --new` has passed consent / Secret Shield prompts and rendered
/// its interactive TUI editor without already being inside an OAuth sign-in screen.
pub fn freepi_ready_for_login_command(raw_output: &str) -> bool {
    let lower = strip_ansi_basic(raw_output).to_lowercase();
    let editor_pos = [
        "/help for commands",
        "try \"explain this repo\"",
        "try \"build a small web app\"",
        "try \"check disk & memory\"",
    ]
    .iter()
    .filter_map(|marker| lower.rfind(marker))
    .max();
    let Some(editor_idx) = editor_pos else {
        return false;
    };
    let tail = &lower[editor_idx..];
    let blocking_after = [
        "accept? [y/n]",
        "enable secret shield",
        "sign in to freepi",
        "confirmation code",
        "waiting for browser sign-in",
        "waiting for github",
        "github.com/login/device",
        "opening your browser to connect",
        "no browser here. open this link",
    ];
    if blocking_after.iter().any(|m| tail.contains(m)) {
        return false;
    }
    let login_already_started = [
        "sign in to freepi",
        "confirmation code",
        "waiting for browser sign-in",
        "waiting for github",
        "github.com/login/device",
        "opening your browser to connect",
        "no browser here. open this link",
    ];
    !login_already_started.iter().any(|m| lower.contains(m))
}

pub fn parse_freebuff_doctor_signed_in(output: &str) -> bool {
    let lower = output.to_lowercase();
    !lower.contains("not signed in") && lower.contains("a sign-in is saved")
}

pub fn parse_opencode_auth_list(output: &str) -> bool {
    output.lines().any(|l| {
        let t = l.trim().to_lowercase();
        if t.is_empty()
            || t.contains("no credentials")
            || t.contains("no integrations")
            || t.contains("0 credentials")
            || t.starts_with("usage:")
        {
            return false;
        }
        t.contains("stored")
    })
}

pub fn parse_kilo_account_status(output: &str) -> bool {
    let lower = output.to_lowercase();
    if lower.contains("not signed in") || lower.contains("signed out") {
        return false;
    }
    lower.contains("signed in to kilo") || lower.contains("signed in")
}

pub fn parse_oauth_success_text(output: &str) -> bool {
    let lower = output.to_lowercase();
    if lower.contains("not signed in") {
        return false;
    }
    [
        "successfully signed in",
        "you are now signed in",
        "login successful",
        "logged in as",
        "authenticated as",
        "credential saved",
        "credentials saved",
        "signed in to kilo",
        "sign-in complete",
        "type /usage to see your allowance",
        "signed in. your conversation continues",
    ]
    .iter()
    .any(|m| lower.contains(m))
}

fn non_empty_credential_file(path: &Path) -> bool {
    std::fs::metadata(path)
        .map(|m| m.is_file() && m.len() > 10)
        .unwrap_or(false)
}

fn file_modified_after(path: &Path, since: std::time::SystemTime) -> bool {
    std::fs::metadata(path)
        .and_then(|m| m.modified())
        .map(|t| t >= since)
        .unwrap_or(false)
}

/// Checks real CLI sign-in status (never reading or logging secret token contents).
pub fn detect_cli_real_auth(cli_id: &str) -> bool {
    let home = home_dir();
    match cli_id {
        "freebuff" => {
            if let Some(bin) = find_binary("freebuff") {
                if let Ok(out) = Command::new(bin)
                    .args(["doctor", "--markdown"])
                    .env("PATH", best_runtime_path())
                    .stdin(Stdio::null())
                    .stdout(Stdio::piped())
                    .stderr(Stdio::piped())
                    .output()
                {
                    let text = String::from_utf8_lossy(&out.stdout);
                    if parse_freebuff_doctor_signed_in(&text) {
                        return true;
                    }
                }
            }
            false
        }
        "opencode" => {
            let bin = spec_by_id("opencode")
                .and_then(|s| s.binary_names.iter().find_map(|b| find_binary(b)));
            if let Some(bin) = bin {
                if let Ok(out) = Command::new(bin)
                    .args(["auth", "list"])
                    .env("PATH", best_runtime_path())
                    .stdin(Stdio::null())
                    .stdout(Stdio::piped())
                    .stderr(Stdio::piped())
                    .output()
                {
                    if out.status.success() {
                        let text = String::from_utf8_lossy(&out.stdout);
                        return parse_opencode_auth_list(&text);
                    }
                }
            }
            non_empty_credential_file(&home.join(".local/share/opencode/auth.json"))
        }
        "kilo" => {
            let bin = spec_by_id("kilo")
                .and_then(|s| s.binary_names.iter().find_map(|b| find_binary(b)));
            if let Some(bin) = bin {
                if let Ok(out) = Command::new(bin)
                    .args(["account", "status"])
                    .env("PATH", best_runtime_path())
                    .stdin(Stdio::null())
                    .stdout(Stdio::piped())
                    .stderr(Stdio::piped())
                    .output()
                {
                    let combined = format!(
                        "{}\n{}",
                        String::from_utf8_lossy(&out.stdout),
                        String::from_utf8_lossy(&out.stderr)
                    );
                    let lower = combined.to_lowercase();
                    if out.status.success()
                        || lower.contains("not signed in")
                        || lower.contains("signed out")
                    {
                        return parse_kilo_account_status(&combined);
                    }
                }
            }
            non_empty_credential_file(&home.join(".local/share/kilo/auth.json"))
        }
        "freepi" => {
            let creds_path = home.join(".free-pi/agent/credentials.json");
            let Ok(raw) = std::fs::read_to_string(creds_path) else {
                return false;
            };
            let now = std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .map(|d| d.as_secs() as i64)
                .unwrap_or(0);
            is_valid_freepi_credentials_json(&raw, now)
        }
        _ => false,
    }
}

/// Checks if a credential file for a CLI changed after `since` (used to detect fresh re-auth).
pub fn cli_auth_file_updated_since(cli_id: &str, since: std::time::SystemTime) -> bool {
    let home = home_dir();
    let paths: Vec<PathBuf> = match cli_id {
        "freebuff" => vec![
            home.join(".config/freebuff-desktop/state.json.auth-secrets.json"),
            home.join(".config/freebuff/auth.json"),
            home.join(".freebuff/auth.json"),
        ],
        "opencode" => vec![home.join(".local/share/opencode/auth.json")],
        "kilo" => vec![home.join(".local/share/kilo/auth.json")],
        "freepi" => vec![home.join(".free-pi/agent/credentials.json")],
        _ => vec![],
    };
    paths.iter().any(|p| file_modified_after(p, since))
}

#[cfg(unix)]
fn is_executable(p: &Path) -> bool {
    use std::os::unix::fs::PermissionsExt;
    p.is_file()
        && std::fs::metadata(p)
            .map(|m| m.permissions().mode() & 0o111 != 0)
            .unwrap_or(false)
}

#[cfg(not(unix))]
fn is_executable(p: &Path) -> bool {
    p.is_file()
}

fn read_version(bin: &Path, args: &[&str]) -> Option<String> {
    let output = Command::new(bin)
        .args(args)
        .env("PATH", augmented_path())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .output()
        .ok()?;
    let text = if output.stdout.is_empty() {
        String::from_utf8_lossy(&output.stderr).to_string()
    } else {
        String::from_utf8_lossy(&output.stdout).to_string()
    };
    let line = text.lines().find(|l| !l.trim().is_empty())?.trim().to_string();
    Some(if line.len() > 64 { line[..64].to_string() } else { line })
}

pub fn best_runtime_path() -> String {
    let base = augmented_path();
    let Some((best_node, _)) = find_best_node() else {
        return base;
    };
    let Some(best_dir) = best_node.parent() else {
        return base;
    };
    let mut ordered = vec![best_dir.to_path_buf()];
    let mut seen = HashSet::new();
    seen.insert(best_dir.to_string_lossy().to_string());
    for p in std::env::split_paths(&base) {
        let key = p.to_string_lossy().to_string();
        if seen.insert(key) {
            ordered.push(p);
        }
    }
    std::env::join_paths(ordered)
        .unwrap_or_else(|_| std::env::var_os("PATH").unwrap_or_default())
        .to_string_lossy()
        .to_string()
}

pub fn find_companion_binary(node_bin: &Path, name: &str) -> Option<PathBuf> {
    if let Some(dir) = node_bin.parent() {
        #[cfg(target_os = "windows")]
        let exts = [".cmd", ".exe", ".bat", ""];
        #[cfg(not(target_os = "windows"))]
        let exts = [""];
        for ext in exts {
            let candidate = dir.join(format!("{name}{ext}"));
            if is_executable(&candidate) {
                return Some(candidate);
            }
        }
    }
    find_binary(name)
}

pub fn detect_environment_with_auth(app_data_dir: Option<&Path>) -> RuntimeEnvironment {
    let best_node = find_best_node();
    let (node_bin, node_version) = match best_node {
        Some((p, v)) => (Some(p), v),
        None => (None, None),
    };
    let npm_bin = node_bin
        .as_deref()
        .and_then(|n| find_companion_binary(n, "npm"))
        .or_else(|| find_binary("npm"));
    let npx_bin = node_bin
        .as_deref()
        .and_then(|n| find_companion_binary(n, "npx"))
        .or_else(|| find_binary("npx"));
    let git_bin = find_binary("git");
    let brew_bin = find_binary("brew");
    let winget_bin = find_binary("winget");

    let npm_version = npm_bin.as_deref().and_then(|p| read_version(p, &["--version"]));
    let node_meets_freepi = meets_version(node_version.as_deref(), FREEPI_MIN_NODE);
    let node_is_latest_lts = meets_version(node_version.as_deref(), (RECOMMENDED_NODE_MAJOR, 0, 0));
    let oauth_map = app_data_dir.map(load_oauth_state).unwrap_or_default();

    let clis: Vec<CliStatus> = cli_specs()
        .into_iter()
        .map(|spec| {
            let found = spec.binary_names.iter().find_map(|b| find_binary(b));
            let version = found.as_deref().and_then(|p| read_version(p, &["--version"]));
            let is_freepi = spec.id == "freepi";
            let is_installed = found.is_some();
            // Always verify real CLI auth status so logged-out, guest, or expired sessions never stick as Ready.
            let authenticated = is_installed && detect_cli_real_auth(&spec.id);
            if let Some(dir) = app_data_dir {
                if authenticated {
                    if !oauth_map.contains_key(&spec.id) {
                        let _ = mark_oauth_completed(dir, &spec.id);
                    }
                } else if oauth_map.contains_key(&spec.id) {
                    let _ = clear_oauth_completed(dir, &spec.id);
                }
            }
            CliStatus {
                id: spec.id,
                name: spec.name,
                npm_package: spec.npm_package,
                role: spec.role,
                description: spec.description,
                installed: is_installed,
                authenticated,
                binary_path: found.map(|p| p.to_string_lossy().to_string()),
                version,
                config_path: spec.config_path,
                skills_path: spec.skills_path,
                docs_url: spec.docs_url,
                login_command: spec.login_command,
                has_npx_fallback: spec.fallback_npx.is_some(),
                min_node_version: if is_freepi {
                    Some("22.15.0".into())
                } else {
                    Some("20.0.0".into())
                },
                node_compatible: if is_freepi {
                    node_meets_freepi
                } else {
                    meets_version(node_version.as_deref(), (20, 0, 0))
                },
            }
        })
        .collect();

    RuntimeEnvironment {
        os: std::env::consts::OS.to_string(),
        arch: std::env::consts::ARCH.to_string(),
        node_installed: node_bin.is_some(),
        node_version,
        node_path: node_bin.map(|p| p.to_string_lossy().to_string()),
        node_meets_freepi,
        node_is_latest_lts,
        npm_installed: npm_bin.is_some(),
        npm_version,
        npm_path: npm_bin.map(|p| p.to_string_lossy().to_string()),
        npx_path: npx_bin.map(|p| p.to_string_lossy().to_string()),
        git_installed: git_bin.is_some(),
        brew_installed: brew_bin.is_some(),
        winget_installed: winget_bin.is_some(),
        clis,
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct InstallLogEvent {
    pub target: String,
    pub line: String,
    pub done: bool,
    pub ok: Option<bool>,
}

fn spawn_and_drain(
    app: &AppHandle,
    target: &str,
    mut cmd: Command,
) -> Result<std::process::ExitStatus, String> {
    cmd.env("PATH", best_runtime_path())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());

    let mut child = cmd
        .spawn()
        .map_err(|e| format!("Failed spawning installer for {target}: {e}"))?;

    // Drain stdout and stderr concurrently so OS pipes can never deadlock.
    let stdout = child.stdout.take();
    let stderr = child.stderr.take();

    let app_out = app.clone();
    let target_out = target.to_string();
    let out_handle = thread::spawn(move || {
        if let Some(pipe) = stdout {
            for line in BufReader::new(pipe).lines().flatten() {
                if !line.trim().is_empty() {
                    let _ = app_out.emit(
                        "setup:log",
                        InstallLogEvent {
                            target: target_out.clone(),
                            line,
                            done: false,
                            ok: None,
                        },
                    );
                }
            }
        }
    });

    let app_err = app.clone();
    let target_err = target.to_string();
    let err_handle = thread::spawn(move || {
        if let Some(pipe) = stderr {
            for line in BufReader::new(pipe).lines().flatten() {
                if !line.trim().is_empty() {
                    let _ = app_err.emit(
                        "setup:log",
                        InstallLogEvent {
                            target: target_err.clone(),
                            line,
                            done: false,
                            ok: None,
                        },
                    );
                }
            }
        }
    });

    let status = child
        .wait()
        .map_err(|e| format!("Failed waiting for {target} installer: {e}"))?;
    let _ = out_handle.join();
    let _ = err_handle.join();
    Ok(status)
}

/// Strictly installs only allowlisted npm packages for our 4 CLIs and enforces Node minimum version.
pub fn install_cli(app: &AppHandle, cli_id: &str) -> Result<CliStatus, String> {
    let spec = spec_by_id(cli_id).ok_or_else(|| format!("Unknown CLI id: {cli_id}"))?;
    let (node_bin, node_ver) = find_best_node().ok_or_else(|| {
        "Node.js was not found. Install the latest Node.js (22.15+ / 24 LTS) and retry.".to_string()
    })?;

    if cli_id == "freepi" && !meets_version(node_ver.as_deref(), FREEPI_MIN_NODE) {
        return Err(format!(
            "Freepi requires Node.js 22.15.0 or newer (found {}).",
            node_ver.unwrap_or_else(|| "unknown".into())
        ));
    }

    let npm_bin = find_companion_binary(&node_bin, "npm").ok_or_else(|| {
        "npm was not found alongside Node.js. Install the latest Node.js and retry.".to_string()
    })?;

    let _ = app.emit(
        "setup:log",
        InstallLogEvent {
            target: cli_id.to_string(),
            line: format!("Installing {} via npm install -g {}@latest ...", spec.name, spec.npm_package),
            done: false,
            ok: None,
        },
    );

    let pkg_latest = format!("{}@latest", spec.npm_package);
    let mut cmd = Command::new(&npm_bin);
    cmd.args(["install", "-g", "--no-audit", "--no-fund", &pkg_latest]);

    let status = spawn_and_drain(app, cli_id, cmd)?;
    if !status.success() {
        let msg = format!("npm install -g {pkg_latest} exited with {status}");
        let _ = app.emit(
            "setup:log",
            InstallLogEvent {
                target: cli_id.to_string(),
                line: msg.clone(),
                done: true,
                ok: Some(false),
            },
        );
        return Err(msg);
    }

    let env = detect_environment();
    let updated = env
        .clis
        .into_iter()
        .find(|c| c.id == cli_id)
        .ok_or_else(|| "CLI metadata disappeared after install".to_string())?;
    let _ = app.emit(
        "setup:log",
        InstallLogEvent {
            target: cli_id.to_string(),
            line: format!(
                "{} ready ({})",
                spec.name,
                updated.version.clone().unwrap_or_else(|| "installed".into())
            ),
            done: true,
            ok: Some(true),
        },
    );
    Ok(updated)
}

/// Upgrades/installs the latest Node.js using Homebrew (macOS) or winget (Windows).
pub fn upgrade_node_latest(app: &AppHandle) -> Result<RuntimeEnvironment, String> {
    #[cfg(target_os = "macos")]
    {
        let brew = find_binary("brew").ok_or_else(|| {
            "Homebrew not found. Please install latest Node.js from https://nodejs.org.".to_string()
        })?;
        let has_node = find_binary("node").is_some();
        let mut cmd = Command::new(&brew);
        if has_node {
            cmd.args(["upgrade", "node"]);
        } else {
            cmd.args(["install", "node"]);
        }
        let status = spawn_and_drain(app, "node", cmd)?;
        if !status.success() {
            return Err(format!("Homebrew node install/upgrade failed ({status})."));
        }
    }
    #[cfg(target_os = "windows")]
    {
        let winget = find_binary("winget").ok_or_else(|| {
            "winget not found. Please install latest Node.js from https://nodejs.org.".to_string()
        })?;
        let mut cmd = Command::new(&winget);
        cmd.args([
            "install",
            "--id",
            "OpenJS.NodeJS",
            "--exact",
            "--accept-source-agreements",
            "--accept-package-agreements",
        ]);
        let status = spawn_and_drain(app, "node", cmd)?;
        if !status.success() {
            return Err(format!("winget Node.js install failed ({status})."));
        }
    }
    #[cfg(target_os = "linux")]
    {
        let _ = app;
        Err("On Linux, install the latest Node.js (24+) from https://nodejs.org or via your package manager / nvm.".into())
    }
    #[cfg(not(target_os = "linux"))]
    {
        Ok(detect_environment())
    }
}

/// Resolves the command line to launch a CLI inside a PTY, enforcing Freepi Node version minimum.
pub fn resolve_cli_launch(cli_id: &str) -> Result<(String, Vec<String>), String> {
    let spec = spec_by_id(cli_id).ok_or_else(|| format!("Unknown CLI: {cli_id}"))?;
    if cli_id == "freepi" {
        let node_ver = find_best_node().and_then(|(_, v)| v);
        if !meets_version(node_ver.as_deref(), FREEPI_MIN_NODE) {
            return Err(format!(
                "Freepi requires Node.js 22.15+ (found {}).",
                node_ver.unwrap_or_else(|| "missing".into())
            ));
        }
    }
    if let Some(bin) = spec.binary_names.iter().find_map(|b| find_binary(b)) {
        return Ok((bin.to_string_lossy().to_string(), vec![]));
    }
    if let Some(pkg) = spec.fallback_npx {
        let npx = find_best_node()
            .and_then(|(n, _)| find_companion_binary(&n, "npx"))
            .or_else(|| find_binary("npx"));
        if let Some(npx_bin) = npx {
            return Ok((npx_bin.to_string_lossy().to_string(), vec!["-y".into(), pkg]));
        }
    }
    Err(format!("{} is not installed yet. Install {} first.", spec.name, spec.npm_package))
}

pub fn detect_environment() -> RuntimeEnvironment {
    detect_environment_with_auth(None)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_node_semver_and_enforces_freepi_minimum() {
        assert_eq!(parse_node_semver("v22.15.0"), Some((22, 15, 0)));
        assert_eq!(parse_node_semver("v24.1.2-nightly.0"), Some((24, 1, 2)));
        assert!(!meets_version(Some("v20.18.0"), FREEPI_MIN_NODE));
        assert!(!meets_version(Some("v22.14.9"), FREEPI_MIN_NODE));
        assert!(meets_version(Some("v22.15.0"), FREEPI_MIN_NODE));
        assert!(meets_version(Some("v24.2.0"), FREEPI_MIN_NODE));
    }

    #[test]
    fn picks_highest_semver_node_across_multiple_installs() {
        let picked = select_highest_semver(vec![
            (PathBuf::from("/Users/a/.local/node/bin/node"), Some("v20.18.0".into())),
            (PathBuf::from("/Users/a/homebrew/opt/node@22/bin/node"), Some("v22.24.0".into())),
            (PathBuf::from("/usr/local/bin/node"), Some("v18.20.0".into())),
        ]);
        assert_eq!(picked.unwrap().1.as_deref(), Some("v22.24.0"));
    }

    #[test]
    fn validates_freepi_jwt_credentials_without_accepting_guest_or_expired() {
        let now: i64 = 1_800_000_000;
        let make_creds = |claims_json: &str, pad: bool| {
            let header = URL_SAFE_NO_PAD.encode(r#"{"alg":"HS256","typ":"JWT"}"#);
            let payload = if pad {
                base64::engine::general_purpose::URL_SAFE.encode(claims_json)
            } else {
                URL_SAFE_NO_PAD.encode(claims_json)
            };
            let jwt = format!("{header}.{payload}.signature_part");
            serde_json::json!({ "token": jwt, "issuer": "https://api.freepi.ai" }).to_string()
        };

        assert!(is_valid_freepi_credentials_json(
            &make_creds(r#"{"sub":"u_123","iat":1799999000,"exp":1800003600}"#, false),
            now
        ));
        assert!(is_valid_freepi_credentials_json(
            &make_creds(r#"{"sub":"u_123","guest":false,"exp":1800000001}"#, true),
            now
        ));
        assert!(is_valid_freepi_credentials_json(
            &make_creds(r#"{"sub":"u_123","iat":1799999000}"#, false),
            now
        ));
        assert!(!is_valid_freepi_credentials_json(
            &make_creds(r#"{"sub":"g_1","guest":true,"exp":1800003600}"#, false),
            now
        ));
        assert!(!is_valid_freepi_credentials_json(
            &make_creds(r#"{"sub":"u_123","exp":1800000000}"#, false),
            now
        ));
        assert!(!is_valid_freepi_credentials_json(
            &make_creds(r#"{"sub":"u_123","exp":1799999999}"#, false),
            now
        ));
        assert!(!is_valid_freepi_credentials_json(
            &make_creds(r#"{"sub":"u_123","exp":"soon"}"#, false),
            now
        ));
        assert!(!is_valid_freepi_credentials_json(
            &make_creds(r#"{"sub":"u_123","exp":null}"#, false),
            now
        ));
        assert!(!is_valid_freepi_credentials_json("{}", now));
        assert!(!is_valid_freepi_credentials_json(r#"{"token":""}"#, now));
        assert!(!is_valid_freepi_credentials_json(r#"{"token":"not-a-jwt"}"#, now));
        assert!(!is_valid_freepi_credentials_json(r#"{"token":"a..c"}"#, now));
        assert!(!is_valid_freepi_credentials_json("not json at all", now));
    }

    #[test]
    fn parses_real_cli_auth_outputs_accurately() {
        let freebuff_real = "\
## Freebuff diagnostics

- Freebuff CLI 0.2.39 on darwin arm64
- Scanned 2026-12-27T16:23:35.373Z in 1.8 s, paths redacted
- 3 warnings found.

### Warning: A file was locked by another program

`log.file-busy` (environment)

### Warning: Memory is almost full (0.1 GB free)

`system.memory-low` (system)

### Note: 3 Node installs on your PATH

`node.several` (install)

### Passed

- A sign-in is saved
- Your clock is in sync
- Enough disk space
- Git is installed
";
        assert!(parse_freebuff_doctor_signed_in(freebuff_real));
        assert!(!parse_freebuff_doctor_signed_in("### Warnings\n- Not signed in\n"));
        assert!(parse_opencode_auth_list(
            "GitHub Copilot  GitHub Copilot              stored\nOpenCode        dev@example.com  stored\n"
        ));
        assert!(!parse_opencode_auth_list("No credentials stored\n"));
        assert!(parse_kilo_account_status("Signed in to Kilo\nSelected account: Personal\n"));
        assert!(!parse_kilo_account_status("Not signed in to Kilo\n"));
        assert!(parse_oauth_success_text("You are now signed in as dev!"));
        assert!(parse_oauth_success_text(
            "Signed in as @dev. Type /usage to see your allowance and credits."
        ));
        assert!(parse_oauth_success_text(
            "Signed in. Your conversation continues — full daily allowance is unlocked."
        ));
    }

    #[test]
    fn detects_freepi_ready_for_login_command_safely() {
        let consent = "Freepi is free. In exchange, we show you ads.\nAccept? [y/N] ";
        assert!(!freepi_ready_for_login_command(consent));
        let shield = "● Secret Shield · local privacy\n  Enter / Y Enable Secret Shield\n";
        assert!(!freepi_ready_for_login_command(shield));
        let guest_tui = format!(
            "{consent}\nYou're on a short guest trial — ads pay for it.\n\x1b[2mTry \"explain this repo\" · /help for commands\x1b[0m\n"
        );
        assert!(freepi_ready_for_login_command(&guest_tui));
        let already_login = format!(
            "{guest_tui}\nSign in to Freepi\nConfirmation code: ABCD-1234\n"
        );
        assert!(!freepi_ready_for_login_command(&already_login));
        let fallback_login = "Sign in to Freepi with GitHub\nWaiting for GitHub…\n";
        assert!(!freepi_ready_for_login_command(fallback_login));
        assert_eq!(
            cli_specs().into_iter().find(|s| s.id == "freepi").unwrap().login_command,
            vec!["free-pi-cli".to_string(), "--new".to_string()]
        );
    }
}
