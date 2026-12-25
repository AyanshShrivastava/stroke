# Charte Stud Simulator

## Composants

| Élément | Traitement |
|---|---|
| Fond de fenêtre | Anthracite bleuté, texture Stud visible mais secondaire |
| Bandeau | Couleur saturée, dégradé, reflet diagonal, double bordure |
| Navigation | Carrés de référence 100 × 100 px, icône 62 × 62, texte 18 px |
| Compteurs | Icône 50 × 50 et texte 32 px, blanc avec contour noir, aucun fond |
| Typographie | FredokaOne ; titres 28–40 px, contenu 18–24 px selon contexte |
| Bordures | Extérieur noir environ 4 px, liseré intérieur blanc environ 1,5 px |
| Angles | Rectangulaires, rayon discret autour de 2 px |
| Bouton fermer | Carré rose/rouge, X blanc, contraste fort |
| Crédit | Petit texte discret en bas à droite : `Crédit : @santchez_as` |

Les dimensions sont des points de départ à adapter au contenu, pas des tailles fixes sur tous les appareils.

Palette de départ : vert #14C15C, rose #FA2C6F, violet #A12EF8, orange #FFA00F, bleu #1398FB, indigo #4863E1. Affecter une couleur par famille de menus sans imposer les catégories d'un ancien jeu.

## Responsive

Références PC en proportions de l'écran : inventaire et boutique 65 % × 75 %, effets 60 % × 65 %, voyage 55 % × 65 %, œufs 50 % × 60 %, prestige 45 % × 50 %, réglages 40 % × 55 %, tutoriel 45 % × 60 %. Réduire les espaces vides pour les petits contenus.

Sur PC, le starter agrandit modérément les textes avec `clamp(sqrt(min(width/1920,height/1080)), .85, 1.6)` et augmente le nombre de colonnes plutôt que d'étirer les icônes. Sur mobile, fenêtre autour de 94 % de la surface disponible, cartes adaptées au toucher et défilement. Sur tablette, fenêtre autour de 86 %, avec réglages plus étroits. Respecter les zones sûres pour les contrôles, indépendamment du fond modal plein écran.

Viser des cibles tactiles d'au moins 44 px. Vérifier 1920 × 1080, 2560 × 1440, 3840 × 2160, téléphone portrait/paysage et tablette lorsque les outils le permettent. Un émulateur tactile n'est pas un test PC même à résolution identique.

## Images et mouvement

`ScaleType=Fit`, ratio préservé, source de taille suffisante pour la taille affichée. Corriger la résolution ou la mise à l'échelle à la source ; ne pas masquer le flou avec une autre couche. Préférer des composants Roblox natifs pour les contours et les dégradés.

Survol : légère hausse d'échelle, environ 1,045 sur 0,16 s. Clic : départ autour de 0,88 puis retour avec easing Back sur 0,28 s. Ouverture : léger zoom de 0,94 à 1 et fondu du fond. Respecter l'option de réduction des animations lorsqu'elle existe. Pas de mouvement décoratif qui nuit aux valeurs numériques.
