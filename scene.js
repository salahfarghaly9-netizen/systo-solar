/* ── SYSTO 3D Solar System — Cinema Fly-Through Engine ─────────────────────
   Lazily imported Three.js WebGL scene:
   - CatmullRomCurve3 3D spline fly-through weaving close past 11 procedural planets
   - Skims through Saturn-style ring planes & glowing volumetric nebula/dust clouds
   - Banking into turns, radial warp streaks, FOV kick (50 -> 66 -> 50)
   - Orbiting mini-moons, outer Fresnel atmosphere shells, foreground 3D dust parallax
   - Living idle camera sway + drag-to-look, DPR capped at 2, crisp Stop-the-motion freeze */

import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js';

const TWO_PI = Math.PI * 2;

/* 11 distinct procedural planets positioned in rich 3D space around the central Sun */
const PLANET_SPECS = [
  { name: 'Hero',         angle: 0.00, r: 3.1, orbitR: 25.0, y:  0.6, cA: 0x053d2e, cB: 0x34d399, rim: 0x6ee7b7, ring: true,  ringTilt: [1.18, 0.25], moon: true,  seed: 1.1 },
  { name: 'Hook',         angle: 0.58, r: 2.5, orbitR: 31.0, y:  4.2, cA: 0x5c2409, cB: 0xf59e0b, rim: 0xfde68a, ring: false, ringTilt: [1.0, 0.0],   moon: false, seed: 2.3 },
  { name: 'WhatItIs',     angle: 1.16, r: 2.9, orbitR: 22.0, y: -2.8, cA: 0x0c4a6e, cB: 0x2dd4bf, rim: 0x99f6e4, ring: true,  ringTilt: [1.28, -0.32], moon: true,  seed: 3.7 },
  { name: 'Schedule',     angle: 1.74, r: 3.0, orbitR: 34.0, y:  3.0, cA: 0x065f46, cB: 0x6ee7b7, rim: 0xa7f3d0, ring: true,  ringTilt: [1.12, 0.20], moon: false, seed: 4.9 },
  { name: 'SwapMarket',   angle: 2.32, r: 2.7, orbitR: 23.5, y: -3.6, cA: 0x1e3a8a, cB: 0x38bdf8, rim: 0xbae6fd, ring: false, ringTilt: [1.0, 0.0],   moon: true,  seed: 6.1 },
  { name: 'LiveBoard',    angle: 2.90, r: 3.4, orbitR: 32.5, y:  2.2, cA: 0x064e3b, cB: 0x10b981, rim: 0x6ee7b7, ring: true,  ringTilt: [1.22, -0.22], moon: true,  seed: 7.4 },
  { name: 'Incidents',    angle: 3.48, r: 2.6, orbitR: 21.5, y: -2.4, cA: 0x78350f, cB: 0xfbbf24, rim: 0xfef3c7, ring: false, ringTilt: [1.0, 0.0],   moon: false, seed: 8.8 },
  { name: 'Handover',     angle: 4.06, r: 3.1, orbitR: 35.0, y:  4.6, cA: 0x4c1d95, cB: 0xa855f7, rim: 0xe9d5ff, ring: true,  ringTilt: [1.16, 0.34], moon: true,  seed: 10.2 },
  { name: 'Wellness',     angle: 4.64, r: 2.7, orbitR: 24.5, y: -3.2, cA: 0x115e59, cB: 0x5eead4, rim: 0xccfbf1, ring: false, ringTilt: [1.0, 0.0],   moon: false, seed: 11.5 },
  { name: 'Comparison',   angle: 5.22, r: 3.3, orbitR: 33.0, y:  1.8, cA: 0x1e293b, cB: 0x94a3b8, rim: 0xe2e8f0, ring: true,  ringTilt: [1.26, -0.28], moon: true,  seed: 12.9 },
  { name: 'Close',        angle: 5.84, r: 2.9, orbitR: 19.5, y: -1.2, cA: 0x713f12, cB: 0x34d399, rim: 0xfef08a, ring: true,  ringTilt: [1.18, 0.16], moon: false, seed: 14.3 }
];

/* Shared simplex-like 3D value noise for procedural GLSL shaders */
const NOISE_GLSL = `
  float hash(vec3 p) {
    p = fract(p * 0.3183099 + 0.1);
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }
  float noise(vec3 x) {
    vec3 i = floor(x);
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(hash(i + vec3(0,0,0)), hash(i + vec3(1,0,0)), f.x),
          mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
      mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
          mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y),
      f.z
    );
  }
  float fbm(vec3 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p = p * 2.04 + vec3(13.7, 7.1, 19.3);
      a *= 0.5;
    }
    return v;
  }
`;

/* Central SYSTO Emerald-Gold Sun Shader */
const SUN_VERT = `
  varying vec3 vNormal;
  varying vec3 vPos;
  varying vec3 vViewDir;
  void main() {
    vPos = position;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vNormal = normalize(mat3(modelMatrix) * normal);
    vViewDir = normalize(cameraPosition - wp.xyz);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const SUN_FRAG = `
  uniform float uTime;
  varying vec3 vNormal;
  varying vec3 vPos;
  varying vec3 vViewDir;
  ${NOISE_GLSL}
  void main() {
    vec3 p = normalize(vPos) * 3.4;
    float n1 = fbm(p + vec3(uTime * 0.22, -uTime * 0.14, uTime * 0.16));
    float n2 = fbm(p * 2.2 - vec3(uTime * 0.18, uTime * 0.24, -uTime * 0.12));
    float plasma = clamp(n1 * 0.58 + n2 * 0.42, 0.0, 1.0);

    vec3 deepEm = vec3(0.05, 0.58, 0.44);
    vec3 brightEm = vec3(0.24, 0.92, 0.68);
    vec3 solarGold = vec3(1.00, 0.93, 0.64);

    vec3 col = mix(deepEm, brightEm, smoothstep(0.18, 0.64, plasma));
    col = mix(col, solarGold, smoothstep(0.56, 0.94, plasma));

    float fresnel = pow(1.0 - max(dot(vNormal, vViewDir), 0.0), 2.1);
    col += vec3(0.45, 1.0, 0.78) * fresnel * 0.95;

    gl_FragColor = vec4(col, 1.0);
  }
`;

/* Procedural Planet Shader with swirling atmospheric bands, real sun terminator & bright rim */
const PLANET_VERT = `
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec3 vLocalPos;
  void main() {
    vLocalPos = position;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const PLANET_FRAG = `
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  uniform vec3 uRimColor;
  uniform float uSeed;
  uniform float uTime;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec3 vLocalPos;
  ${NOISE_GLSL}
  void main() {
    vec3 dir = normalize(vLocalPos);
    float lat = dir.y * 5.2;
    /* Domain-warped swirling atmospheric currents */
    float warp = fbm(dir * 2.2 + vec3(uSeed, uTime * 0.08, -uTime * 0.06));
    float swirl = fbm(dir * 3.1 + vec3(warp * 1.4, -uTime * 0.07, uSeed * 0.7));
    float bands = 0.5 + 0.5 * sin(lat + swirl * 5.0);
    float clouds = smoothstep(0.42, 0.84, fbm(dir * 4.8 + vec3(uTime * 0.09, uSeed * 1.9, -uTime * 0.05)));
    float pattern = clamp(bands * 0.62 + clouds * 0.38, 0.0, 1.0);

    vec3 albedo = mix(uColorA, uColorB, smoothstep(0.14, 0.86, pattern));
    albedo = mix(albedo, uRimColor, clouds * 0.22);

    /* Real shader-based lighting from the central SYSTO Sun at (0, 0, 0) */
    vec3 sunDir = normalize(-vWorldPos);
    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);

    float ndl = dot(N, sunDir);
    float dayMask = smoothstep(-0.18, 0.28, ndl);
    float diffuse = max(ndl, 0.0);

    /* Subtle specular glint on sun-lit hemisphere */
    vec3 H = normalize(sunDir + V);
    float spec = pow(max(dot(N, H), 0.0), 24.0) * 0.28 * dayMask;

    /* Rich emerald-teal night bounce so bands stay legible even on terminator side */
    vec3 nightFill = albedo * vec3(0.28, 0.38, 0.36);
    vec3 lit = mix(nightFill, albedo * (0.40 + 1.05 * diffuse), dayMask) + vec3(spec);

    /* Bright sun-facing atmospheric Fresnel rim glow */
    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.4);
    float sunFacingRim = smoothstep(-0.35, 0.55, ndl);
    lit += uRimColor * fresnel * (0.34 + 1.05 * sunFacingRim);

    gl_FragColor = vec4(lit, 1.0);
  }
`;

/* Outer Additive Atmospheric Halo Shell Shader */
const ATMO_VERT = `
  varying vec3 vNormal;
  varying vec3 vViewDir;
  varying vec3 vWorldPos;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vNormal = normalize(mat3(modelMatrix) * normal);
    vViewDir = normalize(cameraPosition - wp.xyz);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const ATMO_FRAG = `
  uniform vec3 uColor;
  varying vec3 vNormal;
  varying vec3 vViewDir;
  varying vec3 vWorldPos;
  void main() {
    float rim = pow(clamp(1.0 - abs(dot(vNormal, vViewDir)), 0.0, 1.0), 3.2);
    vec3 sunDir = normalize(-vWorldPos);
    float sunBias = 0.45 + 0.55 * smoothstep(-0.4, 0.6, dot(vNormal, sunDir));
    gl_FragColor = vec4(uColor, rim * sunBias * 0.36);
  }
`;

/* Saturn-style Procedural Ring Shader with Cassini Gap */
const RING_VERT = `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const RING_FRAG = `
  uniform vec3 uColor;
  varying vec2 vUv;
  varying vec3 vWorldPos;
  void main() {
    float r = length(vUv - 0.5) * 2.0;
    float edgeFade = smoothstep(0.54, 0.61, r) * (1.0 - smoothstep(0.94, 1.0, r));
    /* Crisp Cassini gap */
    float gap = 1.0 - (smoothstep(0.74, 0.76, r) * (1.0 - smoothstep(0.81, 0.83, r)));
    float striations = 0.68 + 0.32 * sin(r * 120.0);
    float alpha = edgeFade * gap * striations * 0.68;
    if (alpha < 0.01) discard;

    float sunBias = 0.72 + 0.28 * clamp(dot(normalize(-vWorldPos), vec3(0.0, 0.2, 1.0)), -1.0, 1.0);
    gl_FragColor = vec4(uColor * sunBias, alpha);
  }
`;

/* Twinkling Starfield Shader */
const STAR_VERT = `
  attribute float aScale;
  attribute float aPhase;
  uniform float uTime;
  uniform float uPixelRatio;
  varying float vAlpha;
  void main() {
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    float twinkle = 0.52 + 0.48 * sin(uTime * 1.8 + aPhase);
    vAlpha = twinkle;
    gl_PointSize = aScale * uPixelRatio * (210.0 / max(-mvPos.z, 8.0));
    gl_Position = projectionMatrix * mvPos;
  }
`;

const STAR_FRAG = `
  uniform vec3 uColor;
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    if (d > 0.5) discard;
    float soft = smoothstep(0.5, 0.04, d);
    gl_FragColor = vec4(uColor, soft * vAlpha);
  }
`;

function createSoftGlowTexture(stops) {
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 256;
  const ctx = cv.getContext('2d');
  const g = ctx.createRadialGradient(128, 128, 4, 128, 128, 128);
  stops.forEach(([pos, col]) => g.addColorStop(pos, col));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(cv);
  tex.needsUpdate = true;
  return tex;
}

export async function initSolarScene(canvas, opts = {}) {
  if (!canvas) return null;

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance'
    });
  } catch (e) {
    return null;
  }

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(dpr);
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.setClearColor(0x041A14, 1);

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x041A14, 0.0044);

  const baseFov = 50;
  const camera = new THREE.PerspectiveCamera(baseFov, window.innerWidth / window.innerHeight, 0.1, 480);

  /* ── 1. Central Glowing SYSTO Emerald-Gold Sun ──────────────────────── */
  const sunUniforms = { uTime: { value: 0 } };
  const sunMat = new THREE.ShaderMaterial({
    uniforms: sunUniforms,
    vertexShader: SUN_VERT,
    fragmentShader: SUN_FRAG
  });
  const sunMesh = new THREE.Mesh(new THREE.SphereGeometry(5.8, 48, 48), sunMat);
  scene.add(sunMesh);

  const coronaTex = createSoftGlowTexture([
    [0.0, 'rgba(254, 243, 199, 0.96)'],
    [0.26, 'rgba(52, 211, 153, 0.58)'],
    [0.60, 'rgba(16, 185, 129, 0.18)'],
    [1.0, 'rgba(4, 26, 20, 0.0)']
  ]);
  const corona = new THREE.Sprite(new THREE.SpriteMaterial({
    map: coronaTex,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  }));
  corona.scale.set(29, 29, 1);
  scene.add(corona);

  /* ── 2. 11 Distinct Procedural Planets + Atmo Halo + Rings + Mini-Moons */
  const planetNodes = [];
  const sphereGeo = new THREE.SphereGeometry(1, 44, 44);
  const atmoGeo = new THREE.SphereGeometry(1.13, 32, 32);
  const moonGeo = new THREE.SphereGeometry(1, 20, 20);
  const ringGeo = new THREE.RingGeometry(1.38, 2.38, 84);

  PLANET_SPECS.forEach((spec, idx) => {
    const group = new THREE.Group();
    const px = Math.cos(spec.angle) * spec.orbitR;
    const pz = Math.sin(spec.angle) * spec.orbitR;
    group.position.set(px, spec.y, pz);

    const uniforms = {
      uColorA: { value: new THREE.Color(spec.cA) },
      uColorB: { value: new THREE.Color(spec.cB) },
      uRimColor: { value: new THREE.Color(spec.rim) },
      uSeed: { value: spec.seed },
      uTime: { value: 0 }
    };

    const planetMat = new THREE.ShaderMaterial({
      uniforms,
      vertexShader: PLANET_VERT,
      fragmentShader: PLANET_FRAG
    });
    const sphere = new THREE.Mesh(sphereGeo, planetMat);
    sphere.scale.setScalar(spec.r);
    group.add(sphere);

    /* Outer Fresnel atmospheric glow shell */
    const atmoMat = new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color(spec.rim) } },
      vertexShader: ATMO_VERT,
      fragmentShader: ATMO_FRAG,
      transparent: true,
      blending: THREE.AdditiveBlending,
      side: THREE.BackSide,
      depthWrite: false
    });
    const atmo = new THREE.Mesh(atmoGeo, atmoMat);
    atmo.scale.setScalar(spec.r);
    group.add(atmo);

    /* Saturn-style ring with Cassini gap */
    if (spec.ring) {
      const ringMat = new THREE.ShaderMaterial({
        uniforms: { uColor: { value: new THREE.Color(spec.rim) } },
        vertexShader: RING_VERT,
        fragmentShader: RING_FRAG,
        transparent: true,
        side: THREE.DoubleSide,
        depthWrite: false
      });
      const ringMesh = new THREE.Mesh(ringGeo, ringMat);
      ringMesh.scale.setScalar(spec.r);
      ringMesh.rotation.x = spec.ringTilt[0];
      ringMesh.rotation.y = spec.ringTilt[1];
      group.add(ringMesh);
    }

    /* Orbiting mini-moon around key planets */
    let moonPivot = null;
    if (spec.moon) {
      moonPivot = new THREE.Group();
      moonPivot.rotation.z = 0.25 + (idx % 3) * 0.14;
      const moonMat = new THREE.MeshBasicMaterial({ color: spec.rim });
      const moon = new THREE.Mesh(moonGeo, moonMat);
      moon.scale.setScalar(spec.r * 0.14);
      moon.position.set(spec.r * 2.15, 0, 0);
      moonPivot.add(moon);
      group.add(moonPivot);
    }

    /* Faint hairline orbital track around the sun */
    const trackPts = [];
    const segs = 96;
    for (let s = 0; s <= segs; s++) {
      const a = (s / segs) * TWO_PI;
      trackPts.push(new THREE.Vector3(Math.cos(a) * spec.orbitR, spec.y * 0.35, Math.sin(a) * spec.orbitR));
    }
    const trackLine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(trackPts),
      new THREE.LineBasicMaterial({ color: spec.rim, transparent: true, opacity: 0.08 })
    );
    scene.add(trackLine);

    scene.add(group);
    planetNodes.push({ group, sphere, moonPivot, uniforms, spec, pos: new THREE.Vector3(px, spec.y, pz) });
  });

  /* ── 3. Dynamic 3D Spline Flight Path (CatmullRomCurve3) ────────────── */
  /* Camera weaves close past each planet, banks through ring planes, and returns cleanly on Ch 11 */
  const camControlPts = [];
  const lookControlPts = [];

  PLANET_SPECS.forEach((spec, idx) => {
    const p = planetNodes[idx].pos;
    /* Alternate diving closer & sweeping wider, climbing & dipping for genuine 3D fly-through */
    const closeBias = idx % 2 === 0 ? 10.2 : 12.6;
    const camR = spec.orbitR + closeBias;
    const tangentOffset = idx % 2 === 0 ? 0.24 : -0.18;
    const ca = spec.angle + tangentOffset;
    const cy = spec.y + (idx % 3 === 0 ? 2.4 : idx % 3 === 1 ? -1.4 : 3.2);

    camControlPts.push(new THREE.Vector3(Math.cos(ca) * camR, cy, Math.sin(ca) * camR));

    /* Look point frames both the active planet AND the central Sun/corridor ahead */
    const nextSpec = PLANET_SPECS[(idx + 1) % PLANET_SPECS.length];
    const blendTarget = new THREE.Vector3(
      p.x * 0.56 + Math.cos(nextSpec.angle) * nextSpec.orbitR * 0.14,
      p.y * 0.65,
      p.z * 0.56 + Math.sin(nextSpec.angle) * nextSpec.orbitR * 0.14
    );
    lookControlPts.push(blendTarget);
  });

  const camSpline = new THREE.CatmullRomCurve3(camControlPts, false, 'catmullrom', 0.45);
  const lookSpline = new THREE.CatmullRomCurve3(lookControlPts, false, 'catmullrom', 0.45);

  /* Glowing orbital arc ribbon connecting all 11 chapters along the flight corridor */
  const corridorPts = camSpline.getPoints(160).map(v => v.clone().multiplyScalar(0.84).add(new THREE.Vector3(0, -1.6, 0)));
  const arcLine = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(corridorPts),
    new THREE.LineBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.24 })
  );
  scene.add(arcLine);

  /* ── 4. Drifting Glowing Nebula / Volumetric Dust Clouds ────────────── */
  const nebulaPalettes = [
    [[0.0, 'rgba(16, 185, 129, 0.26)'], [0.45, 'rgba(6, 95, 70, 0.12)'], [1.0, 'rgba(4, 26, 20, 0)']],
    [[0.0, 'rgba(45, 212, 191, 0.22)'], [0.5, 'rgba(14, 116, 144, 0.10)'], [1.0, 'rgba(4, 26, 20, 0)']],
    [[0.0, 'rgba(245, 158, 11, 0.18)'], [0.5, 'rgba(120, 53, 15, 0.08)'], [1.0, 'rgba(4, 26, 20, 0)']],
    [[0.0, 'rgba(168, 85, 247, 0.20)'], [0.5, 'rgba(76, 29, 149, 0.09)'], [1.0, 'rgba(4, 26, 20, 0)']]
  ];
  const nebulaTextures = nebulaPalettes.map(createSoftGlowTexture);
  const nebulaSprites = [];

  for (let i = 0; i < 12; i++) {
    const t = i / 12;
    const pt = camSpline.getPoint(t);
    const mat = new THREE.SpriteMaterial({
      map: nebulaTextures[i % nebulaTextures.length],
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      opacity: 0.65
    });
    const sp = new THREE.Sprite(mat);
    const jitterAngle = i * 2.17;
    sp.position.set(
      pt.x * (0.72 + (i % 3) * 0.16) + Math.cos(jitterAngle) * 7,
      pt.y + Math.sin(jitterAngle) * 6,
      pt.z * (0.72 + (i % 3) * 0.16) + Math.sin(jitterAngle) * 7
    );
    const sc = 22 + (i % 4) * 9;
    sp.scale.set(sc, sc * 0.72, 1);
    scene.add(sp);
    nebulaSprites.push({ sp, baseY: sp.position.y, phase: i * 0.7 });
  }

  /* ── 5. 3-Layer Twinkling Starfield + Foreground 3D Dust Parallax ───── */
  const starLayers = [];
  const layerConfigs = [
    { count: 1000, rMin: 95,  rMax: 220, size: 1.5, color: 0xe2fdf2, drift: 0.005 },
    { count: 650,  rMin: 55,  rMax: 130, size: 2.2, color: 0xa7f3d0, drift: 0.009 },
    { count: 380,  rMin: 30,  rMax: 85,  size: 2.8, color: 0xfef3c7, drift: 0.015 },
    /* Foreground 3D parallax dust right along the camera corridor */
    { count: 320,  rMin: 16,  rMax: 52,  size: 2.1, color: 0x6ee7b7, drift: 0.022 }
  ];

  layerConfigs.forEach((cfg) => {
    const positions = new Float32Array(cfg.count * 3);
    const scales = new Float32Array(cfg.count);
    const phases = new Float32Array(cfg.count);
    for (let i = 0; i < cfg.count; i++) {
      const u = Math.random();
      const v = Math.random();
      const theta = u * TWO_PI;
      const phi = Math.acos(2 * v - 1);
      const rad = cfg.rMin + Math.random() * (cfg.rMax - cfg.rMin);
      positions[i * 3]     = rad * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = rad * Math.cos(phi) * (cfg.rMax < 60 ? 0.34 : 0.62);
      positions[i * 3 + 2] = rad * Math.sin(phi) * Math.sin(theta);
      scales[i] = cfg.size * (0.65 + Math.random() * 0.9);
      phases[i] = Math.random() * TWO_PI;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aScale', new THREE.BufferAttribute(scales, 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: dpr },
        uColor: { value: new THREE.Color(cfg.color) }
      },
      vertexShader: STAR_VERT,
      fragmentShader: STAR_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    const pts = new THREE.Points(geo, mat);
    scene.add(pts);
    starLayers.push({ pts, mat, driftSpeed: cfg.drift });
  });

  /* ── 6. Crisp Radial Warp Streak Lines Around Camera Flight Vector ──── */
  const streakCount = 120;
  const streakPositions = new Float32Array(streakCount * 6);
  const streakOffsets = [];
  for (let i = 0; i < streakCount; i++) {
    const a = Math.random() * TWO_PI;
    const rad = 2.6 + Math.random() * 14.0;
    const zOff = (Math.random() - 0.5) * 34;
    streakOffsets.push({ a, rad, zOff, len: 1.8 + Math.random() * 4.5 });
  }
  const streakGeo = new THREE.BufferGeometry();
  streakGeo.setAttribute('position', new THREE.BufferAttribute(streakPositions, 3));
  const streakMat = new THREE.LineBasicMaterial({
    color: 0xa7f3d0,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const streakLines = new THREE.LineSegments(streakGeo, streakMat);
  scene.add(streakLines);

  /* ── State, Living Idle Sway, Drag-to-Look & Motion Freeze ──────────── */
  let targetProgress = opts.initialProgress || 0;
  let currentProgress = targetProgress;
  let frozen = false;
  let elapsed = 0;
  let smoothedVel = 0;

  let isDragging = false;
  let dragStartX = 0;
  let dragStartY = 0;
  let baseYaw = 0;
  let basePitch = 0;
  let targetYaw = 0;
  let targetPitch = 0;
  let currentYaw = 0;
  let currentPitch = 0;

  /* Subtle pointer parallax on desktop even without dragging */
  let hoverX = 0;
  let hoverY = 0;

  canvas.addEventListener('pointerdown', (e) => {
    if (frozen) return;
    isDragging = true;
    dragStartX = e.clientX;
    dragStartY = e.clientY;
    baseYaw = targetYaw;
    basePitch = targetPitch;
    canvas.classList.add('is-dragging');
  });
  window.addEventListener('pointermove', (e) => {
    if (frozen) return;
    hoverX = (e.clientX / window.innerWidth - 0.5) * 0.06;
    hoverY = (e.clientY / window.innerHeight - 0.5) * 0.04;
    if (!isDragging) return;
    const dx = (e.clientX - dragStartX) / window.innerWidth;
    const dy = (e.clientY - dragStartY) / window.innerHeight;
    targetYaw = Math.max(-1.25, Math.min(1.25, baseYaw + dx * 2.1));
    targetPitch = Math.max(-0.48, Math.min(0.48, basePitch + dy * 1.1));
  });
  window.addEventListener('pointerup', () => {
    if (!isDragging) return;
    isDragging = false;
    canvas.classList.remove('is-dragging');
  });
  canvas.addEventListener('dblclick', () => {
    targetYaw = 0;
    targetPitch = 0;
  });

  const tmpPos = new THREE.Vector3();
  const tmpLook = new THREE.Vector3();
  const tmpTan = new THREE.Vector3();
  const tmpRight = new THREE.Vector3();
  const tmpUp = new THREE.Vector3();
  const worldUp = new THREE.Vector3(0, 1, 0);

  function updateCameraAndWarp(progress, velocity, time) {
    const isMobile = window.innerWidth <= 760;
    const t = Math.max(0, Math.min(1, progress));

    camSpline.getPoint(t, tmpPos);
    lookSpline.getPoint(t, tmpLook);
    camSpline.getTangent(t, tmpTan).normalize();

    /* On mobile, pull camera back slightly and aim lower so planets frame cleanly in upper viewport */
    if (isMobile) {
      tmpPos.multiplyScalar(1.14);
      tmpPos.y += 1.2;
      tmpLook.y -= 2.4;
    }

    /* Calm idle breathing sway (gentle so it never distracts while reading) */
    const swayX = frozen ? 0 : Math.sin(time * 0.36) * 0.38;
    const swayY = frozen ? 0 : Math.cos(time * 0.28) * 0.26;

    /* Free-look spherical orbit around tmpLook so dragging genuinely orbits the planet */
    const offset = tmpPos.clone().sub(tmpLook);
    const orbitYaw = currentYaw + hoverX;
    const orbitPitch = currentPitch + hoverY;
    if (Math.abs(orbitYaw) > 0.0001) {
      offset.applyAxisAngle(worldUp, -orbitYaw);
    }
    tmpRight.crossVectors(tmpTan, worldUp).normalize();
    if (Math.abs(orbitPitch) > 0.0001) {
      offset.applyAxisAngle(tmpRight, orbitPitch);
    }

    camera.position.copy(tmpLook).add(offset)
      .addScaledVector(tmpRight, swayX)
      .addScaledVector(worldUp, swayY);

    camera.lookAt(tmpLook);

    /* Subtle banking into turns only while actively flying between planets */
    const speedFactor = frozen ? 0 : Math.min(1, Math.abs(velocity) * 36);
    const bankTarget = frozen ? 0 : Math.max(-0.09, Math.min(0.09, -velocity * 16.0));
    camera.rotateZ(bankTarget);

    /* Dramatic FOV kick (50 -> 64 -> 50) only during flight, calm 50° while reading */
    const desiredFov = baseFov + speedFactor * 14.0;
    if (Math.abs(camera.fov - desiredFov) > 0.02) {
      camera.fov += (desiredFov - camera.fov) * 0.12;
      camera.updateProjectionMatrix();
    }

    /* Crisp radial warp star streaks during flight, completely calm (0) while reading */
    streakMat.opacity = frozen || speedFactor < 0.06 ? 0 : Math.min(0.72, (speedFactor - 0.06) * 0.85);
    if (streakMat.opacity > 0.015) {
      const arr = streakGeo.attributes.position.array;
      const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion).normalize();
      const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion).normalize();
      const up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion).normalize();
      const sign = velocity >= 0 ? 1 : -1;

      for (let i = 0; i < streakCount; i++) {
        const st = streakOffsets[i];
        const zWrap = ((st.zOff + time * 14 * sign + progress * 240 * sign) % 34 + 34) % 34 - 8;
        const rx = Math.cos(st.a) * st.rad;
        const ry = Math.sin(st.a) * st.rad;
        const len = st.len * (0.6 + speedFactor * 2.6) * sign;

        const bx = camera.position.x + forward.x * zWrap + right.x * rx + up.x * ry;
        const by = camera.position.y + forward.y * zWrap + right.y * rx + up.y * ry;
        const bz = camera.position.z + forward.z * zWrap + right.z * rx + up.z * ry;

        arr[i * 6]     = bx;
        arr[i * 6 + 1] = by;
        arr[i * 6 + 2] = bz;
        arr[i * 6 + 3] = bx - forward.x * len;
        arr[i * 6 + 4] = by - forward.y * len;
        arr[i * 6 + 5] = bz - forward.z * len;
      }
      streakGeo.attributes.position.needsUpdate = true;
    }
  }

  function renderOnce() {
    updateCameraAndWarp(currentProgress, 0, elapsed);
    renderer.render(scene, camera);
  }

  let rafId = 0;
  let lastTs = performance.now();
  function animate(ts) {
    rafId = requestAnimationFrame(animate);
    const dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;

    if (frozen) return;

    elapsed += dt;
    const prevProgress = currentProgress;
    currentProgress += (targetProgress - currentProgress) * Math.min(1, dt * 6.2);
    const rawVel = currentProgress - prevProgress;
    smoothedVel += (rawVel - smoothedVel) * Math.min(1, dt * 10.0);

    currentYaw += (targetYaw - currentYaw) * Math.min(1, dt * 6.5);
    currentPitch += (targetPitch - currentPitch) * Math.min(1, dt * 6.5);

    sunUniforms.uTime.value = elapsed;
    sunMesh.rotation.y = elapsed * 0.10;
    const pulse = 29 + Math.sin(elapsed * 1.4) * 1.4;
    corona.scale.set(pulse, pulse, 1);

    for (let i = 0; i < planetNodes.length; i++) {
      const pn = planetNodes[i];
      pn.sphere.rotation.y = elapsed * (0.18 + (i % 3) * 0.06);
      pn.uniforms.uTime.value = elapsed;
      if (pn.moonPivot) {
        pn.moonPivot.rotation.y = elapsed * (0.55 + (i % 2) * 0.25);
      }
    }

    for (let i = 0; i < nebulaSprites.length; i++) {
      const nb = nebulaSprites[i];
      nb.sp.position.y = nb.baseY + Math.sin(elapsed * 0.35 + nb.phase) * 0.85;
    }

    for (let i = 0; i < starLayers.length; i++) {
      const sl = starLayers[i];
      sl.mat.uniforms.uTime.value = elapsed;
      sl.pts.rotation.y = elapsed * sl.driftSpeed;
    }

    updateCameraAndWarp(currentProgress, smoothedVel, elapsed);
    renderer.render(scene, camera);
  }

  window.addEventListener('resize', () => {
    const nextDpr = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(nextDpr);
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    starLayers.forEach(sl => { sl.mat.uniforms.uPixelRatio.value = nextDpr; });
    if (frozen) renderOnce();
  });

  renderOnce();
  rafId = requestAnimationFrame(animate);

  return {
    setScroll(progress, nearestIndex) {
      const nextP = Math.max(0, Math.min(1, progress));
      if (Math.abs(nextP - targetProgress) > 0.002 && !isDragging) {
        targetYaw *= 0.82;
        targetPitch *= 0.82;
      }
      targetProgress = nextP;
      if (frozen) {
        currentProgress = typeof nearestIndex === 'number'
          ? nearestIndex / (PLANET_SPECS.length - 1)
          : targetProgress;
        renderOnce();
      }
    },
    setFrozen(nextFrozen, nearestIndex) {
      frozen = !!nextFrozen;
      if (frozen) {
        if (typeof nearestIndex === 'number') {
          currentProgress = nearestIndex / (PLANET_SPECS.length - 1);
          targetProgress = currentProgress;
        }
        currentYaw = 0;
        currentPitch = 0;
        hoverX = 0;
        hoverY = 0;
        smoothedVel = 0;
        camera.fov = baseFov;
        camera.updateProjectionMatrix();
        renderOnce();
      }
    },
    destroy() {
      cancelAnimationFrame(rafId);
      renderer.dispose();
    }
  };
}
