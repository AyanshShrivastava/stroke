use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::io::{BufRead, BufReader};
use tauri::{AppHandle, Emitter};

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
    pub binary_path: Option<String>,
    pub version: Option<String>,
    pub config_path: String,
    pub skills_path: String,
    pub docs_url: String,
    pub login_command: Vec<String>,
    pub has_npx_fallback: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RuntimeEnvironment {
    pub os: String,
    pub arch: String,
    pub node_installed: bool,
    pub node_version: Option<String>,
    pub node_path: Option<String>,
    pub npm_installed: bool,
    pub npm_version: Option<String>,
    pub npm_path: Option<String>,
    pub npx_path: Option<String>,
    pub git_installed: bool,
    pub clis: Vec<CliStatus>,
}

pub fn home_dir() -> PathBuf {
    dirs::home_dir().unwrap_or_else(|| PathBuf::from("."))
}

pub fn cli_specs() -> Vec<CliSpec> {
    let home = home_dir();
    let freebuff_cfg = home.join(".agents").join("mcp.json").to_string_lossy().to_string();
    let agents_skills = home.join(".agents").join("skills").to_string_lossy().to_string();
    let opencode_cfg = home.join(".config").join("opencode").join("opencode.json").to_string_lossy().to_string();
    let opencode_skills = home.join(".config").join("opencode").join("skills").to_string_lossy().to_string();
    let freepi_cfg = home.join(".free-pi").join("agent").join("mcp.json").to_string_lossy().to_string();
    let kilo_cfg = home.join(".config").join("kilo").join("kilo.jsonc").to_string_lossy().to_string();
    let kilo_skills = home.join(".config").join("kilo").join("skills").to_string_lossy().to_string();

    vec![
        CliSpec {
            id: "freebuff".into(),
            name: "Freebuff".into(),
            npm_package: "freebuff".into(),
            binary_names: vec!["freebuff".into()],
            description: "Primary lead agent — answers simple prompts directly and escalates complex tasks into the A2A peer team.".into(),
            role: "Lead Router & Fast Builder".into(),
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
            description: "MIT terminal coding agent with rotating free hosted models, 200+ providers, and local model support.".into(),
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
            description: "MIT terminal-first agent with free-tier DeepSeek allowances and Streamable HTTP MCP support.".into(),
            role: "Systems & Game-Logic Peer".into(),
            config_path: freepi_cfg,
            skills_path: agents_skills,
            login_command: vec!["free-pi-cli".into()],
            docs_url: "https://freepi.ai/download".into(),
            fallback_npx: Some("free-pi-cli@latest".into()),
        },
        CliSpec {
            id: "kilo".into(),
            name: "Kilo".into(),
            npm_package: "@kilocode/cli".into(),
            binary_names: vec!["kilo".into(), "kilocode".into()],
            description: "Open-source CLI/IDE agent with Kilo Auto Free routing and BYOK/multi-provider workflows.".into(),
            role: "Architect & QA Verifier".into(),
            config_path: kilo_cfg,
            skills_path: kilo_skills,
            login_command: vec!["kilo".into(), "auth".into()],
            docs_url: "https://kilo.ai".into(),
            fallback_npx: None,
        },
    ]
}

pub fn spec_by_id(id: &str) -> Option<CliSpec> {
    cli_specs().into_iter().find(|s| s.id == id)
}

/// Builds an augmented PATH string so GUI-launched apps find Homebrew, nvm, volta, fnm, mise, local node, and npm globals.
pub fn augmented_path() -> String {
    let mut dirs: Vec<PathBuf> = Vec::new();
    let mut seen: HashSet<String> = HashSet::new();

    let mut push_dir = |p: PathBuf| {
        let s = p.to_string_lossy().to_string();
        if !s.is_empty() && seen.insert(s) && p.exists() {
            dirs.push(p);
        }
    };

    if let Some(current) = std::env::var_os("PATH") {
        for p in std::env::split_paths(&current) {
            push_dir(p);
        }
    }

    let home = home_dir();
    #[cfg(not(target_os = "windows"))]
    {
        for rel in [
            ".local/bin",
            ".local/node/bin",
            ".npm-global/bin",
            ".volta/bin",
            ".bun/bin",
            ".asdf/shims",
            ".local/share/mise/shims",
            ".opencode/bin",
        ] {
            push_dir(home.join(rel));
        }
        // Scan nvm node versions (newest first)
        let nvm_versions = home.join(".nvm/versions/node");
        if let Ok(entries) = std::fs::read_dir(nvm_versions) {
            let mut vers: Vec<PathBuf> = entries
                .flatten()
                .map(|e| e.path().join("bin"))
                .filter(|p| p.exists())
                .collect();
            vers.sort();
            vers.reverse();
            for p in vers {
                push_dir(p);
            }
        }
        for abs in [
            "/opt/homebrew/bin",
            "/usr/local/bin",
            "/usr/bin",
            "/bin",
            "/usr/sbin",
            "/sbin",
        ] {
            push_dir(PathBuf::from(abs));
        }
        push_dir(home.join("homebrew/bin"));
    }

    #[cfg(target_os = "windows")]
    {
        if let Ok(appdata) = std::env::var("APPDATA") {
            push_dir(PathBuf::from(appdata).join("npm"));
        }
        if let Ok(local) = std::env::var("LOCALAPPDATA") {
            push_dir(PathBuf::from(&local).join("Programs").join("nodejs"));
            push_dir(PathBuf::from(&local).join("Volta").join("bin"));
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

pub fn find_binary(name: &str) -> Option<PathBuf> {
    let path_var = augmented_path();
    #[cfg(target_os = "windows")]
    let exts = vec![".cmd", ".exe", ".bat", ""];
    #[cfg(not(target_os = "windows"))]
    let exts = vec![""];

    for dir in std::env::split_paths(&path_var) {
        for ext in &exts {
            let candidate = dir.join(format!("{name}{ext}"));
            if is_executable(&candidate) {
                return Some(candidate);
            }
        }
    }
    None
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
    let mut cmd = Command::new(bin);
    cmd.args(args)
        .env("PATH", augmented_path())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    let output = cmd.output().ok()?;
    let text = if output.stdout.is_empty() {
        String::from_utf8_lossy(&output.stderr).to_string()
    } else {
        String::from_utf8_lossy(&output.stdout).to_string()
    };
    let line = text.lines().find(|l| !l.trim().is_empty())?.trim().to_string();
    if line.len() > 64 {
        Some(line[..64].to_string())
    } else {
        Some(line)
    }
}

pub fn detect_environment() -> RuntimeEnvironment {
    let node_bin = find_binary("node");
    let npm_bin = find_binary("npm");
    let npx_bin = find_binary("npx");
    let git_bin = find_binary("git");

    let node_version = node_bin.as_deref().and_then(|p| read_version(p, &["--version"]));
    let npm_version = npm_bin.as_deref().and_then(|p| read_version(p, &["--version"]));

    let clis = cli_specs()
        .into_iter()
        .map(|spec| {
            let found = spec.binary_names.iter().find_map(|b| find_binary(b));
            let version = found.as_deref().and_then(|p| read_version(p, &["--version"]));
            CliStatus {
                id: spec.id,
                name: spec.name,
                npm_package: spec.npm_package,
                role: spec.role,
                description: spec.description,
                installed: found.is_some(),
                binary_path: found.map(|p| p.to_string_lossy().to_string()),
                version,
                config_path: spec.config_path,
                skills_path: spec.skills_path,
                docs_url: spec.docs_url,
                login_command: spec.login_command,
                has_npx_fallback: spec.fallback_npx.is_some(),
            }
        })
        .collect();

    RuntimeEnvironment {
        os: std::env::consts::OS.to_string(),
        arch: std::env::consts::ARCH.to_string(),
        node_installed: node_bin.is_some(),
        node_version,
        node_path: node_bin.map(|p| p.to_string_lossy().to_string()),
        npm_installed: npm_bin.is_some(),
        npm_version,
        npm_path: npm_bin.map(|p| p.to_string_lossy().to_string()),
        npx_path: npx_bin.map(|p| p.to_string_lossy().to_string()),
        git_installed: git_bin.is_some(),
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

/// Strictly installs only allowlisted npm packages for our 4 CLIs — never arbitrary strings.
pub fn install_cli(app: &AppHandle, cli_id: &str) -> Result<CliStatus, String> {
    let spec = spec_by_id(cli_id).ok_or_else(|| format!("Unknown CLI id: {cli_id}"))?;
    let npm_bin = find_binary("npm").ok_or_else(|| {
        "Node.js / npm was not found on this computer. Install Node.js 20+ from https://nodejs.org and click Retry.".to_string()
    })?;

    let emit_line = |line: String, done: bool, ok: Option<bool>| {
        let _ = app.emit(
            "setup:log",
            InstallLogEvent {
                target: cli_id.to_string(),
                line,
                done,
                ok,
            },
        );
    };

    emit_line(format!("Installing {} via npm install -g {} ...", spec.name, spec.npm_package), false, None);

    let mut cmd = Command::new(&npm_bin);
    cmd.args(["install", "-g", "--no-audit", "--no-fund", &spec.npm_package])
        .env("PATH", augmented_path())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());

    let mut child = cmd
        .spawn()
        .map_err(|e| format!("Failed to spawn npm for {}: {e}", spec.name))?;

    if let Some(stdout) = child.stdout.take() {
        for line in BufReader::new(stdout).lines().flatten() {
            if !line.trim().is_empty() {
                emit_line(line, false, None);
            }
        }
    }
    if let Some(stderr) = child.stderr.take() {
        for line in BufReader::new(stderr).lines().flatten() {
            if !line.trim().is_empty() {
                emit_line(line, false, None);
            }
        }
    }

    let status = child
        .wait()
        .map_err(|e| format!("Failed waiting for npm install ({}): {e}", spec.name))?;

    if !status.success() {
        let msg = format!("npm install -g {} exited with {}", spec.npm_package, status);
        emit_line(msg.clone(), true, Some(false));
        return Err(msg);
    }

    let env = detect_environment();
    let updated = env
        .clis
        .into_iter()
        .find(|c| c.id == cli_id)
        .ok_or_else(|| "CLI metadata disappeared after install".to_string())?;
    emit_line(
        format!(
            "{} ready ({})",
            spec.name,
            updated.version.clone().unwrap_or_else(|| "installed".into())
        ),
        true,
        Some(true),
    );
    Ok(updated)
}

/// Resolves the command line to launch a CLI inside a PTY, preferring global install and falling back to npx for Freepi.
pub fn resolve_cli_launch(cli_id: &str) -> Result<(String, Vec<String>), String> {
    let spec = spec_by_id(cli_id).ok_or_else(|| format!("Unknown CLI: {cli_id}"))?;
    if let Some(bin) = spec.binary_names.iter().find_map(|b| find_binary(b)) {
        return Ok((bin.to_string_lossy().to_string(), vec![]));
    }
    if let Some(pkg) = spec.fallback_npx {
        if let Some(npx) = find_binary("npx") {
            return Ok((npx.to_string_lossy().to_string(), vec!["-y".into(), pkg]));
        }
    }
    Err(format!("{} is not installed yet. Run Setup to install {}.", spec.name, spec.npm_package))
}
