import * as THREE from 'three';

/* ────────────────────────────────────────────────────────────
 * Anima — cinematic flag in the wind
 * ──────────────────────────────────────────────────────────── */

const I18N = {
  ja: {
    tagline: 'Wind & Memory',
    eyebrow: '— ANIMATIO VENTI —',
    titleA: 'Let your love',
    titleB: 'take to the wind.',
    titleJP: '大切な存在を、風に。',
    sub: '一枚の写真を、はためく旗に。<br/>愛しい誰かや、忘れたくない瞬間を、<br/>やわらかな風と光のなかで。',
    ctaPick: '画像を選ぶ',
    ctaDrop: 'ドラッグ&ドロップ',
    foot1: '— あなたの一枚を 旗に 風に —',
    foot2: 'PNG · JPG · WEBP',
    cN: 'No.',
    cWind: '風',
    cDir: '向き',
    cSize: 'サイズ',
    cRatio: '比率',
    cFrame: '位置',
    dropBig: 'ここに離してください',
    dropSmall: '— 画像をドロップ —',
    hint: 'クリックで画像を変更',
  },
  en: {
    tagline: 'Wind & Memory',
    eyebrow: '— ANIMATIO VENTI —',
    titleA: 'Let your love',
    titleB: 'take to the wind.',
    titleJP: 'Carry what is dear, on the wind.',
    sub: 'Turn a single photograph into a flag in the breeze —<br/>someone you love, a moment you cannot lose,<br/>held aloft in soft wind and gentle light.',
    ctaPick: 'Choose image',
    ctaDrop: 'or drag & drop',
    foot1: '— Your Image · A Flag · The Wind —',
    foot2: 'PNG · JPG · WEBP',
    cN: 'No.',
    cWind: 'WIND',
    cDir: 'DIRECTION',
    cSize: 'SIZE',
    cRatio: 'RATIO',
    cFrame: 'FRAME',
    dropBig: 'Release here',
    dropSmall: '— Drop your image —',
    hint: 'CLICK TO REPLACE',
  },
};

let currentLang = 'ja';
function applyLang(lang) {
  currentLang = lang;
  const dict = I18N[lang];
  document.querySelectorAll('[data-i18n]').forEach(el => {
    const key = el.getAttribute('data-i18n');
    if (dict[key] !== undefined) el.innerHTML = dict[key];
  });
  document.querySelectorAll('.lang-toggle button').forEach(b => {
    b.classList.toggle('active', b.dataset.lang === lang);
  });
  document.documentElement.lang = lang;
  document.getElementById('hero').setAttribute('data-lang', lang);
}
document.querySelectorAll('.lang-toggle button').forEach(b => {
  b.addEventListener('click', () => applyLang(b.dataset.lang));
});

/* ──────── three.js setup ──────── */
const canvas = document.getElementById('three');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 200);
// Camera position is computed every frame in updateCameraFraming() so the
// flag composes consistently regardless of window aspect ratio.
camera.position.set(0.6, 1.8, 12.5);
camera.lookAt(0.6, 1.8, 0);

// Target screen anchors (0..1 from top-left of canvas).
// We frame the scene so the FINIAL sits at ~14% from top, and the pole-bottom
// sits near the bottom of the canvas. This makes the flag always appear in the
// upper portion of the screen no matter the aspect ratio.
const FRAME_FINIAL_NDC_Y = 0.65;   // NDC y of finial (was 0.72 — gives more headroom)
const FRAME_BOTTOM_NDC_Y = -0.95;  // NDC y of pole base
const FRAME_HORIZONTAL_X = 0.6;    // world x where camera centers
const FRAME_LOOK_X       = 0.7;
let FINIAL_WORLD_Y = 3.33;         // updated when pole is built
let BASE_WORLD_Y   = -3.25;        // pole bottom

let frameOffsetY = 0; // in NDC units, shifts framing target

function updateCameraFraming(timeOffset = 0) {
  // Vertical FOV in radians
  const vfov = camera.fov * Math.PI / 180;
  const aspect = camera.aspect;
  // We need to choose camera y and z so that:
  //   ndcY(finial) = topNdc  →  (FINIAL_WORLD_Y - cy) / (z * tan(vfov/2)) = topNdc
  //   ndcY(base)   = botNdc  →  (BASE_WORLD_Y   - cy) / (z * tan(vfov/2)) = botNdc
  const topNdc = FRAME_FINIAL_NDC_Y + frameOffsetY;
  const botNdc = FRAME_BOTTOM_NDC_Y + frameOffsetY;
  const dy = FINIAL_WORLD_Y - BASE_WORLD_Y;
  const dndc = topNdc - botNdc; // unchanged by offset, equals natural span
  const tanV = Math.tan(vfov/2);
  let z = dy / (dndc * tanV);

  // Solve cy:  cy = FINIAL_WORLD_Y - topNdc * z * tanV
  let cy = FINIAL_WORLD_Y - topNdc * z * tanV;

  // gentle breathing on top of computed pose
  const t = timeOffset * 0.2;
  camera.position.x = FRAME_HORIZONTAL_X + Math.sin(t) * 0.10;
  camera.position.y = cy + Math.cos(t*0.8) * 0.05;
  camera.position.z = z;
  camera.lookAt(FRAME_LOOK_X, cy, 0);
}

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  updateCameraFraming(0);
}
resize();
window.addEventListener('resize', resize);

/* ──────── SKY (procedural cinematic) ──────── */
const skyVS = `
  varying vec3 vWorld;
  void main() {
    vWorld = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
const skyFS = `
  varying vec3 vWorld;
  uniform float uTime;

  // hash + value noise for soft clouds
  float hash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
  float noise(vec2 p){
    vec2 i=floor(p), f=fract(p);
    float a=hash(i), b=hash(i+vec2(1,0)), c=hash(i+vec2(0,1)), d=hash(i+vec2(1,1));
    vec2 u=f*f*(3.0-2.0*f);
    return mix(mix(a,b,u.x), mix(c,d,u.x), u.y);
  }
  float fbm(vec2 p){
    float v=0.0, a=0.5;
    for(int i=0;i<6;i++){ v+=a*noise(p); p*=2.02; a*=0.5; }
    return v;
  }

  void main() {
    vec3 dir = normalize(vWorld);
    float t = clamp(dir.y * 0.5 + 0.5, 0.0, 1.0);

    // gradient: deep dawn-blue → warm horizon → soft gold
    vec3 zenith = vec3(0.07, 0.10, 0.18);
    vec3 mid    = vec3(0.36, 0.46, 0.62);
    vec3 horizon= vec3(0.92, 0.78, 0.55);
    vec3 sky = mix(horizon, mid, smoothstep(0.0, 0.45, t));
    sky = mix(sky, zenith, smoothstep(0.45, 1.0, t));

    // soft sun glow off-center
    vec2 sunPos = vec2(0.62, 0.34);
    vec2 sc = vec2(atan(dir.x, dir.z)/3.1415*0.5+0.5, t);
    float sunD = length(sc - sunPos);
    float sun = exp(-sunD*sunD*16.0) * 0.65;
    sky += vec3(1.0, 0.85, 0.6) * sun;
    float halo = exp(-sunD*4.0) * 0.18;
    sky += vec3(1.0, 0.82, 0.55) * halo;

    // clouds — slow drift
    vec2 cuv = sc * vec2(3.0, 1.4) + vec2(uTime*0.008, 0.0);
    float c = fbm(cuv*1.6);
    c = smoothstep(0.45, 0.85, c);
    float cmask = smoothstep(0.05, 0.45, t) * smoothstep(0.95, 0.55, t);
    vec3 cloudCol = mix(vec3(0.95,0.85,0.72), vec3(1.0,0.96,0.88), c);
    sky = mix(sky, cloudCol, c * cmask * 0.85);

    // subtle warm vignette near horizon
    sky *= 1.0 - smoothstep(0.0, 0.2, abs(t-0.0))*0.0;

    // film grain
    float g = (hash(gl_FragCoord.xy + uTime*0.001) - 0.5) * 0.025;
    sky += g;

    gl_FragColor = vec4(sky, 1.0);
  }
`;
const skyGeo = new THREE.SphereGeometry(80, 48, 32);
const skyMat = new THREE.ShaderMaterial({
  vertexShader: skyVS,
  fragmentShader: skyFS,
  uniforms: { uTime: { value: 0 } },
  side: THREE.BackSide,
  depthWrite: false,
});
const sky = new THREE.Mesh(skyGeo, skyMat);
scene.add(sky);

/* ──────── light particles (gold dust) ──────── */
const dustCount = 220;
const dustGeo = new THREE.BufferGeometry();
const dustPos = new Float32Array(dustCount * 3);
const dustSeed = new Float32Array(dustCount);
for (let i = 0; i < dustCount; i++) {
  dustPos[i*3]   = (Math.random()-0.5) * 18;
  dustPos[i*3+1] = (Math.random()-0.5) * 10;
  dustPos[i*3+2] = (Math.random()-0.5) * 6 + 1;
  dustSeed[i] = Math.random() * 1000;
}
dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
dustGeo.setAttribute('seed', new THREE.BufferAttribute(dustSeed, 1));
const dustMat = new THREE.ShaderMaterial({
  uniforms: { uTime: { value: 0 }, uPx: { value: window.devicePixelRatio || 1 } },
  vertexShader: `
    attribute float seed;
    varying float vAlpha;
    uniform float uTime;
    uniform float uPx;
    void main(){
      vec3 p = position;
      p.x += sin(uTime*0.3 + seed)*0.4;
      p.y += cos(uTime*0.25 + seed*1.3)*0.3 + sin(uTime*0.1+seed)*0.05;
      vec4 mv = modelViewMatrix * vec4(p,1.0);
      gl_Position = projectionMatrix * mv;
      gl_PointSize = (2.0 + sin(uTime*0.7+seed)*1.2) * uPx * (40.0 / -mv.z);
      vAlpha = 0.45 + 0.55*sin(uTime*0.6 + seed);
    }
  `,
  fragmentShader: `
    varying float vAlpha;
    void main(){
      vec2 c = gl_PointCoord - 0.5;
      float d = length(c);
      float a = smoothstep(0.5, 0.0, d) * vAlpha * 0.6;
      gl_FragColor = vec4(vec3(1.0, 0.86, 0.6), a);
    }
  `,
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
});
const dust = new THREE.Points(dustGeo, dustMat);
scene.add(dust);

/* ──────── lights ──────── */
const ambient = new THREE.AmbientLight(0xb8c4d8, 0.55);
scene.add(ambient);

const sun = new THREE.DirectionalLight(0xfff1d6, 1.85);
sun.position.set(4, 4, 5);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -4;
sun.shadow.camera.right = 4;
sun.shadow.camera.top = 4;
sun.shadow.camera.bottom = -4;
sun.shadow.camera.near = 0.1;
sun.shadow.camera.far = 20;
sun.shadow.bias = -0.0005;
sun.shadow.radius = 4;
scene.add(sun);

const rim = new THREE.DirectionalLight(0x8aa6d0, 0.6);
rim.position.set(-5, 2, -3);
scene.add(rim);

/* ──────── flagpole ──────── */
const poleGroup = new THREE.Group();
scene.add(poleGroup);

const POLE_X = -2.9;
const poleHeight = 5.5;
const poleGeo = new THREE.CylinderGeometry(0.04, 0.05, poleHeight, 24);
const poleMat = new THREE.MeshStandardMaterial({
  color: 0xc9b07a,
  metalness: 0.85,
  roughness: 0.28,
});
const pole = new THREE.Mesh(poleGeo, poleMat);
pole.position.set(POLE_X, 0.5, 0);
pole.castShadow = true;
pole.receiveShadow = true;
poleGroup.add(pole);

// finial (ball top)
const finialGeo = new THREE.SphereGeometry(0.12, 24, 16);
const finialMat = new THREE.MeshStandardMaterial({
  color: 0xe6c98a,
  metalness: 1.0,
  roughness: 0.18,
  emissive: 0x3a2a14,
  emissiveIntensity: 0.4,
});
const finial = new THREE.Mesh(finialGeo, finialMat);
finial.position.set(POLE_X, 0.5 + poleHeight/2 + 0.08, 0);
finial.castShadow = true;
poleGroup.add(finial);

// small decorative ring near top
const ringGeo = new THREE.TorusGeometry(0.08, 0.018, 12, 32);
const ringMat = poleMat;
const ring1 = new THREE.Mesh(ringGeo, ringMat);
ring1.position.set(POLE_X, 0.5 + poleHeight/2 - 0.15, 0);
ring1.rotation.x = Math.PI/2;
poleGroup.add(ring1);

// expose framing anchors based on actual pole geometry
FINIAL_WORLD_Y = 0.5 + poleHeight/2 + 0.20;   // a touch above finial top for breathing room
BASE_WORLD_Y   = 0.5 - poleHeight/2 - 0.20;   // a touch below pole base
updateCameraFraming(0);

/* ──────── flag ──────── */
const FLAG_W = 3.6;
const FLAG_H = 2.4;
const SEG_X = 64;
const SEG_Y = 44;

const flagGeo = new THREE.PlaneGeometry(FLAG_W, FLAG_H, SEG_X, SEG_Y);
// shift origin so left edge is at x=0
flagGeo.translate(FLAG_W / 2, 0, 0);

const flagVS = `
  uniform float uTime;
  uniform float uWind;       // 0..1
  uniform float uDirection;  // radians, around y-ish
  uniform float uWidth;
  uniform float uHeight;

  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vWorldPos;
  varying float vWavy;

  // wave layers — multiple sines for cloth-like motion
  void main() {
    vUv = uv;
    float t = uTime;

    // x along the flag (0 at pole), normalized
    float xN = position.x / uWidth;
    // y vertical
    float yN = (position.y + uHeight*0.5) / uHeight;

    // attachment factor — left edge clamped
    float attach = smoothstep(0.0, 0.06, xN);  // ~0 near pole, 1 elsewhere
    float attachStrong = smoothstep(0.0, 0.18, xN);

    // primary travelling wave (pole → tip)
    float w1 = sin( xN * 7.5 - t * 4.5 ) * 0.16;
    float w2 = sin( xN * 13.0 - t * 6.5 + yN * 2.0 ) * 0.07;
    float w3 = sin( xN * 4.0 - t * 2.2 + yN * 0.8 ) * 0.10;

    // vertical sag (gravity-like)
    float sag = -pow(xN, 1.4) * 0.18 * (1.0 - 0.4*uWind);

    // wind direction tilt — adds Y twist along length
    float dirTilt = sin(uDirection) * xN * 0.6;

    // amplitude scales with wind & with distance from pole
    float amp = (0.4 + uWind * 1.3) * attach;

    // Z displacement (out of plane)
    float dz = (w1 + w2 + w3) * amp;
    // small Y wobble
    float dy = sin(xN*5.0 - t*3.0 + yN*4.0) * 0.045 * amp + sag * attach;
    // small X compression near tip
    float dx = -pow(xN, 2.0) * 0.08 * uWind * attach;

    vec3 displaced = position + vec3(dx, dy + dirTilt*0.05, dz);

    // analytic-ish normal via finite differences along x and y
    float eps = 0.02;
    float nzx = (sin((xN+eps)*7.5 - t*4.5)*0.16 + sin((xN+eps)*13.0 - t*6.5 + yN*2.0)*0.07 + sin((xN+eps)*4.0 - t*2.2 + yN*0.8)*0.10) * amp;
    float nzy = (sin(xN*7.5 - t*4.5)*0.16 + sin(xN*13.0 - t*6.5 + (yN+eps)*2.0)*0.07 + sin(xN*4.0 - t*2.2 + (yN+eps)*0.8)*0.10) * amp;
    vec3 tx = vec3(eps, 0.0, nzx - dz);
    vec3 ty = vec3(0.0, eps, nzy - dz);
    vec3 n = normalize(cross(tx, ty));

    vNormal = normalize(normalMatrix * n);
    vec4 wp = modelMatrix * vec4(displaced, 1.0);
    vWorldPos = wp.xyz;
    vWavy = dz;

    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const flagFS = `
  uniform sampler2D uMap;
  uniform float uHasMap;
  uniform vec3  uLightDir;
  uniform vec3  uLightColor;
  uniform vec3  uAmbient;
  uniform float uTime;

  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vWorldPos;
  varying float vWavy;

  void main() {
    vec3 base;
    if (uHasMap > 0.5) {
      base = texture2D(uMap, vUv).rgb;
    } else {
      // fallback elegant gradient
      vec3 a = vec3(0.95, 0.86, 0.66);
      vec3 b = vec3(0.78, 0.65, 0.42);
      base = mix(a, b, vUv.y);
    }

    vec3 N = normalize(vNormal);
    vec3 L = normalize(uLightDir);

    // double-sided lighting
    float ndl = abs(dot(N, L));
    float wrap = (ndl + 0.4) / 1.4;
    vec3 lit = base * (uAmbient + uLightColor * wrap);

    // soft self-shading from wave depth
    float aoFromWave = clamp(0.5 + vWavy*1.6, 0.6, 1.15);
    lit *= aoFromWave;

    // subtle warm rim toward sun
    float rim = pow(1.0 - max(dot(N, vec3(0.0,0.0,1.0)), 0.0), 2.5);
    lit += vec3(1.0, 0.78, 0.5) * rim * 0.07;

    // subtle fabric weave
    float weave = sin(vUv.x * 800.0) * sin(vUv.y * 520.0);
    lit += weave * 0.012;

    gl_FragColor = vec4(lit, 1.0);
  }
`;

const flagUniforms = {
  uTime:      { value: 0 },
  uWind:      { value: 0.55 },
  uDirection: { value: 0.21 },     // radians
  uWidth:     { value: FLAG_W },
  uHeight:    { value: FLAG_H },
  uMap:       { value: null },
  uHasMap:    { value: 0 },
  uLightDir:  { value: new THREE.Vector3(0.5, 0.5, 1.0).normalize() },
  uLightColor:{ value: new THREE.Color(0xfff1d6).multiplyScalar(1.0) },
  uAmbient:   { value: new THREE.Color(0x6a7894).multiplyScalar(0.6) },
};

const flagMat = new THREE.ShaderMaterial({
  uniforms: flagUniforms,
  vertexShader: flagVS,
  fragmentShader: flagFS,
  side: THREE.DoubleSide,
});

const flag = new THREE.Mesh(flagGeo, flagMat);
flag.castShadow = true;
flag.receiveShadow = false;
const flagGroup = new THREE.Group();
flagGroup.add(flag);
// mount left edge at pole, top edge just below the finial
const POLE_TOP_Y = 0.5 + poleHeight/2;
flagGroup.position.set(POLE_X + 0.04, POLE_TOP_Y - 0.10 - FLAG_H/2, 0);
scene.add(flagGroup);

// flag attachment rings (visual ties)
const tieGroup = new THREE.Group();
flagGroup.add(tieGroup);
for (let i = 0; i < 4; i++) {
  const ty = (FLAG_H/2) - (i+0.5)*(FLAG_H/4);
  const tieGeo = new THREE.TorusGeometry(0.05, 0.012, 10, 20);
  const tieMat = new THREE.MeshStandardMaterial({ color: 0xc9b07a, metalness: 0.9, roughness: 0.3 });
  const tie = new THREE.Mesh(tieGeo, tieMat);
  tie.position.set(0, ty, 0);
  tie.rotation.y = Math.PI/2;
  tieGroup.add(tie);
}

/* ──────── ground plane (catches shadow) ──────── */
const groundGeo = new THREE.PlaneGeometry(40, 40);
const groundMat = new THREE.ShadowMaterial({ opacity: 0.18 });
const ground = new THREE.Mesh(groundGeo, groundMat);
ground.rotation.x = -Math.PI/2;
ground.position.y = -3.4;
ground.receiveShadow = true;
scene.add(ground);

/* ──────── default texture ──────── */
const texLoader = new THREE.TextureLoader();
function loadTextureFromUrl(url) {
  texLoader.load(url, (tex) => {
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    flagUniforms.uMap.value = tex;
    flagUniforms.uHasMap.value = 1;
    // adjust ratio from image
    autoRatioFromImage(tex.image);
    bumpFlagNumber();
  });
}
loadTextureFromUrl('assets/default.jpg');

function autoRatioFromImage(img) {
  if (!img || !img.width || !img.height) return;
  const r = img.width / img.height;
  // clamp
  const clamped = Math.max(1.2, Math.min(2.4, r));
  document.getElementById('sRatio').value = clamped.toFixed(2);
  setRatio(clamped);
}

function setRatio(r) {
  const newH = FLAG_W / r;
  flagGroup.scale.set(1, newH / FLAG_H, 1);
  document.getElementById('vRatio').textContent =
    (r >= 1.99 && r <= 2.01) ? '2:1' :
    (Math.abs(r-1.5) < 0.02) ? '3:2' :
    (Math.abs(r-1.78) < 0.02) ? '16:9' :
    `${r.toFixed(2)}:1`;
}

function loadTextureFromFile(file) {
  if (!file || !file.type.startsWith('image/')) return;
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.onload = () => {
    const tex = new THREE.Texture(img);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    tex.needsUpdate = true;
    flagUniforms.uMap.value = tex;
    flagUniforms.uHasMap.value = 1;
    autoRatioFromImage(img);
    document.getElementById('hero').classList.add('dim');
    document.getElementById('controls').classList.add('show');
    document.getElementById('footstrip').classList.add('show');
    document.getElementById('credit').classList.add('show');
    bumpFlagNumber();
  };
  img.src = url;
}

let flagSerial = 1;
function bumpFlagNumber() {
  const el = document.getElementById('flagNum');
  if (el) {
    flagSerial = (flagSerial % 999) + 1;
    el.textContent = String(flagSerial).padStart(3, '0');
  }
}

/* ──────── interactions ──────── */
const fileInput = document.getElementById('file');
const dropOverlay = document.getElementById('drop');

document.getElementById('ctaUpload').addEventListener('click', () => fileInput.click());
document.getElementById('bUpload').addEventListener('click', () => fileInput.click());
fileInput.addEventListener('change', e => {
  if (e.target.files && e.target.files[0]) loadTextureFromFile(e.target.files[0]);
});

// raycaster for click-to-replace on flag
const ray = new THREE.Raycaster();
const mouse = new THREE.Vector2();
let hoverFlag = false;
canvas.addEventListener('mousemove', (e) => {
  mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
  mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;
  ray.setFromCamera(mouse, camera);
  const hits = ray.intersectObject(flag, false);
  hoverFlag = hits.length > 0;
  const hint = document.getElementById('hint');
  if (hoverFlag && document.getElementById('controls').classList.contains('show')) {
    hint.style.left = e.clientX + 'px';
    hint.style.top  = (e.clientY - 30) + 'px';
    hint.style.transform = 'translate(-50%, -100%)';
    hint.classList.add('show');
    canvas.style.cursor = 'pointer';
  } else {
    hint.classList.remove('show');
    canvas.style.cursor = 'default';
  }
});
canvas.addEventListener('click', () => {
  if (hoverFlag) fileInput.click();
});

// drag & drop
let dragDepth = 0;
window.addEventListener('dragenter', (e) => {
  e.preventDefault();
  dragDepth++;
  dropOverlay.classList.add('active');
});
window.addEventListener('dragover', (e) => e.preventDefault());
window.addEventListener('dragleave', (e) => {
  e.preventDefault();
  dragDepth--;
  if (dragDepth <= 0) { dragDepth = 0; dropOverlay.classList.remove('active'); }
});
window.addEventListener('drop', (e) => {
  e.preventDefault();
  dragDepth = 0;
  dropOverlay.classList.remove('active');
  const f = e.dataTransfer.files && e.dataTransfer.files[0];
  if (f) loadTextureFromFile(f);
});

// paste support too
window.addEventListener('paste', (e) => {
  const items = e.clipboardData?.items;
  if (!items) return;
  for (const it of items) {
    if (it.type.startsWith('image/')) {
      loadTextureFromFile(it.getAsFile());
      return;
    }
  }
});

// sliders
const sWind = document.getElementById('sWind');
const sDir  = document.getElementById('sDir');
const sSize = document.getElementById('sSize');
const sRatio= document.getElementById('sRatio');

sWind.addEventListener('input', () => {
  flagUniforms.uWind.value = parseFloat(sWind.value);
  document.getElementById('vWind').textContent = parseFloat(sWind.value).toFixed(2);
});
sDir.addEventListener('input', () => {
  const deg = parseFloat(sDir.value);
  flagUniforms.uDirection.value = deg * Math.PI/180;
  document.getElementById('vDir').textContent = (deg>=0?'+':'') + deg.toFixed(0) + '°';
});
sSize.addEventListener('input', () => {
  const s = parseFloat(sSize.value);
  flagGroup.scale.x = s;
  // y scale combines ratio + size - apply size to outer group via parent? simpler: keep ratio scale stored
  flagGroup.scale.y = (FLAG_W/parseFloat(sRatio.value)) / FLAG_H * s;
  document.getElementById('vSize').textContent = s.toFixed(2) + '×';
});
sRatio.addEventListener('input', () => {
  setRatio(parseFloat(sRatio.value));
  // re-apply size scale
  flagGroup.scale.x = parseFloat(sSize.value);
  flagGroup.scale.y = (FLAG_W/parseFloat(sRatio.value)) / FLAG_H * parseFloat(sSize.value);
});

const sFrame = document.getElementById('sFrame');
sFrame.addEventListener('input', () => {
  frameOffsetY = parseFloat(sFrame.value);
  document.getElementById('vFrame').textContent =
    frameOffsetY === 0 ? '0' : (frameOffsetY > 0 ? '+' : '') + frameOffsetY.toFixed(2);
});

// play/pause
let playing = true;
const bPlay = document.getElementById('bPlay');
bPlay.addEventListener('click', () => {
  playing = !playing;
  document.getElementById('iPause').style.display = playing ? '' : 'none';
  document.getElementById('iPlay').style.display  = playing ? 'none' : '';
});

// snapshot
document.getElementById('bShot').addEventListener('click', () => {
  renderer.render(scene, camera);
  const url = renderer.domElement.toDataURL('image/png');
  const a = document.createElement('a');
  a.href = url;
  a.download = `anima-${String(flagSerial).padStart(3,'0')}.png`;
  a.click();
});

// reveal controls slightly delayed (so default flag also gets controls)
setTimeout(() => {
  document.getElementById('controls').classList.add('show');
  document.getElementById('footstrip').classList.add('show');
  document.getElementById('credit').classList.add('show');
}, 1400);

/* ──────── animation loop ──────── */
const clock = new THREE.Clock();
let acc = 0;
function tick() {
  const dt = clock.getDelta();
  if (playing) acc += dt;
  flagUniforms.uTime.value = acc;
  skyMat.uniforms.uTime.value = acc;
  dustMat.uniforms.uTime.value = acc;

  // gentle camera breathing — recomputed each frame so it adapts to viewport
  updateCameraFraming(acc);

  renderer.render(scene, camera);
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);

// initial language
applyLang('ja');
