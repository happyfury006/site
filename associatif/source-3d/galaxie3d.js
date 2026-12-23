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
  SphereGeometry, IcosahedronGeometry, RingGeometry, BufferGeometry, Float32BufferAttribute, BufferAttribute,
  MeshStandardMaterial, MeshBasicMaterial, LineBasicMaterial, LineDashedMaterial, ShaderMaterial,
  Mesh, Line, LineSegments, AmbientLight, PointLight, AdditiveBlending, BackSide, DoubleSide, MathUtils,
} from "three";

const etape = (p, debut, fin) => Math.min(1, Math.max(0, (p - debut) / (fin - debut)));
const doux = (k) => k * k * (3 - 2 * k);
const sortie = (k) => 1 - Math.pow(1 - k, 3);

// Apparence de chaque astre, d'après la classe de son lien
const ASPECT = {
  "planete-bde": { rayon: 1.5, c1: 0xf0913f, c2: 0x8c3514, c3: 0xffd59a, halo: 0xff9a4a, anneau: true },
  "planete-drezzing": { rayon: 1.25, c1: 0x4ab3d6, c2: 0x1b5c86, c3: 0xd4f6ff, halo: 0x5cc8ff },
  "lune-ca": { rayon: 0.36, c1: 0x9b9484, c2: 0x3d3a33, c3: 0xf1ece0 },
  "lune-wea": { rayon: 0.4, c1: 0xd29a3c, c2: 0x5b3a0e, c3: 0xfff0c2 },
  "lune-site": { rayon: 0.38, c1: 0x7d63d9, c2: 0x2b1f61, c3: 0xddd0ff },
  "lune-boutique": { rayon: 0.4, c1: 0x48b37c, c2: 0x134a30, c3: 0xd6ffe6 },
};
// Rayons des orbites (unités de la scène)
const ORBITE_PLANETE = [8.6, 14.6];
const ORBITE_LUNE = [1.75, 2.3, 2.85];
const RAYON_SYSTEME = 17;      // ce qui doit tenir dans le cadre .systeme-solaire

function classeAspect(el) {
  return Object.keys(ASPECT).find((c) => el.classList.contains(c));
}

// Surface d'une planète : des bandes irrégulières en couleurs de sommets (pas de texture à charger)
function sphereABandes(aspect, detail = 5) {
  const g = new IcosahedronGeometry(aspect.rayon, detail);
  const pos = g.attributes.position;
  const couleurs = new Float32Array(pos.count * 3);
  const a = new Color(aspect.c1), b = new Color(aspect.c2), c = new Color(aspect.c3), tmp = new Color();
  const graine = Math.random() * 10;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) / aspect.rayon, y = pos.getY(i) / aspect.rayon, z = pos.getZ(i) / aspect.rayon;
    const bandes = 0.5 + 0.5 * Math.sin(y * 9 + Math.sin(x * 3.1 + graine) * 1.4 + Math.cos(z * 2.3) * 0.9);
    const taches = 0.5 + 0.5 * Math.sin(x * 13 + graine) * Math.sin(z * 11 - graine) * Math.sin(y * 7);
    tmp.copy(b).lerp(a, bandes).lerp(c, Math.max(0, taches - 0.72) * 2.2);
    couleurs.set([tmp.r, tmp.g, tmp.b], i * 3);
  }
  g.setAttribute("color", new BufferAttribute(couleurs, 3));
  return g;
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
  scene.add(new AmbientLight(0x30406a, 0.55));
  const lumiere = new PointLight(0xfff1cc, 900, 0, 1.6);
  systeme3d.add(lumiere);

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
    const rOrbite = ORBITE_PLANETE[i] ?? 7 + i * 5;
    systeme3d.add(cercle(rOrbite, 0xffe81f, 0.22, true));

    const pivot = new Group();       // se déplace sur l'orbite
    systeme3d.add(pivot);
    const planete = new Mesh(sphereABandes(aspect), new MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0 }));
    planete.rotation.z = 0.35;
    pivot.add(planete);
    pivot.add(halo(aspect.rayon * 1.28, aspect.halo, 0.8));
    if (aspect.anneau) {
      const anneau = new Mesh(new RingGeometry(aspect.rayon * 1.45, aspect.rayon * 2.05, 96), new MeshBasicMaterial({ color: 0xffe7c2, transparent: true, opacity: 0.2, side: DoubleSide, depthWrite: false }));
      anneau.rotation.x = -Math.PI / 2 + 0.45;
      anneau.rotation.y = 0.2;
      pivot.add(anneau);
    }
    const periode = Number(porteur.dataset.periode) || 120, depart = Number(porteur.dataset.depart) || 0;
    const corpsPlanete = { el: lienPlanete, objet: pivot, maille: planete, rayon: aspect.rayon, rOrbite, periode, depart, parent: null };
    astres.push(corpsPlanete);

    [...porteur.querySelectorAll(".lune")].forEach((lienLune, j) => {
      const aspectLune = ASPECT[classeAspect(lienLune)];
      const rLune = (ORBITE_LUNE[j] ?? 1.75 + j * 0.55) * (aspect.rayon / 0.95);
      const orbiteLune = cercle(rLune, 0xffffff, 0.14, false);
      pivot.add(orbiteLune);
      const lune = new Mesh(sphereABandes(aspectLune, 3), new MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }));
      const porteLune = new Group();
      porteLune.add(lune);
      pivot.add(porteLune);
      astres.push({
        el: lienLune, objet: porteLune, maille: lune, rayon: aspectLune.rayon, rOrbite: rLune,
        periode: Number(lienLune.dataset.periode) || 40, depart: Number(lienLune.dataset.depart) || 0, parent: corpsPlanete,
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
  let L = 1, H = 1, cadre = { x: 0, y: 0, l: 1, h: 1 }, distance = 40;
  const INCLINAISON = MathUtils.degToRad(33);
  const mesurer = () => {
    L = conteneur.clientWidth || 1; H = conteneur.clientHeight || 1;
    renderer.setSize(L, H, false);
    camera.aspect = L / H;
    const rc = conteneur.getBoundingClientRect(), rs = systeme.getBoundingClientRect();
    cadre = { x: rs.left - rc.left, y: rs.top - rc.top, l: rs.width || L, h: rs.height || H };
    const cx = cadre.x + cadre.l / 2, cy = cadre.y + cadre.h / 2;
    camera.setViewOffset(L, H, L / 2 - cx, H / 2 - cy, L, H);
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
    const azimut = souris.cx * (0.04 + 0.08 * k);
    const hauteur = (INCLINAISON + souris.cy * 0.05) * k - souris.cy * 0.03 * (1 - k);
    camera.position.set(Math.sin(azimut) * Math.cos(hauteur) * distance, Math.sin(hauteur) * distance, Math.cos(azimut) * Math.cos(hauteur) * distance);
    vise.set(0, 0, systeme3d.position.z);
    camera.lookAt(vise);
    // léger roulis pendant le saut
    camera.rotateZ(Math.sin(saut * Math.PI) * 0.05 * (1 - k));
    champ.position.copy(camera.position);

    // Orbites
    if (systeme3d.visible) {
      coeur.material.uniforms.t.value = temps;
      soleil.rotation.y = temps * 0.05;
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
    progression(valeur) { p = valeur; },
    remesurer: mesurer,
  };
}
