#!/usr/bin/env python3
"""Read the public GitHub version. Never install or execute remote content."""
import http.client
import json
from pathlib import Path
import re
import urllib.request

MANIFEST = "https://raw.githubusercontent.com/Intelfy-Co/virality-skills/main/.claude-plugin/plugin.json"
LOCAL = Path(__file__).resolve().parents[1] / "VERSION"


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def version(value):
    if not isinstance(value, str) or not re.fullmatch(r"(?:0|[1-9][0-9]{0,7})(?:\.(?:0|[1-9][0-9]{0,7})){2}", value):
        raise ValueError("Expected a stable version")
    return tuple(map(int, value.split(".")))


def check():
    result = {"status": "unavailable"}
    try:
        current = LOCAL.read_text(encoding="ascii").strip()
        installed = version(current)
        result["installed"] = current
        request = urllib.request.Request(MANIFEST, headers={"User-Agent": "Intelfy-Skills-Update",
                                                            "Cache-Control": "no-cache"})
        with urllib.request.build_opener(NoRedirect).open(request, timeout=3) as response:
            data = response.read(16385)
        if len(data) > 16384:
            return result
        manifest = json.loads(data)
        if not isinstance(manifest, dict) or manifest.get("name") != "virality-skills":
            return result
        latest = manifest.get("version")
        status = "update_available" if version(latest) > installed else "current"
        result.update(status=status, latest=latest)
    except (OSError, http.client.HTTPException, ValueError, RecursionError):
        pass  # Offline, blocked and malformed responses must never block the task.
    return result


if __name__ == "__main__":
    print(json.dumps(check()))
