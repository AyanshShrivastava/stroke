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
    // Dev fallback relative to repo root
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
        ("Kilo", home.join(".config").join("kilo").join("skills")),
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
    let hay = format!("{} {}", id, desc).to_lowercase();
    if id.starts_with("roblox") || id.starts_with("fwjelaa") || id.starts_with("woken") || hay.contains("roblox") || hay.contains("luau") {
        return "Roblox".into();
    }
    if id.starts_with("blender") || hay.contains("blender") {
        return "Blender".into();
    }
    if hay.contains("unity") || hay.contains("godot") || hay.contains("unreal") || hay.contains("ue5") {
        return "Engines".into();
    }
    if id.starts_with("genre-") || hay.contains("game design") || hay.contains("voxel") || hay.contains("pixel-art") || hay.contains("isometric") {
        return "Game Design".into();
    }
    if hay.contains("animation") || hay.contains("rigging") || hay.contains("vfx") || hay.contains("shader") || hay.contains("lighting") || hay.contains("texture") || hay.contains("3d") {
        return "3D & Art".into();
    }
    if id.starts_with("tauri") {
        return "Desktop & Tauri".into();
    }
    if hay.contains("ui") || hay.contains("ux") || hay.contains("css") || hay.contains("tailwind") || hay.contains("react") || hay.contains("figma") {
        return "UI & Web".into();
    }
    if hay.contains("security") || hay.contains("auth") || hay.contains("exploit") || hay.contains("vuln") {
        return "Security".into();
    }
    if hay.contains("backend") || hay.contains("api") || hay.contains("database") || hay.contains("postgres") || hay.contains("cloudflare") || hay.contains("vercel") {
        return "Backend & Infra".into();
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
            name = v.trim().trim_matches('"').trim_matches('\'').to_string();
        } else if let Some(v) = line.strip_prefix("description:") {
            desc = v.trim().trim_matches('"').trim_matches('\'').to_string();
        }
    }
    (name, desc.chars().take(320).collect())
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

    // Merge any additional user-local skills from ~/.agents/skills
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

fn copy_dir_recursive(src: &Path, dst: &Path) -> Result<(), String> {
    for entry in WalkDir::new(src).into_iter().filter_map(|e| e.ok()) {
        let rel = entry
            .path()
            .strip_prefix(src)
            .map_err(|e| e.to_string())?;
        let target = dst.join(rel);
        if entry.file_type().is_dir() {
            std::fs::create_dir_all(&target).map_err(|e| e.to_string())?;
        } else if entry.file_type().is_file() {
            if let Some(parent) = target.parent() {
                std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
            }
            if !target.exists() {
                std::fs::copy(entry.path(), &target).map_err(|e| e.to_string())?;
            }
        }
    }
    Ok(())
}

/// Copies missing bundled skills cleanly into all CLI skill directories without overwriting user edits.
pub fn sync_skills_to_all_clis(resource_dir: &Path) -> Result<SkillSyncReport, String> {
    let bundled_dir = resolve_bundled_skills_dir(resource_dir);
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
            let mut synced = 0usize;
            for (id, src_path) in &skill_dirs {
                let dst = target_root.join(id);
                if dst.exists() {
                    synced += 1;
                    continue;
                }
                copy_dir_recursive(src_path, &dst)?;
                synced += 1;
            }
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
    let md = format!(
        "---\nname: {}\ndescription: {}\n---\n\n{}\n",
        name.trim().replace('\n', " "),
        description.trim().replace('\n', " "),
        body.trim()
    );
    let mut primary_path = PathBuf::new();
    for (_, root) in skill_target_dirs() {
        let dir = root.join(&clean_id);
        std::fs::create_dir_all(&dir).map_err(|e| format!("Failed creating skill dir: {e}"))?;
        let file = dir.join("SKILL.md");
        std::fs::write(&file, &md).map_err(|e| format!("Failed writing SKILL.md: {e}"))?;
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
