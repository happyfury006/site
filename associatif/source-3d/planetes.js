// Planètes réalistes calculées par la carte graphique : aucune image à charger, et une surface nette
// quel que soit le zoom. Le motif est tiré d'un bruit fractal en 3D sur la sphère (pas de couture),
// éclairé par le soleil (côté nuit sombre, terminateur doux), avec nuages, reflet sur l'océan et
// lisere d'atmosphère. Certains mondes s'allument la nuit (villes) ou brillent d'eux-mêmes (lave).
//
// Ce fichier existe en deux copies identiques : sites/julen/scene-src/planetes.js (portfolio) et
// associatif/source-3d/planetes.js (site associatif). Modifier l'une, c'est recopier l'autre.
import { ShaderMaterial, Color, Vector3, SphereGeometry, Mesh, RingGeometry, MeshBasicMaterial, DoubleSide } from "three";

// Chaque monde : un motif (TYPE dans le shader) et ses couleurs
export const MONDES = {
  // planète bleue : océans, continents, calottes et nuages
  oceanique: { type: 0, c: [0x0b2a5c, 0x1f6fa8, 0x3f7a3a, 0xc9b98a], atmo: 0x6fb6ff, nuages: 0.6, reflet: 1 },
  // désert brûlant : dunes, plateaux rocheux, ciel poussiéreux
  desert: { type: 1, c: [0xe8c38a, 0xc98f52, 0x8a5a33, 0xf4e2b8], atmo: 0xffcf8a, nuages: 0, reflet: 0 },
  // géante gazeuse : bandes, remous et une grande tempête
  gazeuse: { type: 2, c: [0xe9d8c4, 0xc58f6b, 0x8c5a48, 0xf6efe4], atmo: 0xffd9b8, nuages: 0, reflet: 0 },
  // monde de glace : banquise, crevasses bleutées
  glace: { type: 3, c: [0xf3f8ff, 0xb9d3ec, 0x6e93b8, 0xffffff], atmo: 0xcfe6ff, nuages: 0.35, reflet: 0.4 },
  // lune forestière : forêt dense, vallées, lacs, brumes
  foret: { type: 4, c: [0x1f4a22, 0x356b2c, 0x0f2a14, 0x3a6f86], atmo: 0x9fe0b0, nuages: 0.55, reflet: 0.5 },
  // monde de lave : basalte noir et fleuves incandescents
  lave: { type: 5, c: [0x1a1412, 0x3a2a24, 0xff5a12, 0xffc04a], atmo: 0xff6a2a, nuages: 0, reflet: 0 },
  // planète-ville : quartiers gris, lumières la nuit
  ville: { type: 6, c: [0x4a4c55, 0x7c7f8a, 0x2c2d33, 0xffc870], atmo: 0xa9b8ff, nuages: 0.2, reflet: 0.3 },
  // roche nue : cratères et mers sombres (lunes)
  rocheuse: { type: 7, c: [0x8d8a84, 0x5b5852, 0xb8b4ab, 0x3e3c38], atmo: 0x000000, nuages: 0, reflet: 0 },
  // océan sous la tempête : eau profonde et bancs de nuages
  orageuse: { type: 8, c: [0x0a2238, 0x17476b, 0x9fb3c4, 0xe6eef5], atmo: 0x8fc4e8, nuages: 0.95, reflet: 1 },
  // planète rouge : poussière de rouille, régions sombres, calottes
  rouge: { type: 9, c: [0xc1643a, 0x8e3f24, 0x5a2a1c, 0xe8a47a], atmo: 0xff9a6a, nuages: 0.08, reflet: 0 },
};

const BRUIT = /* glsl */ `
float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float bruit(vec3 x) {
  vec3 i = floor(x), f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float fbm(vec3 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < OCTAVES; i++) { v += a * bruit(p); p = p * 2.03 + vec3(1.7, 9.2, 3.1); a *= 0.5; }
  return v;
}
// crêtes : 1 au creux du bruit, pour les fleuves de lave, crevasses et rues
float crete(vec3 p) { return 1.0 - abs(fbm(p) * 2.0 - 1.0); }
`;

const VERTEX = /* glsl */ `
varying vec3 vP; varying vec3 vN; varying vec3 vW;
void main() {
  vP = position;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  vN = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const FRAGMENT = /* glsl */ `
uniform vec3 soleil; uniform float temps; uniform float graine;
uniform vec3 c1; uniform vec3 c2; uniform vec3 c3; uniform vec3 c4;
uniform vec3 atmo; uniform float nuages; uniform float reflet; uniform vec3 lisere; uniform float force;
varying vec3 vP; varying vec3 vN; varying vec3 vW;
${BRUIT}
vec3 tourne(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(c * p.x + s * p.z, p.y, -s * p.x + c * p.z); }
void main() {
  vec3 p = normalize(vP);
  vec3 q = p + graine;
  vec3 couleur; vec3 emission = vec3(0.0); float eau = 0.0; float nuit = 0.0;
  float lat = abs(p.y);
#if TYPE == 0
  float h = fbm(q * 2.1 + fbm(q * 4.0) * 0.6);
  float mer = 0.53;
  if (h < mer) { couleur = mix(c1, c2, smoothstep(mer - 0.14, mer, h)); eau = 1.0; }
  else { float t = smoothstep(mer, mer + 0.22, h); couleur = mix(c3, c4, t); couleur *= 0.85 + 0.3 * bruit(q * 30.0); }
  couleur = mix(couleur, vec3(0.95, 0.97, 1.0), smoothstep(0.78, 0.86, lat + (h - 0.5) * 0.3));
#elif TYPE == 1
  float plateaux = fbm(q * 2.6);
  float dunes = 0.5 + 0.5 * sin((p.y * 26.0 + p.x * 9.0) + fbm(q * 5.0) * 9.0);
  couleur = mix(c1, c2, dunes * 0.45 + plateaux * 0.4);
  couleur = mix(couleur, c3, smoothstep(0.58, 0.72, plateaux) * 0.8);
  couleur = mix(couleur, c4, smoothstep(0.75, 0.9, bruit(q * 12.0)) * 0.25);
#elif TYPE == 2
  float remous = fbm(vec3(p.x * 2.0, p.y * 9.0, p.z * 2.0) + graine + vec3(temps * 0.01, 0.0, 0.0));
  float bande = p.y * 7.5 + remous * 2.2;
  couleur = mix(c1, c2, 0.5 + 0.5 * sin(bande));
  couleur = mix(couleur, c3, smoothstep(0.55, 1.0, sin(bande * 0.5 + 1.3)) * 0.6);
  couleur = mix(couleur, c4, smoothstep(0.6, 0.95, sin(bande * 2.3)) * 0.35);
  // grande tempête ovale
  vec3 centre = normalize(vec3(0.7, -0.32, 0.64));
  float d = length((p - centre) * vec3(1.0, 2.1, 1.0));
  couleur = mix(couleur, c3 * 1.15, smoothstep(0.24, 0.1, d + fbm(q * 9.0) * 0.08));
#elif TYPE == 3
  float h = fbm(q * 2.4);
  couleur = mix(c1, c2, smoothstep(0.35, 0.7, h));
  couleur = mix(couleur, c3, pow(crete(q * 5.0), 9.0) * 0.8);
  eau = smoothstep(0.62, 0.7, h) * 0.6;
#elif TYPE == 4
  float h = fbm(q * 2.8 + fbm(q * 6.0) * 0.5);
  couleur = mix(c3, c2, smoothstep(0.3, 0.6, h));
  couleur = mix(couleur, c1, smoothstep(0.55, 0.75, bruit(q * 18.0)) * 0.5);
  float lac = smoothstep(0.33, 0.29, h);
  couleur = mix(couleur, c4, lac); eau = lac;
#elif TYPE == 5
  float h = fbm(q * 3.0);
  couleur = mix(c1, c2, h);
  float fleuve = pow(crete(q * 3.2 + vec3(0.0, temps * 0.004, 0.0)), 14.0);
  float braise = smoothstep(0.6, 0.85, bruit(q * 22.0)) * 0.25;
  emission = mix(c3, c4, fleuve) * (fleuve * 1.4 + braise);
  couleur = mix(couleur, c3 * 0.4, fleuve);
#elif TYPE == 6
  float h = fbm(q * 3.5);
  couleur = mix(c3, c2, h);
  // quartiers : un quadrillage irrégulier de blocs
  vec3 g = p * 60.0;
  vec3 f = abs(fract(g) - 0.5);
  float rue = smoothstep(0.42, 0.48, max(f.x, max(f.y, f.z)));
  couleur = mix(couleur, c1, rue * 0.6);
  float lumiere = step(0.45, hash(floor(g) + graine)) * (0.4 + 0.6 * rue) + rue * 0.5;
  emission = c4 * lumiere * (0.6 + 0.6 * h);
  nuit = 1.0;
#elif TYPE == 7
  float h = fbm(q * 2.2);
  couleur = mix(c2, c1, smoothstep(0.35, 0.62, h));
  couleur = mix(couleur, c4, smoothstep(0.42, 0.36, fbm(q * 1.3)) * 0.55);
  float crateres = pow(crete(q * 7.0), 12.0);
  couleur = mix(couleur, c3, crateres * 0.7);
  couleur *= 0.85 + 0.3 * bruit(q * 40.0);
#elif TYPE == 8
  float h = fbm(q * 2.0);
  couleur = mix(c1, c2, smoothstep(0.3, 0.7, h)); eau = 1.0;
#elif TYPE == 9
  float h = fbm(q * 2.3 + fbm(q * 5.0) * 0.4);
  couleur = mix(c1, c2, smoothstep(0.4, 0.62, h));
  couleur = mix(couleur, c3, smoothstep(0.6, 0.72, fbm(q * 1.4)) * 0.7);
  couleur = mix(couleur, c4, smoothstep(0.7, 0.85, bruit(q * 16.0)) * 0.3);
  couleur = mix(couleur, vec3(0.96, 0.94, 0.92), smoothstep(0.86, 0.92, lat + (h - 0.5) * 0.2));
#endif

  // nuages : une couche qui tourne un peu plus vite que le sol
  if (nuages > 0.0) {
    vec3 pn = tourne(p, temps * 0.03) * 2.6 + graine * 1.7;
    float n = fbm(pn + fbm(pn * 2.0) * 0.7);
    float couvert = smoothstep(0.52 - nuages * 0.12, 0.78, n) * nuages;
    couleur = mix(couleur, vec3(0.96), couvert);
    emission *= 1.0 - couvert * 0.8;
    eau *= 1.0 - couvert;
  }

  vec3 N = normalize(vN), L = normalize(soleil - vW), V = normalize(cameraPosition - vW);
  float dl = dot(N, L);
  float jour = smoothstep(-0.12, 0.35, dl) * (0.25 + 0.75 * max(dl, 0.0));
  vec3 c = couleur * (0.16 + jour * 0.95);
  // reflet du soleil sur l'eau
  c += vec3(1.0, 0.95, 0.85) * pow(max(dot(reflect(-L, N), V), 0.0), 48.0) * eau * reflet * smoothstep(0.0, 0.2, dl) * 0.9;
  // lumières de la nuit (villes) ou lueur propre (lave)
  c += emission * (nuit > 0.5 ? (1.0 - smoothstep(-0.25, 0.15, dl)) : 1.0);
  // atmosphère : un liseré qui suit le bord, plus fort côté jour
  float bord = pow(1.0 - max(dot(N, V), 0.0), 3.0);
  c += atmo * bord * (0.12 + 0.9 * smoothstep(-0.3, 0.5, dl));
  // liseré de couleur d'identification (portfolio : couleur de la catégorie), même de nuit
  c += lisere * pow(1.0 - max(dot(N, V), 0.0), 2.2) * force;
  gl_FragColor = vec4(c, 1.0);
}`;

// Matériau d'un monde. soleil : position du soleil dans la scène (un Vector3 partagé, mis à jour
// si le soleil bouge). octaves : finesse du détail (moins sur les petits astres et les téléphones).
// les commentaires du shader sont en français : on retire les accents (WebGL n'accepte que l'ASCII)
const ascii = (s) => s.normalize("NFD").replace(/[^\x00-\x7f]/g, "");
const FRAGMENT_ASCII = ascii(FRAGMENT);

// couleurs, atmo : pour changer la palette d'un monde (quatre couleurs, de la plus sombre à la plus claire selon le motif)
export function materiauMonde(nom, { soleil = new Vector3(), graine = Math.random() * 50, octaves = 6, lisere = 0x000000, force = 0, couleurs = null, atmo = null } = {}) {
  const m = { ...MONDES[nom], ...(couleurs ? { c: couleurs } : {}), ...(atmo !== null ? { atmo } : {}) };
  return new ShaderMaterial({
    defines: { TYPE: m.type, OCTAVES: octaves },
    uniforms: {
      soleil: { value: soleil }, temps: { value: 0 }, graine: { value: graine },
      c1: { value: new Color(m.c[0]) }, c2: { value: new Color(m.c[1]) }, c3: { value: new Color(m.c[2]) }, c4: { value: new Color(m.c[3]) },
      atmo: { value: new Color(m.atmo) }, nuages: { value: m.nuages }, reflet: { value: m.reflet },
      lisere: { value: new Color(lisere) }, force: { value: force },
    },
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT_ASCII,
  });
}

// Une sphère prête à poser dans la scène ; anneau : ajoute des anneaux fins (géante gazeuse)
export function monde(nom, rayon, options = {}) {
  const { segments = 64, anneau = false, couleurAnneau = 0xe8d6bc, ...reste } = options;
  const corps = new Mesh(new SphereGeometry(rayon, segments, Math.round(segments * 0.75)), materiauMonde(nom, reste));
  if (anneau) {
    const geo = new RingGeometry(rayon * 1.35, rayon * 2.1, 128, 1);
    const anneaux = new Mesh(geo, new ShaderMaterial({
      transparent: true, side: DoubleSide, depthWrite: false,
      uniforms: { couleur: { value: new Color(couleurAnneau) }, r0: { value: rayon * 1.35 }, r1: { value: rayon * 2.1 } },
      vertexShader: "varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: `uniform vec3 couleur; uniform float r0; uniform float r1; varying vec3 vP;
        void main(){ float t = (length(vP.xy) - r0) / (r1 - r0);
          float stries = 0.55 + 0.45 * sin(t * 90.0) * sin(t * 23.0 + 1.0);
          float a = smoothstep(0.0, 0.08, t) * smoothstep(1.0, 0.85, t) * stries * (t > 0.55 && t < 0.62 ? 0.15 : 1.0);
          gl_FragColor = vec4(couleur * (0.6 + 0.4 * stries), a * 0.55); }`,
    }));
    anneaux.rotation.x = -Math.PI / 2 + 0.42;
    corps.userData.anneaux = anneaux;
  }
  return corps;
}

// Fait avancer le temps des matériaux (nuages, remous, lave) d'un groupe d'objets
export function animerMondes(objets, temps) {
  for (const o of objets) if (o.material?.uniforms?.temps) o.material.uniforms.temps.value = temps;
}
