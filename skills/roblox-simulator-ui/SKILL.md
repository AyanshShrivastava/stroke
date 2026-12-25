---
name: roblox-simulator-ui
description: Créer ou adapter des interfaces Roblox Simulator au style Stud saturé de Santchez, à partir du kit fourni : HUD sans cadres, boutons illustrés rectangulaires, menus responsive et panneau Admin. Utiliser pour retrouver ce style précis, pas pour les VFX ou les mécaniques de jeu.
---

# Roblox Simulator UI

Reproduire le style Stud du kit, pour Codex comme pour Claude. Le livrable est une interface Roblox utilisable et éditable, pas une maquette seule. Les demandes explicites de l'utilisateur priment sur les valeurs proposées ici.

## Base de travail

- Lire [la charte](references/style.md) pour les dimensions et les choix graphiques.
- Pour réutiliser les composants, lire [l'intégration](references/integration.md). Le fichier `assets/Simulator-UI-Starter.rbxlx` contient les composants et les scripts ; inspecter uniquement les éléments nécessaires.
- Sur une place existante, modifier les composants présents plutôt que recopier toute la place. Sur une nouvelle place, utiliser le starter comme base si adapté.
- Avec un MCP Studio disponible, identifier la place ciblée, sauvegarder les éléments remplacés et effectuer les écritures sur cette place uniquement. Sans MCP, produire les fichiers locaux et préciser ce qui n'a pas été testé dans Studio.

## Signature visuelle

Conserver les textures Stud, les reflets diagonaux, les couleurs très saturées, les bordures rectangulaires noires et blanches, le relief et la police blanche épaisse avec contour noir. Éviter une transformation en tableau de bord lisse à grandes cartes arrondies.

Les compteurs permanents montrent uniquement une icône et une valeur, sans rectangle ni fond. Les boutons de navigation sont carrés, illustrés et légèrement arrondis ; les fenêtres ont un bandeau coloré et un fond Stud sombre.

Utiliser des icônes cartoon nettes, transparentes, adaptées au nouveau jeu. Les étoiles, flammes et fumées du starter sont des visuels de remplacement, pas une collection d'icônes finales. Ne pas récupérer les logos privés d'un autre projet. Conserver le petit crédit `@santchez_as` du kit sauf demande contraire ; ne pas le présenter comme l'auteur des ressources tierces.

## Construire sans casser l'existant

1. Relever les fenêtres demandées, les données réelles, les événements et les composants déjà présents. Ne pas inventer de progression, de boutique ou de récompenses pour remplir une UI.
2. Réutiliser les fonds, bordures, boutons et bandeaux du kit. Adapter les libellés et illustrations au jeu cible ; ne pas importer les noms d'un ancien jeu.
3. Prévoir les états vide, chargé, verrouillé, sélectionné et confirmation uniquement là où ils ont une utilité. Les actions indisponibles restent clairement inactives.
4. Rendre le HUD et le bouton Admin visibles dans l'éditeur. Garder les fenêtres séparées dans `StarterGui`, avec des noms compréhensibles et `Enabled` pour choisir l'aperçu. Le panneau Admin doit inclure son contenu, sa navigation et son bouton : son cadre seul ne suffit pas.
5. Éviter les doublons en Play : les aperçus marqués `FreeKitEditorPreview` sont retirés avant la création des interfaces interactives. Les modifications des aperçus ne sont pas automatiquement répercutées dans les constructeurs : mettre à jour les deux lorsqu'on change un composant.
6. Brancher l'affichage sur les données existantes. Les permissions et les opérations sensibles restent validées côté serveur ; rendre un bouton visible ne donne aucun droit Admin.

## Validation et arrêt

Vérifier dans l'éditeur puis en Play : ouverture/fermeture, boutons, superpositions, texte lisible, icônes sans déformation, défilement et absence de doublons. Tester les résolutions réellement disponibles, en distinguant tests exécutés et dimensions seulement calculées.

Pour un assombrissement modal, utiliser un `ScreenGui` plein écran séparé (`ScreenInsets=None`, `IgnoreGuiInset=true`) sous la fenêtre ; ne pas déplacer le HUD pour contourner les marges de sécurité. Vérifier que ce fond couvre aussi la bande supérieure et se masque à la fermeture.

Préserver les mécaniques, les autres UI et les VFX hors du périmètre demandé. Terminer lorsque le style, l'affichage dans l'éditeur et les interactions demandées sont vérifiés. Livrer le fichier ou les modifications et citer les limites concrètes restantes.
