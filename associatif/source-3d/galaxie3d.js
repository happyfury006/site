// Galaxie associative en 3D : un seul décor Three.js pour toute l'introduction.
// Pendant le générique, on avance dans un champ d'étoiles ; au saut, les étoiles s'étirent
// en traînées ; à la sortie de l'hyperespace, la caméra freine et bascule au-dessus du
// système solaire (soleil ISIMA, planètes BDE et Drezzing, leurs lunes).
//
// Les astres restent des liens HTML (<a href="#fiche-…">) : ce module les place chaque image
// à l'endroit où l'astre 3D est dessiné. Clavier, lecteurs d'écran et clics marchent donc comme
// avant ; la toile n'est qu'un décor.
//
// Source de ../galaxie3d.js : voir construire.sh dans ce dossier.
import {
  WebGLRenderer, Scene, PerspectiveCamera, Group, Color, Vector3,
  SphereGeometry, BufferGeometry, Float32BufferAttribute, BufferAttribute,
  LineBasicMaterial, LineDashedMaterial, ShaderMaterial,
  Mesh, Line, LineSegments, AdditiveBlending, BackSide, MathUtils,
} from "three";
import { monde as creerMonde, animerMondes } from "./planetes.js";

const etape = (p, debut, fin) => Math.min(1, Math.max(0, (p - debut) / (fin - debut)));
const doux = (k) => k * k * (3 - 2 * k);
const sortie = (k) => 1 - Math.pow(1 - k, 3);

// Apparence de chaque astre, d'après la classe de son lien. Des mondes dans l'esprit de la saga :
// un désert sous un soleil de plomb, un océan sous la tempête, une géante gazeuse à anneaux, des lunes
// de glace, de forêt, de lave, des planètes-villes qui s'illuminent la nuit (motifs : voir planetes.js).
// La taille suit l'importance : le BDE d'abord, puis Drezzing, les clubs, le bénévolat et le karting.
const ASPECT = {
  "planete-bde": { rayon: 1.9, monde: "desert", halo: 0xffc27a },
  "planete-drezzing": { rayon: 1.5, monde: "orageuse", halo: 0x5cc8ff },
  "planete-clubs": { rayon: 1.05, monde: "gazeuse", halo: 0xffd9b8, anneau: true },
  "planete-benevolat": { rayon: 0.95, monde: "oceanique", halo: 0x6fb6ff },
  "planete-karting": { rayon: 0.75, monde: "rouge", halo: 0xff9a6a },
  "lune-wea": { rayon: 0.55, monde: "foret" },
  "lune-ca": { rayon: 0.5, monde: "rocheuse" },
  "lune-soirees": { rayon: 0.5, monde: "ville" },
  "lune-site": { rayon: 0.45, monde: "lave" },
  "lune-zzevent": { rayon: 0.42, monde: "gazeuse", couleurs: [0xc9b3ff, 0x8b5cf6, 0x4c2a8a, 0xeee4ff], atmo: 0xb18cff },
  "lune-boutique": { rayon: 0.5, monde: "ville", couleurs: [0x3e4a5a, 0x6f7d8f, 0x222a33, 0x7fe3ff], atmo: 0x8fd8ff },
  "lune-rezzo": { rayon: 0.4, monde: "glace" },
  "lune-isimalt": { rayon: 0.4, monde: "desert", couleurs: [0xe3a440, 0xb56d1c, 0x6e3a0e, 0xffe2a0], atmo: 0xffc163 },
  "lune-30ans": { rayon: 0.38, monde: "rocheuse", couleurs: [0xb39b82, 0x76604d, 0xd9c6ad, 0x4d3d30] },
  "lune-diplomes": { rayon: 0.4, monde: "glace", couleurs: [0xfff6dc, 0xf0d58a, 0xb8913a, 0xffffff], atmo: 0xffe6a0 },
};
// Rayons des orbites des planètes (unités de la scène), dans l'ordre du HTML
const ORBITE_PLANETE = [9, 15.6, 20.6, 25.2, 29];
const RAYON_SYSTEME = 30;      // ce qui doit tenir dans le cadre .systeme-solaire
// orbite de la j-ième lune : juste au-delà de sa planète, puis tous les 0,6
const orbiteLune = (rayonPlanete, j) => rayonPlanete + 0.8 + j * 0.6;

function classeAspect(el) {
  return Object.keys(ASPECT).find((c) => el.classList.contains(c));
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

  // ---------- Système solaire ----------
  const systeme3d = new Group();
  systeme3d.visible = false;
  scene.add(systeme3d);
  const posSoleil = new Vector3();     // les mondes sont éclairés depuis le soleil (il arrive du fond)
  const surfaces = [];

  const soleil = new Group();
  const coeur = new Mesh(new SphereGeometry(2.1, 64, 48), new ShaderMaterial({
    uniforms: { t: { value: 0 } },
    vertexShader: "varying vec3 p; varying vec3 n; varying vec3 v; void main(){ p = position; vec4 mv = modelViewMatrix * vec4(position,1.0); n = normalize(normalMatrix * normal); v = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }",
    fragmentShader: `varying vec3 p; varying vec3 n; varying vec3 v; uniform float t;
      void main(){
        float g = sin(p.x*3.1 + t*0.7) * sin(p.y*3.7 - t*0.5) * sin(p.z*2.9 + t*0.3);
        float bord = pow(1.0 - max(dot(n, v), 0.0), 1.6);
        vec3 c = mix(vec3(1.0, 0.93, 0.62), vec3(1.0, 0.62, 0.16), 0.5 + 0.5*g);
        c = mix(c, vec3(0.95, 0.42, 0.05), bord);
        gl_FragColor = vec4(c, 1.0);
      }`,
  }));
  soleil.add(coeur);
  soleil.add(halo(3.1, 0xffb340, 1.1));
  soleil.add(halo(5.2, 0xff8a1f, 0.45));
  systeme3d.add(soleil);

  // Les astres sont lus dans le HTML : orbites, périodes et angles de départ y sont écrits
  const astres = [];       // { el, objet (Group), rayonVisuel, angle(t) }
  const porteurs = [...systeme.querySelectorAll(".porteur")];
  porteurs.forEach((porteur, i) => {
    const lienPlanete = porteur.querySelector(".planete");
    const aspect = ASPECT[classeAspect(lienPlanete)];
    const rOrbite = ORBITE_PLANETE[i] ?? 29 + (i - 4) * 4;
    systeme3d.add(cercle(rOrbite, 0xffe81f, 0.22, true));

    const pivot = new Group();       // se déplace sur l'orbite
    systeme3d.add(pivot);
    const planete = creerMonde(aspect.monde, aspect.rayon, {
      soleil: posSoleil, graine: 3 + i * 11, octaves: petit ? 5 : 6, segments: 72,
      couleurs: aspect.couleurs, atmo: aspect.atmo ?? null, anneau: aspect.anneau,
    });
    planete.rotation.z = 0.35;
    surfaces.push(planete);
    pivot.add(planete);
    if (planete.userData.anneaux) pivot.add(planete.userData.anneaux);
    pivot.add(halo(aspect.rayon * 1.22, aspect.halo, 0.45));
    const periode = Number(porteur.dataset.periode) || 120, depart = Number(porteur.dataset.depart) || 0;
    // cadrage : rayon à faire tenir dans le cadre quand on zoome sur la planète (elle et ses lunes)
    const corpsPlanete = { el: lienPlanete, objet: pivot, maille: planete, rayon: aspect.rayon, rOrbite, periode, depart, parent: null, cadrage: aspect.rayon * 2.2 };
    astres.push(corpsPlanete);

    [...porteur.querySelectorAll(".lune")].forEach((lienLune, j) => {
      const aspectLune = ASPECT[classeAspect(lienLune)];
      const rLune = orbiteLune(aspect.rayon, j);
      pivot.add(cercle(rLune, 0xffffff, 0.14, false));
      const lune = creerMonde(aspectLune.monde, aspectLune.rayon, {
        soleil: posSoleil, graine: 20 + i * 7 + j * 5, octaves: petit ? 4 : 5, segments: 40,
        couleurs: aspectLune.couleurs, atmo: aspectLune.atmo ?? null,
      });
      surfaces.push(lune);
      const porteLune = new Group();
      porteLune.add(lune);
      pivot.add(porteLune);
      corpsPlanete.cadrage = Math.max(corpsPlanete.cadrage, rLune + aspectLune.rayon * 2);
      astres.push({
        el: lienLune, objet: porteLune, maille: lune, rayon: aspectLune.rayon, rOrbite: rLune,
        periode: Number(lienLune.dataset.periode) || 40, depart: Number(lienLune.dataset.depart) || 0, parent: corpsPlanete,
        cadrage: aspectLune.rayon * 6,
      });
    });
  });

  const etiquetteSoleil = systeme.querySelector(".soleil");

  // Survol ou focus d'un lien : son astre grossit
  for (const a of astres) {
    a.echelle = 1; a.cible = 1;
    const on = () => { a.cible = 1.35; }, off = () => { a.cible = 1; };
    a.el.addEventListener("pointerenter", on); a.el.addEventListener("pointerleave", off);
    a.el.addEventListener("focus", on); a.el.addEventListener("blur", off);
  }

  // ---------- Cadrage ----------
  // Le système vise le centre du bloc .systeme-solaire (sous le titre, ou à droite de lui sur
  // écran large) et prend sa largeur ; la caméra recule juste ce qu'il faut.
  let L = 1, H = 1, cadre = { x: 0, y: 0, l: 1, h: 1 }, centre = { x: 0, y: 0 }, distance = 40;
  // Zoom : « libre » est le réglage du visiteur (boutons, pincement, Ctrl + molette, glisser) ;
  // « focus » est l'astre visé après un clic, que la caméra suit sur son orbite ; « vue » est
  // ce qui est affiché, qui rejoint l'un ou l'autre en douceur.
  const ZOOM_MAX = 9;
  const libre = { zoom: 1, x: 0, z: 0 };
  const vue = { zoom: 1, x: 0, z: 0, decalage: 0 };
  let focus = null;
  let actif = false;          // vrai une fois la galaxie arrivée : avant, le zoom ne répond pas
  const INCLINAISON = MathUtils.degToRad(33);
  const mesurer = () => {
    L = conteneur.clientWidth || 1; H = conteneur.clientHeight || 1;
    renderer.setSize(L, H, false);
    camera.aspect = L / H;
    const rc = conteneur.getBoundingClientRect(), rs = systeme.getBoundingClientRect();
    cadre = { x: rs.left - rc.left, y: rs.top - rc.top, l: rs.width || L, h: rs.height || H };
    centre = { x: cadre.x + cadre.l / 2, y: cadre.y + cadre.h / 2 };
    camera.setViewOffset(L, H, L / 2 - centre.x - vue.decalage, H / 2 - centre.y, L, H);
    // rayon voulu à l'écran, en pixels : la moitié du cadre, moins une marge pour les étiquettes
    // largeur : le diamètre tient dans le cadre ; hauteur : l'ellipse vue de biais (≈ sin de l'inclinaison) aussi
    const voulu = Math.min(cadre.l * 0.47, (cadre.h * 0.44) / Math.sin(INCLINAISON));
    distance = (RAYON_SYSTEME * (H / 2)) / (voulu * Math.tan(MathUtils.degToRad(camera.fov / 2)));
    camera.updateProjectionMatrix();
  };
  mesurer();
  new ResizeObserver(mesurer).observe(conteneur);

  // ---------- Souris ----------
  const souris = { x: 0, y: 0, cx: 0, cy: 0 };
  window.addEventListener("pointermove", (e) => {
    souris.x = (e.clientX / window.innerWidth) * 2 - 1;
    souris.y = (e.clientY / window.innerHeight) * 2 - 1;
  }, { passive: true });

  // ---------- Zoom et déplacement ----------
  const rayon = new Vector3(), sol = new Vector3();
  // point du plan des orbites (y = 0) sous un point de l'écran (coordonnées dans le conteneur)
  const pointSol = (sx, sy) => {
    rayon.set((sx / L) * 2 - 1, -((sy / H) * 2 - 1), 0.5).unproject(camera).sub(camera.position).normalize();
    if (rayon.y > -0.01) return null;
    const t = -camera.position.y / rayon.y;
    return sol.copy(camera.position).addScaledVector(rayon, t);
  };
  // la cible reste près du système : plus on zoome, plus on peut s'éloigner du soleil
  const borner = () => {
    libre.zoom = Math.min(ZOOM_MAX, Math.max(1, libre.zoom));
    const max = RAYON_SYSTEME * (1 - 1 / libre.zoom) * 1.1, r = Math.hypot(libre.x, libre.z);
    if (r > max) { libre.x *= max / r; libre.z *= max / r; }
    conteneur.classList.toggle("zoome", libre.zoom > 1.02 || !!focus);
  };
  // quitter le focus en gardant ce qui est affiché comme point de départ
  const lacher = () => {
    if (!focus) return;
    focus = null;
    libre.zoom = vue.zoom; libre.x = vue.x; libre.z = vue.z;
  };
  // zoom d'un facteur f autour d'un point de l'écran : ce point reste sous le doigt (homothétie)
  const zoomer = (f, sx = centre.x, sy = centre.y) => {
    if (!actif) return;
    lacher();
    const avantZoom = libre.zoom;
    libre.zoom = Math.min(ZOOM_MAX, Math.max(1, libre.zoom * f));
    const k = avantZoom / libre.zoom;
    const P = pointSol(sx, sy);
    if (P) {
      const px = P.x, pz = P.z - systeme3d.position.z;
      libre.x = px + (libre.x - px) * k;
      libre.z = pz + (libre.z - pz) * k;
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
    if (glisse < 6 || (libre.zoom <= 1.02 && !focus)) return;   // pas zoomé : rien à déplacer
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
  const v = new Vector3(), vise = new Vector3();

  const rendu = () => {
    const dt = Math.min(horloge.getDelta(), 0.05);
    temps += dt;
    souris.cx += (souris.x - souris.cx) * Math.min(1, dt * 3);
    souris.cy += (souris.y - souris.cy) * Math.min(1, dt * 3);

    // Vitesse dans les étoiles : lente pendant le générique, folle pendant le saut, puis freinage
    const saut = etape(p, 0.78, 0.875);
    const freinage = etape(p, 0.875, 0.94);
    const vitesse = (6 + 1400 * Math.pow(saut, 2.2)) * (1 - sortie(freinage)) + 1.2 * sortie(freinage);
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
    champ.material.opacity = 0.55 + 0.45 * Math.min(1, saut * 2) * (1 - freinage * 0.6);

    // Arrivée : le système vient du fond, la caméra bascule au-dessus de lui
    const k = doux(etape(p, 0.865, 0.965));
    const arrive = sortie(etape(p, 0.86, 0.95));
    systeme3d.visible = p > 0.85;
    systeme3d.position.z = -420 * (1 - arrive);
    // La caméra vise toujours le centre du système (droit devant pendant le saut) et monte
    // peu à peu sur un arc autour de lui : le système reste au centre pendant la bascule.
    // Zoom : la vue rejoint le focus (qui suit son astre) ou le réglage libre
    let zc = libre.zoom, xc = libre.x, zzc = libre.z, dc = 0;
    if (focus) {
      focus.objet.getWorldPosition(v);
      xc = v.x; zzc = v.z - systeme3d.position.z;
      zc = Math.min(14, Math.max(1.5, RAYON_SYSTEME / focus.cadrage));
      // écran large : la fiche s'ouvre à droite, l'astre se place dans la place qui reste à gauche
      if (L >= 1100) dc = (L - Math.min(660, L - 32) - 48) / 2 - centre.x;
    }
    const lisse = 1 - Math.exp(-dt / 0.28);
    vue.zoom += (zc - vue.zoom) * lisse;
    vue.x += (xc - vue.x) * lisse;
    vue.z += (zzc - vue.z) * lisse;
    if (Math.abs(dc - vue.decalage) > 0.1) {
      vue.decalage += (dc - vue.decalage) * lisse;
      camera.setViewOffset(L, H, L / 2 - centre.x - vue.decalage, H / 2 - centre.y, L, H);
    }
    // le zoom ne vaut qu'une fois arrivé : en remontant dans le générique, il s'efface
    const g = doux(etape(p, 0.9, 0.95));
    const dist = distance / (1 + (vue.zoom - 1) * g), tx = vue.x * g, tz = vue.z * g;
    // à l'échelle du système entier, les noms des lunes se chevauchent : ils apparaissent une fois zoomé
    conteneur.classList.toggle("lunes-nommees", 1 + (vue.zoom - 1) * g > 1.7);
    const azimut = souris.cx * (0.04 + 0.08 * k);
    const hauteur = (INCLINAISON + souris.cy * 0.05) * k - souris.cy * 0.03 * (1 - k);
    camera.position.set(tx + Math.sin(azimut) * Math.cos(hauteur) * dist, Math.sin(hauteur) * dist, tz + Math.cos(azimut) * Math.cos(hauteur) * dist);
    vise.set(tx, 0, tz + systeme3d.position.z);
    camera.lookAt(vise);
    // léger roulis pendant le saut
    camera.rotateZ(Math.sin(saut * Math.PI) * 0.05 * (1 - k));
    champ.position.copy(camera.position);

    // Orbites
    if (systeme3d.visible) {
      coeur.material.uniforms.t.value = temps;
      soleil.rotation.y = temps * 0.05;
      soleil.getWorldPosition(posSoleil);
      animerMondes(surfaces, temps);
      for (const a of astres) {
        const ang = MathUtils.degToRad(a.depart + (360 * temps) / a.periode);
        a.objet.position.set(Math.cos(ang) * a.rOrbite, 0, Math.sin(ang) * a.rOrbite);
        a.maille.rotation.y = temps * (a.parent ? 0.4 : 0.18);
        a.echelle += (a.cible - a.echelle) * Math.min(1, dt * 10);
        a.maille.scale.setScalar(a.echelle);
      }
    }

    renderer.render(scene, camera);

    // Les liens suivent leur astre à l'écran
    if (systeme3d.visible) {
      systeme3d.updateMatrixWorld();
      const echellePx = (H / 2) / Math.tan(MathUtils.degToRad(camera.fov / 2));
      if (etiquetteSoleil) {
        soleil.getWorldPosition(v).project(camera);
        etiquetteSoleil.style.transform = `translate3d(${((v.x + 1) / 2 * L - cadre.x).toFixed(1)}px, ${((1 - v.y) / 2 * H - cadre.y).toFixed(1)}px, 0) translate(-50%, -50%)`;
      }
      for (const a of astres) {
        a.maille.getWorldPosition(v);
        const d = v.distanceTo(camera.position);
        v.project(camera);
        const x = (v.x + 1) / 2 * L - cadre.x, y = (1 - v.y) / 2 * H - cadre.y;
        const diametre = Math.max(a.parent ? 30 : 46, (2 * a.rayon * a.echelle * echellePx) / d);
        a.el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%)`;
        a.el.style.width = a.el.style.height = `${diametre.toFixed(1)}px`;
        // devant ou derrière : les liens des astres proches passent au-dessus
        a.el.style.zIndex = String(Math.round(1000 - d * 10));
        a.sx = x; a.sy = y;
        // nom d'une lune : posé à l'extérieur, du côté opposé à sa planète, pour ne pas la masquer
        if (a.parent) {
          const nom = a.etiquette ??= a.el.querySelector("span");
          if (nom) {
            if (!a.lw) { a.lw = nom.offsetWidth; a.lh = nom.offsetHeight; }
            let dx = x - a.parent.sx, dy = y - a.parent.sy;
            const n = Math.hypot(dx, dy) || 1;
            dx /= n; dy /= n;
            a.el.style.setProperty("--ex", `${(dx * (diametre / 2 + 6 + a.lw / 2)).toFixed(1)}px`);
            a.el.style.setProperty("--ey", `${(dy * (diametre / 2 + 4 + a.lh / 2)).toFixed(1)}px`);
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
  regler();

  return {
    progression(valeur) {
      p = valeur;
      actif = p >= 0.95;
      if (p < 0.9 && (focus || libre.zoom !== 1)) recentrer();   // retour au générique : on repart du système entier
    },
    remesurer: mesurer,
    // vise l'astre dont le lien est el (null : revient au réglage libre) ; renvoie vrai si l'astre existe
    viser(el) {
      const a = el && astres.find((x) => x.el === el);
      if (el && !a) return false;
      focus = a || null;
      borner();
      return true;
    },
    zoomer: (f) => zoomer(f),
    recentrer,
  };
}
