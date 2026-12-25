# Réutiliser le starter

Le fichier `../assets/Simulator-UI-Starter.rbxlx` est une place locale, avec sol et spawn de test, sans aura. Il contient des ressources de base UIVERSE conservées et des images génériques Roblox ; ce skill ne prétend pas créer de nouveaux droits sur les ressources tierces. Ne pas inclure des assets privés supplémentaires dans un export partagé.

## Répartition des composants

| Emplacement | Contenu |
|---|---|
| `StarterGui.MainHUD` | Racine utilisée par le constructeur interactif |
| `StarterGui.UI_MainHUD` | Aperçu visible du HUD |
| `StarterGui.UI_EnergyCornerLinks` | Aperçu des deux boutons supérieurs droits |
| `StarterGui.UI_*` | Aperçus des fenêtres, activables avec Enabled |
| `StarterGui.UI_Admin` | Aperçu complet de l'Admin, incluant son bouton |
| `StarterGui.KitCredit` | Crédit persistant |
| `StarterPlayerScripts.UIverseHud` | Constructeur client des fenêtres et des interactions |
| `ReplicatedStorage.EnergyUITheme` | Palette, surfaces Stud, styles de sélection et interrupteurs |
| `ReplicatedStorage.EnergyUIStyle` | Images de fond Stud et reflets |
| `ReplicatedStorage.EnergyUITemplates` | Navigation, Window et Card |
| `ReplicatedStorage.EnergyUIAdminTemplates` | Navigation, boutons, titre, statistique et champ |
| `ReplicatedStorage.EnergyUIScreens` | Déclarations des menus, lignes, onglets et états vides |
| `ReplicatedStorage.EnergyUIWindowLayout` | Calcul des tailles et grilles responsive |
| `ReplicatedStorage.UIverseIcons`, `EnergyUIWindowIcons` | Affectation des images génériques, à remplacer par les icônes du jeu cible |
| `ReplicatedStorage.EnergyUIPreferences`, `EnergyUIEnglish` | Préférences locales et traductions |
| `ServerScriptService.UIverseAdmin` | Validation et commandes Admin ; modules de configuration et d'adaptation enfants |
| `ServerStorage.UIverseLibrary.AdminPanel` | Template interactif Admin avec son LocalScript |

Les noms `Energy*` sont internes au kit, pas des mécaniques à imposer au nouveau jeu. Adapter conjointement les noms et leurs références si renommage. Les fenêtres du starter correspondent à un exemple de simulateur ; n'ajouter que celles utiles au projet.

## Données

Le constructeur attend un attribut JSON `EnergyUIState` du joueur. Lire les accès réels dans le script avant branchement : les noms ont été neutralisés pour ce kit.

Une entrée de menu prend la forme `{summary, rows, progress, progressLabel}`. Une ligne suit `{title, detail, caption, action, id, icon, expiresAt}`. Les données réelles remplacent les listes par défaut. Les actions passent par le RemoteEvent facultatif `ReplicatedStorage.EnergyUI.Action` ; c'est au serveur du jeu de vérifier les achats, équipements et ressources. Le kit ne fournit pas cette progression.

Les statistiques sont lues depuis `leaderstats` ou les attributs du joueur. Adapter ce contrat au jeu existant plutôt que créer des statistiques factices. Les aperçus peuvent afficher un tiret, mais les données réelles doivent être vérifiées en Play.

## Admin

Définir explicitement l'attribut numérique `OwnerUserId` du script serveur pour l'utilisateur destinataire. Les listes Admins et Moderators sont dans son module AdminConfig. Ne jamais conserver un compte privé d'un ancien projet comme propriétaire d'un kit partagé.

Le catalogue `EnergyAdminCatalog` décrit les commandes ; AdminServices reçoit les adaptateurs vers les systèmes du jeu. Les commandes sans service restent indisponibles. La navigation générique de l'aperçu Admin est statique ; le contenu interactif vient du LocalScript sous le template serveur. Pour changer l'organisation, modifier ce LocalScript et actualiser l'aperçu, pas seulement son cadre.

## Limites connues du starter

Les aperçus ont été matérialisés depuis les fenêtres existantes. Ils ne sont pas la source automatique des constructeurs : garder les changements cohérents entre les deux. Les boutons d'un aperçu ne s'exécutent pas en mode Edit.

Les catégories génériques de l'aperçu Admin peuvent différer des catégories fonctionnelles du catalogue hérité. Les harmoniser pour la demande cible avant de livrer un Admin interactif.

La neutralisation des anciens noms a été contrôlée sur fichier ; le comportement complet du starter neutralisé doit encore être vérifié en Play avant réutilisation en production. Ne pas présenter cette copie comme un backend de simulateur prêt à publier.
