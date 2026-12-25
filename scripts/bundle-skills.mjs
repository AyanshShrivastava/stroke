#!/usr/bin/env node
/**
 * Dereferences and secret-scrubs all active skills from ~/.agents/skills into ./skills/,
 * deduplicates massive redundant media/library duplicates, and writes ./skills/manifest.json.
 */
import fs from "node:fs";
import path from "node:path";
import os from "node:os";

const SOURCE_DIR = process.argv[2] || path.join(os.homedir(), ".agents", "skills");
const OUT_DIR = path.resolve(process.cwd(), "skills");

const SKIP_DIRS = new Set(["__pycache__", "node_modules", ".git", ".pytest_cache"]);
const SKIP_FILES = new Set([".DS_Store", "Thumbs.db"]);
const SKIP_EXTS = new Set([".pyc", ".pyo"]);
// Deduplicate bulky media/copies already symlinked as top-level skills inside ~/.agents/skills
const ORCHESTRATOR_SKIP_PREFIXES = [
  "library/skills",
  "assets/visual-references",
];
const MAX_SINGLE_FILE_BYTES = 2 * 1024 * 1024; // 2 MB per non-text asset

const SECRET_PATTERNS = [
  /sk-[A-Za-z0-9]{20,}/,
  /ghp_[A-Za-z0-9]{20,}/,
  /gho_[A-Za-z0-9]{20,}/,
  /AKIA[0-9A-Z]{16}/,
  /AIza[0-9A-Za-z_-]{35}/,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /xox[baprs]-[0-9A-Za-z-]{10,}/,
];

function classifySkill(id, desc) {
  const lid = id.toLowerCase();
  const ldesc = desc.toLowerCase();

  // 1. Explicit ID-prefix priority prevents false positives from descriptions
  if (lid.startsWith("roblox") || lid.startsWith("fwjelaa") || lid.startsWith("woken") || lid.startsWith("animate-roblox") || lid.startsWith("create-roblox") || lid.startsWith("scenario-roblox") || lid.startsWith("universal-r15") || lid.startsWith("universal-r6") || lid.startsWith("stud-") || lid === "studify") return "Roblox";
  if (lid.startsWith("blender") || lid.startsWith("scenario-blender") || lid === "text-to-blender") return "Blender";
  if (lid.startsWith("tauri")) return "Desktop & Tauri";
  if (lid.startsWith("unity") || lid.startsWith("godot") || lid.startsWith("unreal") || lid.startsWith("threejs")) return "Engines";
  if (lid.startsWith("genre-") || lid.startsWith("game-") || lid.startsWith("make-") || /\b(game design|game-art|voxel|pixel-art|hd-2d|isometric|retro-8bit|retro-16bit)\b/.test(lid)) return "Game Design";
  if (lid.startsWith("mujoco") || /\b(so101|fr3|xlerobot|robot|sim2real|pick-and-place|charuco|visual-servoing|motion-planning)\b/.test(lid)) return "Robotics & Sim";
  if (/\b(security|auth|sql-injection|xss|sast|vuln|exploit|threat|secret|hardening|broken-authentication|wcag)\b/.test(lid)) return "Security";
  if (/\b(animation|animat|rigging|cloth|hair|sculpt|retopo|uv-workflow|texture|vfx|shader|particle|physics|collision|lod|lighting|rendering|lookdev|camera|cinematic|cutscene|character|creature|prop|vehicle|vegetation|archviz|biome|fantasy|sci-fi|horror|stylized|cartoon|anime|manga|chibi|noir|minimalist|painterly|comic|brutalist|cozy|dark-gritty|dream|liminal|neon|stop-motion|vector|hand-painted|lowpoly|realistic|wireframe|contour|multiview|landmark|fit-repair|orthographic|mascot)\b/.test(lid)) return "3D & Art";
  if (/\b(ui|ux|design|css|tailwind|react|next|frontend|web-perf|web-design|accessibility|figma|browser|html|a11y|orbital-hud|frutiger)\b/.test(lid)) return "UI & Web";
  if (/\b(backend|api|database|postgres|prisma|node|fastapi|python|rust|typescript|javascript|graphql|docker|cloudflare|vercel|firebase|clerk|sentry|deploy|uv-package|durable-objects|workers|queues|wrangler)\b/.test(lid)) return "Backend & Infra";

  // 2. Fallback word-boundary description match
  if (/\broblox\b|\bluau\b/.test(ldesc)) return "Roblox";
  if (/\bblender\b/.test(ldesc)) return "Blender";
  if (/\b(unity|godot|unreal)\b/.test(ldesc)) return "Engines";
  return "Workflow & AI";
}

function parseFrontmatter(content) {
  const m = content.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!m) return { name: "", description: "" };
  const fm = m[1];
  const name = (fm.match(/^name:\s*(.+)$/m)?.[1] || "").trim().replace(/^["']|["']$/g, "");
  let description = "";
  const descLine = fm.match(/^description:\s*(.+)$/m);
  if (descLine) {
    description = descLine[1].trim().replace(/^["']|["']$/g, "").replace(/^[>|]-?\s*/, "");
  }
  return { name, description };
}

function copyFiltered(src, dest, skillId, stats, relBase = "") {
  let stat;
  try {
    stat = fs.statSync(src); // dereferences symlinks
  } catch {
    return;
  }
  if (stat.isDirectory()) {
    fs.mkdirSync(dest, { recursive: true });
    for (const entry of fs.readdirSync(src)) {
      if (SKIP_DIRS.has(entry)) continue;
      const nextRel = relBase ? `${relBase}/${entry}` : entry;
      if (skillId === "roblox-creative-task-orchestrator" && ORCHESTRATOR_SKIP_PREFIXES.some((p) => nextRel === p || nextRel.startsWith(p + "/"))) {
        stats.skippedDuplicates++;
        continue;
      }
      copyFiltered(path.join(src, entry), path.join(dest, entry), skillId, stats, nextRel);
    }
    return;
  }
  const base = path.basename(src);
  const ext = path.extname(base).toLowerCase();
  if (SKIP_FILES.has(base) || SKIP_EXTS.has(ext)) return;
  const isText = /\.(md|txt|json|jsonc|ya?ml|toml|ts|tsx|js|jsx|mjs|cjs|py|lua|luau|rs|sh|css|html|xml|csv|ini|cfg)$/i.test(base);
  if (!isText && stat.size > MAX_SINGLE_FILE_BYTES) {
    stats.skippedLarge++;
    return;
  }
  if (isText && stat.size < 1024 * 1024) {
    const raw = fs.readFileSync(src, "utf8");
    for (const pat of SECRET_PATTERNS) {
      if (pat.test(raw)) {
        throw new Error(`Secret pattern detected in ${src} (${pat}) — aborting bundle!`);
      }
    }
  }
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(src, dest);
  stats.files++;
  stats.bytes += stat.size;
}

if (!fs.existsSync(SOURCE_DIR)) {
  console.error(`Source skills directory not found: ${SOURCE_DIR}`);
  process.exit(1);
}

fs.rmSync(OUT_DIR, { recursive: true, force: true });
fs.mkdirSync(OUT_DIR, { recursive: true });

const stats = { files: 0, bytes: 0, skippedDuplicates: 0, skippedLarge: 0 };
const entries = fs.readdirSync(SOURCE_DIR).sort();
const manifest = [];

for (const id of entries) {
  if (id.startsWith(".")) continue;
  const srcSkill = path.join(SOURCE_DIR, id);
  let st;
  try {
    st = fs.statSync(srcSkill);
  } catch {
    continue;
  }
  if (!st.isDirectory()) continue;
  const skillMdPath = path.join(srcSkill, "SKILL.md");
  if (!fs.existsSync(skillMdPath)) continue;

  const destSkill = path.join(OUT_DIR, id);
  copyFiltered(srcSkill, destSkill, id, stats);

  const md = fs.readFileSync(skillMdPath, "utf8");
  const fm = parseFrontmatter(md);
  const description = fm.description || md.split("\n").find((l) => l.trim() && !l.startsWith("#") && !l.startsWith("---"))?.trim().slice(0, 220) || "Specialized agent workflow skill.";
  const category = classifySkill(id, description);
  const hasScripts = fs.existsSync(path.join(destSkill, "scripts"));
  const hasRefs = fs.existsSync(path.join(destSkill, "references"));

  manifest.push({
    id,
    name: fm.name || id,
    description: description.slice(0, 320),
    category,
    hasScripts,
    hasRefs,
    sizeBytes: md.length,
  });
}

fs.writeFileSync(
  path.join(OUT_DIR, "manifest.json"),
  JSON.stringify(
    {
      version: 1,
      generatedAt: new Date().toISOString(),
      count: manifest.length,
      skills: manifest,
    },
    null,
    2
  )
);

const categories = {};
for (const s of manifest) categories[s.category] = (categories[s.category] || 0) + 1;
console.log(`Bundled ${manifest.length} skills (${stats.files} files, ${(stats.bytes / 1048576).toFixed(2)} MB)`);
console.log(`Skipped ${stats.skippedDuplicates} duplicated dirs, ${stats.skippedLarge} large binary files (>2MB)`);
console.log("Categories:", categories);
