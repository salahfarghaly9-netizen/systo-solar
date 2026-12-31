/* ── SYSTO 3D Solar System Engine · scene.js ──────────────────────────────
   Lazily imported Three.js solar system:
   - Horizontal 360° camera orbit driven smoothly by native body scroll
   - Central glowing SYSTO Emerald-Gold Sun casting real shader-based lighting
   - 11 distinct procedural shader planets (terminator + fill + rim glow + rings with gap)
   - 3-layer instanced twinkling starfield + velocity-driven warp streaks & subtle FOV kick
   - Subtle drag-to-look when idle + "Stop the motion" crisp composed-frame freeze
   - DPR capped at 2 for 60fps on laptops and iPhones */

import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js';

const TWO_PI = Math.PI * 2;

/* 11 Distinct Procedural Planets (colors, radii, ring config, axial tilt) */
const PLANET_SPECS = [
  { name: 'Hero',       orbitR: 28.0, size: 2.35, cA: '#044E3B', cB: '#10B981', rim: '#6EE7B7', ring: true,  tilt: 0.24 }, // 1. Deep Emerald
  { name: 'Hook',       orbitR: 30.5, size: 2.05, cA: '#78350F', cB: '#F59E0B', rim: '#FDE68A', ring: false, tilt: 0.16 }, // 2. Amber
  { name: 'Platform',   orbitR: 27.0, size: 2.20, cA: '#115E59', cB: '#2DD4BF', rim: '#99F6E4', ring: true,  tilt: 0.30 }, // 3. Teal
  { name: 'Schedule',   orbitR: 31.5, size: 2.15, cA: '#065F46', cB: '#6EE7B7', rim: '#A7F3D0', ring: false, tilt: 0.12 }, // 4. Mint
  { name: 'Swaps',      orbitR: 28.5, size: 2.25, cA: '#1E3A8A', cB: '#3B82F6', rim: '#93C5FD', ring: true,  tilt: 0.22 }, // 5. Cobalt
  { name: 'LiveBoard',  orbitR: 30.0, size: 2.40, cA: '#064E3B', cB: '#34D399', rim: '#A7F3D0', ring: true,  tilt: 0.18 }, // 6. Emerald-Teal
  { name: 'Incidents',  orbitR: 27.5, size: 2.00, cA: '#92400E', cB: '#FBBF24', rim: '#FEF08A', ring: false, tilt: 0.28 }, // 7. Amber-Gold
  { name: 'Handover',   orbitR: 31.0, size: 2.30, cA: '#4C1D95', cB: '#A855F7', rim: '#E9D5FF', ring: true,  tilt: 0.25 }, // 8. Violet/Purple
  { name: 'Wellness',   orbitR: 28.0, size: 2.10, cA: '#0F766E', cB: '#5EEAD4', rim: '#CCFBF1', ring: false, tilt: 0.14 }, // 9. Mint-Cyan
  { name: 'Comparison', orbitR: 30.5, size: 2.25, cA: '#1E293B', cB: '#94A3B8', rim: '#E2E8F0', ring: true,  tilt: 0.20 }, // 10. Silver-Obsidian
  { name: 'Close',      orbitR: 22.0, size: 2.15, cA: '#854D0E', cB: '#EAB308', rim: '#6EE7B7', ring: true,  tilt: 0.20 }  // 11. Gold-Emerald (inner orbit at opening angle)
];

/* ── Procedural GLSL Shaders ───────────────────────────────────────────── */
const NOISE_GLSL = `
  float hash(vec3 p) {
    p = fract(p * 0.3183099 + 0.1);
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }
  float noise3(vec3 x) {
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
      v += a * noise3(p);
      p = p * 2.04 + vec3(13.1, 7.7, 5.3);
      a *= 0.5;
    }
    return v;
  }
`;

const SUN_VERT = `
  varying vec3 vNormal;
  varying vec3 vPos;
  varying vec3 vViewDir;
  void main() {
    vPos = position;
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vNormal = normalize(mat3(modelMatrix) * normal);
    vViewDir = normalize(cameraPosition - worldPos.xyz);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const SUN_FRAG = `
  uniform float uTime;
  varying vec3 vNormal;
  varying vec3 vPos;
  varying vec3 vViewDir;
  ${NOISE_GLSL}
  void main() {
    vec3 p = normalize(vPos) * 2.8;
    float n1 = fbm(p + vec3(uTime * 0.12, -uTime * 0.08, uTime * 0.05));
    float n2 = fbm(p * 1.9 - vec3(uTime * 0.09, uTime * 0.11, 0.0));
    float plasma = clamp(n1 * 0.65 + n2 * 0.55, 0.0, 1.0);

    vec3 deepEm = vec3(0.03, 0.42, 0.30);
    vec3 brightEm = vec3(0.16, 0.85, 0.58);
    vec3 goldCore = vec3(1.0, 0.86, 0.46);

    vec3 col = mix(deepEm, brightEm, smoothstep(0.22, 0.68, plasma));
    col = mix(col, goldCore, smoothstep(0.58, 0.92, plasma));

    float fres = pow(1.0 - max(dot(vNormal, vViewDir), 0.0), 2.4);
    col += vec3(0.45, 1.0, 0.78) * fres * 0.85;
    gl_FragColor = vec4(col, 1.0);
  }
`;

const PLANET_VERT = `
  varying vec3 vLocalPos;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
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
  varying vec3 vLocalPos;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  ${NOISE_GLSL}
  void main() {
    vec3 dir = normalize(vLocalPos);
    float lat = dir.y * 4.5;
    float swirl = fbm(dir * 2.4 + vec3(uSeed, uTime * 0.02, -uSeed * 0.5));
    float bands = 0.5 + 0.5 * sin(lat + swirl * 4.2);
    float detail = fbm(dir * 5.2 + vec3(uSeed * 2.1));
    float pattern = clamp(bands * 0.62 + detail * 0.38, 0.0, 1.0);

    vec3 albedo = mix(uColorA, uColorB, smoothstep(0.18, 0.86, pattern));

    /* Real shader-based lighting from the central SYSTO Sun at (0, 0, 0) */
    vec3 sunDir = normalize(-vWorldPos);
    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);

    float ndl = dot(N, sunDir);
    float dayMask = smoothstep(-0.14, 0.24, ndl);
    float diffuse = max(ndl, 0.0);

    /* Subtle specular glint on sun-lit hemisphere */
    vec3 H = normalize(sunDir + V);
    float spec = pow(max(dot(N, H), 0.0), 28.0) * 0.22 * dayMask;

    /* Moody emerald-slate night fill + soft bounce so planet color bands & terminator both read clearly */
    vec3 nightFill = albedo * vec3(0.24, 0.34, 0.32);
    vec3 lit = mix(nightFill, albedo * (0.34 + 1.02 * diffuse), dayMask) + vec3(spec);

    /* Sun-facing atmospheric rim glow */
    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.7);
    float sunFacingRim = smoothstep(-0.30, 0.55, ndl);
    lit += uRimColor * fresnel * (0.24 + 0.84 * sunFacingRim);

    gl_FragColor = vec4(lit, 1.0);
  }
`;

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
    /* Radial coordinate 0..1 across ring width */
    float r = length(vUv - 0.5) * 2.0;
    float edgeFade = smoothstep(0.56, 0.62, r) * (1.0 - smoothstep(0.95, 1.0, r));
    /* Cassini-style clear ring gap */
    float gap = 1.0 - (smoothstep(0.75, 0.77, r) * (1.0 - smoothstep(0.81, 0.83, r)));
    float striations = 0.72 + 0.28 * sin(r * 95.0);
    float alpha = edgeFade * gap * striations * 0.58;
    if (alpha < 0.01) discard;

    /* Subtle lighting gradient toward the central sun */
    float sunBias = 0.65 + 0.35 * clamp(dot(normalize(-vWorldPos), vec3(0.0, 0.2, 1.0)), -1.0, 1.0);
    gl_FragColor = vec4(uColor * sunBias, alpha);
  }
`;

const STAR_VERT = `
  attribute float aScale;
  attribute float aPhase;
  uniform float uTime;
  uniform float uPixelRatio;
  varying float vAlpha;
  void main() {
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    float twinkle = 0.58 + 0.42 * sin(uTime * 1.4 + aPhase);
    vAlpha = twinkle;
    gl_PointSize = aScale * uPixelRatio * (180.0 / max(-mvPos.z, 10.0));
    gl_Position = projectionMatrix * mvPos;
  }
`;

const STAR_FRAG = `
  uniform vec3 uColor;
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    if (d > 0.5) discard;
    float soft = smoothstep(0.5, 0.05, d);
    gl_FragColor = vec4(uColor, soft * vAlpha);
  }
`;

function createCoronaTexture() {
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 256;
  const ctx = cv.getContext('2d');
  const g = ctx.createRadialGradient(128, 128, 10, 128, 128, 128);
  g.addColorStop(0.0, 'rgba(254, 243, 199, 0.92)');
  g.addColorStop(0.28, 'rgba(52, 211, 153, 0.55)');
  g.addColorStop(0.62, 'rgba(16, 185, 129, 0.16)');
  g.addColorStop(1.0, 'rgba(4, 26, 20, 0.0)');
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
  scene.fog = new THREE.FogExp2(0x041A14, 0.0052);

  const baseFov = 46;
  const camera = new THREE.PerspectiveCamera(baseFov, window.innerWidth / window.innerHeight, 0.1, 450);

  /* ── Central Glowing SYSTO Emerald-Gold Sun ─────────────────────────── */
  const sunUniforms = { uTime: { value: 0 } };
  const sunMat = new THREE.ShaderMaterial({
    uniforms: sunUniforms,
    vertexShader: SUN_VERT,
    fragmentShader: SUN_FRAG
  });
  const sunMesh = new THREE.Mesh(new THREE.SphereGeometry(5.6, 48, 48), sunMat);
  scene.add(sunMesh);

  const coronaSprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: createCoronaTexture(),
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  }));
  coronaSprite.scale.set(27, 27, 1);
  scene.add(coronaSprite);

  /* ── 11 Procedural Planets on 360° Horizontal Orbit ────────────────── */
  const planetNodes = [];
  const orbitRingMat = new THREE.LineBasicMaterial({
    color: 0x34D399,
    transparent: true,
    opacity: 0.10
  });

  PLANET_SPECS.forEach((spec, idx) => {
    /* Spread chapters 0..9 cleanly around 360°, chapter 10 (11th) returns to opening angle (2π) */
    const angle = (idx / (PLANET_SPECS.length - 1)) * TWO_PI;
    const x = Math.cos(angle) * spec.orbitR;
    const z = Math.sin(angle) * spec.orbitR;
    const y = Math.sin(angle * 2.0 + idx) * 1.4;

    /* Subtle orbital path ring */
    const pts = [];
    const segs = 96;
    for (let s = 0; s <= segs; s++) {
      const a = (s / segs) * TWO_PI;
      pts.push(new THREE.Vector3(Math.cos(a) * spec.orbitR, 0, Math.sin(a) * spec.orbitR));
    }
    const orbitLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), orbitRingMat);
    scene.add(orbitLine);

    const group = new THREE.Group();
    group.position.set(x, y, z);

    const pUniforms = {
      uColorA: { value: new THREE.Color(spec.cA) },
      uColorB: { value: new THREE.Color(spec.cB) },
      uRimColor: { value: new THREE.Color(spec.rim) },
      uSeed: { value: idx * 3.17 + 1.1 },
      uTime: { value: 0 }
    };
    const pMat = new THREE.ShaderMaterial({
      uniforms: pUniforms,
      vertexShader: PLANET_VERT,
      fragmentShader: PLANET_FRAG
    });
    const sphere = new THREE.Mesh(new THREE.SphereGeometry(spec.size, 40, 40), pMat);
    sphere.rotation.z = spec.tilt;
    group.add(sphere);

    if (spec.ring) {
      const rGeo = new THREE.RingGeometry(spec.size * 1.38, spec.size * 2.18, 72);
      const rMat = new THREE.ShaderMaterial({
        uniforms: { uColor: { value: new THREE.Color(spec.rim) } },
        vertexShader: RING_VERT,
        fragmentShader: RING_FRAG,
        transparent: true,
        side: THREE.DoubleSide,
        depthWrite: false
      });
      const ringMesh = new THREE.Mesh(rGeo, rMat);
      ringMesh.rotation.x = Math.PI * 0.44;
      ringMesh.rotation.y = spec.tilt;
      group.add(ringMesh);
    }

    scene.add(group);
    planetNodes.push({ group, sphere, uniforms: pUniforms, angle, orbitR: spec.orbitR, baseY: y, size: spec.size });
  });

  /* ── 3-Layer Twinkling Starfield ────────────────────────────────────── */
  const starLayers = [];
  function buildStarLayer(count, radiusMin, radiusMax, colorHex, sizeMin, sizeMax, driftSpeed) {
    const positions = new Float32Array(count * 3);
    const scales = new Float32Array(count);
    const phases = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const u = Math.random();
      const v = Math.random();
      const theta = u * TWO_PI;
      const phi = Math.acos(2 * v - 1);
      const r = radiusMin + Math.random() * (radiusMax - radiusMin);
      positions[i * 3]     = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.cos(phi) * 0.72;
      positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
      scales[i] = sizeMin + Math.random() * (sizeMax - sizeMin);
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
        uColor: { value: new THREE.Color(colorHex) }
      },
      vertexShader: STAR_VERT,
      fragmentShader: STAR_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    const pts = new THREE.Points(geo, mat);
    scene.add(pts);
    starLayers.push({ pts, mat, driftSpeed });
  }

  buildStarLayer(700, 120, 210, 0xD1FAE5, 1.0, 2.2, 0.004);
  buildStarLayer(450,  80, 140, 0xFFFFFF, 1.4, 2.8, 0.008);
  buildStarLayer(220,  55,  95, 0xFDE68A, 1.6, 3.0, 0.013);

  /* ── Brief Warp Streak Lines (velocity-driven between chapters) ────── */
  const streakCount = 70;
  const streakPos = new Float32Array(streakCount * 6);
  const streakSeeds = [];
  for (let i = 0; i < streakCount; i++) {
    const a = Math.random() * TWO_PI;
    const rad = 18 + Math.random() * 44;
    const y = (Math.random() - 0.5) * 28;
    streakSeeds.push({ a, rad, y, len: 2.2 + Math.random() * 4.5 });
  }
  const streakGeo = new THREE.BufferGeometry();
  streakGeo.setAttribute('position', new THREE.BufferAttribute(streakPos, 3));
  const streakMat = new THREE.LineBasicMaterial({
    color: 0x6EE7B7,
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const warpLines = new THREE.LineSegments(streakGeo, streakMat);
  scene.add(warpLines);

  /* ── Smooth Scroll, Camera Orbit & Subtle Drag-to-Look ─────────────── */
  let targetProgress = opts.initialProgress || 0;
  let currentProgress = targetProgress;
  let frozen = false;
  let elapsed = 0;

  let isDragging = false;
  let dragStartX = 0;
  let dragStartY = 0;
  let targetYaw = 0;
  let targetPitch = 0;
  let currentYaw = 0;
  let currentPitch = 0;

  canvas.addEventListener('pointerdown', (e) => {
    if (frozen) return;
    isDragging = true;
    dragStartX = e.clientX;
    dragStartY = e.clientY;
    canvas.classList.add('is-dragging');
  });
  window.addEventListener('pointermove', (e) => {
    if (!isDragging || frozen) return;
    const dx = (e.clientX - dragStartX) / window.innerWidth;
    const dy = (e.clientY - dragStartY) / window.innerHeight;
    targetYaw = Math.max(-0.24, Math.min(0.24, dx * 0.55));
    targetPitch = Math.max(-0.14, Math.min(0.14, dy * 0.35));
  });
  window.addEventListener('pointerup', () => {
    if (!isDragging) return;
    isDragging = false;
    targetYaw = 0;
    targetPitch = 0;
    canvas.classList.remove('is-dragging');
  });

  function updateCameraAndWarp(progress, velocity, time) {
    const isMobile = window.innerWidth <= 760;
    const angle = progress * TWO_PI;

    /* Interpolate active planet's orbit radius so camera stays at a safe, non-clipping distance */
    const fIdx = progress * (planetNodes.length - 1);
    const i0 = Math.floor(fIdx);
    const i1 = Math.min(planetNodes.length - 1, i0 + 1);
    const frac = fIdx - i0;
    const p0 = planetNodes[i0];
    const p1 = planetNodes[i1];
    const activeOrbitR = THREE.MathUtils.lerp(p0.orbitR, p1.orbitR, frac);
    const activeY = THREE.MathUtils.lerp(p0.baseY, p1.baseY, frac);

    /* Keep safe standoff distance outside planet + ring radius so nothing ever clips camera */
    const camRadius = activeOrbitR + (isMobile ? 16.5 : 14.5);
    const floatY = frozen ? 0 : Math.sin(time * 0.55) * 0.65;
    const camY = activeY + (isMobile ? 2.6 : 2.8) + floatY;

    /* Positive tangent offset places active planet in the clear right third (desktop) or upper third (mobile) with visible sunlit crescent */
    const camAngle = angle + (isMobile ? 0.14 : 0.24) + currentYaw;
    camera.position.set(
      Math.cos(camAngle) * camRadius,
      camY + currentPitch * 6.0,
      Math.sin(camAngle) * camRadius
    );

    const lookAngle = angle + (isMobile ? 0.04 : 0.36);
    const lookR = activeOrbitR * (isMobile ? 0.52 : 0.42);
    const lookY = activeY + (isMobile ? -3.4 : 0.0);
    camera.lookAt(
      Math.cos(lookAngle) * lookR,
      lookY,
      Math.sin(lookAngle) * lookR
    );

    /* Subtle FOV kick on scroll velocity */
    const speedFactor = frozen ? 0 : Math.min(1, Math.abs(velocity) * 26);
    const desiredFov = baseFov + speedFactor * 5.2;
    if (Math.abs(camera.fov - desiredFov) > 0.02) {
      camera.fov += (desiredFov - camera.fov) * 0.12;
      camera.updateProjectionMatrix();
    }

    /* Update warp streak lines tangent to orbit */
    streakMat.opacity = frozen ? 0 : speedFactor * 0.48;
    if (streakMat.opacity > 0.01) {
      const arr = streakGeo.attributes.position.array;
      const sign = velocity >= 0 ? 1 : -1;
      for (let i = 0; i < streakCount; i++) {
        const st = streakSeeds[i];
        const a0 = st.a + angle * 0.5;
        const a1 = a0 + sign * (st.len / st.rad) * (0.4 + speedFactor);
        arr[i * 6]     = Math.cos(a0) * st.rad;
        arr[i * 6 + 1] = st.y;
        arr[i * 6 + 2] = Math.sin(a0) * st.rad;
        arr[i * 6 + 3] = Math.cos(a1) * st.rad;
        arr[i * 6 + 4] = st.y;
        arr[i * 6 + 5] = Math.sin(a1) * st.rad;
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
    currentProgress += (targetProgress - currentProgress) * Math.min(1, dt * 6.5);
    const velocity = currentProgress - prevProgress;

    currentYaw += (targetYaw - currentYaw) * Math.min(1, dt * 7.0);
    currentPitch += (targetPitch - currentPitch) * Math.min(1, dt * 7.0);

    sunUniforms.uTime.value = elapsed;
    sunMesh.rotation.y = elapsed * 0.07;

    for (let i = 0; i < planetNodes.length; i++) {
      const pn = planetNodes[i];
      pn.sphere.rotation.y = elapsed * (0.12 + (i % 3) * 0.04);
      pn.uniforms.uTime.value = elapsed;
    }

    for (let i = 0; i < starLayers.length; i++) {
      const sl = starLayers[i];
      sl.mat.uniforms.uTime.value = elapsed;
      sl.pts.rotation.y = elapsed * sl.driftSpeed;
    }

    updateCameraAndWarp(currentProgress, velocity, elapsed);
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
      targetProgress = progress;
      if (frozen) {
        currentProgress = nearestIndex / (PLANET_SPECS.length - 1);
        renderOnce();
      }
    },
    setFrozen(isFrozen) {
      frozen = !!isFrozen;
      if (frozen) {
        const nearest = Math.round(targetProgress * (PLANET_SPECS.length - 1));
        currentProgress = nearest / (PLANET_SPECS.length - 1);
        currentYaw = 0;
        currentPitch = 0;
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
