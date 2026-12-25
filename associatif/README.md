# ZZ Wars : la galaxie associative

Nouvelle version de mon site de ZZ1, centrée sur mon engagement associatif à l'ISIMA. Elle est publiée sur https://julen.sometgarcia.fr/associatif/ : le déploiement du portfolio récupère ce dossier tel quel.

- Un générique d'ouverture déroulant, puis une carte. Autour du soleil ISIMA, cinq planètes dont la taille suit l'importance :
  - le BDE et ses lunes (conseil d'administration, week-end d'accueil, soirées, refonte du site, ZZ Event) ;
  - Drezzing et sa boutique en ligne ;
  - les clubs (Rezzo, ISIMALT) ;
  - le bénévolat pour l'école (30 ans de l'ISIMA, remise des diplômes 2026) ;
  - le karting (cours de management de projet).
- Les planètes sont calculées par la carte graphique (`source-3d/planetes.js`, copie de celui du portfolio) : désert, océan sous la tempête, géante gazeuse, glace, forêt, lave, planète-ville…
- Zoom : un clic sur un astre fait plonger la caméra vers lui avant d'ouvrir sa fiche ; boutons +/−, pincement, Ctrl + molette, et glisser une fois zoomé. Les noms des lunes apparaissent quand on zoome.
- Chaque astre ouvre une fiche, affichée avec `:target` (l'adresse `#fiche-…`), sans JavaScript.
- L'introduction suit le défilement (`script.js`). Avec WebGL, `galaxie3d.js` la dessine en 3D avec Three.js : on avance dans les étoiles pendant le générique, le saut en hyperespace étire les étoiles, puis la caméra freine et bascule au-dessus du système solaire. Les astres restent des liens HTML, placés chaque image sur leur astre 3D. Sans WebGL, la version CSS reste ; avec « réduire les animations », la page est immobile.
- `galaxie3d.js` est **généré** à partir de `source-3d/galaxie3d.js` par `bash associatif/source-3d/construire.sh` (Three.js et esbuild sont téléchargés le temps du calcul). Il est versionné car la page n'a droit qu'à ses propres scripts. Le déploiement ne publie pas `source-3d/`.
- Les commentaires `<!-- À enrichir : … -->` dans `index.html` signalent les détails à compléter (années, chiffres, missions).

- Trois langues : `index.html` (français, la référence), `en/index.html` et `es/index.html`. Une modification du texte se reporte à la main dans les trois fichiers ; le style et le script sont communs.

Pour le prévisualiser, il suffit d'ouvrir `index.html` dans un navigateur.

La version d'origine du site est à la racine du dépôt ; sa page de connexion (formulaire, `login.php`, `database.php`) a été retirée.
