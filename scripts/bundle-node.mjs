#!/usr/bin/env node
/**
 * Downloads the latest Node.js 24 LTS binary for the given Rust target triple,
 * verifies SHA-256 against SHASUMS256.txt, and stages node/npm/npx inside
 * src-tauri/resources/node/ so Stroke ships a self-contained modern Node runtime.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const TARGET_MAP = {
  "aarch64-apple-darwin": { os: "darwin", arch: "arm64", ext: "tar.gz" },
  "x86_64-apple-darwin": { os: "darwin", arch: "x64", ext: "tar.gz" },
  "x86_64-pc-windows-msvc": { os: "win", arch: "x64", ext: "zip" },
  "x86_64-unknown-linux-gnu": { os: "linux", arch: "x64", ext: "tar.xz" },
};

const NODE_MAJOR = 24;
const OUT_DIR = path.resolve("src-tauri/resources/node");

function parseArgs() {
  const idx = process.argv.indexOf("--target");
  if (idx >= 0 && process.argv[idx + 1]) return process.argv[idx + 1];
  if (process.platform === "darwin" && process.arch === "arm64") return "aarch64-apple-darwin";
  if (process.platform === "darwin" && process.arch === "x64") return "x86_64-apple-darwin";
  if (process.platform === "win32") return "x86_64-pc-windows-msvc";
  return "x86_64-unknown-linux-gnu";
}

async function fetchText(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} fetching ${url}`);
  return res.text();
}

async function downloadFile(url, dest) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} downloading ${url}`);
  const buf = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync(dest, buf);
  return buf;
}

function sha256Hex(buf) {
  return crypto.createHash("sha256").update(buf).digest("hex");
}

function cleanDirExceptGitkeep(dir) {
  fs.mkdirSync(dir, { recursive: true });
  for (const entry of fs.readdirSync(dir)) {
    if (entry === ".gitkeep") continue;
    fs.rmSync(path.join(dir, entry), { recursive: true, force: true });
  }
}

async function main() {
  const target = parseArgs();
  const spec = TARGET_MAP[target];
  if (!spec) throw new Error(`Unsupported target triple: ${target}`);

  console.log(`[bundle-node] Finding latest Node.js ${NODE_MAJOR}.x for ${target}...`);
  const index = JSON.parse(await fetchText("https://nodejs.org/dist/index.json"));
  const candidate =
    index.find((r) => r.version.startsWith(`v${NODE_MAJOR}.`) && r.lts) ||
    index.find((r) => r.version.startsWith(`v${NODE_MAJOR}.`));
  if (!candidate) throw new Error(`No Node.js ${NODE_MAJOR}.x release found.`);

  const version = candidate.version;
  const stem = `node-${version}-${spec.os}-${spec.arch}`;
  const archiveName = `${stem}.${spec.ext}`;
  const baseUrl = `https://nodejs.org/dist/${version}`;

  const sums = await fetchText(`${baseUrl}/SHASUMS256.txt`);
  const sumLine = sums.split("\n").find((l) => l.trim().endsWith(` ${archiveName}`));
  if (!sumLine) throw new Error(`SHA-256 entry not found for ${archiveName}`);
  const expectedHash = sumLine.trim().split(/\s+/)[0].toLowerCase();

  const tmpRoot = fs.mkdtempSync(path.join(process.env.RUNNER_TEMP || "/tmp", "stroke-node-"));
  const archivePath = path.join(tmpRoot, archiveName);

  console.log(`[bundle-node] Downloading ${baseUrl}/${archiveName}...`);
  const buf = await downloadFile(`${baseUrl}/${archiveName}`, archivePath);
  const actualHash = sha256Hex(buf);
  if (actualHash !== expectedHash) {
    throw new Error(`SHA-256 mismatch for ${archiveName}: expected ${expectedHash}, got ${actualHash}`);
  }
  console.log(`[bundle-node] SHA-256 verified (${actualHash.slice(0, 12)}…)`);

  const extractRoot = path.join(tmpRoot, "extract");
  fs.mkdirSync(extractRoot, { recursive: true });

  if (spec.ext === "zip") {
    // Use Windows built-in bsdtar (avoids PowerShell 5.1/7 Archive module collision)
    try {
      execFileSync("tar", ["-xf", archivePath, "-C", extractRoot], { stdio: "inherit" });
    } catch {
      execFileSync(
        "pwsh",
        ["-NoProfile", "-Command", `$ErrorActionPreference='Stop'; Expand-Archive -LiteralPath '${archivePath}' -DestinationPath '${extractRoot}' -Force`],
        { stdio: "inherit" }
      );
    }
  } else if (spec.ext === "tar.gz") {
    execFileSync("tar", ["-xzf", archivePath, "-C", extractRoot], { stdio: "inherit" });
  } else {
    execFileSync("tar", ["-xJf", archivePath, "-C", extractRoot], { stdio: "inherit" });
  }

  const unpacked = path.join(extractRoot, stem);
  cleanDirExceptGitkeep(OUT_DIR);

  if (spec.os === "win") {
    for (const item of ["node.exe", "npm", "npm.cmd", "npx", "npx.cmd"]) {
      const src = path.join(unpacked, item);
      if (fs.existsSync(src)) fs.copyFileSync(src, path.join(OUT_DIR, item));
    }
    const nmSrc = path.join(unpacked, "node_modules", "npm");
    if (fs.existsSync(nmSrc)) {
      fs.cpSync(nmSrc, path.join(OUT_DIR, "node_modules", "npm"), { recursive: true });
    }
    const stagedNode = path.join(OUT_DIR, "node.exe");
    if (!fs.existsSync(stagedNode) || fs.statSync(stagedNode).size < 10_000_000) {
      throw new Error(`Expected bundled Windows node.exe (>10 MB) at ${stagedNode}`);
    }
  } else {
    const outBin = path.join(OUT_DIR, "bin");
    const outLib = path.join(OUT_DIR, "lib", "node_modules", "npm");
    fs.mkdirSync(outBin, { recursive: true });
    fs.mkdirSync(path.dirname(outLib), { recursive: true });

    fs.copyFileSync(path.join(unpacked, "bin", "node"), path.join(outBin, "node"));
    fs.chmodSync(path.join(outBin, "node"), 0o755);

    fs.cpSync(path.join(unpacked, "lib", "node_modules", "npm"), outLib, {
      recursive: true,
      verbatimSymlinks: true,
    });

    // Relative symlinks so moving Stroke.app anywhere never breaks npm/npx
    for (const [linkName, relTarget] of [
      ["npm", "../lib/node_modules/npm/bin/npm-cli.js"],
      ["npx", "../lib/node_modules/npm/bin/npx-cli.js"],
    ]) {
      const linkPath = path.join(outBin, linkName);
      fs.symlinkSync(relTarget, linkPath);
    }
    const stagedNode = path.join(outBin, "node");
    if (!fs.existsSync(stagedNode) || fs.statSync(stagedNode).size < 10_000_000) {
      throw new Error(`Expected bundled node binary (>10 MB) at ${stagedNode}`);
    }
  }

  fs.writeFileSync(
    path.join(OUT_DIR, "VERSION.txt"),
    `${version} (${target})\n`,
    "utf8"
  );
  fs.rmSync(tmpRoot, { recursive: true, force: true });
  console.log(`[bundle-node] Staged Node.js ${version} in ${OUT_DIR}`);
}

main().catch((err) => {
  console.error("[bundle-node] FAILED:", err);
  process.exit(1);
});
