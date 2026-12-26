use crate::cli_manager::home_dir;
use regex::Regex;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use walkdir::WalkDir;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SkillSummary {
    pub id: String,
    pub name: String,
    pub description: String,
    pub category: String,
    pub has_scripts: bool,
    pub has_refs: bool,
    pub size_bytes: u64,
    pub source: String, // "bundled" | "local" | "custom"
    pub path: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SkillSyncReport {
    pub total_skills: usize,
    pub targets: Vec<SkillTargetStatus>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SkillTargetStatus {
    pub client_name: String,
    pub path: String,
    pub synced_count: usize,
    pub ok: bool,
    pub message: String,
}

#[derive(Deserialize)]
struct ManifestFile {
    skills: Vec<ManifestSkill>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct ManifestSkill {
    id: String,
    name: String,
    description: String,
    category: String,
    has_scripts: bool,
    has_refs: bool,
    size_bytes: u64,
}

pub fn resolve_bundled_skills_dir(resource_dir: &Path) -> PathBuf {
    let bundled = resource_dir.join("skills");
    if bundled.exists() {
        return bundled;
    }
    let dev = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../skills");
    if dev.exists() {
        return dev;
    }
    bundled
}

pub fn skill_target_dirs() -> Vec<(&'static str, PathBuf)> {
    let home = home_dir();
    vec![
        ("Freebuff & Freepi", home.join(".agents").join("skills")),
        ("OpenCode", home.join(".config").join("opencode").join("skills")),
        // Documented Kilo global skills directory (Kilo also discovers ~/.agents/skills)
        ("Kilo", home.join(".kilo").join("skills")),
    ]
}

fn validate_skill_id(id: &str) -> Result<String, String> {
    let trimmed = id.trim();
    let re = Regex::new(r"^[a-zA-Z0-9][a-zA-Z0-9._-]{0,120}$").unwrap();
    if !re.is_match(trimmed) || trimmed.contains("..") {
        return Err("Invalid skill ID.".into());
    }
    Ok(trimmed.to_string())
}

fn classify_skill(id: &str, desc: &str) -> String {
    let lid = id.to_lowercase();
    let ldesc = desc.to_lowercase();

    if lid.starts_with("roblox") || lid.starts_with("fwjelaa") || lid.starts_with("woken")
        || lid.starts_with("animate-roblox") || lid.starts_with("create-roblox")
        || lid.starts_with("scenario-roblox") || lid.starts_with("universal-r15")
        || lid.starts_with("universal-r6") || lid.starts_with("stud-") || lid == "studify"
    {
        return "Roblox".into();
    }
    if lid.starts_with("blender") || lid.starts_with("scenario-blender") || lid == "text-to-blender" {
        return "Blender".into();
    }
    if lid.starts_with("tauri") {
        return "Desktop & Tauri".into();
    }
    if lid.starts_with("unity") || lid.starts_with("godot") || lid.starts_with("unreal") || lid.starts_with("threejs") {
        return "Engines".into();
    }
    if lid.starts_with("genre-") || lid.starts_with("game-") || lid.starts_with("make-")
        || lid.contains("voxel") || lid.contains("pixel-art") || lid.contains("hd-2d") || lid.contains("isometric")
    {
        return "Game Design".into();
    }
    if lid.contains("security") || lid.contains("xss") || lid.contains("sql-injection")
        || lid.contains("exploit") || lid.contains("vuln") || lid.contains("threat")
        || lid.contains("secret") || lid.contains("sast") || lid.contains("auth")
    {
        return "Security".into();
    }
    if lid.contains("animation") || lid.contains("rigging") || lid.contains("vfx")
        || lid.contains("shader") || lid.contains("lighting") || lid.contains("texture")
        || lid.contains("sculpt") || lid.contains("retopo") || lid.contains("uv-workflow")
        || lid.contains("cinematic") || lid.contains("character") || lid.contains("creature")
        || lid.contains("horror") || lid.contains("style") || lid.contains("mood")
    {
        return "3D & Art".into();
    }
    if lid.contains("ui") || lid.contains("ux") || lid.contains("tailwind")
        || lid.contains("react") || lid.contains("frontend") || lid.contains("figma")
        || lid.contains("css") || lid.contains("accessibility")
    {
        return "UI & Web".into();
    }
    if lid.contains("backend") || lid.contains("api") || lid.contains("database")
        || lid.contains("postgres") || lid.contains("cloudflare") || lid.contains("vercel")
        || lid.contains("node") || lid.contains("python") || lid.contains("rust")
        || lid.contains("typescript") || lid.contains("docker") || lid.contains("uv-package")
    {
        return "Backend & Infra".into();
    }
    if ldesc.contains("roblox") || ldesc.contains("luau") {
        return "Roblox".into();
    }
    if ldesc.contains("blender") {
        return "Blender".into();
    }
    "Workflow & AI".into()
}

fn parse_frontmatter(md: &str) -> (String, String) {
    if !md.starts_with("---") {
        let first = md
            .lines()
            .find(|l| !l.trim().is_empty() && !l.starts_with('#'))
            .unwrap_or("Specialized agent skill.")
            .trim();
        return (String::new(), first.chars().take(240).collect());
    }
    let rest = &md[3..];
    let Some(end) = rest.find("\n---") else {
        return (String::new(), String::new());
    };
    let fm = &rest[..end];
    let mut name = String::new();
    let mut desc = String::new();
    for line in fm.lines() {
        if let Some(v) = line.strip_prefix("name:") {
            name = unquote_yaml(v.trim());
        } else if let Some(v) = line.strip_prefix("description:") {
            desc = unquote_yaml(v.trim());
        }
    }
    (name, desc.chars().take(320).collect())
}

fn unquote_yaml(raw: &str) -> String {
    if raw.starts_with('"') && raw.ends_with('"') {
        if let Ok(s) = serde_json::from_str::<String>(raw) {
            return s;
        }
    }
    raw.trim_matches('"').trim_matches('\'').to_string()
}

fn format_custom_skill_md(name: &str, description: &str, body: &str) -> String {
    // JSON double-quoted scalars are valid YAML 1.2 strings and safely escape colons, quotes, newlines, and brackets.
    let q_name = serde_json::to_string(name.trim()).unwrap_or_else(|_| "\"Custom Skill\"".into());
    let q_desc = serde_json::to_string(description.trim()).unwrap_or_else(|_| "\"Custom skill.\"".into());
    format!("---\nname: {q_name}\ndescription: {q_desc}\n---\n\n{}\n", body.trim())
}

pub fn list_skills(resource_dir: &Path) -> Vec<SkillSummary> {
    let mut map: HashMap<String, SkillSummary> = HashMap::new();
    let bundled_dir = resolve_bundled_skills_dir(resource_dir);

    let manifest_path = bundled_dir.join("manifest.json");
    if let Ok(raw) = std::fs::read_to_string(&manifest_path) {
        if let Ok(parsed) = serde_json::from_str::<ManifestFile>(&raw) {
            for s in parsed.skills {
                let p = bundled_dir.join(&s.id);
                map.insert(
                    s.id.clone(),
                    SkillSummary {
                        id: s.id,
                        name: s.name,
                        description: s.description,
                        category: s.category,
                        has_scripts: s.has_scripts,
                        has_refs: s.has_refs,
                        size_bytes: s.size_bytes,
                        source: "bundled".into(),
                        path: p.to_string_lossy().to_string(),
                    },
                );
            }
        }
    }

    let local_dir = home_dir().join(".agents").join("skills");
    if let Ok(entries) = std::fs::read_dir(&local_dir) {
        for entry in entries.flatten() {
            let p = entry.path();
            let id = entry.file_name().to_string_lossy().to_string();
            if id.starts_with('.') || map.contains_key(&id) {
                continue;
            }
            let skill_md = p.join("SKILL.md");
            if !skill_md.is_file() {
                continue;
            }
            let md = std::fs::read_to_string(&skill_md).unwrap_or_default();
            let (name, description) = parse_frontmatter(&md);
            let category = classify_skill(&id, &description);
            map.insert(
                id.clone(),
                SkillSummary {
                    id: id.clone(),
                    name: if name.is_empty() { id } else { name },
                    description,
                    category,
                    has_scripts: p.join("scripts").is_dir(),
                    has_refs: p.join("references").is_dir(),
                    size_bytes: md.len() as u64,
                    source: "local".into(),
                    path: p.to_string_lossy().to_string(),
                },
            );
        }
    }

    let mut out: Vec<SkillSummary> = map.into_values().collect();
    out.sort_by(|a, b| a.category.cmp(&b.category).then_with(|| a.id.cmp(&b.id)));
    out
}

pub fn read_skill_markdown(resource_dir: &Path, skill_id: &str) -> Result<String, String> {
    let id = validate_skill_id(skill_id)?;
    let local_md = home_dir().join(".agents").join("skills").join(&id).join("SKILL.md");
    if local_md.is_file() {
        return std::fs::read_to_string(local_md).map_err(|e| format!("Failed reading skill: {e}"));
    }
    let bundled_md = resolve_bundled_skills_dir(resource_dir).join(&id).join("SKILL.md");
    if bundled_md.is_file() {
        return std::fs::read_to_string(bundled_md).map_err(|e| format!("Failed reading skill: {e}"));
    }
    Err(format!("Skill not found: {id}"))
}

fn copy_dir_recursive(src: &Path, dst: &Path, overwrite: bool) -> Result<(), String> {
    for entry in WalkDir::new(src).into_iter().filter_map(|e| e.ok()) {
        let rel = entry.path().strip_prefix(src).map_err(|e| e.to_string())?;
        let target = dst.join(rel);
        if entry.file_type().is_dir() {
            std::fs::create_dir_all(&target).map_err(|e| e.to_string())?;
        } else if entry.file_type().is_file() {
            if let Some(parent) = target.parent() {
                std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
            }
            if overwrite || !target.exists() {
                std::fs::copy(entry.path(), &target).map_err(|e| e.to_string())?;
            }
        }
    }
    Ok(())
}

/// Syncs bundled skills to all CLI directories. Refreshes bundled folders when Stroke version updates,
/// while preserving any custom skills marked with `.stroke-custom`.
pub fn sync_skills_to_all_clis(resource_dir: &Path) -> Result<SkillSyncReport, String> {
    let bundled_dir = resolve_bundled_skills_dir(resource_dir);
    let app_version = env!("CARGO_PKG_VERSION");

    let mut skill_dirs = Vec::new();
    if let Ok(entries) = std::fs::read_dir(&bundled_dir) {
        for entry in entries.flatten() {
            let p = entry.path();
            let id = entry.file_name().to_string_lossy().to_string();
            if id.starts_with('.') || !p.is_dir() || !p.join("SKILL.md").is_file() {
                continue;
            }
            skill_dirs.push((id, p));
        }
    }

    let mut targets = Vec::new();
    for (name, target_root) in skill_target_dirs() {
        let res = (|| -> Result<usize, String> {
            std::fs::create_dir_all(&target_root)
                .map_err(|e| format!("Failed creating {}: {e}", target_root.display()))?;
            let stamp = target_root.join(".stroke-skills-version");
            let current = std::fs::read_to_string(&stamp).unwrap_or_default();
            let refresh = current.trim() != app_version;

            let mut synced = 0usize;
            for (id, src_path) in &skill_dirs {
                let dst = target_root.join(id);
                if dst.join(".stroke-custom").exists() {
                    synced += 1;
                    continue;
                }
                if dst.exists() && !refresh {
                    synced += 1;
                    continue;
                }
                copy_dir_recursive(src_path, &dst, refresh)?;
                synced += 1;
            }
            let _ = std::fs::write(&stamp, app_version);
            Ok(synced)
        })();
        match res {
            Ok(count) => targets.push(SkillTargetStatus {
                client_name: name.to_string(),
                path: target_root.to_string_lossy().to_string(),
                synced_count: count,
                ok: true,
                message: format!("{count} skills active"),
            }),
            Err(err) => targets.push(SkillTargetStatus {
                client_name: name.to_string(),
                path: target_root.to_string_lossy().to_string(),
                synced_count: 0,
                ok: false,
                message: err,
            }),
        }
    }

    Ok(SkillSyncReport {
        total_skills: skill_dirs.len(),
        targets,
    })
}

pub fn create_custom_skill(
    id: &str,
    name: &str,
    description: &str,
    body: &str,
) -> Result<SkillSummary, String> {
    let clean_id = validate_skill_id(id)?;
    let md = format_custom_skill_md(name, description, body);
    let mut primary_path = PathBuf::new();
    for (_, root) in skill_target_dirs() {
        let dir = root.join(&clean_id);
        std::fs::create_dir_all(&dir).map_err(|e| format!("Failed creating skill dir: {e}"))?;
        std::fs::write(dir.join("SKILL.md"), &md).map_err(|e| format!("Failed writing SKILL.md: {e}"))?;
        // Marker ensures future Stroke bundle refreshes never overwrite user custom skills.
        let _ = std::fs::write(dir.join(".stroke-custom"), "1");
        if primary_path.as_os_str().is_empty() {
            primary_path = dir;
        }
    }
    let category = classify_skill(&clean_id, description);
    Ok(SkillSummary {
        id: clean_id,
        name: name.trim().to_string(),
        description: description.trim().to_string(),
        category,
        has_scripts: false,
        has_refs: false,
        size_bytes: md.len() as u64,
        source: "custom".into(),
        path: primary_path.to_string_lossy().to_string(),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rejects_path_traversal_skill_ids() {
        assert!(validate_skill_id("roblox-vfx").is_ok());
        assert!(validate_skill_id("../secrets").is_err());
        assert!(validate_skill_id("foo/bar").is_err());
        assert!(validate_skill_id("foo..bar").is_err());
        assert!(validate_skill_id("").is_err());
    }

    #[test]
    fn classifies_game_dev_and_infra_skills_without_false_positives() {
        assert_eq!(classify_skill("uv-package-manager", "Python UV tool"), "Backend & Infra");
        assert_eq!(classify_skill("api-design-principles", "Build UI APIs cleanly"), "Backend & Infra");
        assert_eq!(classify_skill("roblox-vfx", "Particles"), "Roblox");
        assert_eq!(classify_skill("blender-rigging", "Armature"), "Blender");
        assert_eq!(classify_skill("tauri-build", "Release DMG"), "Desktop & Tauri");
        assert_eq!(classify_skill("genre-shooter", "FPS map"), "Game Design");
    }

    #[test]
    fn safely_escapes_yaml_frontmatter_special_chars() {
        let md = format_custom_skill_md("Combat: \"V2\"", "Line 1\nLine 2: #tag", "Body");
        let (name, desc) = parse_frontmatter(&md);
        assert_eq!(name, "Combat: \"V2\"");
        assert_eq!(desc, "Line 1\nLine 2: #tag");
    }
}
