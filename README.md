# SOLSTICE : L’Observatoire d’Éclipse

Jeu d’action et d’arène en 2D, jouable dans le navigateur. Tu incarnes un Gardien qui affronte 16 vagues d’ennemis dans un observatoire céleste, avec quatre boss différents, quatre univers visuels, un pouvoir unique par partie et des pickups temporaires.

Le jeu est écrit en HTML, CSS et JavaScript, avec un rendu Canvas 2D et un son généré par l’API Web Audio. Il n’utilise aucune bibliothèque externe ni étape de compilation. Personnages, décors et icônes sont dessinés par le code ; seule la police de titre (Cinzel, licence SIL OFL) est un fichier fourni.

## Sommaire

- [Lancer le jeu](#lancer-le-jeu)
- [Commandes](#commandes)
- [Principes de jeu](#principes-de-jeu)
- [Vagues, univers et boss](#vagues-univers-et-boss)
- [Pouvoir unique de la partie](#pouvoir-unique-de-la-partie)
- [Pickups : soins et bonus](#pickups--soins-et-bonus)
- [Ennemis](#ennemis)
- [Reliques](#reliques)
- [Talents permanents](#talents-permanents)
- [Score, fragments et médailles](#score-fragments-et-médailles)
- [Options et sauvegarde](#options-et-sauvegarde)
- [Structure du projet](#structure-du-projet)
- [Pour les développeurs](#pour-les-développeurs)

## Lancer le jeu

Les fichiers doivent être rangés ainsi, car `index.html` charge les scripts depuis le dossier `js/` :

```text
solstice/
├── index.html
├── styles.css
├── sw.js
├── fonts/          (police Cinzel et sa licence)
└── js/
    ├── config.js
    ├── icons.js
    ├── audio.js
    ├── fx.js
    ├── world.js
    ├── sim.js
    ├── actors.js
    ├── render.js
    └── app.js
```

Ouvre ensuite `index.html` dans un navigateur récent (Chrome, Edge, Firefox ou Safari à jour).

Tu peux aussi passer par un petit serveur local, par exemple si Python est installé :

```bash
python -m http.server 8000
```

Puis ouvre `http://localhost:8000`.

## Commandes

### Clavier et souris

| Action | Commande |
| --- | --- |
| Se déplacer | Maintenir le clic gauche, ou touches fléchées |
| Frapper (combo de 3 coups) | Clic gauche bref, ou `J` (maintenir pour enchaîner) |
| Parer et repousser | `D`, `K` ou clic droit |
| Élan | `A`, `Espace` ou `Maj` |
| Lance Astrale | `Z` |
| Tourbillon d’Airain | `Q` |
| Éclat Solaire | `S`, `E`, `L` ou molette |
| Activer le pouvoir de la partie | `R` (ou clic sur le slot Pouvoir) |
| Tracer le trajet de Chrono-Ligne | Clics sur la plateforme pendant les 6 s de temps figé |
| Pause | `Échap` ou `P` |
| Couper ou rétablir le son | Touche position `M` QWERTY (voir remarque), ou bouton `♪` |
| Choisir une relique | `1`, `2`, `3` |
| Ouvrir les talents (écran titre) | `T` |
| Recommencer (écran de fin) | `R` |

Remarque sur le clavier AZERTY : le raccourci du son est lié à la position de la touche `M` d’un clavier QWERTY. En AZERTY, il correspond donc à la touche située à droite du `N` (celle de la virgule). La touche `R` reste physique et fonctionne identiquement sur AZERTY et QWERTY.

### Écran tactile

Un joystick virtuel et sept boutons apparaissent en jeu : Frappe, Élan, Parer, Lance, Tourbillon, Éclat et Pouvoir. Pendant Chrono-Ligne, un simple toucher sur la plateforme ajoute un point au trajet.

## Principes de jeu

| Mécanique | Fonctionnement |
| --- | --- |
| Parade | Renvoie les projectiles et bloque les charges ennemies. |
| Parade Parfaite | Obtenue au début de la fenêtre de parade. Renvoi plus puissant, plus d’énergie et une charge d’Élan rendue. |
| Éclipse | Traverser un tir, une onde de choc ou un rayon au tout début d’un Élan. Déclenche un ralenti, rend une charge et donne de l’énergie. |
| Éclat Solaire | Disponible quand la jauge est assez remplie. Inflige de gros dégâts autour de toi et retourne les projectiles proches contre les ennemis. |
| Série (combo) | Augmente le multiplicateur de score, jusqu’à ×8. Elle retombe après 3,2 secondes sans action ou si tu perds des PV. |
| Orbe-clé | Projectile doré du boss. Le renvoyer inflige de lourds dégâts et l’étourdit. |

Le Gardien démarre avec 100 PV, 2 charges d’Élan et une jauge solaire à 35.

## Vagues, univers et boss

Une relique est proposée après chaque vague, sauf la dernière.

Une vague se joue en **assauts** : le suivant arrive quand il ne reste presque plus d’ennemis, ou d’office après 13 secondes. Un **champion** (halo doré) a 2,4 fois plus de PV, frappe 25 % plus fort et lâche un bonus en tombant.

| Vague | Nom | Assauts |
| --- | --- | --- |
| 1 | L’Éveil de l’Astrolabe | 2 Sentinelles · 1 Sentinelle, 1 Arbalétrier |
| 2 | Les Veilleurs du Seuil | 2 Arbalétriers · 2 Sentinelles, 1 Arbalétrier |
| 3 | Le Vent se lève | 2 Faucheurs · 2 Sentinelles, 1 Arbalétrier · 2 Faucheurs, 1 Arbalétrier |
| 4 | Gardien de l’Observatoire | **L’Horloger du Solstice** |
| 5 | Cendres d’Or | 1 Prêtre, 3 Sentinelles · 1 Prêtre, 2 Arbalétriers, 2 Sentinelles |
| 6 | Racines d’Obsidienne | 1 Colosse, 2 Faucheurs · 1 Colosse, 2 Arbalétriers, 2 Faucheurs |
| 7 | La Grande Nuée | 3 Faucheurs, 1 Sentinelle · 3 Faucheurs, 1 Prêtre, 1 Arbalétrier · Faucheur champion, 1 Colosse, 2 Arbalétriers |
| 8 | Gardienne du Jardin | **La Rosace Astrale**, 2 Arbalétriers |
| 9 | Les Toiles du Crépuscule | 1 Tisserand, 3 Sentinelles · 2 Tisserands, 2 Faucheurs · 1 Prêtre, 2 Arbalétriers |
| 10 | Murailles de Laiton | 2 Gardiens de Laiton, 1 Arbalétrier · 1 Gardien de Laiton, 3 Arbalétriers, 1 Prêtre · 1 Colosse, 2 Faucheurs |
| 11 | Le Chœur Abyssal | 2 Prêtres, 1 Tisserand · 2 Colosses, 2 Faucheurs · Prêtre champion, 1 Gardien de Laiton, 1 Tisserand, 1 Arbalétrier |
| 12 | Gardien de l’Abysse | **Le Prisme Abyssal**, 1 Tisserand, 1 Arbalétrier |
| 13 | Le Feu sous l’Airain | 2 Gardiens de Laiton, 3 Faucheurs · 2 Colosses, 3 Arbalétriers · 2 Tisserands, 3 Sentinelles, 1 Prêtre |
| 14 | La Meute Écarlate | 5 Faucheurs, 1 Arbalétrier · Faucheur champion, 2 Tisserands, 2 Prêtres · Faucheur champion, 2 Colosses, 3 Faucheurs |
| 15 | Le Dernier Rempart | 2 Gardiens de Laiton, 2 Tisserands, 3 Arbalétriers · Colosse champion, 2 Prêtres, 4 Faucheurs · Gardien de Laiton et Prêtre champions, 1 Gardien de Laiton, 2 Tisserands, 3 Faucheurs |
| 16 | Le Solstice sans Fin | **L’Éclipse Absolue**, 2 Tisserands |

### Univers

Chaque univers change la palette, le ciel, les décors et les motifs de la plateforme (sans modifier la géométrie de collision), et accorde un avantage de partie.

| Vagues | Univers | Avantage |
| --- | --- | --- |
| 1 à 4 | Observatoire Solaire | +20 % d’Éclat Solaire, recharge d’Élan 12 % plus rapide |
| 5 à 8 | Jardin des Étoiles | +1 PV toutes les 5 s, +1 bouclier par vague |
| 9 à 12 | Abysse de Cristal | Étourdissement des parades +40 %, tirs renvoyés +25 % de dégâts |
| 13 à 16 | Forge de l’Éclipse | +20 % de dégâts, Éclat Solaire 15 % moins coûteux |

### Boss et ambiances

Chaque univers se termine par son propre boss, en trois phases (changement à 60 % puis 25 % de PV). Le vaincre rend 30 % des PV. Un boss qui vient d’être étourdi résiste quelques secondes à un nouvel étourdissement.

| Vague | Boss | PV | Signature | Ambiance |
| --- | --- | --- | --- | --- |
| 4 | L’Horloger du Solstice | 2 600 | Éventail de tirs, onde et météores, aiguilles balayantes | Éclipse Cramoisie |
| 8 | La Rosace Astrale | 9 000 | Pétales : des bras de tirs tournent, il faut se glisser entre eux | Floraison Funeste |
| 12 | Le Prisme Abyssal | 17 000 | Murs circulaires percés d’une brèche | Nuit Prismatique |
| 16 | L’Éclipse Absolue | 36 000 | Combine toutes les attaques, triple rayon en phase 3 | Néant Astral |

## Pouvoir unique de la partie

Chaque partie propose **Chrono-Ligne** comme pouvoir unique (indépendamment des avantages d’univers et des reliques). Il apparaît sous forme d’orbe au début de la partie : tu ne peux en ramasser qu’un seul. Une fois récupéré, il reste disponible pour toute la partie via `R` (ou le slot Pouvoir), avec un temps de recharge de 22 s.

Les trois autres pouvoirs ci-dessous sont des variantes jouables pour tester d’autres styles, activables via un paramètre d’URL (`?power=cheat_volley`, `?power=solar_nova`, `?power=mirror_storm`).

| Pouvoir | Durée | Recharge | Effet |
| --- | --- | --- | --- |
| ⌛ Chrono-Ligne | 6 s | 22 s | Fige le temps et les ennemis pendant 6 s. Clique autant de fois que tu veux sur la plateforme pour tracer ton itinéraire ; à la fin des 6 s, tu te déplaces d’un coup sur chaque point et **élimines en one shot** les ennemis sur la trajectoire, boucliers inclus. Un boss perd 25 % de ses PV max, une seule fois par activation. |
| ⚡ Rafale Cheatée | 5 s | 20 s | Tirs guidés surpuissants à cadence accélérée pendant que tu te déplaces. |
| ☀ Nova Solaire | 5 s | 22 s | Aura incandescente qui pulvérise les ennemis autour de toi à intervalles réguliers. |
| ❖ Tempête de Miroirs | 5 s | 20 s | Quatre lames orbitales qui tranchent les ennemis et convertissent les tirs proches en projectiles alliés guidés. |

Pendant Chrono-Ligne, le HUD affiche le chronomètre et le nombre de points cliqués ; si aucun point n’est tracé, le pouvoir se termine sans déplacement.

## Pickups : soins et bonus

Des objets apparaissent régulièrement sur la plateforme, à l’écart des obélisques et des bassins :

| Pickup | Durée sur l’arène | Effet |
| --- | --- | --- |
| ✚ Soin | 5 s avant disparition | Rend 18 PV immédiatement au contact. |
| ✦ Orbe de pouvoir | Jusqu’à récupération | Donne le pouvoir unique de la partie (1 seul par partie). |
| Bonus | 6 s avant disparition | Applique l’un des effets temporaires ci-dessous. |

| Bonus temporaire | Durée | Effet |
| --- | --- | --- |
| ⚔ Surpuissance | 8 s | +60 % de dégâts |
| ➤ Célérité | 8 s | +45 % de vitesse de déplacement |
| ⛨ Égide | Immédiat | +2 bouclier |
| ☀ Éclat Infini | 8 s | Éclat Solaire à 45 % du coût en énergie |
| ✧ Phase Astrale | 3,5 s | Invulnérabilité complète |

Un compte à rebours s’affiche sous chaque objet et sur les bonus actifs dans le HUD ; les objets clignotent juste avant de disparaître.

## Ennemis

Les PV indiqués sont les valeurs de base. À chaque vague, les ennemis gagnent en PV (de plus en plus vite : × 2 à la vague 5, × 6 à la vague 9, × 16 à la vague 16), en dégâts (+11 % par vague) et en cadence (+6 % par vague). Ces réglages sont dans `RAMP` et `BOSSES`, au début de `js/sim.js`.

| Ennemi | PV | Comportement |
| --- | --- | --- |
| Sentinelle | 64 | Charge au corps à corps |
| Arbalétrier Astral | 58 | Tire trois traits en éventail à distance |
| Faucheur de Vent | 76 | Tourne autour de toi, tire puis fonce |
| Colosse d’Obsidienne | 210 | Frappe le sol : onde de choc et salve circulaire |
| Prêtre d’Éclipse | 105 | Salve circulaire puis téléportation |
| Gardien de Laiton | 155 | Bouclier frontal : attaque-le de côté ou de dos (Chrono-Ligne le ignore) |
| Tisserand du Crépuscule | 118 | Crée des failles au sol et lance des tirs à tête chercheuse |

## Reliques

Trois reliques sont tirées au hasard parmi celles que tu n’as pas encore.

| Relique | Effet |
| --- | --- |
| Lame de Miroir | Les projectiles renvoyés se divisent en 3 traits, avec plus de dégâts |
| Cendres du Phénix | L’Élan laisse une traînée de braises |
| Cœur d’Airain | Les Parades Parfaites libèrent un arc de foudre |
| Aube Double | Le 3e coup du combo lance une onde à longue portée |
| Sablier d’Or | Fenêtres de Parade et d’Éclipse élargies, +30 % de gain d’énergie |
| Égide Stellaire | Bouclier renouvelé à chaque vague, +20 PV à l’obtention |
| Lance Céleste | Plus de portée et de dégâts en mêlée, les critiques soignent 2 PV |
| Zéphyr Doré | +1 charge d’Élan, vitesse et recharge améliorées |
| Couronne d’Éclipse | Éclat Solaire plus puissant et moins coûteux |
| Écho de l’Égide | Chaque Parade libère une onde qui blesse et repousse |
| Lance Jumelle | La Lance tire deux traits supplémentaires |
| Aube Vampirique | +8 PV tous les 8 ennemis vaincus |
| Pendule d’Éclipse | Fenêtre d’Éclipse allongée de 60 %, avec onde étourdissante |
| Pluie d’Étoiles | Une étoile filante frappe un ennemi toutes les 6 s |
| Sandales de Lumière | Vitesse +25 % pendant environ 2 s après une élimination |

## Talents permanents

Ils s’achètent avec les Fragments d’Éclipse dans l’Arbre Astral et restent acquis d’une partie à l’autre.

| Talent | Effet par niveau | Niveaux | Coût du niveau 1 |
| --- | --- | --- | --- |
| Vitalité Solaire | +15 PV max | 5 | 100 |
| Vigueur Astrale | +10 % de dégâts | 5 | 120 |
| Flux Céleste | Temps de recharge réduits de 8 % | 5 | 150 |
| Égide Permanente | +1 bouclier au début de chaque vague | 3 | 250 |
| Résonance du Phénix | +15 % de gain d’Éclat Solaire | 5 | 180 |
| Maîtrise de l’Éclipse | Éclat Solaire : +12 % de dégâts, +6 % de rayon | 4 | 220 |

Le prix augmente à chaque niveau.

## Score, fragments et médailles

Chaque vague terminée rapporte 300 points multipliés par son numéro, en plus des points gagnés au combat.

À la fin d’une partie, les fragments sont calculés ainsi (minimum 6) :

`score / 420 (arrondi) + 12 par vague terminée + 35 par boss vaincu + 140 en cas de victoire`

| Médaille | Condition |
| --- | --- |
| Maître de Parade | Au moins 5 Parades Parfaites |
| Danseur d’Éclipse | Au moins 4 Éclipses |
| Sans Égratignure | Aucun PV perdu et au moins 2 vagues terminées |
| Série Impériale | Série de 15 ou plus |
| Tueur d’Horloger | Au moins 1 boss vaincu |
| Solstice Restauré | Victoire |

## Options et sauvegarde

Le menu Options et Accessibilité permet de régler le volume, d’activer le son, de réduire ou désactiver les secousses d’écran, de réduire les flashs et d’activer la visée assistée au clavier.

La progression (records, fragments, talents, réglages) est enregistrée dans le `localStorage` du navigateur, sous la clé `solstice_save_v1`. Effacer les données du site supprime la sauvegarde. Si le stockage est bloqué, le jeu fonctionne, mais rien n’est conservé.

## Structure du projet

| Fichier | Rôle |
| --- | --- |
| `index.html` | Structure de la page : HUD, slot Pouvoir, bandeaux de bonus et pickups, menus et écrans |
| `styles.css` | Mise en forme et adaptation aux petits écrans |
| `sw.js` | Nettoie le cache hors ligne laissé par une ancienne version en ligne |
| `js/config.js` | Constantes, univers, ambiances de boss, pouvoirs, pickups, bonus, reliques, ennemis, talents et fonctions mathématiques |
| `js/audio.js` | Musique adaptative et effets sonores synthétisés |
| `js/fx.js` | Effets visuels : secousses, ralentis, particules, traces au sol |
| `js/world.js` | Génération du décor par univers, avec mise en cache |
| `js/sim.js` | Logique du jeu : joueur, ennemis, combats, vagues, pouvoirs, pickups et bonus |
| `js/render.js` | Dessin de la scène, des effets et de l’écran titre sur le Canvas |
| `js/actors.js` | Dessin du Gardien, des ennemis et des boss |
| `js/icons.js` | Icônes des compétences, reliques, talents, pouvoirs et bonus |
| `js/app.js` | Boucle principale, entrées (dont clics Chrono-Ligne), interface et sauvegarde |

## Pour les développeurs

Ordre de chargement : `config`, `audio`, `fx`, `world`, `sim`, `render`, `app`. Tous les modules partagent l’objet global `SOLSTICE`.

Simulation sans navigateur : la logique de jeu est séparée de l’affichage et peut tourner sous Node.js. Depuis la racine du projet :

```js
require('./js/config.js');
require('./js/world.js');
require('./js/sim.js');

const S = globalThis.SOLSTICE;
const sim = new S.GameSim({ seed: 42 });
sim.startGame();
for (let i = 0; i < 600; i++) sim.update(1 / 60, {});
console.log(sim.getHudSnapshot());
```

Débogage : dans la console du navigateur, `SOLSTICE_APP` donne accès à `sim`, `renderer` et `save`.

Modifier l’équilibrage : la plupart des valeurs sont dans `js/config.js` (`S.POWERS`, `S.PICKUPS`, `S.PICKUP_BONUSES`, `S.UNIVERSES`, `S.RELICS`, `S.TALENTS`). La composition des vagues se trouve au début de `js/sim.js`.
