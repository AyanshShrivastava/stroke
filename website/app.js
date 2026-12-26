const REPO = "AyanshShrivastava/stroke";
const FALLBACK_VERSION = "1.1.3";

const FALLBACK_ASSETS = {
  "mac-arm": {
    name: `Stroke_${FALLBACK_VERSION}_aarch64.dmg`,
    url: `https://github.com/${REPO}/releases/download/v${FALLBACK_VERSION}/Stroke_${FALLBACK_VERSION}_aarch64.dmg`,
    size: null,
  },
  "mac-intel": {
    name: `Stroke_${FALLBACK_VERSION}_x64.dmg`,
    url: `https://github.com/${REPO}/releases/download/v${FALLBACK_VERSION}/Stroke_${FALLBACK_VERSION}_x64.dmg`,
    size: null,
  },
  "win-exe": {
    name: `Stroke_${FALLBACK_VERSION}_x64-setup.exe`,
    url: `https://github.com/${REPO}/releases/download/v${FALLBACK_VERSION}/Stroke_${FALLBACK_VERSION}_x64-setup.exe`,
    size: null,
  },
  "win-msi": {
    name: `Stroke_${FALLBACK_VERSION}_x64_en-US.msi`,
    url: `https://github.com/${REPO}/releases/download/v${FALLBACK_VERSION}/Stroke_${FALLBACK_VERSION}_x64_en-US.msi`,
    size: null,
  },
  "linux-appimage": {
    name: `Stroke_${FALLBACK_VERSION}_amd64.AppImage`,
    url: `https://github.com/${REPO}/releases/download/v${FALLBACK_VERSION}/Stroke_${FALLBACK_VERSION}_amd64.AppImage`,
    size: null,
  },
  "linux-deb": {
    name: `Stroke_${FALLBACK_VERSION}_amd64.deb`,
    url: `https://github.com/${REPO}/releases/download/v${FALLBACK_VERSION}/Stroke_${FALLBACK_VERSION}_amd64.deb`,
    size: null,
  },
  "linux-rpm": {
    name: `Stroke-${FALLBACK_VERSION}-1.x86_64.rpm`,
    url: `https://github.com/${REPO}/releases/download/v${FALLBACK_VERSION}/Stroke-${FALLBACK_VERSION}-1.x86_64.rpm`,
    size: null,
  },
};

const MATCHERS = {
  "mac-arm": (name) => name.endsWith("aarch64.dmg") || name.endsWith("arm64.dmg"),
  "mac-intel": (name) => name.endsWith("x64.dmg") || name.endsWith("x86_64.dmg"),
  "win-exe": (name) => name.endsWith("-setup.exe"),
  "win-msi": (name) => name.endsWith(".msi"),
  "linux-appimage": (name) => name.endsWith(".AppImage"),
  "linux-deb": (name) => name.endsWith(".deb"),
  "linux-rpm": (name) => name.endsWith(".rpm"),
};

const LABELS = {
  "mac-arm": "Download for macOS (Apple Silicon)",
  "mac-intel": "Download for macOS (Intel)",
  "win-exe": "Download for Windows (.exe)",
  "win-msi": "Download for Windows (.msi)",
  "linux-appimage": "Download for Linux (.AppImage)",
  "linux-deb": "Download for Linux (.deb)",
  "linux-rpm": "Download for Linux (.rpm)",
};

let resolvedAssets = { ...FALLBACK_ASSETS };
let toastTimer = null;

function showToast(text) {
  const el = document.getElementById("toast");
  if (!el) return;
  el.textContent = text;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.hidden = true;
  }, 4200);
}

function formatMB(bytes) {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function detectPlatformKey() {
  const ua = navigator.userAgent.toLowerCase();
  const platform = (navigator.userAgentData?.platform || navigator.platform || "").toLowerCase();

  if (platform.includes("win") || ua.includes("windows")) {
    return "win-exe";
  }
  if (platform.includes("linux") || ua.includes("linux")) {
    return "linux-appimage";
  }
  if (platform.includes("mac") || ua.includes("mac os")) {
    try {
      const canvas = document.createElement("canvas");
      const gl = canvas.getContext("webgl");
      const debug = gl?.getExtension("WEBGL_debug_renderer_info");
      if (debug) {
        const renderer = String(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL)).toLowerCase();
        if (renderer.includes("intel")) return "mac-intel";
      }
    } catch {
      // Default to Apple Silicon on modern Macs
    }
    return "mac-arm";
  }
  return "mac-arm";
}

function triggerDirectDownload(key) {
  const asset = resolvedAssets[key] || FALLBACK_ASSETS[key];
  if (!asset) return;

  // Directly download the binary URL without redirecting to the GitHub Releases webpage
  const a = document.createElement("a");
  a.href = asset.url;
  a.download = asset.name;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();

  showToast(`Downloading ${asset.name}…`);
}

async function hydrateLatestRelease() {
  try {
    const res = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, {
      headers: { Accept: "application/vnd.github+json" },
    });
    if (!res.ok) return;
    const data = await res.json();
    const tag = String(data.tag_name || "").trim();
    const cleanVer = tag.replace(/^v/i, "");

    if (cleanVer) {
      const badge = document.getElementById("version-badge");
      if (badge) badge.textContent = `v${cleanVer} · Desktop only · Free & MIT`;
      const meta = document.getElementById("download-meta");
      if (meta) {
        meta.textContent = `Latest release v${cleanVer} — clicking any button downloads the binary immediately.`;
      }
    }

    if (Array.isArray(data.assets)) {
      for (const [key, matcher] of Object.entries(MATCHERS)) {
        const hit = data.assets.find((x) => matcher(String(x.name || "")));
        if (hit && hit.browser_download_url) {
          resolvedAssets[key] = {
            name: hit.name,
            url: hit.browser_download_url,
            size: typeof hit.size === "number" ? hit.size : null,
          };
          const sizeCell = document.querySelector(`[data-size-key="${key}"]`);
          if (sizeCell && typeof hit.size === "number") {
            sizeCell.textContent = formatMB(hit.size);
          }
        }
      }
    }
  } catch {
    // Gracefully keep baked-in direct asset URLs if offline or rate-limited
  }
}

function initTheme() {
  const saved = localStorage.getItem("stroke-site-theme");
  if (saved === "light") {
    document.documentElement.classList.remove("dark");
  }
  const toggle = document.getElementById("theme-toggle");
  toggle?.addEventListener("click", () => {
    const isDark = document.documentElement.classList.toggle("dark");
    localStorage.setItem("stroke-site-theme", isDark ? "dark" : "light");
  });
}

function init() {
  initTheme();

  const primaryKey = detectPlatformKey();
  const primaryBtn = document.getElementById("primary-download-btn");
  const primaryLabel = document.getElementById("primary-download-label");
  if (primaryBtn && primaryLabel) {
    primaryBtn.dataset.downloadKey = primaryKey;
    primaryLabel.textContent = LABELS[primaryKey];
  }

  document.querySelectorAll("[data-download-key]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const key = btn.getAttribute("data-download-key");
      if (key) triggerDirectDownload(key);
    });
  });

  document.getElementById("copy-cmd-btn")?.addEventListener("click", async () => {
    const cmd = document.getElementById("macos-cmd")?.textContent || "";
    try {
      await navigator.clipboard.writeText(cmd);
      showToast("Copied Terminal command");
    } catch {
      showToast("Copy failed — select and copy the command manually");
    }
  });

  void hydrateLatestRelease();
}

init();
