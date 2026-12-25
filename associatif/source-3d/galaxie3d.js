// Galaxie associative en 3D : un seul décor Three.js pour toute l'introduction.
// Pendant le générique, on avance dans un champ d'étoiles ; au saut, les étoiles s'étirent
// en traînées ; à la sortie de l'hyperespace, la caméra freine et bascule au-dessus de la
// galaxie : une spirale barrée (bulbe doré, bras bleutés, nébuleuses), ISIMA en son noyau.
// Chaque association y est une étoile ; un clic (ou un zoom poussé jusqu'au bout) fait sauter
// en hyperespace dans son système, où ses activités sont des planètes, parfois avec des lunes.
// Le bouton « galaxie » (ou un dézoom poussé jusqu'au bout) fait le saut inverse.
//
// Les astres restent des liens HTML (<a href="#fiche-…">) : ce module les place chaque image
// à l'endroit où l'astre 3D est dessiné. Le HTML garde sa forme de système solaire (la version
// sans 3D l'affiche tel quel) : chaque .porteur devient un système, sa .planete en est l'étoile
// et ses .lune en sont les planètes. Clavier, lecteurs d'écran et clics marchent comme avant.
//
// Source de ../galaxie3d.js : voir construire.sh dans ce dossier.
import {
  WebGLRenderer, Scene, PerspectiveCamera, Group, Color, Vector3, Quaternion,
  SphereGeometry, PlaneGeometry, BufferGeometry, Float32BufferAttribute, BufferAttribute,
  LineBasicMaterial, LineDashedMaterial, ShaderMaterial,
  Mesh, Line, LineSegments, Points, AdditiveBlending, BackSide, MathUtils,
} from "three";
import { monde as creerMonde, animerMondes } from "./planetes.js";

const etape = (p, debut, fin) => Math.min(1, Math.max(0, (p - debut) / (fin - debut)));
const doux = (k) => k * k * (3 - 2 * k);
const sortie = (k) => 1 - Math.pow(1 - k, 3);

// Étoile de chaque système, d'après la classe du lien de l'association. La taille suit
// l'importance : le BDE d'abord, puis Drezzing, les clubs, le bénévolat et le karting.
// chaud / froid : couleurs du cœur et du bord ; place : distance au noyau dans la galaxie et bras.
const ETOILES = {
  "planete-bde": { rayon: 3.0, chaud: 0xfff3c4, froid: 0xff9420, halo: 0xffb347, place: [10.5, 0, 0.15] },
  "planete-drezzing": { rayon: 2.5, chaud: 0xf4f9ff, froid: 0x5c9cff, halo: 0x7cc4ff, place: [15.5, 1, 0.1] },
  "planete-clubs": { rayon: 2.38, chaud: 0xffd6a6, froid: 0xff5522, halo: 0xff7a3a, place: [19.5, 2, -0.1] },
  "planete-benevolat": { rayon: 2.12, chaud: 0xfffcec, froid: 0xffcc60, halo: 0xffe7a0, place: [23.5, 3, 0.05] },
  "planete-karting": { rayon: 1.75, chaud: 0xffb48a, froid: 0xd82a14, halo: 0xff5a3a, place: [27, 0, -0.12], ceinture: true },
};
// Planètes des systèmes (les .lune du HTML) : des mondes dans l'esprit de la saga, un désert, une
// forêt, des planètes-villes qui s'illuminent la nuit, une géante gazeuse… (motifs : voir planetes.js).
// lunes : nombre de petites lunes décoratives autour de la planète.
const ASPECT = {
  "lune-ca": { rayon: 1.28, monde: "rocheuse" },
  "lune-wea": { rayon: 1.55, monde: "foret", lunes: 1 },
  "lune-soirees": { rayon: 1.42, monde: "ville", lunes: 1 },
  "lune-site": { rayon: 1.15, monde: "lave" },
  "lune-zzevent": { rayon: 1.82, monde: "gazeuse", couleurs: [0xc9b3ff, 0x8b5cf6, 0x4c2a8a, 0xeee4ff], atmo: 0xb18cff, anneau: true, lunes: 2 },
  "lune-boutique": { rayon: 1.49, monde: "ville", couleurs: [0x3e4a5a, 0x6f7d8f, 0x222a33, 0x7fe3ff], atmo: 0x8fd8ff, lunes: 1 },
  "lune-rezzo": { rayon: 1.28, monde: "glace", lunes: 1 },
  "lune-isimalt": { rayon: 1.35, monde: "desert", couleurs: [0xe3a440, 0xb56d1c, 0x6e3a0e, 0xffe2a0], atmo: 0xffc163 },
  "lune-30ans": { rayon: 1.22, monde: "oceanique", lunes: 1 },
  "lune-diplomes": { rayon: 1.28, monde: "glace", couleurs: [0xfff6dc, 0xf0d58a, 0xb8913a, 0xffffff], atmo: 0xffe6a0 },
};
const RAYON_GALAXIE = 30;
const INCLINAISON_GALAXIE = MathUtils.degToRad(52);
const INCLINAISON_SYSTEME = MathUtils.degToRad(33);
const DUREE_SAUT = 1.9;       // secondes, de l'élan à l'arrivée
// Spirale barrée : la barre va de -BARRE à +BARRE sur l'axe x, les bras partent de ses bouts
const BARRE = 5;
const PAS = 1 / Math.tan(MathUtils.degToRad(14));   // enroulement des bras (angle d'ouverture de 14°)
const angleBras = (r, bras) => bras * (Math.PI / 2) + PAS * Math.log(Math.max(r, BARRE) / BARRE);

function classeDe(el, table) {
  return Object.keys(table).find((c) => el.classList.contains(c));
}

// Halo lumineux autour d'une sphère (bord brillant, centre transparent)
function halo(rayon, couleur, force = 1) {
  return new Mesh(
    new SphereGeometry(rayon, 48, 32),
    new ShaderMaterial({
      transparent: true, side: BackSide, blending: AdditiveBlending, depthWrite: false,
      uniforms: { couleur: { value: new Color(couleur) }, force: { value: force } },
      vertexShader: "varying vec3 n; varying vec3 v; void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); n = normalize(normalMatrix * normal); v = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }",
      fragmentShader: "varying vec3 n; varying vec3 v; uniform vec3 couleur; uniform float force; void main(){ float i = pow(clamp(-dot(n, v), 0.0, 1.0), 2.6); gl_FragColor = vec4(couleur * i * force, i * force); }",
    }),
  );
}

function cercle(rayon, couleur, opacite, pointille) {
  const pts = [];
  const n = 200;
  for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI * 2; pts.push(Math.cos(a) * rayon, 0, Math.sin(a) * rayon); }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pts, 3));
  const m = pointille
    ? new LineDashedMaterial({ color: couleur, transparent: true, opacity: opacite, dashSize: 0.35, gapSize: 0.25 })
    : new LineBasicMaterial({ color: couleur, transparent: true, opacity: opacite });
  const l = new Line(g, m);
  if (pointille) l.computeLineDistances();
  return l;
}

// Une étoile : surface en granulation qui bouillonne, bord assombri, deux halos
const ETOILE_VERTEX = "varying vec3 p; varying vec3 n; varying vec3 v; void main(){ p = position; vec4 mv = modelViewMatrix * vec4(position,1.0); n = normalize(normalMatrix * normal); v = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }";
const ETOILE_FRAGMENT = `varying vec3 p; varying vec3 n; varying vec3 v; uniform float t; uniform float echelle; uniform vec3 chaud; uniform vec3 froid;
  void main(){
    vec3 q = p * echelle;
    float g = sin(q.x*3.1 + t*0.7) * sin(q.y*3.7 - t*0.5) * sin(q.z*2.9 + t*0.3);
    g += 0.5 * sin(q.x*7.3 - t*1.1) * sin(q.y*6.1 + t*0.9) * sin(q.z*8.2 - t*0.6);
    float bord = pow(1.0 - max(dot(n, v), 0.0), 1.6);
    vec3 c = mix(chaud, mix(chaud, froid, 0.55), 0.5 + 0.35*g);
    c = mix(c, froid * 0.9, bord);
    gl_FragColor = vec4(c, 1.0);
  }`;
function etoile(rayon, cfg) {
  const groupe = new Group();
  const coeur = new Mesh(new SphereGeometry(rayon, 64, 48), new ShaderMaterial({
    uniforms: { t: { value: 0 }, echelle: { value: 2.1 / rayon }, chaud: { value: new Color(cfg.chaud) }, froid: { value: new Color(cfg.froid) } },
    vertexShader: ETOILE_VERTEX, fragmentShader: ETOILE_FRAGMENT,
  }));
  groupe.add(coeur);
  groupe.add(halo(rayon * 1.48, cfg.halo, 1.1));
  groupe.add(halo(rayon * 2.5, cfg.halo, 0.42));
  return { groupe, coeur };
}

// Nuage de points lumineux (étoiles de la galaxie, astéroïdes) : chaque point est une tache
// douce dont la taille suit la distance ; additif, pour que les régions denses s'embrasent.
function nuage(positions, couleurs, tailles, { opacite = 1, additif = true, dur = false } = {}) {
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(positions, 3));
  g.setAttribute("couleur", new Float32BufferAttribute(couleurs, 3));
  g.setAttribute("taille", new Float32BufferAttribute(tailles, 1));
  const m = new ShaderMaterial({
    transparent: true, depthWrite: false, ...(additif ? { blending: AdditiveBlending } : {}),
    uniforms: { echelle: { value: 300 }, opacite: { value: opacite } },
    vertexShader: `attribute vec3 couleur; attribute float taille; uniform float echelle; varying vec3 c;
      void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(taille * echelle / -mv.z, 1.5, 180.0); c = couleur; }`,
    fragmentShader: dur
      ? `varying vec3 c; uniform float opacite; void main(){ vec2 d = gl_PointCoord - 0.5; float r = dot(d, d) * 4.0; if (r > 1.0) discard; gl_FragColor = vec4(c * (1.0 - 0.45 * r), opacite); }`
      : `varying vec3 c; uniform float opacite; void main(){ vec2 d = gl_PointCoord - 0.5; float a = exp(-dot(d, d) * 16.0) * opacite; gl_FragColor = vec4(c * a, a); }`,
  });
  const pts = new Points(g, m);
  pts.frustumCulled = false;
  return pts;
}

// Tirage gaussien (Box-Muller)
const gauss = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());

// La galaxie : bulbe, barre, quatre bras (deux grands, deux plus pâles), disque diffus, nébuleuses
function creerGalaxie(petit) {
  const N = petit ? 16000 : 36000;
  const pos = [], col = [], tai = [];
  const ajoute = (x, y, z, c, l, s) => { pos.push(x, y, z); col.push(c[0] * l, c[1] * l, c[2] * l); tai.push(s); };
  const melange = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
  const DORE = [1, 0.82, 0.55], BLANC = [1, 0.96, 0.9], BLEU = [0.62, 0.78, 1], ROSE = [1, 0.42, 0.66];
  for (let i = 0; i < N; i++) {
    const u = Math.random();
    if (u < 0.17) {            // bulbe : vieilles étoiles dorées, un peu étiré le long de la barre
      const r = Math.abs(gauss()) * 2.6, a = Math.random() * Math.PI * 2, b = Math.acos(2 * Math.random() - 1);
      ajoute(Math.sin(b) * Math.cos(a) * r * 1.35, Math.cos(b) * r * 0.5, Math.sin(b) * Math.sin(a) * r, melange(DORE, BLANC, Math.random() * 0.4), 0.55 + Math.random() * 0.5, 1 + Math.random());
    } else if (u < 0.25) {     // barre
      const x = (Math.random() * 2 - 1) * BARRE * 1.1;
      ajoute(x, gauss() * 0.3, gauss() * 0.55 * (1 - Math.abs(x) / (BARRE * 1.4)), melange(DORE, BLANC, 0.3), 0.5 + Math.random() * 0.4, 1 + Math.random() * 0.8);
    } else if (u < 0.86) {     // bras : jeunes étoiles bleutées, plus serrées sur le bord intérieur
      const bras = Math.random() < 0.78 ? (Math.random() < 0.5 ? 0 : 2) : (Math.random() < 0.5 ? 1 : 3);
      const grand = bras % 2 === 0;
      const r = BARRE + Math.pow(Math.random(), grand ? 0.85 : 1.1) * (RAYON_GALAXIE - BARRE);
      const large = (0.3 + r * 0.038) * (grand ? 1 : 0.75);
      const ecart = gauss() * large, a = angleBras(r, bras) + gauss() * 0.04;
      const rr = r + ecart;
      const jeune = Math.random();
      let c = melange(BLEU, BLANC, Math.random() * 0.7), l = (grand ? 0.7 : 0.45) + Math.random() * 0.4, s = 1.1 + Math.random() * 1.1;
      if (jeune < 0.05) { c = ROSE; l = 0.75; s = 2.2 + Math.random() * 2; }            // régions de formation d'étoiles
      else if (jeune < 0.09) { c = [0.78, 0.88, 1]; l = 1; s = 2 + Math.random(); }    // étoiles géantes bleues
      ajoute(Math.cos(a) * rr, gauss() * 0.22, Math.sin(a) * rr, c, l * (1 - (r / RAYON_GALAXIE) * 0.35), s);
    } else {                   // disque diffus entre les bras
      const r = Math.min(RAYON_GALAXIE * 1.05, -Math.log(1 - Math.random()) * 9 + 1), a = Math.random() * Math.PI * 2;
      ajoute(Math.cos(a) * r, gauss() * 0.3, Math.sin(a) * r, melange(BLANC, DORE, Math.random() * 0.5), 0.14 + Math.random() * 0.2, 0.8 + Math.random() * 0.5);
    }
  }
  // nébuleuses : grandes taches pâles le long des bras
  const neb = [], nebCol = [], nebTai = [];
  for (let i = 0; i < (petit ? 90 : 170); i++) {
    const bras = [0, 2, 0, 2, 1, 3][i % 6];
    const r = BARRE + 1 + Math.random() * (RAYON_GALAXIE - BARRE - 2), a = angleBras(r, bras) + gauss() * 0.05;
    const rr = r + gauss() * 0.5;
    neb.push(Math.cos(a) * rr, gauss() * 0.15, Math.sin(a) * rr);
    const c = Math.random() < 0.55 ? [0.55, 0.16, 0.32] : [0.16, 0.26, 0.55];
    nebCol.push(...c);
    nebTai.push(26 + Math.random() * 40);
  }
  const galaxie = new Group();
  const nebuleuses = nuage(neb, nebCol, nebTai, { opacite: 0.32 });
  const etoilesG = nuage(pos, col, tai, { opacite: 0.95 });
  galaxie.add(nebuleuses, etoilesG);
  // lueur du noyau : un disque tourné vers la caméra
  const lueur = new Mesh(new PlaneGeometry(26, 26), new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending,
    vertexShader: "varying vec2 u; void main(){ u = uv - 0.5; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: "varying vec2 u; void main(){ float r = length(u) * 2.0; float a = exp(-r * r * 9.0) * 0.9 + exp(-r * 4.5) * 0.25; gl_FragColor = vec4(vec3(1.0, 0.8, 0.52) * a, a); }",
  }));
  galaxie.add(lueur);
  return { galaxie, nuages: [nebuleuses, etoilesG], lueur };
}

// Ceinture d'astéroïdes (système du karting : un circuit autour de son étoile)
function ceinture(rayon, petit) {
  const n = petit ? 900 : 1800;
  const pos = [], col = [], tai = [];
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, r = rayon + gauss() * 0.55;
    pos.push(Math.cos(a) * r, gauss() * 0.12, Math.sin(a) * r);
    const l = 0.35 + Math.random() * 0.45;
    col.push(0.72 * l, 0.6 * l, 0.5 * l);
    tai.push(0.25 + Math.random() * 0.4);
  }
  return nuage(pos, col, tai, { additif: false, dur: true });
}

export default function creer({ scene: conteneur, systeme, petit = false }) {
  let renderer;
  try {
    renderer = new WebGLRenderer({ antialias: !petit, alpha: false, powerPreference: "high-performance" });
  } catch { return null; }
  if (!renderer.getContext()) return null;

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, petit ? 1.5 : 2));
  renderer.setClearColor(0x03040a, 1);
  const toile = renderer.domElement;
  toile.className = "toile-3d";
  toile.setAttribute("aria-hidden", "true");
  conteneur.prepend(toile);

  const scene = new Scene();
  const camera = new PerspectiveCamera(40, 1, 0.1, 2000);

  // ---------- Champ d'étoiles : des segments qui s'allongent avec la vitesse ----------
  // Il suit la caméra (position, puis orientation une fois arrivé) : c'est le fond du ciel, et
  // pendant un saut ses traînées filent toujours droit devant.
  const N = petit ? 1400 : 2600;
  const PROFONDEUR = 900;
  const etoiles = new Float32Array(N * 3);          // position de la tête de chaque étoile
  const segments = new Float32Array(N * 6);          // tête puis queue
  const teintes = new Float32Array(N * 6);
  for (let i = 0; i < N; i++) {
    const r = 18 + Math.pow(Math.random(), 0.6) * 260, a = Math.random() * Math.PI * 2;
    etoiles[i * 3] = Math.cos(a) * r;
    etoiles[i * 3 + 1] = Math.sin(a) * r;
    etoiles[i * 3 + 2] = -Math.random() * PROFONDEUR;
    const t = Math.random();
    const c = t < 0.08 ? [1, 0.88, 0.62] : t < 0.25 ? [0.7, 0.85, 1] : [0.92, 0.95, 1];
    const lum = 0.45 + Math.random() * 0.55;
    teintes.set([c[0] * lum, c[1] * lum, c[2] * lum, c[0] * lum * 0.15, c[1] * lum * 0.2, c[2] * lum * 0.35], i * 6);
  }
  const geoEtoiles = new BufferGeometry();
  geoEtoiles.setAttribute("position", new BufferAttribute(segments, 3));
  geoEtoiles.setAttribute("color", new BufferAttribute(teintes, 3));
  const champ = new LineSegments(geoEtoiles, new LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 1, blending: AdditiveBlending, depthWrite: false }));
  champ.frustumCulled = false;
  scene.add(champ);

  const posSoleil = new Vector3();     // les mondes sont éclairés depuis l'étoile de leur système

  // ---------- La galaxie ----------
  const g3d = creerGalaxie(petit);
  const vueGalaxie = { galaxie: true, groupe: g3d.galaxie, rayon: RAYON_GALAXIE, incl: INCLINAISON_GALAXIE, astres: [], surfaces: [], tourne: [] };
  vueGalaxie.groupe.visible = false;
  scene.add(vueGalaxie.groupe);

  // ---------- Les systèmes, lus dans le HTML ----------
  // astre : { el, objet (ce qui se déplace), maille (ce qui grossit au survol), rayon, rOrbite, periode, depart, parent, cadrage }
  const systemes = [];
  [...systeme.querySelectorAll(".porteur")].forEach((porteur, i) => {
    const lien = porteur.querySelector(".planete");
    const cfg = ETOILES[classeDe(lien, ETOILES)] || ETOILES["planete-bde"];
    const groupe = new Group();
    groupe.visible = false;
    scene.add(groupe);
    const vue = { galaxie: false, groupe, porteur, incl: INCLINAISON_SYSTEME, astres: [], surfaces: [], tourne: [], lunes: [] };

    const soleil = etoile(cfg.rayon, cfg);
    groupe.add(soleil.groupe);
    vue.tourne.push(soleil);
    const astreEtoile = { el: lien, objet: soleil.groupe, maille: soleil.coeur, rayon: cfg.rayon, rOrbite: 0, parent: null, cadrage: cfg.rayon * 2.4, vue };
    vue.astres.push(astreEtoile);

    let r = cfg.rayon * 1.8 + 1.2;      // bord intérieur de la prochaine orbite
    [...porteur.querySelectorAll(".lune")].forEach((lienP, j) => {
      const asp = ASPECT[classeDe(lienP, ASPECT)] || ASPECT["lune-ca"];
      const nLunes = asp.lunes || 0;
      const portee = nLunes ? asp.rayon + 0.6 + (nLunes - 1) * 0.45 + 0.3 : asp.rayon * (asp.anneau ? 2.1 : 1);
      const rOrbite = r + portee;
      groupe.add(cercle(rOrbite, 0xffe81f, 0.2, true));
      const pivot = new Group();
      groupe.add(pivot);
      const planete = creerMonde(asp.monde, asp.rayon, {
        soleil: posSoleil, graine: 3 + i * 11 + j * 7, octaves: petit ? 5 : 6, segments: 64,
        couleurs: asp.couleurs, atmo: asp.atmo ?? null, anneau: asp.anneau,
      });
      planete.rotation.z = 0.3;
      vue.surfaces.push(planete);
      pivot.add(planete);
      if (planete.userData.anneaux) pivot.add(planete.userData.anneaux);
      // petites lunes, sans lien : du décor
      for (let k = 0; k < nLunes; k++) {
        const rl = asp.rayon + 0.6 + k * 0.45;
        pivot.add(cercle(rl, 0xffffff, 0.1, false));
        const lune = creerMonde(k % 2 ? "glace" : "rocheuse", 0.22 + 0.06 * ((j + k) % 2), { soleil: posSoleil, graine: 40 + i * 9 + j * 5 + k, octaves: 4, segments: 24 });
        vue.surfaces.push(lune);
        pivot.add(lune);
        vue.lunes.push({ objet: lune, rOrbite: rl, periode: 9 + k * 6 + j, depart: (j * 97 + k * 140) % 360 });
      }
      vue.astres.push({
        el: lienP, objet: pivot, maille: planete, rayon: asp.rayon, rOrbite,
        periode: (Number(lienP.dataset.periode) || 40) * 2.2, depart: Number(lienP.dataset.depart) || 0,
        parent: astreEtoile, cadrage: portee * 2.2, vue,
      });
      r = rOrbite + portee + 0.7;
    });
    if (cfg.ceinture) {
      const rc = r + 2.2;
      groupe.add(ceinture(rc, petit));
      vue.ceinture = groupe.children.at(-1);
      r = rc + 1.5;
    }
    vue.rayon = Math.max(10, r + 0.6);

    // l'étoile dans la galaxie : un point brillant, son halo, un cercle de visée
    const [rg, bras, decal] = cfg.place;
    const ag = angleBras(rg, bras) + decal;
    const marqueur = new Group();
    marqueur.position.set(Math.cos(ag) * rg, 0.25, Math.sin(ag) * rg);
    const e = cfg.rayon / 3;
    const petiteEtoile = etoile(0.32 * e, cfg);
    marqueur.add(petiteEtoile.groupe);
    const visee = cercle(1.25 * e, 0xffe81f, 0.55, true);
    marqueur.add(visee);
    vueGalaxie.groupe.add(marqueur);
    vueGalaxie.tourne.push(petiteEtoile);
    vueGalaxie.astres.push({ el: lien, objet: marqueur, maille: petiteEtoile.groupe, rayon: 0.32 * e, rOrbite: 0, parent: null, cadrage: 1.4 * e, vue: vueGalaxie, systeme: vue, visee });
    vue.marqueur = marqueur;
    systemes.push(vue);
  });
  const vues = [vueGalaxie, ...systemes];
  const etiquetteNoyau = systeme.querySelector(".soleil");

  // Survol ou focus d'un lien : son astre grossit (dans la galaxie comme dans son système)
  for (const v of vues) for (const a of v.astres) {
    a.echelle = 1; a.cible = 1;
    const on = () => { a.cible = 1.35; }, off = () => { a.cible = 1; };
    a.el.addEventListener("pointerenter", on); a.el.addEventListener("pointerleave", off);
    a.el.addEventListener("focus", on); a.el.addEventListener("blur", off);
  }

  // ---------- Vue affichée ----------
  let courant = vueGalaxie;
  let saut = null;            // saut en hyperespace en cours : { de, vers, t, apres, bascule, dir }
  const montrer = (v) => {
    for (const x of vues) x.groupe.visible = x === v;
    courant = v;
    conteneur.classList.toggle("vue-systeme", !v.galaxie);
    for (const s of systemes) s.porteur.classList.toggle("courant", s === v);
  };

  // ---------- Cadrage ----------
  // La carte vise le centre du bloc .systeme-solaire (sous le titre, ou à droite de lui sur
  // écran large) et prend sa largeur ; la caméra recule juste ce qu'il faut.
  let L = 1, H = 1, cadre = { x: 0, y: 0, l: 1, h: 1 }, centre = { x: 0, y: 0 };
  // Zoom : « libre » est le réglage du visiteur (boutons, pincement, Ctrl + molette, glisser) ;
  // « focus » est l'astre visé après un clic, que la caméra suit sur son orbite ; « vue » est
  // ce qui est affiché, qui rejoint l'un ou l'autre en douceur.
  const zoomMax = () => (courant.galaxie ? 7 : 6);
  const libre = { zoom: 1, x: 0, z: 0 };
  const vue = { zoom: 1, x: 0, z: 0, decalage: 0, incl: INCLINAISON_GALAXIE };
  let focus = null;
  let actif = false;          // vrai une fois la galaxie arrivée : avant, le zoom ne répond pas
  const tanDemi = Math.tan(MathUtils.degToRad(camera.fov / 2));
  const mesurer = () => {
    L = conteneur.clientWidth || 1; H = conteneur.clientHeight || 1;
    renderer.setSize(L, H, false);
    camera.aspect = L / H;
    const rc = conteneur.getBoundingClientRect(), rs = systeme.getBoundingClientRect();
    cadre = { x: rs.left - rc.left, y: rs.top - rc.top, l: rs.width || L, h: rs.height || H };
    centre = { x: cadre.x + cadre.l / 2, y: cadre.y + cadre.h / 2 };
    camera.setViewOffset(L, H, L / 2 - centre.x - vue.decalage, H / 2 - centre.y, L, H);
    camera.updateProjectionMatrix();
  };
  // distance de la caméra pour qu'un disque de rayon R, vu sous l'inclinaison incl, tienne dans le cadre
  // largeur : le diamètre ; hauteur : l'ellipse vue de biais (≈ sin de l'inclinaison), moins une marge pour les noms
  const distancePour = (R, incl) => {
    const voulu = Math.min(cadre.l * 0.47, (cadre.h * 0.44) / Math.sin(incl));
    return (R * (H / 2)) / (voulu * tanDemi);
  };
  mesurer();
  new ResizeObserver(mesurer).observe(conteneur);

  // ---------- Souris ----------
  const souris = { x: 0, y: 0, cx: 0, cy: 0 };
  window.addEventListener("pointermove", (e) => {
    souris.x = (e.clientX / window.innerWidth) * 2 - 1;
    souris.y = (e.clientY / window.innerHeight) * 2 - 1;
  }, { passive: true });

  // ---------- Sauts ----------
  // vers : la vue d'arrivée ; apres : l'astre à viser une fois arrivé (fiche ouverte depuis ailleurs)
  const sauter = (vers, apres = null) => {
    if (saut) { saut.apres = apres; return; }
    if (vers === courant) { focus = apres; borner(); return; }
    saut = { de: courant, vers, t: 0, apres, bascule: false, dir: new Vector3() };
    focus = null;
    conteneur.classList.add("en-saut");
  };
  const systemeAuCentre = () => {
    // l'étoile la plus proche du centre de l'écran, si elle en est assez près
    let mieux = null, d = cadre.l * 0.22;
    for (const a of vueGalaxie.astres) {
      const e = Math.hypot(a.sx - cadre.l / 2, a.sy - cadre.h / 2);
      if (e < d) { d = e; mieux = a.systeme; }
    }
    return mieux;
  };

  // ---------- Zoom et déplacement ----------
  const rayon = new Vector3(), sol = new Vector3();
  // point du plan de la carte (y = 0) sous un point de l'écran (coordonnées dans le conteneur)
  const pointSol = (sx, sy) => {
    rayon.set((sx / L) * 2 - 1, -((sy / H) * 2 - 1), 0.5).unproject(camera).sub(camera.position).normalize();
    if (rayon.y > -0.01) return null;
    const t = -camera.position.y / rayon.y;
    return sol.copy(camera.position).addScaledVector(rayon, t);
  };
  // la cible reste près de la carte : plus on zoome, plus on peut s'éloigner du centre
  function borner() {
    libre.zoom = Math.min(zoomMax(), Math.max(1, libre.zoom));
    const max = courant.rayon * (1 - 1 / libre.zoom) * 1.1, r = Math.hypot(libre.x, libre.z);
    if (r > max) { libre.x *= max / r; libre.z *= max / r; }
    conteneur.classList.toggle("zoome", libre.zoom > 1.02 || !!focus);
  }
  // quitter le focus en gardant ce qui est affiché comme point de départ
  const lacher = () => {
    if (!focus) return;
    focus = null;
    libre.zoom = vue.zoom; libre.x = vue.x; libre.z = vue.z;
  };
  // Zoom poussé au-delà des butées : au bout du zoom avant sur une étoile, on saute dans son
  // système ; au bout du zoom arrière dans un système, on revient à la galaxie.
  let poussee = 1, pousseeT = 0;
  const pousser = (f) => {
    const m = performance.now();
    if (m - pousseeT > 700) poussee = 1;
    pousseeT = m;
    poussee *= f;
    if (poussee > 1.6) {
      poussee = 1;
      const s = systemeAuCentre();
      if (s) sauter(s);
    } else if (poussee < 1 / 1.6) {
      poussee = 1;
      sauter(vueGalaxie);
    }
  };
  // zoom d'un facteur f autour d'un point de l'écran : ce point reste sous le doigt (homothétie)
  const zoomer = (f, sx = centre.x, sy = centre.y) => {
    if (!actif || saut) return;
    if (courant.galaxie && f > 1 && libre.zoom >= zoomMax() - 0.01 && !focus) return pousser(f);
    if (!courant.galaxie && f < 1 && libre.zoom <= 1.0001 && !focus) return pousser(f);
    poussee = 1;
    lacher();
    const avantZoom = libre.zoom;
    libre.zoom = Math.min(zoomMax(), Math.max(1, libre.zoom * f));
    const k = avantZoom / libre.zoom;
    const P = pointSol(sx, sy);
    if (P) {
      libre.x = P.x + (libre.x - P.x) * k;
      libre.z = P.z + (libre.z - P.z) * k;
    }
    borner();
  };
  const recentrer = () => { focus = null; libre.zoom = 1; libre.x = 0; libre.z = 0; borner(); };

  const zone = systeme.closest(".couche-galaxie") || systeme;
  const local = (e) => { const r = conteneur.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  zone.addEventListener("wheel", (e) => {
    if (!actif || !(e.ctrlKey || e.metaKey)) return;    // la molette seule fait défiler la page
    e.preventDefault();
    zoomer(Math.exp(-e.deltaY * 0.01), ...local(e));
  }, { passive: false });
  // Safari (pavé tactile) : pincement en « gesture »
  let echelleGeste = 1;
  zone.addEventListener("gesturestart", (e) => { if (actif) { e.preventDefault(); echelleGeste = 1; } });
  zone.addEventListener("gesturechange", (e) => {
    if (!actif) return;
    e.preventDefault();
    zoomer(e.scale / echelleGeste, ...local(e));
    echelleGeste = e.scale;
  });

  // glisser (souris ou un doigt, une fois zoomé) et pincer (deux doigts)
  const doigts = new Map();
  let glisse = 0, ecartAvant = 0;
  zone.addEventListener("dragstart", (e) => e.preventDefault());
  zone.addEventListener("pointerdown", (e) => {
    if (!actif || e.target.closest("button, .entete") || (e.pointerType === "mouse" && e.button !== 0)) return;
    doigts.set(e.pointerId, local(e));
    glisse = 0;
    if (doigts.size === 2) { const [a, b] = [...doigts.values()]; ecartAvant = Math.hypot(a[0] - b[0], a[1] - b[1]); }
  });
  window.addEventListener("pointermove", (e) => {
    const avantPt = doigts.get(e.pointerId);
    if (!avantPt) return;
    const ici = local(e);
    if (doigts.size === 2) {
      doigts.set(e.pointerId, ici);
      const [a, b] = [...doigts.values()];
      const ecart = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (ecartAvant > 0) zoomer(ecart / ecartAvant, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
      ecartAvant = ecart;
      glisse = 99;
      return;
    }
    glisse += Math.hypot(ici[0] - avantPt[0], ici[1] - avantPt[1]);
    doigts.set(e.pointerId, ici);
    if (saut || glisse < 6 || (libre.zoom <= 1.02 && !focus)) return;   // pas zoomé : rien à déplacer
    const A = pointSol(...avantPt);
    const ax = A?.x, az = A?.z;
    const B = A && pointSol(...ici);
    if (!B) return;
    lacher();
    libre.x += ax - B.x; libre.z += az - B.z;
    borner();
  });
  const fin = (e) => { doigts.delete(e.pointerId); ecartAvant = 0; };
  window.addEventListener("pointerup", fin);
  window.addEventListener("pointercancel", fin);
  // un clic à la fin d'un glissement n'ouvre pas la fiche de l'astre lâché
  zone.addEventListener("click", (e) => { if (glisse >= 6) { e.preventDefault(); e.stopPropagation(); glisse = 0; } }, true);

  // ---------- Image ----------
  let p = 0;
  let z = 0;                // avance cumulée dans le champ d'étoiles
  let avant = performance.now();
  const horloge = { getDelta() { const m = performance.now(), d = (m - avant) / 1000; avant = m; return d; } };
  let temps = 0;
  const v = new Vector3(), vise = new Vector3(), decalageVue = new Vector3(), avantCam = new Vector3();
  const qNeutre = new Quaternion();

  const rendu = () => {
    const dt = Math.min(horloge.getDelta(), 0.05);
    temps += dt;
    souris.cx += (souris.x - souris.cx) * Math.min(1, dt * 3);
    souris.cy += (souris.y - souris.cy) * Math.min(1, dt * 3);

    // Saut en cours : élan (la caméra fonce vers sa cible), éclair et bascule à mi-course, puis
    // la nouvelle vue arrive du fond pendant que les traînées retombent
    let elan = 0, roulis = 0, lisseT = 0.28;
    if (saut) {
      saut.t += dt / DUREE_SAUT;
      const t = saut.t;
      elan = t < 0.5 ? Math.pow(etape(t, 0.06, 0.5), 2) : 1 - sortie(etape(t, 0.5, 0.95));
      roulis = Math.sin(Math.min(1, t) * Math.PI) * 0.05;
      conteneur.style.setProperty("--saut", Math.max(0, 1 - Math.abs(t - 0.5) / 0.07).toFixed(3));
      if (!saut.bascule && t >= 0.5) {
        saut.bascule = true;
        saut.dir.copy(avantCam);
        const de = saut.de;
        montrer(saut.vers);
        vue.incl = courant.incl;
        libre.zoom = 1; libre.x = 0; libre.z = 0;
        if (courant.galaxie) {
          // retour : on repart tout près de l'étoile qu'on quitte, puis on prend du recul
          de.marqueur.getWorldPosition(v);
          vue.zoom = zoomMax(); vue.x = v.x; vue.z = v.z;
        } else {
          vue.zoom = 1; vue.x = 0; vue.z = 0;
        }
        borner();
      }
      if (saut.bascule) lisseT = courant.galaxie ? 0.7 : 0.35;
      if (t >= 1) {
        const apres = saut.apres;
        saut = null;
        conteneur.classList.remove("en-saut");
        conteneur.style.setProperty("--saut", "0");
        if (apres && apres.vue === courant) { focus = apres; borner(); }
      }
    }

    // Vitesse dans les étoiles : lente pendant le générique, folle pendant le saut, puis freinage
    const sautIntro = etape(p, 0.78, 0.875);
    const freinage = etape(p, 0.875, 0.94);
    const vitesse = (6 + 1400 * Math.pow(sautIntro, 2.2)) * (1 - sortie(freinage)) + 1.2 * sortie(freinage) + 1300 * elan;
    z += vitesse * dt;
    const trainee = Math.min(160, vitesse * 0.045) + 0.35;
    for (let i = 0; i < N; i++) {
      let ez = etoiles[i * 3 + 2] + z;
      ez = ((ez + 2) % PROFONDEUR + PROFONDEUR) % PROFONDEUR - PROFONDEUR - 2;   // toujours devant la caméra ; dépassées, elles repartent au fond
      const x = etoiles[i * 3], y = etoiles[i * 3 + 1];
      segments[i * 6] = x; segments[i * 6 + 1] = y; segments[i * 6 + 2] = ez;
      segments[i * 6 + 3] = x; segments[i * 6 + 4] = y; segments[i * 6 + 5] = ez - trainee;
    }
    geoEtoiles.attributes.position.needsUpdate = true;
    champ.material.opacity = Math.min(1, 0.55 + 0.45 * Math.min(1, sautIntro * 2) * (1 - freinage * 0.6) + 0.5 * elan);

    // Arrivée du générique : la galaxie vient du fond, la caméra bascule au-dessus d'elle
    const k = doux(etape(p, 0.865, 0.965));
    const arrive = sortie(etape(p, 0.86, 0.95));
    const montre = p > 0.85;
    courant.groupe.visible = montre;
    if (saut && !saut.bascule) saut.de.groupe.visible = montre;
    // décalage de la vue qui arrive : le long de l'axe -z pendant le générique, le long du regard après un saut
    decalageVue.set(0, 0, -420 * (1 - arrive));
    if (saut?.bascule && !courant.galaxie) decalageVue.addScaledVector(saut.dir, 260 * (1 - sortie(etape(saut.t, 0.5, 1))));
    courant.groupe.position.copy(decalageVue);

    // Zoom : la vue rejoint le focus (qui suit son astre), la cible d'un saut ou le réglage libre
    let zc = libre.zoom, xc = libre.x, zzc = libre.z, dc = 0;
    if (focus) {
      focus.objet.getWorldPosition(v);
      xc = v.x; zzc = v.z;
      zc = Math.min(14, Math.max(1.5, courant.rayon / focus.cadrage));
      // écran large : la fiche s'ouvre à droite, l'astre se place dans la place qui reste à gauche
      if (L >= 1100) dc = (L - Math.min(660, L - 32) - 48) / 2 - centre.x;
    }
    if (saut && !saut.bascule) {
      if (saut.de.galaxie) {
        // on fonce sur l'étoile du système visé
        saut.vers.marqueur.getWorldPosition(v);
        xc = v.x; zzc = v.z; zc = 26;
      } else {
        // on quitte le système : la caméra recule et se recentre
        xc = 0; zzc = 0; zc = 0.55;
      }
    }
    const lisse = 1 - Math.exp(-dt / lisseT);
    vue.zoom += (zc - vue.zoom) * lisse;
    vue.x += (xc - vue.x) * lisse;
    vue.z += (zzc - vue.z) * lisse;
    vue.incl += (courant.incl - vue.incl) * lisse;
    if (Math.abs(dc - vue.decalage) > 0.1) {
      vue.decalage += (dc - vue.decalage) * lisse;
      camera.setViewOffset(L, H, L / 2 - centre.x - vue.decalage, H / 2 - centre.y, L, H);
    }
    // le zoom ne vaut qu'une fois arrivé : en remontant dans le générique, il s'efface
    const g = doux(etape(p, 0.9, 0.95));
    const dist = distancePour(courant.rayon, vue.incl) / (1 + (vue.zoom - 1) * g), tx = vue.x * g, tz = vue.z * g;
    // dans un système, les noms des planètes sont toujours affichés ; dans la galaxie, il n'y a que les étoiles
    conteneur.classList.toggle("lunes-nommees", !courant.galaxie);
    const azimut = souris.cx * (0.04 + 0.08 * k);
    const hauteur = (vue.incl + souris.cy * 0.05) * k - souris.cy * 0.03 * (1 - k);
    camera.position.set(tx + Math.sin(azimut) * Math.cos(hauteur) * dist, Math.sin(hauteur) * dist, tz + Math.cos(azimut) * Math.cos(hauteur) * dist);
    vise.set(tx, 0, tz).add(decalageVue);
    camera.lookAt(vise);
    avantCam.copy(vise).sub(camera.position).normalize();
    // léger roulis pendant les sauts
    camera.rotateZ(Math.sin(sautIntro * Math.PI) * 0.05 * (1 - k) + roulis);
    champ.position.copy(camera.position);
    champ.quaternion.slerpQuaternions(qNeutre, camera.quaternion, k);

    // Mouvements
    if (montre) {
      for (const w of [courant]) {
        for (const s of w.tourne) {
          s.coeur.material.uniforms.t.value = temps;
          s.groupe.rotation.y = temps * 0.05;
        }
        if (w.galaxie) {
          for (const a of w.astres) {
            a.visee.rotation.y = temps * 0.3;
            a.echelle += (a.cible - a.echelle) * Math.min(1, dt * 10);
            a.maille.scale.setScalar(a.echelle);
          }
          g3d.lueur.quaternion.copy(camera.quaternion);
          const echellePx = (H / 2) / tanDemi;
          // pendant l'élan vers une étoile, la galaxie s'estompe : l'étoile visée ressort
          const fondu = saut && !saut.bascule ? 1 - 0.8 * etape(saut.t, 0.15, 0.45) : 1;
          for (const n of g3d.nuages) {
            n.material.uniforms.echelle.value = echellePx * 0.11 * Math.min(renderer.getPixelRatio(), 2);
            n.material.uniforms.opacite.value = (n.userData.opacite ??= n.material.uniforms.opacite.value) * fondu;
          }
          continue;
        }
        w.groupe.getWorldPosition(posSoleil);
        animerMondes(w.surfaces, temps);
        if (w.ceinture) {
          w.ceinture.rotation.y = temps * 0.02;
          w.ceinture.material.uniforms.echelle.value = (H / 2) / tanDemi * 0.11 * Math.min(renderer.getPixelRatio(), 2);
        }
        for (const a of w.astres) {
          if (a.rOrbite) {
            const ang = MathUtils.degToRad(a.depart + (360 * temps) / a.periode);
            a.objet.position.set(Math.cos(ang) * a.rOrbite, 0, Math.sin(ang) * a.rOrbite);
            a.maille.rotation.y = temps * 0.25;
          }
          a.echelle += (a.cible - a.echelle) * Math.min(1, dt * 10);
          a.maille.scale.setScalar(a.echelle);
        }
        for (const l of w.lunes) {
          const ang = MathUtils.degToRad(l.depart + (360 * temps) / l.periode);
          l.objet.position.set(Math.cos(ang) * l.rOrbite, 0, Math.sin(ang) * l.rOrbite);
        }
      }
    }

    renderer.render(scene, camera);

    // Les liens suivent leur astre à l'écran
    if (montre) {
      scene.updateMatrixWorld();
      const echellePx = (H / 2) / tanDemi;
      if (etiquetteNoyau && courant.galaxie) {
        v.copy(decalageVue).project(camera);
        etiquetteNoyau.style.transform = `translate3d(${((v.x + 1) / 2 * L - cadre.x).toFixed(1)}px, ${((1 - v.y) / 2 * H - cadre.y).toFixed(1)}px, 0) translate(-50%, -50%)`;
      }
      for (const a of courant.astres) {
        a.maille.getWorldPosition(v);
        const d = v.distanceTo(camera.position);
        v.project(camera);
        const x = (v.x + 1) / 2 * L - cadre.x, y = (1 - v.y) / 2 * H - cadre.y;
        const diametre = Math.max(a.parent ? 30 : courant.galaxie ? 40 : 46, (2 * a.rayon * a.echelle * echellePx) / d);
        a.el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%)`;
        a.el.style.width = a.el.style.height = `${diametre.toFixed(1)}px`;
        // devant ou derrière : les liens des astres proches passent au-dessus
        a.el.style.zIndex = String(Math.max(1, Math.round(1000 - d * 4)));
        a.sx = x; a.sy = y;
        // nom d'une planète : posé à l'extérieur, du côté opposé à son étoile, pour ne pas la masquer
        if (a.parent) {
          const nom = a.etiquette ??= a.el.querySelector("span");
          if (nom) {
            if (!a.lw) { a.lw = nom.offsetWidth; a.lh = nom.offsetHeight; }
            let dx = x - a.parent.sx, dy = y - a.parent.sy;
            const n = Math.hypot(dx, dy) || 1;
            dx /= n; dy /= n;
            let ex = dx * (diametre / 2 + 6 + a.lw / 2), ey = dy * (diametre / 2 + 4 + a.lh / 2);
            // le nom reste dans l'écran (téléphone : les planètes du bord)
            const bordG = -cadre.x + a.lw / 2 + 4, bordD = L - cadre.x - a.lw / 2 - 4;
            if (bordG < bordD) ex = Math.min(bordD, Math.max(bordG, x + ex)) - x;
            a.el.style.setProperty("--ex", `${ex.toFixed(1)}px`);
            a.el.style.setProperty("--ey", `${ey.toFixed(1)}px`);
          }
        }
      }
    }
  };

  // ---------- Boucle ----------
  let tourne = false, visible = true;
  const boucle = () => { if (!tourne) return; rendu(); requestAnimationFrame(boucle); };
  const regler = () => {
    const veut = visible && !document.hidden;
    if (veut && !tourne) { tourne = true; horloge.getDelta(); requestAnimationFrame(boucle); }
    else if (!veut) tourne = false;
  };
  new IntersectionObserver((es) => { visible = es[0].isIntersecting; regler(); }).observe(conteneur);
  document.addEventListener("visibilitychange", regler);
  toile.addEventListener("webglcontextlost", (e) => { e.preventDefault(); visible = false; regler(); });
  montrer(vueGalaxie);
  regler();

  const trouver = (el) => {
    for (const s of systemes) { const a = s.astres.find((x) => x.el === el); if (a) return a; }
    return null;
  };
  return {
    progression(valeur) {
      p = valeur;
      actif = p >= 0.95;
      // retour au générique : on repart de la galaxie entière
      if (p < 0.9 && (focus || libre.zoom !== 1 || !courant.galaxie || saut)) {
        saut = null;
        conteneur.classList.remove("en-saut");
        conteneur.style.setProperty("--saut", "0");
        montrer(vueGalaxie);
        vue.incl = INCLINAISON_GALAXIE;
        recentrer();
      }
    },
    remesurer: mesurer,
    // vrai quand la galaxie entière est affichée (un clic sur une étoile y fait entrer)
    dansGalaxie: () => courant.galaxie && !saut,
    // saute dans le système dont el est l'étoile
    entrer(el) {
      const a = vueGalaxie.astres.find((x) => x.el === el);
      if (a && actif) sauter(a.systeme);
    },
    // retour à la galaxie
    galaxie() { if (actif && !courant.galaxie) sauter(vueGalaxie); },
    // vise l'astre dont le lien est el, en sautant dans son système s'il le faut (null : revient
    // au réglage libre) ; renvoie vrai si l'astre existe
    viser(el) {
      if (!el) { focus = null; borner(); return true; }
      const a = trouver(el);
      if (!a) return false;
      if (a.vue !== courant || saut) sauter(a.vue, a);
      else { focus = a; borner(); }
      return true;
    },
    zoomer: (f) => zoomer(f),
    recentrer,
  };
}
