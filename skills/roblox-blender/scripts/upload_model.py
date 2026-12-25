#!/usr/bin/env python3
"""Envoie un modèle 3D (.glb, .gltf, .fbx) sur Roblox par Open Cloud et imprime son assetId.

    python3 upload_model.py export/monster_truck.glb "Monster Truck"
    python3 upload_model.py export/crate.glb "Crate" --user-id 123456

La clé Open Cloud est lue dans ~/.config/roblox-blender/opencloud_key (écrit par cle.py).
Elle ne passe jamais en argument de commande et n'est jamais affichée.
Seul l'assetId sort sur stdout; le reste (progression, modération, erreurs) va sur stderr.
Bibliothèque standard seulement: Windows, macOS et Linux.
"""
import argparse
import json
import ssl
import sys
import time
import urllib.error
import urllib.request
import uuid
from pathlib import Path

API = "https://apis.roblox.com/assets/v1"
CONFIG_DIR = Path.home() / ".config" / "roblox-blender"
KEY_FILE = CONFIG_DIR / "opencloud_key"
CONFIG_FILE = CONFIG_DIR / "config.json"
CONTENT_TYPES = {".glb": "model/gltf-binary", ".gltf": "model/gltf+json", ".fbx": "model/fbx"}
USER_AGENT = "roblox-blender-skill/1.0"


def log(msg):
    print(msg, file=sys.stderr, flush=True)


def fail(msg, code=1):
    log(f"ERREUR: {msg}")
    sys.exit(code)


def read_key(path):
    try:
        key = Path(path).expanduser().read_text(encoding="utf-8").strip()
    except FileNotFoundError:
        fail(f"pas de clé dans {path}. Lance cle.py toi-même dans un terminal pour l'enregistrer.")
    if not key:
        fail(f"le fichier de clé {path} est vide. Relance cle.py.")
    return key


def read_user_id():
    try:
        return str(json.loads(CONFIG_FILE.read_text(encoding="utf-8")).get("user_id") or "")
    except (FileNotFoundError, ValueError):
        return ""


def multipart(fields, files):
    boundary = "----roblox-blender-" + uuid.uuid4().hex
    parts = []
    for name, value in fields.items():
        parts.append(f'--{boundary}\r\nContent-Disposition: form-data; name="{name}"\r\n\r\n'.encode())
        parts.append(value.encode("utf-8") + b"\r\n")
    for name, (filename, ctype, data) in files.items():
        parts.append(f'--{boundary}\r\nContent-Disposition: form-data; name="{name}"; filename="{filename}"\r\n'
                     f"Content-Type: {ctype}\r\n\r\n".encode())
        parts.append(data + b"\r\n")
    parts.append(f"--{boundary}--\r\n".encode())
    return b"".join(parts), f"multipart/form-data; boundary={boundary}"


def call(url, key, data=None, ctype=None):
    headers = {"x-api-key": key, "User-Agent": USER_AGENT}
    if ctype:
        headers["Content-Type"] = ctype
    req = urllib.request.Request(url, data=data, headers=headers, method="POST" if data is not None else "GET")
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            return r.status, json.loads(r.read().decode("utf-8") or "{}")
    except urllib.error.HTTPError as e:
        body = e.read().decode("utf-8", "replace")[:600]
        hint = {
            401: "clé refusée: clé incomplète, expirée ou révoquée, ou ton adresse IP n'est pas dans « Accepted IP Addresses ».",
            403: "permissions insuffisantes: la clé doit avoir l'API « Assets » avec asset:read ET asset:write.",
            429: "trop de requêtes: attends une minute et réessaie.",
        }.get(e.code, "")
        fail(f"Roblox a répondu {e.code}. {hint}\nRéponse: {body}")
    except urllib.error.URLError as e:
        if isinstance(e.reason, ssl.SSLCertVerificationError):
            if sys.platform == "win32":
                fail("certificat SSL non vérifié. Un antivirus, un VPN ou un proxy inspecte peut-être les connexions "
                     "HTTPS: réessaie sans VPN, ou ajoute une exception pour Python dans l'antivirus.")
            fail("certificat SSL non vérifié. Sur macOS avec le Python de python.org, lance une fois "
                 "« Install Certificates.command » (dossier Applications > Python 3.x), puis réessaie.")
        fail(f"pas de connexion à {url}: {e.reason}")


def main():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
        sys.stderr.reconfigure(encoding="utf-8", errors="replace")
    ap = argparse.ArgumentParser(description="Envoie un modèle 3D sur Roblox (Open Cloud) et imprime son assetId.")
    ap.add_argument("fichier", help="fichier .glb, .gltf ou .fbx")
    ap.add_argument("nom", help="nom affiché de l'asset sur Roblox")
    ap.add_argument("--user-id", help="ID Roblox du créateur (sinon: celui enregistré par cle.py)")
    ap.add_argument("--key-file", default=str(KEY_FILE), help="fichier qui contient la clé (défaut: %(default)s)")
    ap.add_argument("--description", default="Blender -> Roblox", help="description de l'asset")
    ap.add_argument("--delai", type=int, default=180, help="secondes d'attente max pour l'import (défaut: %(default)s)")
    a = ap.parse_args()

    f = Path(a.fichier)
    ctype = CONTENT_TYPES.get(f.suffix.lower())
    if not ctype:
        fail(f"format non pris en charge: {f.suffix or '(aucune extension)'}. Formats: .glb, .gltf, .fbx")
    if not f.is_file():
        fail(f"fichier introuvable: {f}")
    user_id = (a.user_id or read_user_id()).strip()
    if not user_id.isdigit():
        fail("ID Roblox manquant. Passe --user-id N, ou lance cle.py pour l'enregistrer.")
    key = read_key(a.key_file)

    request = {
        "assetType": "Model",
        "displayName": a.nom,
        "description": a.description,
        "creationContext": {"creator": {"userId": user_id}},
    }
    body, mp_type = multipart({"request": json.dumps(request)}, {"fileContent": (f.name, ctype, f.read_bytes())})
    log(f"Envoi de {f.name} ({f.stat().st_size // 1024} Ko) vers Roblox...")
    _, op = call(f"{API}/assets", key, body, mp_type)
    path = op.get("path")
    if not path:
        fail(f"réponse inattendue de Roblox: {json.dumps(op)[:600]}")

    deadline = time.time() + a.delai
    res = op
    while time.time() < deadline:
        _, res = call(f"{API}/{path}", key)
        if res.get("done"):
            r = res.get("response") or {}
            asset_id = r.get("assetId")
            if not asset_id:
                fail(f"import refusé par Roblox: {json.dumps(res)[:600]}")
            log(f"Modération: {json.dumps(r.get('moderationResult'), ensure_ascii=False)}")
            print(asset_id, flush=True)
            return
        time.sleep(2)
    fail(f"délai dépassé ({a.delai} s). Dernière réponse: {json.dumps(res)[:600]}")


if __name__ == "__main__":
    main()
