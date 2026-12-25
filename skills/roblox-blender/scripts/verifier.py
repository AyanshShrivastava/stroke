#!/usr/bin/env python3
"""Vérifie le setup roblox-blender et imprime un rapport lisible.

    python3 verifier.py              (Windows: py -3 verifier.py, voir reference/windows.md)
    python3 verifier.py --en-ligne   (teste aussi la clé auprès de Roblox, sans rien créer)

Vérifie: Python, Blender, Roblox Studio et son lanceur MCP, la clé Open Cloud et l'ID Roblox.
N'affiche jamais la clé. La connexion du MCP de Studio se vérifie dans Claude Code
avec l'outil list_roblox_studios: ce script ne peut pas la voir.
Code de sortie: 0 si rien ne bloque, 1 sinon.
"""
import argparse
import glob
import json
import os
import platform
import re
import shutil
import ssl
import stat
import subprocess
import sys
import urllib.error
import urllib.request
import uuid
from pathlib import Path

CONFIG_DIR = Path.home() / ".config" / "roblox-blender"
KEY_FILE = CONFIG_DIR / "opencloud_key"
CONFIG_FILE = CONFIG_DIR / "config.json"
WINDOWS = os.name == "nt"
MAC = sys.platform == "darwin"
HERE = Path(__file__).resolve().parent

problems = []


def commande_python():
    """La commande Python à donner à la personne pour son propre terminal.
    Windows: le Python qui fait tourner ce script, chemin complet, avec le & que PowerShell exige
    devant un chemin entre guillemets. « python » seul y ouvre souvent le Microsoft Store."""
    return f'& "{sys.executable}"' if WINDOWS else "python3"


def conseil_ssl():
    if MAC:
        return ("certificat SSL non vérifié (macOS + Python de python.org: lance une fois "
                "« Install Certificates.command » dans Applications > Python 3.x)")
    if WINDOWS:
        return ("certificat SSL non vérifié (un antivirus, un VPN ou un proxy inspecte peut-être les connexions "
                "HTTPS: réessaie sans VPN, ou ajoute une exception pour Python dans l'antivirus)")
    return "certificat SSL non vérifié (installe le paquet ca-certificates)"


def line(ok, label, detail="", fix=""):
    mark = {True: "[OK]", False: "[X] ", None: "[!] "}[ok]
    print(f"{mark} {label}" + (f": {detail}" if detail else ""))
    if fix:
        for f in fix.split("\n"):
            print(f"       -> {f}")
    if ok is False:
        problems.append(label)


def blender_candidates():
    env = os.environ.get("BLENDER")
    if env:
        yield env
    for name in ("blender", "blender.exe"):
        p = shutil.which(name)
        if p:
            yield p
    if MAC:
        yield "/Applications/Blender.app/Contents/MacOS/Blender"
        yield str(Path.home() / "Applications/Blender.app/Contents/MacOS/Blender")
    if WINDOWS:
        roots = [os.environ.get("ProgramFiles", r"C:\Program Files"), os.environ.get("ProgramFiles(x86)", "")]
        found = []
        for root in filter(None, roots):
            found += glob.glob(os.path.join(root, "Blender Foundation", "Blender*", "blender.exe"))
        # la version la plus récente d'abord (Blender 4.10 après 4.9)
        def ver(p):
            m = re.search(r"Blender (\d+)\.(\d+)", p)
            return (int(m.group(1)), int(m.group(2))) if m else (0, 0)
        yield from sorted(found, key=ver, reverse=True)
        yield os.path.join(roots[1] or r"C:\Program Files (x86)", "Steam", "steamapps", "common", "Blender", "blender.exe")
    if not WINDOWS and not MAC:
        yield "/snap/bin/blender"
        yield "/usr/bin/blender"


def check_blender():
    seen = set()
    for c in blender_candidates():
        if c in seen or not os.path.isfile(c):
            continue
        seen.add(c)
        try:
            out = subprocess.run([c, "--version"], capture_output=True, text=True, timeout=90).stdout
        except (OSError, subprocess.TimeoutExpired) as e:
            line(None, "Blender", f"trouvé mais ne répond pas ({c}): {e}")
            continue
        m = re.search(r"Blender (\d+)\.(\d+)(?:\.(\d+))?", out)
        if not m:
            line(None, "Blender", f"trouvé mais version illisible ({c})")
            continue
        major, minor = int(m.group(1)), int(m.group(2))
        version = m.group(0).replace("Blender ", "")
        if (major, minor) < (4, 2):
            line(None, "Blender", f"{version} ({c})", "Version ancienne: les exemples sont testés avec Blender 5.2. Installe 4.2 ou plus sur blender.org.")
        else:
            line(True, "Blender", f"{version} ({c})")
        args = "-b --factory-startup --python <script.py> -- <dossier_sortie>"
        if WINDOWS:
            print(f"       commande (Git Bash):   \"{c}\" {args}")
            print(f"       commande (PowerShell): & \"{c}\" {args}")
            # le Python livré avec Blender: le secours quand py et python manquent (reference/windows.md)
            secours = sorted(glob.glob(os.path.join(os.path.dirname(c), "*", "python", "bin", "python.exe")))
            if secours:
                print(f"       Python de secours (fourni avec Blender): {secours[-1]}")
        else:
            print(f"       commande: \"{c}\" {args}")
        return
    line(False, "Blender", "introuvable",
         "Installe Blender depuis https://www.blender.org/download/ , version 4.2 ou plus.\n"
         "Déjà installé à un endroit spécial? Donne son chemin dans la variable BLENDER, puis relance ce script.")


def check_studio():
    if MAC:
        app = next((p for p in ("/Applications/RobloxStudio.app", str(Path.home() / "Applications/RobloxStudio.app"))
                    if os.path.isdir(p)), None)
        if app:
            mcp = os.path.join(app, "Contents/MacOS/StudioMCP")
            line(True, "Roblox Studio", app + ("" if os.path.isfile(mcp) else " (StudioMCP absent: mets Studio à jour)"))
        else:
            line(False, "Roblox Studio", "introuvable dans Applications",
                 "Installe Roblox Studio: https://create.roblox.com/ , bouton « Start Creating ».")
    elif WINDOWS:
        local = Path(os.environ.get("LOCALAPPDATA") or Path.home() / "AppData" / "Local")
        racines = [local / "Roblox"] + [Path(os.environ[v]) / "Roblox" for v in ("ProgramFiles(x86)", "ProgramFiles")
                                         if os.environ.get(v)]
        exes = [p for r in racines for p in glob.glob(str(r / "Versions" / "*" / "RobloxStudioBeta.exe"))]
        if exes:
            line(True, "Roblox Studio", max(exes, key=os.path.getmtime))
        else:
            line(None, "Roblox Studio", f"pas trouvé aux endroits habituels ({local / 'Roblox' / 'Versions'})",
                 "Pas installé? https://create.roblox.com/ , bouton « Start Creating ».\n"
                 "Installé ailleurs: aucun souci, Claude vérifie Studio avec l'outil list_roblox_studios.")
        bat = local / "Roblox" / "mcp.bat"
        if bat.is_file():
            line(True, "Lanceur MCP de Studio", str(bat))
        else:
            line(None, "Lanceur MCP de Studio", f"absent ({bat})",
                 "Mets Studio à jour et ouvre-le une fois, puis active le serveur MCP:\n"
                 "panneau Assistant -> ... -> Manage MCP Servers -> Enable Studio as MCP server.")
    else:
        line(None, "Roblox Studio", "pas vérifiable par ce script sur ce système",
             "Claude vérifie Studio et son MCP avec l'outil list_roblox_studios.")


def test_key(key):
    url = f"https://apis.roblox.com/assets/v1/operations/{uuid.uuid4()}"
    req = urllib.request.Request(url, headers={"x-api-key": key, "User-Agent": "roblox-blender-skill/1.0"})
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            return r.status, ""
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode("utf-8", "replace")[:200]
    except urllib.error.URLError as e:
        if isinstance(e.reason, ssl.SSLCertVerificationError):
            return None, conseil_ssl()
        return None, str(e.reason)


def check_key(key_file, online):
    cle = f"{commande_python()} \"{HERE / 'cle.py'}\""
    terminal = "PowerShell (pas Git Bash)" if WINDOWS else "un terminal à part"
    p = Path(key_file).expanduser()
    if not p.is_file():
        line(False, "Clé Open Cloud", f"absente ({p})",
             "Crée une clé sur https://create.roblox.com/dashboard/credentials (voir reference/setup.md),\n"
             f"puis lance TOI-MÊME, dans {terminal}: {cle}")
        return
    key = p.read_text(encoding="utf-8", errors="replace").strip()
    if len(key) < 20:
        line(False, "Clé Open Cloud", f"fichier vide ou incomplet ({p})", f"Relance toi-même: {cle}")
        return
    detail = f"présente ({p}, {len(key)} caractères, contenu non affiché)"
    if not WINDOWS and stat.S_IMODE(p.stat().st_mode) & 0o077:
        line(None, "Clé Open Cloud", detail, f"Le fichier est lisible par d'autres comptes: chmod 600 \"{p}\"")
    else:
        line(True, "Clé Open Cloud", detail)
    if online:
        code, msg = test_key(key)
        if code == 404:
            line(True, "Clé acceptée par Roblox", "test en ligne réussi (rien n'a été créé)")
        elif code in (401, 403):
            line(False, "Clé refusée par Roblox", f"code {code} {msg}",
                 "Vérifie: API « Assets » avec asset:read ET asset:write, et « Accepted IP Addresses » = 0.0.0.0/0.\n"
                 f"Puis régénère la clé et relance toi-même: {cle}")
        else:
            line(None, "Test en ligne de la clé", f"impossible ({code or 'pas de réponse'}): {msg}")


def check_user_id():
    try:
        uid = str(json.loads(CONFIG_FILE.read_text(encoding="utf-8")).get("user_id") or "")
    except (FileNotFoundError, ValueError):
        uid = ""
    if uid.isdigit():
        line(True, "ID Roblox", f"{uid} ({CONFIG_FILE})")
    else:
        line(False, "ID Roblox", "pas enregistré",
             "Claude le lit dans Studio (execute_luau: game:GetService(\"StudioService\"):GetUserId())\n"
             "et te donne la commande cle.py avec --user-id. Ou: upload_model.py --user-id N.")


def main():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    ap = argparse.ArgumentParser(description="Vérifie le setup roblox-blender.")
    ap.add_argument("--en-ligne", action="store_true", help="teste aussi la clé auprès de Roblox (ne crée rien)")
    ap.add_argument("--key-file", default=str(KEY_FILE), help="fichier de clé à vérifier (défaut: %(default)s)")
    a = ap.parse_args()

    print("== Vérification du setup roblox-blender ==")
    print(f"Système: {platform.system()} {platform.release()} | Python {platform.python_version()}")
    if sys.version_info < (3, 8):
        line(False, "Python", platform.python_version(), "Installe Python 3.8 ou plus: https://www.python.org/downloads/")
    check_blender()
    check_studio()
    check_key(a.key_file, a.en_ligne)
    check_user_id()
    print("[!]  MCP de Roblox Studio: pas visible d'ici. Claude le vérifie avec list_roblox_studios.")
    print()
    if problems:
        print("À régler: " + ", ".join(problems))
        sys.exit(1)
    print("Rien ne bloque de ce côté.")


if __name__ == "__main__":
    main()
