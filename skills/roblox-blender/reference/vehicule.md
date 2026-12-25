# Recette véhicule (conduisible au clavier)

Tirée de la démo BLAZE (monster truck de ~14 studs, 4 roues de 4,6 studs), réglée en jouant. Les valeurs ci-dessous sont celles du camion final qui passe le saut, tourne à fond à plat et ne grimpe plus les murs. Pour un autre gabarit, garde les proportions et refais le calcul de renversement (plus bas).

## Le principe

Le modèle Blender sert à l'**apparence**. La physique se fait avec des pièces Roblox **invisibles** (`Transparency = 1`). Chaque `MeshPart` visuel est soudé (`WeldConstraint`) à sa pièce physique, avec `CanCollide = false` et `Massless = true`. Chaque roue visuelle est soudée à **sa** roue physique pour tourner avec elle.

Avant de monter le rig: le modèle inséré est un package, supprime son `PackageLink`. Les `MeshPart` peuvent être rangés dans des sous-modèles `<nom>_Node`: cherche-les avec `GetDescendants()` et sors-les au besoin.

## La structure (noms attendus par `exemples/vehicule/Drive.lua`)

```
Truck (Model, PrimaryPart = Chassis)
├── Body, Visual_FL/FR/RL/RR   MeshParts visuels (Blender). Body soudé au Chassis, chaque Visual_XX soudé à Wheel_XX
├── Chassis    Part invisible 5,2 × 2 × 11, densité 0,3, friction 0,3, CanCollide = true
│   ├── Strut_XX        Attachment, axe X pointé vers le HAUT, à (±3,3 ; -3,4 ; ∓3,7) du centre
│   ├── SpringTop_XX    Attachment 2 studs au-dessus de Strut_XX
│   ├── PromptAttachment  au-dessus de la cabine → ProximityPrompt « DrivePrompt »
│   │                     (KeyboardKeyCode E, HoldDuration 0, MaxActivationDistance 18,
│   │                      RequiresLineOfSight false, ActionText "Drive", ObjectText = nom du véhicule)
│   └── (optionnel) Attachments de phares (SpotLight) et d'échappement (ParticleEmitter « Smoke »)
├── Ballast    Part invisible 2 × 0,6 × 7, DENSITÉ 20, CanCollide = false, 4,5 studs sous le centre du châssis, soudé
├── DriverSeat VehicleSeat, Massless, CanCollide = false, soudé au Chassis
├── Knuckle_XX Part invisible 1 × 1 × 1, densité 4, CanCollide = false, au centre de la roue
│   ├── Strut       Attachment, même orientation que Strut_XX
│   │   CylindricalConstraint « Strut »: Attachment0 = Chassis.Strut_XX, Attachment1 = Knuckle.Strut
│   │     LimitsEnabled, LowerLimit -1, UpperLimit 0,9 (débattement)
│   │     AngularActuatorType Servo, ServoMaxTorque 1 000 000, AngularSpeed 3, AngularResponsiveness 45
│   │     attribut booléen « Front » (true pour les roues avant)
│   ├── SpringBottom  Attachment
│   │   SpringConstraint « Spring »: SpringTop_XX → SpringBottom, Stiffness 17 500, Damping 1 100, FreeLength 2,57
│   └── Axle        Attachment, axe X = -X du modèle (vers la gauche), pour les 4 roues
├── Wheel_XX   Part Shape = Cylinder 1,9 × 4,6 × 4,6, invisible, densité 0,6,
│   │          Friction 1,1 avec FrictionWeight 100 (le pneu impose sa friction au sol), CanCollide = true
│   ├── Axle   Attachment, même orientation que Knuckle.Axle
│   │   HingeConstraint « Motor »: Attachment0 = Knuckle.Axle, Attachment1 = Wheel.Axle,
│   │     ActuatorType Motor, MotorMaxAcceleration 500 000 (le script règle AngularVelocity et MotorMaxTorque)
│   └── NoCollisionConstraint roue ↔ Chassis
└── Drive      Script serveur: copie `exemples/vehicule/Drive.lua`
```

Pourquoi l'axe `Axle` vers -X sur les 4 roues: le devant du véhicule est -Z (`LookVector`). Une rotation positive autour de -X fait rouler vers -Z, donc une seule `AngularVelocity` positive fait avancer les quatre roues.

Le ressort est posé avec 2 studs entre ses attachments pour une longueur libre de 2,57: le camion s'assoit de ~0,57 stud sous son poids (masse totale ~294). Si tu changes la masse, recale `Stiffness` pour garder une flèche d'environ un demi-stud.

## Le script `Drive.lua`

W/S accélère et recule, A/D braque (4 roues directrices). `ProximityPrompt` sur **E** → `VehicleSeat:Sit(humanoid)`, puis `SetNetworkOwner(joueur)` sur l'assemblage pour que la conduite soit fluide. Le conducteur est caché pendant qu'il conduit. Réglages en tête de fichier: `MAX_SPEED 75` studs/s, `REVERSE_SPEED 30`, `DRIVE_TORQUE 22000`, `COAST_TORQUE 1500`, braquage avant 28°, arrière 14°.

La direction se règle d'après les **positions** des roues (attribut `Front`), pas d'après leurs noms: Blender -X arrive à la **droite** du conducteur.

## Bug 1: tonneau en virage (trouvé en jouant)

Symptôme: après la réception du saut, W + D à 75 studs/s, le camion se couche sur le flanc.

Cause: les pneus accrochaient plus que le seuil de renversement. Seuil ≈ **demi-voie / hauteur du centre de masse**. Avec une demi-voie de 3,3 et un centre de masse à 2,9 studs: 1,14 g. Friction des pneus 1,6: le camion bascule avant de glisser.

Correctif (il faut les quatre):
- lest **bas et lourd** (Ballast densité 20, à 1,2 stud du sol) → centre de masse à 2,12, seuil ≈ 1,6 g;
- friction des pneus à **1,1**, sous le seuil: il glisse au lieu de rouler;
- braquage avant réduit à ×0,3 à vitesse max (`frontScale = 1 - 0,7 × vitesse/MAX`);
- braquage arrière coupé au-delà de 45 studs/s.

Règle générale: **friction des pneus < demi-voie / hauteur du centre de masse**, avec de la marge.

## Bug 2: il grimpe les murs (trouvé en jouant)

Symptôme: à pleine vitesse, des roues de 4,6 studs escaladent un mur de 6 et le camion reste perché, trop penché pour le redressement auto.

Correctif:
- **barrière invisible** de 30 studs de haut le long des murs (Parts ancrées, `Transparency = 1`, `CanCollide = true`);
- redressement auto: si `UpVector.Y < 0,6` et vitesse < 8 pendant 2,5 s, `PivotTo` debout 6 studs plus haut (dans `Drive.lua`).

## Tester un véhicule

1. `start_stop_play` (true), puis `character_navigation` jusqu'au véhicule (`instance_path` du Chassis).
2. `user_keyboard_input`: `keyPress` E, puis `keyDown` W, `wait` 1,5, `keyUp` W.
3. `screen_capture` et `get_console_output`, puis `start_stop_play` (false).

À 75 studs/s, 1,5 s de W fait ~90 studs: trop vite pour la capture. Pour mesurer, ajoute un `LocalScript` temporaire qui imprime toutes les 0,1 s la position, la vitesse et `UpVector.Y` du Chassis, lis-le dans `get_console_output`, puis retire-le. Critères: démarre sur E, roule, tourne à fond **à plat** (`UpVector.Y` ≈ 1), passe le saut et retombe sur ses roues (`UpVector.Y` > 0,9 à la réception), la barrière l'arrête, console propre.

Pour un saut en `WedgePart`, vérifie au raycast que la rampe monte dans le bon sens avant de jouer.
