#!/usr/bin/env python3
"""Enregistre ta clé Open Cloud Roblox et ton ID Roblox, sur ton ordinateur seulement.

Lance-le TOI-MÊME dans un terminal (pas à travers Claude):
    macOS / Linux : python3 cle.py
    Windows       : dans PowerShell (pas Git Bash), la ligne que donne verifier.py,
                    du genre: & "C:\\...\\python.exe" "C:\\...\\cle.py"   (ou: py -3 cle.py)
    Option        : --user-id 123456   (ton ID Roblox, s'il est déjà connu)

La clé est demandée sans s'afficher à l'écran, puis écrite dans
~/.config/roblox-blender/opencloud_key (lisible par toi seul hors Windows).
Elle ne passe jamais dans le chat, ni en argument de commande.
"""
import argparse
import json
import os
import ssl
import sys
import urllib.error
import urllib.request
import uuid
from getpass import getpass
from pathlib import Path

CONFIG_DIR = Path.home() / ".config" / "roblox-blender"
KEY_FILE = CONFIG_DIR / "opencloud_key"
CONFIG_FILE = CONFIG_DIR / "config.json"
WINDOWS = os.name == "nt"


def write_private(path, text):
    """Écrit un fichier que seul l'utilisateur peut lire (600 hors Windows)."""
    fd = os.open(str(path), os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(fd, "w", encoding="utf-8") as fh:
        fh.write(text)
    if not WINDOWS:
        os.chmod(path, 0o600)


def test_key(key):
    """Demande à Roblox une opération qui n'existe pas: 404 = clé acceptée, 401/403 = refusée. Ne crée rien."""
    url = f"https://apis.roblox.com/assets/v1/operations/{uuid.uuid4()}"
    req = urllib.request.Request(url, headers={"x-api-key": key, "User-Agent": "roblox-blender-skill/1.0"})
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            return r.status, ""
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode("utf-8", "replace")[:300]
    except urllib.error.URLError as e:
        if isinstance(e.reason, ssl.SSLCertVerificationError):
            if WINDOWS:
                return None, ("certificat SSL non vérifié. Un antivirus, un VPN ou un proxy inspecte peut-être les "
                              "connexions HTTPS: réessaie sans VPN, ou ajoute une exception pour Python.")
            return None, ("certificat SSL non vérifié. Sur macOS avec le Python de python.org, lance une fois "
                          "« Install Certificates.command » (Applications > Python 3.x).")
        return None, str(e.reason)


def main():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    ap = argparse.ArgumentParser(description="Enregistre la clé Open Cloud et l'ID Roblox sur cet ordinateur.")
    ap.add_argument("--user-id", help="ton ID Roblox (les chiffres de roblox.com/users/ID/profile)")
    ap.add_argument("--sans-test", action="store_true", help="ne pas vérifier la clé auprès de Roblox")
    a = ap.parse_args()

    if not sys.stdin.isatty():
        # Aussi le cas de Git Bash sur Windows: pour un Python Windows, sa fenêtre n'est pas un vrai terminal
        option = f" --user-id {a.user_id}" if a.user_id else ""
        print("Ce script se lance toi-même, dans ton propre terminal, pour que la clé ne passe pas par Claude.")
        if WINDOWS:
            print("Ouvre PowerShell (menu Démarrer, tape « PowerShell »), pas Git Bash, et colle cette ligne:")
            print(f'& "{sys.executable}" "{Path(__file__).resolve()}"{option}')
        else:
            print(f"Ouvre un terminal et tape: python3 \"{Path(__file__).resolve()}\"{option}")
        sys.exit(2)

    print("== Clé Open Cloud Roblox ==")
    print("Colle ta clé puis appuie sur Entrée. Rien ne s'affiche pendant que tu colles: c'est normal.")
    if WINDOWS:
        print("(Si Ctrl+V ne fait rien, fais un clic droit dans la fenêtre pour coller.)")
    key = getpass("Clé: ").strip()
    if len(key) < 20 or any(c.isspace() for c in key):
        print("Ça ne ressemble pas à une clé complète (trop courte ou avec des espaces). Rien n'a été enregistré.")
        sys.exit(1)

    old = {}
    try:
        old = json.loads(CONFIG_FILE.read_text(encoding="utf-8"))
    except (FileNotFoundError, ValueError):
        pass
    user_id = (a.user_id or "").strip()
    while not user_id.isdigit():
        hint = f" [Entrée = garder {old['user_id']}]" if old.get("user_id") else ""
        print("Ton ID Roblox: les chiffres dans l'adresse de ton profil, roblox.com/users/ID/profile.")
        user_id = input(f"ID Roblox{hint}: ").strip() or str(old.get("user_id") or "")
        if not user_id.isdigit():
            print("Seulement des chiffres, s'il te plaît.")

    if not a.sans_test:
        code, detail = test_key(key)
        if code == 404:
            print("Test auprès de Roblox: clé acceptée.")
        elif code in (401, 403):
            print(f"Test auprès de Roblox: clé REFUSÉE ({code}). Rien n'a été enregistré.")
            print("Vérifie sur create.roblox.com/dashboard/credentials: API « Assets » avec asset:read ET asset:write,")
            print("et « Accepted IP Addresses » qui contient 0.0.0.0/0 (ou ton adresse IP). Puis relance ce script.")
            if detail:
                print(f"Réponse de Roblox: {detail}")
            sys.exit(1)
        else:
            print(f"Test auprès de Roblox impossible ({code or 'pas de réponse'}): {detail}")
            print("La clé est enregistrée quand même. Le premier envoi dira si elle marche.")

    CONFIG_DIR.mkdir(parents=True, exist_ok=True)
    if not WINDOWS:
        os.chmod(CONFIG_DIR, 0o700)
    write_private(KEY_FILE, key + "\n")
    write_private(CONFIG_FILE, json.dumps({**old, "user_id": user_id}, indent=2) + "\n")
    print(f"Enregistré dans {CONFIG_DIR}")
    print("C'est fait. Retourne dans Claude Code et écris « c'est fait ».")


if __name__ == "__main__":
    main()
