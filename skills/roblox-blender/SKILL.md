---
name: roblox-blender
description: Fait un jeu Roblox à partir d'un prompt avec Blender et Roblox Studio - modélise par script dans Blender, envoie le modèle sur Roblox (Open Cloud), l'insère dans Studio par son MCP, scripte en Luau, règle l'éclairage et teste en playtest. À utiliser pour un jeu Roblox, un modèle ou un véhicule 3D pour Roblox, ou du travail dans Roblox Studio avec Blender.
when_to_use: Déclencheurs - « jeu Roblox », « Roblox Studio », « Blender », « modèle 3D pour Roblox », « un véhicule que je peux conduire », « Roblox game », « Build a ... in Blender », « put it in Roblox », « so I can drive it ».
---

# Roblox + Blender avec Claude Code

Parle à la personne en français (ou dans sa langue). Tout ce qui est **dans le jeu** reste en anglais: noms d'objets, interface, textes, scripts.

Commande Python: `python3` sur macOS et Linux. **Sur Windows, lis d'abord `${CLAUDE_SKILL_DIR}/reference/windows.md`**: quel Python utiliser (`py -3`, `python`, ou celui de Blender), les pièges de PowerShell et de Git Bash, et le MCP de Studio. Les scripts du skill sont dans `${CLAUDE_SKILL_DIR}/scripts/`; mets toujours le chemin entre guillemets.

## Règles absolues

- **La clé Open Cloud ne passe jamais dans le chat ni en argument de commande.** Ne demande jamais à la personne de la coller ici. Pour l'enregistrer, elle lance elle-même `cle.py` dans **son propre terminal** (voir Setup). Si elle la colle quand même: n'en fais rien et dis-lui de la révoquer sur create.roblox.com/dashboard/credentials, puis d'en créer une nouvelle avec `cle.py`.
- Ne lis jamais, n'affiche jamais le fichier de clé (`~/.config/roblox-blender/opencloud_key`): pas de `cat`, `type`, `Get-Content`, ni Read. Les scripts le lisent eux-mêmes.
- Chaque envoi Open Cloud crée un asset sur le compte de la personne: regarde l'aperçu avant d'envoyer, et vise moins de ~5 envois par session.
- Ne publie pas l'expérience et ne change rien dans le Creator Hub à la place de la personne.

## Partie A: vérifier le setup (premier usage, ou dès que ça bloque)

Fais ces vérifications toi-même, dans l'ordre. Arrête-toi au premier blocage et guide la personne **une étape à la fois** avec `${CLAUDE_SKILL_DIR}/reference/setup.md` (lis la section concernée).

1. `python3 "${CLAUDE_SKILL_DIR}/scripts/verifier.py" --en-ligne` (Windows: la commande Python de windows.md) → Blender, Studio, clé et ID. Il n'affiche jamais la clé.
2. Appelle l'outil MCP `list_roblox_studios`.
   - L'outil n'existe pas → le MCP de Studio n'est pas branché: setup.md § 1 (interrupteur dans Studio, puis redémarrer Claude Code). Sur Windows, si l'interrupteur ne suffit pas: windows.md, le `.mcp.json`.
   - Liste vide, ou « Place is not open » → Studio fermé ou sur son accueil: demande d'ouvrir une place. Propose `${CLAUDE_SKILL_DIR}/exemples/place_depart.rbxlx` (File → Open from File).
   - Plusieurs Studio → prends celui dont le `name` est la place de travail; demande seulement si c'est ambigu. Passe toujours son `studio_id`.
3. Blender introuvable → setup.md § 2.
4. Clé absente ou refusée → setup.md § 3. Avant de donner la commande, lis l'ID Roblox toi-même: `execute_luau` (Edit) avec `return game:GetService("StudioService"):GetUserId()`. Donne ensuite la commande complète à coller dans un **autre** terminal:
   `python3 "<chemin absolu>/scripts/cle.py" --user-id <ID>`. Windows: la ligne exacte que `verifier.py` imprime (elle commence par `& "C:\...\python.exe"`), suivie de `--user-id <ID>`, à coller dans **PowerShell**, pas dans Git Bash. Attends qu'elle écrive « c'est fait », puis relance `verifier.py --en-ligne`.

Le setup est bon quand `verifier.py` ne signale rien à régler et que `list_roblox_studios` montre la place.

## Partie B: le pipeline

Le prompt tient souvent en une ligne (« Build a monster truck in Blender and put it in an arena with a jump so I can drive it. »). **Ne pose pas de questions de design**: décide, annonce tes choix en une phrase, et note-les dans le journal. Une petite chose très belle bat une grosse chose moyenne.

Travaille dans le dossier courant: `blender/` (scripts), `export/` (GLB, rendus), `captures/`, `JOURNAL.md`.

### 1. Modéliser par script

Pars de `${CLAUDE_SKILL_DIR}/exemples/caisse.py` (minimal) et de `exemples/monster_truck.py` (complet: carrosserie, 4 roues, flammes et nom peints dans la texture). Lance:

`blender -b --factory-startup --python blender/<asset>.py -- "<chemin absolu>/export"` (~8 s pour un modèle simple; utilise le chemin de Blender donné par `verifier.py`).

- **Une unité Blender = un stud.** Z en haut. Le devant pointe vers **-Y** dans Blender: il arrive vers -Z dans Roblox, le `LookVector`. Blender -X arrive à la **droite** du conducteur (rotation propre, pas de miroir). Un personnage fait ~5 studs, un véhicule ~10-14 de long.
- **Couleurs par texture-palette**: une petite image (ex. 8 × 2 cases), interpolation `Closest`, chaque face mappée au centre de sa case. Une seule texture par pièce: c'est ce que l'import de Roblox garde (`TextureID`). Texte ou logo: peins-le dans une zone de la même texture.
- ⚠️ Écris les UV dans `mesh.uv_layers.active`, **jamais** dans `uv_layers.new()`: les primitives ont déjà `UVMap`, une nouvelle couche est ignorée et les couleurs sortent au hasard.
- **Une pièce qui bouge = un objet séparé** (roue, hélice, porte). Chaque objet devient un `MeshPart` qui prend le nom du **mesh**: fais `obj.data.name = obj.name`. Le pivot de chaque `MeshPart` est recentré sur sa boîte englobante. Reste sous ~10 000 triangles par pièce.
- La barre: low-poly stylisé, **chanfreins partout** (modificateur Bevel), couleurs franches avec des accents, proportions exagérées, détails qui racontent l'objet (phares, boulons, autocollants, logo). `exemples/monster_truck_apercu.png` montre le niveau visé.

### 2. Regarder avant d'envoyer

Rends un aperçu EEVEE (`export/<asset>_preview.png`, fond transparent, 3/4 avant) et **lis l'image** avec Read. Si c'est un cube avec des cylindres collés dessus, ce n'est pas la barre: chanfreins, détails, accents, proportions, et rends de nouveau. **Au moins une itération** avant le premier envoi. Copie les aperçus qui comptent dans `captures/`.

### 3. Exporter et envoyer

`bpy.ops.export_scene.gltf(filepath=..., export_format="GLB", use_selection=True)`, puis:

`python3 "${CLAUDE_SKILL_DIR}/scripts/upload_model.py" export/<asset>.glb "<Display Name>"`

Il imprime l'assetId seul sur stdout (~10-15 s, modération comprise; « Approved » attendu). Formats: `.glb`, `.gltf`, `.fbx`.

### 4. Insérer dans Studio

`insert_asset` avec `assetId` et `assetType: "Model"`. Il arrive en **package**: supprime son `PackageLink` avant de le modifier. Les `MeshPart` sont parfois rangés dans des sous-modèles `<nom>_Node`: cherche-les avec `GetDescendants()`. Vérifie par `execute_luau` que chaque `MeshPart` a son nom et un `TextureID` rempli.

Pas de raccourci: `AssetService:CreateAssetAsync` est refusé depuis le MCP, et un `EditableMesh` marche mais ne persiste pas dans la place.

### 5. Scripter

Construis le décor et la logique avec `execute_luau` (Edit). Pour un script, crée-le (`Instance.new("Script")`, `.Source = ...`) puis relis-le avec `script_read`; corrige avec `multi_edit`. Relis toujours la source avant de jouer: une ligne de brouillon oubliée suffit à casser le script.

Véhicule: lis `${CLAUDE_SKILL_DIR}/reference/vehicule.md` (rig physique chiffré, correctifs du tonneau et de l'escalade des murs) et pars de `exemples/vehicule/Drive.lua`.

### 6. Passe d'éclairage (obligatoire)

Par `execute_luau`:
- `Lighting.LightingStyle = Enum.LightingStyle.Realistic` et `Lighting.PrioritizeLightingQuality = true`: c'est l'équivalent actuel de « Future ». Relis les deux valeurs après.
- `Atmosphere`, `Sky`, `ColorCorrectionEffect`, `BloomEffect` léger, `SunRaysEffect`, `ShadowSoftness` ~0,2, `ClockTime` à l'heure dorée ou en plein jour franc, le soleil sur le devant de l'objet principal.
- Sol et décor avec matériau et couleur. Le baseplate gris n'apparaît sur aucune capture finale.

`Lighting.Technology` est obsolète (remplacé en 2025 par les deux propriétés ci-dessus) et refusé par le MCP en lecture comme en écriture: ignore-le. `place_depart.rbxlx` part déjà en Realistic.

### 7. Tester soi-même, sans qu'on le demande

`start_stop_play` (true) → `character_navigation` → `user_keyboard_input` (`keyPress`, `keyDown`, `wait`, `keyUp`) → `screen_capture` → `get_console_output` → `start_stop_play` (false).

Une fonctionnalité n'est finie que quand la capture la montre **et** que la console est propre. Quand un bug apparaît en jouant, note-le (cause, correctif) et rejoue jusqu'à ce que ça passe. Trop rapide pour la capture: un `LocalScript` temporaire qui imprime positions et vitesses, lu dans `get_console_output`, puis retiré.

### 8. Icônes (optionnel)

Rends un PNG transparent 512 × 512 dans Blender, sers `export/` en local en arrière-plan (`python3 -m http.server 8765 --directory export`), puis `upload_image` avec `imagePaths: ["http://localhost:8765/<fichier>.png"]` → `rbxassetid://...`. Arrête le serveur après. Windows: `--bind 127.0.0.1` et l'adresse `http://127.0.0.1:8765/...` (windows.md).

### 9. Garder les preuves

- `JOURNAL.md`: une ligne par étape avec l'heure, ce qui a été fait, ce que ça a pris, ce qui a cassé. Note l'heure de début et de fin.
- Les rendus Blender sont des fichiers: copie-les dans `captures/`. Les `screen_capture` du MCP ne restent que dans la conversation: pour garder une capture de Studio en fichier, demande à la personne d'en faire une (macOS Cmd+Maj+4, Windows Win+Maj+S), ou sur macOS `screencapture -x captures/<quoi>.png`.
- Le MCP ne sauvegarde pas la place: à la fin, demande à la personne de faire **Ctrl+S** (Cmd+S sur Mac) dans Studio.

## Fichiers du skill

- `scripts/verifier.py`: rapport de setup. `scripts/cle.py`: la personne enregistre sa clé, elle-même. `scripts/upload_model.py`: envoi Open Cloud → assetId.
- `exemples/caisse.py`, `exemples/monster_truck.py`, `exemples/monster_truck_apercu.png`, `exemples/place_depart.rbxlx`, `exemples/vehicule/Drive.lua`.
- `reference/setup.md`: guide pas à pas du setup. `reference/windows.md`: tout ce qui change sur Windows. `reference/vehicule.md`: recette véhicule.
