# Sur Windows

À lire avant la première commande quand la personne est sur Windows. Écrit à partir de la documentation de Claude Code et de Roblox, **pas encore éprouvé sur un vrai PC**: si une étape ne marche pas, dis-le à la personne et propose-lui d'ouvrir une issue sur GitHub avec le message d'erreur.

## Quel terminal exécute tes commandes

- Si Git for Windows est installé, ton outil Bash passe par **Git Bash**, et un outil **PowerShell** existe à côté.
- Sinon, tu n'as que l'outil **PowerShell**.

Deux pièges, selon le shell:
- **PowerShell**: une commande qui commence par un chemin entre guillemets doit commencer par `&`, sinon c'est une erreur de syntaxe. `& "C:\Program Files\Blender Foundation\Blender 5.2\blender.exe" -b ...`
- **Git Bash**: les arguments qui commencent par `/` sont convertis en chemins Windows (`/c` devient `C:/`). Pour passer `/c` à `cmd.exe`, préfixe la commande avec `MSYS_NO_PATHCONV=1`, ou passe par l'outil PowerShell.

Les chemins de ce skill (`${CLAUDE_SKILL_DIR}`) sont des chemins Windows: garde-les entre guillemets, ils marchent dans les deux shells. Une commande à donner **à la personne** est toujours pour **PowerShell**, avec des chemins `C:\...` (dans Git Bash, `cygpath -w "<chemin>"` convertit un chemin `/c/...`).

## Quel Python

Sur Windows, `python3` n'existe souvent pas, et `python` peut être l'alias du Microsoft Store: il ne fait rien, ou ouvre le Store. Essaie dans cet ordre, et garde le premier qui affiche `Python 3.`:

1. `py -3 --version` (le lanceur installé avec Python de python.org)
2. `python --version`
3. **Le Python fourni avec Blender**, qui contient tout ce dont les scripts ont besoin:
   - Git Bash: `ls "/c/Program Files/Blender Foundation/"*/*/python/bin/python.exe`
   - PowerShell: `Get-ChildItem "C:\Program Files\Blender Foundation\*\*\python\bin\python.exe"`

Utilise ensuite cette même commande pour `verifier.py` et `upload_model.py`. N'envoie la personne installer Python (https://www.python.org/downloads/, cocher « Add python.exe to PATH ») que si les trois échouent.

Pour `cle.py`, que la personne lance elle-même: donne-lui la ligne exacte que `verifier.py` imprime. Elle commence par `& "C:\...\python.exe"`, c'est-à-dire le Python qui a fait tourner `verifier.py`, avec son chemin complet. Elle la colle dans **PowerShell** (menu Démarrer, taper « PowerShell »), **pas dans Git Bash**: pour un Python Windows, Git Bash n'est pas un vrai terminal, et `cle.py` refuse de demander la clé. Dans l'Invite de commandes (cmd), la même ligne marche sans le `&`.

## Blender

`verifier.py` le cherche dans `C:\Program Files\Blender Foundation\Blender *\` et dans Steam, et imprime la commande toute prête pour les deux shells. Utilise `blender.exe`, pas `blender-launcher.exe` (celui-là n'a pas de sortie console).

## Le MCP de Roblox Studio

1. D'abord l'interrupteur de Studio (reference/setup.md § 1): panneau **Assistant** → **⋯** → **Manage MCP Servers** (ou **Settings** → **MCP Servers**, selon la version) → **Enable Studio as MCP server**, puis le client **Claude Code** dans la liste de connexion rapide. La personne redémarre Claude Code.
2. Si l'outil `list_roblox_studios` n'existe toujours pas: écris toi-même, avec ton outil d'écriture de fichier, un `.mcp.json` dans le dossier de travail, avec la configuration Windows que Roblox documente:

   ```json
   {
     "mcpServers": {
       "Roblox_Studio": {
         "command": "cmd.exe",
         "args": ["/c", "%LOCALAPPDATA%\\Roblox\\mcp.bat"]
       }
     }
   }
   ```

   Pas de ligne de commande à échapper: c'est la voie la plus sûre dans les deux shells. La personne redémarre Claude Code et **approuve** le serveur quand Claude Code le lui demande. `verifier.py` dit si `mcp.bat` existe. Absent: Studio n'est pas à jour, ou n'a jamais été ouvert depuis la mise à jour.
3. Si le serveur est listé dans `/mcp` mais en échec: essaie `"args": ["/c", "cd /d %LOCALAPPDATA%\\Roblox && mcp.bat"]` (une variante rapportée par la communauté, non confirmée par Roblox).

## Icônes: le petit serveur local

Sur Windows, lie le serveur à la boucle locale, sinon le pare-feu de Windows affiche une alerte: `-m http.server 8765 --bind 127.0.0.1 --directory export`, en arrière-plan, puis `upload_image` avec `http://127.0.0.1:8765/<fichier>.png`.

## Le reste

- La clé est enregistrée dans `%USERPROFILE%\.config\roblox-blender\` (le même `~/.config/roblox-blender/` que sur Mac).
- Captures de Studio en fichier: demande à la personne **Win+Maj+S**, puis de l'enregistrer dans `captures\`.
- Sauvegarder la place: **Ctrl+S** dans Studio, c'est la personne qui le fait.
