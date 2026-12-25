# ZZ Wars : la galaxie associative

Nouvelle version de mon site de ZZ1, centrée sur mon engagement associatif à l'ISIMA. Elle est publiée sur https://julen.sometgarcia.fr/associatif/ : le déploiement du portfolio récupère ce dossier tel quel.

- Un générique d'ouverture déroulant, puis une carte. Autour du soleil ISIMA, cinq planètes dont la taille suit l'importance :
  - le BDE et ses lunes (conseil d'administration, week-end d'accueil, soirées, refonte du site, ZZ Event) ;
  - Drezzing et sa boutique en ligne ;
  - les clubs (Rezzo, ISIMALT) ;
  - le bénévolat pour l'école (30 ans de l'ISIMA, remise des diplômes 2026) ;
  - le karting (cours de management de projet).
- En 3D, la carte devient une galaxie spirale barrée (bulbe doré, bras bleutés, nébuleuses), ISIMA en son noyau. Chaque planète ci-dessus y devient l'étoile d'un système, et ses lunes en sont les planètes (avec quelques petites lunes décoratives ; le karting a une ceinture d'astéroïdes). Un clic sur une étoile, ou un zoom poussé jusqu'au bout, fait sauter en hyperespace dans son système ; le bouton ✦, ou un dézoom poussé jusqu'au bout, ramène à la galaxie. Le HTML garde la forme d'un seul système solaire, que la version sans 3D affiche.
- Les planètes sont calculées par la carte graphique (`source-3d/planetes.js`, copie de celui du portfolio) : désert, océan sous la tempête, géante gazeuse, glace, forêt, lave, planète-ville…
- Zoom : un clic sur un astre fait plonger la caméra vers lui avant d'ouvrir sa fiche ; boutons +/−, pincement, Ctrl + molette, et glisser une fois zoomé. Une fiche ouverte depuis un autre système (lien d'une autre fiche) fait d'abord sauter dans le bon système.
- Chaque astre ouvre une fiche, affichée avec `:target` (l'adresse `#fiche-…`), sans JavaScript.
- L'introduction suit le défilement (`script.js`). Avec WebGL, `galaxie3d.js` la dessine en 3D avec Three.js : on avance dans les étoiles pendant le générique, le saut en hyperespace étire les étoiles, puis la caméra freine et bascule au-dessus de la galaxie. Les astres restent des liens HTML, placés chaque image sur leur astre 3D. Sans WebGL, la version CSS reste ; avec « réduire les animations », la page est immobile.
- `galaxie3d.js` est **généré** à partir de `source-3d/galaxie3d.js` par `bash associatif/source-3d/construire.sh` (Three.js et esbuild sont téléchargés le temps du calcul). Il est versionné car la page n'a droit qu'à ses propres scripts. Le déploiement ne publie pas `source-3d/`.
- Les commentaires `<!-- À enrichir : … -->` dans `index.html` signalent les détails à compléter (années, chiffres, missions).

- Trois langues : `index.html` (français, la référence), `en/index.html` et `es/index.html`. Une modification du texte se reporte à la main dans les trois fichiers ; le style et le script sont communs.

Pour le prévisualiser, il suffit d'ouvrir `index.html` dans un navigateur.

La version d'origine du site est à la racine du dépôt ; sa page de connexion (formulaire, `login.php`, `database.php`) a été retirée.
