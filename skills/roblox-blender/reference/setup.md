# Guide de setup, étape par étape

À donner à la personne **une étape à la fois**, seulement celle qui bloque. Parle simplement: beaucoup de gens qui font du Roblox n'ont jamais ouvert un terminal.

Commande Python: `python3` sur macOS et Linux. Sur Windows, voir `windows.md` (`py -3`, `python` ou le Python de Blender). Dans les commandes ci-dessous, `SCRIPTS` = le dossier `scripts/` de ce skill (chemin absolu, entre guillemets).

## 1. Roblox Studio et son MCP

Symptôme: l'outil `list_roblox_studios` n'existe pas dans la session, ou ne répond pas.

1. Installer Roblox Studio: https://create.roblox.com/ → « Start Creating ». Se connecter avec son compte Roblox.
2. Ouvrir une place (n'importe laquelle, par exemple `exemples/place_depart.rbxlx` du skill: **File → Open from File**, ou un nouveau **Baseplate**). Le panneau Assistant n'existe que dans une place ouverte.
3. Dans Studio, ouvrir le panneau **Assistant**, cliquer sur **⋯** → **Manage MCP Servers** (ou **Settings** → onglet **MCP Servers**, selon la version de Studio).
4. Activer **Enable Studio as MCP server**, puis activer le client **Claude Code** (ou **Claude Code CLI**) dans la liste de connexion rapide (ChatGPT/Codex, Claude Code, Claude Desktop, Cursor, VS Code).
5. **Redémarrer Claude Code** (taper `/exit`, puis relancer `claude` dans le même dossier): les serveurs MCP se chargent au démarrage. Vérifier avec `/mcp` que le serveur de Roblox Studio est connecté.

Alternative manuelle, **macOS seulement** (vérifiée):

```
claude mcp add Roblox_Studio -- /Applications/RobloxStudio.app/Contents/MacOS/StudioMCP
```

Sur Windows, Roblox documente `cmd.exe /c %LOCALAPPDATA%\Roblox\mcp.bat` au lieu d'un chemin vers StudioMCP: la marche à suivre (un `.mcp.json` dans le dossier de travail) est dans `windows.md`.

Ensuite:
- `list_roblox_studios` rend une liste vide → Studio est fermé: l'ouvrir.
- Les outils répondent « Place is not open » → Studio est sur son écran d'accueil: ouvrir une place.
- Plusieurs Studio dans la liste → prendre celui dont le `name` est la place de travail. Si c'est ambigu, demander à la personne lequel.

## 2. Blender

Symptôme: `verifier.py` dit « Blender: introuvable ».

1. Installer Blender 4.2 ou plus récent: https://www.blender.org/download/ (les exemples sont testés avec Blender 5.2).
2. Relancer `verifier.py`. Il cherche dans le PATH, dans `/Applications/Blender.app` (macOS), dans `C:\Program Files\Blender Foundation\Blender *\` et dans le dossier Steam (Windows).
3. Installé ailleurs: mettre le chemin complet de l'exécutable dans la variable d'environnement `BLENDER`, ou l'utiliser directement dans la commande `-b --factory-startup --python ...`.

## 3. La clé Open Cloud (pour envoyer les modèles sur Roblox)

Pourquoi: Studio ne peut pas importer un fichier 3D par le MCP (`AssetService:CreateAssetAsync` y est refusé). On envoie donc le `.glb` par l'API Open Cloud de Roblox, avec une clé qui appartient à la personne.

À faire par la personne, dans son navigateur:
1. Aller sur https://create.roblox.com/dashboard/credentials (Creator Hub → Credentials).
2. **Create API Key**. Un nom au choix (ex. `claude-blender`).
3. **Access Permissions**: choisir l'API **Assets**, cocher **asset:read** et **asset:write**.
4. **Accepted IP Addresses**: ajouter `0.0.0.0/0` (toutes les adresses), ou seulement sa propre adresse IP si elle sait laquelle.
5. **Save & Generate**, puis **copier la clé** (elle ne s'affiche qu'une fois).

Puis, **dans son propre terminal** (pas dans Claude Code):
- macOS: ouvrir l'app Terminal. Windows: ouvrir PowerShell (menu Démarrer → « PowerShell »).
- Coller la commande que Claude lui donne, du genre:

```
python3 "SCRIPTS/cle.py" --user-id 123456
```

Sur Windows, c'est la ligne que `verifier.py` imprime, avec le chemin complet de Python et un `&` devant (PowerShell l'exige devant un chemin entre guillemets), à coller dans **PowerShell**, pas dans Git Bash:

```
& "C:\...\python.exe" "SCRIPTS\cle.py" --user-id 123456
```

Le script demande la clé (rien ne s'affiche quand on colle, c'est normal; sur Windows, clic droit pour coller si Ctrl+V ne marche pas), la teste auprès de Roblox sans rien créer, et l'enregistre dans `~/.config/roblox-blender/` (Windows: `%USERPROFILE%\.config\roblox-blender\`).

L'ID Roblox (`--user-id`): Claude le lit lui-même dans Studio avec `execute_luau` (Edit) → `return game:GetService("StudioService"):GetUserId()`. Sinon, ce sont les chiffres dans l'adresse du profil: `roblox.com/users/<ID>/profile`.

Si la clé est refusée:
- 401 → clé mal copiée, révoquée ou expirée, ou adresse IP non acceptée.
- 403 → il manque `asset:read` ou `asset:write` sur l'API Assets.
Corriger sur la page Credentials, régénérer si besoin, relancer `cle.py`.

**Si la personne a collé sa clé dans le chat**: lui dire de la révoquer tout de suite sur la page Credentials (la supprimer ou la régénérer), d'en créer une nouvelle et de passer par `cle.py`. Ne pas réutiliser la clé collée.

## 4. Python

`verifier.py` exige Python 3.8 ou plus. Pas installé: https://www.python.org/downloads/ (sur Windows, cocher « Add python.exe to PATH » pendant l'installation). Sur Windows, avant de faire installer Python, essaie celui fourni avec Blender (`windows.md`): il suffit, et la personne n'a rien à installer.

macOS avec le Python de python.org: si un envoi échoue avec « certificat SSL non vérifié », lancer une fois « Install Certificates.command » dans le dossier Applications → Python 3.x.
