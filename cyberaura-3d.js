// CyberAura Academy — Interactive 3D Scroll-Driven Defense-in-Depth Core (Three.js r170)
// Pure browser-native ES module (works identically on GitHub Pages cyberaura.academy AND Vite).
// Studio PBR lighting + RoomEnvironment, Software-WebGL guard with afterDraw pacing,
// clean native scroll with exponential damping, pointer parallax, and passive click packet ripples.

const THREE_CDN = 'https://esm.sh/three@0.170.0';
const STORAGE_KEY_PAUSED = 'cyberaura_3d_paused_v1';

const prefersReducedMotion = () =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const detectSoftwareWebGL = () => {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return { supported: false, isSoftware: true };
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return {
      supported: true,
      isSoftware: /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu),
    };
  } catch (_) {
    return { supported: false, isSoftware: true };
  }
};

// 5 Scroll Stops mirroring CyberAura Academy's Purple Loop & Defense-in-Depth story
const SCROLL_STOPS = [
  // 0.00: Hero — 01 Attack Mode (Crimson + Gold, tight core on right flank)
  {
    t: 0.0,
    coreX: 1.55,
    coreY: 0.08,
    coreZ: 0.0,
    camX: 0.0,
    camY: 0.42,
    camZ: 7.55,
    explode: 0.0,
    tiltX: 0.24,
    tiltZ: -0.18,
    accentHex: 0xe11d48,
    rimHex: 0xd4af37,
    speed: 1.0,
  },
  // 0.24: Who We Help — 02 Layered Inspection (Cyan + Gold, sweeps left)
  {
    t: 0.24,
    coreX: -1.65,
    coreY: 0.12,
    coreZ: -0.45,
    camX: -0.65,
    camY: 0.85,
    camZ: 8.15,
    explode: 0.36,
    tiltX: 0.48,
    tiltZ: 0.28,
    accentHex: 0x06b6d4,
    rimHex: 0xa855f7,
    speed: 0.85,
  },
  // 0.50: 10-Chapter Curriculum — Defense-in-Depth Ring Expansion
  {
    t: 0.5,
    coreX: 1.35,
    coreY: -0.05,
    coreZ: -1.0,
    camX: 0.85,
    camY: 1.3,
    camZ: 8.55,
    explode: 1.0,
    tiltX: 0.72,
    tiltZ: -0.34,
    accentHex: 0x06b6d4,
    rimHex: 0xd4af37,
    speed: 0.72,
  },
  // 0.74: Pro Pricing — 03 Verified Gold Lock
  {
    t: 0.74,
    coreX: -1.35,
    coreY: 0.04,
    coreZ: -0.25,
    camX: -0.35,
    camY: 0.35,
    camZ: 7.35,
    explode: 0.12,
    tiltX: 0.18,
    tiltZ: 0.14,
    accentHex: 0xd4af37,
    rimHex: 0x10b981,
    speed: 0.9,
  },
  // 1.00: Mission, Events & About — Calm Architectural Horizon
  {
    t: 1.0,
    coreX: 0.0,
    coreY: 0.22,
    coreZ: -1.35,
    camX: 0.0,
    camY: -0.3,
    camZ: 8.85,
    explode: 0.44,
    tiltX: 0.34,
    tiltZ: 0.0,
    accentHex: 0xa855f7,
    rimHex: 0xd4af37,
    speed: 0.85,
  },
];

let initialized = false;

export async function initCyberAura3D() {
  if (initialized) return;
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  initialized = true;

  const stageEl = document.getElementById('cyberaura3dStage');
  const toggleBtn = document.getElementById('toggle3dSceneBtn');
  const toggleLabel = document.getElementById('toggle3dSceneLabel');
  const toggleIndicator = document.getElementById('toggle3dSceneDot');

  if (!stageEl) return;

  if (prefersReducedMotion()) {
    stageEl.style.display = 'none';
    if (toggleBtn) toggleBtn.classList.add('hidden');
    return;
  }

  const probe = detectSoftwareWebGL();
  if (!probe.supported) {
    stageEl.style.display = 'none';
    if (toggleBtn) toggleBtn.classList.add('hidden');
    return;
  }

  const isSoftwareGl = probe.isSoftware;

  let THREE;
  let RoomEnvironment;
  try {
    const [threeMod, envMod] = await Promise.all([
      import(/* @vite-ignore */ THREE_CDN),
      import(/* @vite-ignore */ `${THREE_CDN}/examples/jsm/environments/RoomEnvironment.js`),
    ]);
    THREE = threeMod;
    RoomEnvironment = envMod.RoomEnvironment;
  } catch (err) {
    console.warn('CyberAura 3D backdrop unavailable, using Obsidian grid fallback:', err);
    stageEl.style.display = 'none';
    if (toggleBtn) toggleBtn.classList.add('hidden');
    return;
  }

  // Create WebGL2 renderer with studio ACES tone mapping & software-GL guard
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      alpha: false,
      powerPreference: 'high-performance',
    });
  } catch (err) {
    console.warn('CyberAura WebGLRenderer init failed:', err);
    return;
  }

  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.18;
  renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = false; // Backdrop stage — studio reflections carry depth cleanly

  const canvas = renderer.domElement;
  canvas.style.width = '100%';
  canvas.style.height = '100%';
  canvas.style.display = 'block';
  stageEl.innerHTML = '';
  stageEl.appendChild(canvas);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x07070a);
  scene.fog = new THREE.FogExp2(0x07070a, 0.046);

  const camera = new THREE.PerspectiveCamera(
    42,
    Math.max(1, window.innerWidth) / Math.max(1, window.innerHeight),
    0.1,
    80
  );
  camera.position.set(0, 0.42, 7.55);

  // Procedural studio environment map for crisp metallic gold & obsidian facet reflections
  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  pmremGenerator.dispose();

  // Balanced 3-Point Studio Lighting Rig (warm gold key + cool cyan hemisphere fill + scroll-reactive rim)
  const hemiLight = new THREE.HemisphereLight(0x4fd1ff, 0x240715, 0.95);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xffe9bf, 2.15);
  keyLight.position.set(6, 7, 6);
  scene.add(keyLight);

  const accentLight = new THREE.PointLight(0xe11d48, 3.6, 22, 1.5);
  accentLight.position.set(-4.2, 2.4, 3.8);
  scene.add(accentLight);

  const rimLight = new THREE.PointLight(0xd4af37, 2.8, 22, 1.5);
  rimLight.position.set(4.5, -2.5, -3.2);
  scene.add(rimLight);

  // Procedural etched circuit/carbon CanvasTexture for obsidian core facets
  const buildObsidianTexture = () => {
    const texCanvas = document.createElement('canvas');
    texCanvas.width = 512;
    texCanvas.height = 512;
    const ctx = texCanvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#0e0e18';
      ctx.fillRect(0, 0, 512, 512);
      ctx.strokeStyle = 'rgba(212, 175, 55, 0.22)';
      ctx.lineWidth = 2;
      for (let i = 0; i <= 512; i += 32) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i, 512);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, i);
        ctx.lineTo(512, i);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(6, 182, 212, 0.26)';
      ctx.lineWidth = 1.5;
      for (let j = 16; j < 512; j += 64) {
        ctx.beginPath();
        ctx.moveTo(0, j);
        ctx.lineTo(256, j + 48);
        ctx.lineTo(512, j);
        ctx.stroke();
      }
    }
    const tex = new THREE.CanvasTexture(texCanvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 2);
    tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    return tex;
  };

  const obsidianTex = buildObsidianTexture();

  // =========================================================================
  // COMPOSITE 10-PART 3D DEFENSE-IN-DEPTH CORE (THREE.Group)
  // =========================================================================
  const rootRig = new THREE.Group();
  scene.add(rootRig);

  const coreAssembly = new THREE.Group();
  rootRig.add(coreAssembly);

  // Materials with deliberate roughness/metalness contrast (fast PBR Standard shaders for 60fps during scroll)
  const obsidianCoreMat = new THREE.MeshStandardMaterial({
    color: 0x161626,
    map: obsidianTex,
    metalness: 0.84,
    roughness: 0.24,
    envMapIntensity: 1.25,
    flatShading: true,
  });

  const energyHeartMat = new THREE.MeshStandardMaterial({
    color: 0x220a18,
    emissive: new THREE.Color(0xe11d48),
    emissiveIntensity: 1.65,
    metalness: 0.2,
    roughness: 0.65,
    flatShading: true,
  });

  const brushedGoldMat = new THREE.MeshStandardMaterial({
    color: 0xd4af37,
    metalness: 0.94,
    roughness: 0.2,
    envMapIntensity: 1.35,
  });

  const titaniumShieldMat = new THREE.MeshStandardMaterial({
    color: 0x1c1d2e,
    metalness: 0.72,
    roughness: 0.52,
  });

  const burgundyAlloyMat = new THREE.MeshStandardMaterial({
    color: 0x7a0c2a,
    metalness: 0.62,
    roughness: 0.48,
  });

  const cyanConduitMat = new THREE.MeshStandardMaterial({
    color: 0x06b6d4,
    emissive: new THREE.Color(0x06b6d4),
    emissiveIntensity: 1.15,
    metalness: 0.25,
    roughness: 0.35,
  });

  const opticShellMat = new THREE.MeshStandardMaterial({
    color: 0x9bdaf5,
    metalness: 0.2,
    roughness: 0.14,
    transparent: true,
    opacity: 0.18,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  // Part 1: Faceted Obsidian Inner Core
  const innerCoreMesh = new THREE.Mesh(new THREE.IcosahedronGeometry(0.98, 0), obsidianCoreMat);
  coreAssembly.add(innerCoreMesh);

  // Part 2: Luminous Energy Heart (visible through geodesic lattice / facet gaps)
  const energyHeartMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.64, 0), energyHeartMat);
  coreAssembly.add(energyHeartMesh);

  // Part 3: Gold Geodesic Containment Lattice
  const latticeEdgesGeo = new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(1.24, 1));
  const latticeMat = new THREE.LineBasicMaterial({
    color: 0xd4af37,
    transparent: true,
    opacity: 0.34,
  });
  const latticeCage = new THREE.LineSegments(latticeEdgesGeo, latticeMat);
  coreAssembly.add(latticeCage);

  // Part 4: Layer 1 — Brushed Gold Containment Gimbal Ring + 6 Mounting Clamps
  const ringLayer1 = new THREE.Group();
  const goldRingMesh = new THREE.Mesh(new THREE.TorusGeometry(1.62, 0.052, 12, 64), brushedGoldMat);
  ringLayer1.add(goldRingMesh);

  const clampGeo = new THREE.BoxGeometry(0.14, 0.14, 0.2);
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2;
    const clamp = new THREE.Mesh(clampGeo, titaniumShieldMat);
    clamp.position.set(Math.cos(angle) * 1.62, Math.sin(angle) * 1.62, 0);
    clamp.rotation.z = angle;
    ringLayer1.add(clamp);
  }
  coreAssembly.add(ringLayer1);

  // Part 5: Layer 2 — Segmented Defense Shield Arcs (4 armored titanium + cyan conduit arcs)
  const ringLayer2 = new THREE.Group();
  const arcSpan = Math.PI * 0.36;
  const shieldArcGeo = new THREE.TorusGeometry(2.24, 0.068, 12, 36, arcSpan);
  const conduitArcGeo = new THREE.TorusGeometry(2.14, 0.018, 8, 32, arcSpan);

  for (let i = 0; i < 4; i++) {
    const baseRot = (i / 4) * Math.PI * 2 + 0.18;
    const arcMesh = new THREE.Mesh(shieldArcGeo, titaniumShieldMat);
    arcMesh.rotation.z = baseRot;
    ringLayer2.add(arcMesh);

    const conduitMesh = new THREE.Mesh(conduitArcGeo, cyanConduitMat);
    conduitMesh.rotation.z = baseRot;
    ringLayer2.add(conduitMesh);
  }
  ringLayer2.rotation.set(0.45, 0.3, 0);
  coreAssembly.add(ringLayer2);

  // Part 6: Layer 3 — Royal Burgundy Outer Perimeter Ring + 8 Sensor Pylons
  const ringLayer3 = new THREE.Group();
  const outerRingMesh = new THREE.Mesh(new THREE.TorusGeometry(2.94, 0.036, 12, 72), burgundyAlloyMat);
  ringLayer3.add(outerRingMesh);

  const pylonGeo = new THREE.CylinderGeometry(0.032, 0.052, 0.24, 8);
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2;
    const pylon = new THREE.Mesh(pylonGeo, brushedGoldMat);
    pylon.position.set(Math.cos(angle) * 2.94, Math.sin(angle) * 2.94, 0);
    pylon.rotation.z = angle - Math.PI / 2;
    ringLayer3.add(pylon);
  }
  ringLayer3.rotation.set(-0.55, 0.4, 0.2);
  coreAssembly.add(ringLayer3);

  // Part 7: Translucent Optical Meridian Arcs (depthWrite: false)
  const opticArcGroup = new THREE.Group();
  const opticGeo = new THREE.TorusGeometry(2.58, 0.022, 8, 64, Math.PI * 0.72);
  const opticArcA = new THREE.Mesh(opticGeo, opticShellMat);
  opticArcA.renderOrder = 5;
  opticArcA.rotation.set(Math.PI * 0.35, 0.2, 0.4);
  const opticArcB = new THREE.Mesh(opticGeo, opticShellMat);
  opticArcB.renderOrder = 5;
  opticArcB.rotation.set(-Math.PI * 0.35, -0.4, Math.PI + 0.4);
  opticArcGroup.add(opticArcA, opticArcB);
  coreAssembly.add(opticArcGroup);

  // Part 8: Instanced Live Packet Swarm (72 diamond telemetry packets on 3 orbital bands)
  const PACKET_COUNT = 72;
  const packetGeo = new THREE.OctahedronGeometry(0.058, 0);
  const packetMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0x333333,
    emissiveIntensity: 0.7,
    metalness: 0.4,
    roughness: 0.28,
  });
  const packetMesh = new THREE.InstancedMesh(packetGeo, packetMat, PACKET_COUNT);
  packetMesh.frustumCulled = false;

  const packetData = [];
  const paletteColors = [
    new THREE.Color(0xf43f5e), // Crimson Attack probe
    new THREE.Color(0x06b6d4), // Cyan Defense patch
    new THREE.Color(0xd4af37), // Gold Verified replay
    new THREE.Color(0xa855f7), // Purple Loop telemetry
  ];

  for (let i = 0; i < PACKET_COUNT; i++) {
    const band = i % 3;
    const radius = band === 0 ? 1.88 : band === 1 ? 2.52 : 3.25;
    const angle = (i / PACKET_COUNT) * Math.PI * 2 + band * 1.1;
    const speed = (band === 0 ? 0.55 : band === 1 ? -0.42 : 0.3) * (0.85 + (i % 5) * 0.08);
    const inclX = band === 0 ? 0.38 : band === 1 ? -0.58 : 0.24;
    const inclZ = band === 0 ? -0.25 : band === 1 ? 0.42 : -0.62;
    const scale = 0.75 + (i % 4) * 0.18;
    packetData.push({ band, radius, angle, speed, inclX, inclZ, scale });
    packetMesh.setColorAt(i, paletteColors[i % paletteColors.length]);
  }
  if (packetMesh.instanceColor) packetMesh.instanceColor.needsUpdate = true;
  coreAssembly.add(packetMesh);

  // Part 9: Click Packet Ripple Shockwave Ring (expands cleanly on pointerdown)
  const pulseGeo = new THREE.TorusGeometry(1.15, 0.028, 12, 96);
  const pulseMat = new THREE.MeshBasicMaterial({
    color: 0x06b6d4,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
  });
  const pulseRing = new THREE.Mesh(pulseGeo, pulseMat);
  pulseRing.renderOrder = 6;
  coreAssembly.add(pulseRing);

  // Secondary harmonic echo ring for click pulse
  const pulseRing2Mat = new THREE.MeshBasicMaterial({
    color: 0xd4af37,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
  });
  const pulseRing2 = new THREE.Mesh(pulseGeo, pulseRing2Mat);
  pulseRing2.renderOrder = 6;
  coreAssembly.add(pulseRing2);

  // Part 10: Grounded Architectural Horizon Grid (subtle radial telemetry floor)
  const polarGrid = new THREE.PolarGridHelper(11, 12, 6, 72, 0x3b1224, 0x1d1d2f);
  polarGrid.position.set(0, -3.55, -1.6);
  if (polarGrid.material) {
    polarGrid.material.transparent = true;
    polarGrid.material.opacity = 0.24;
    polarGrid.material.depthWrite = false;
  }
  scene.add(polarGrid);

  // Pre-allocated scratch helpers (Zero GC allocations in render loop!)
  const _dummy = new THREE.Object3D();
  const _targetAccentColor = new THREE.Color(0xe11d48);
  const _targetRimColor = new THREE.Color(0xd4af37);
  const _colorA = new THREE.Color();
  const _colorB = new THREE.Color();
  const _camTarget = new THREE.Vector3();

  // Interactive & Scroll State
  let targetScrollT = 0;
  let dampedScrollT = 0;
  let targetPtrX = 0;
  let targetPtrY = 0;
  let dampedPtrX = 0;
  let dampedPtrY = 0;

  let curCoreX = SCROLL_STOPS[0].coreX;
  let curCoreY = SCROLL_STOPS[0].coreY;
  let curCoreZ = SCROLL_STOPS[0].coreZ;
  let curExplode = 0;
  let curTiltX = SCROLL_STOPS[0].tiltX;
  let curTiltZ = SCROLL_STOPS[0].tiltZ;
  let curSpeed = 1.0;

  let pulseProgress = 1.0; // 0..1 active shockwave, 1 = idle
  let pulseBoost = 0.0;
  let scrollSpinBoost = 0.0;
  let lastTargetScrollT = 0;
  let coreSpinY = 0;
  let elapsed = 0;
  let lastPerf = performance.now();
  let lastRenderPerf = 0;
  let rafId = 0;
  let timerId = 0;
  let pendingSync = null;
  let pendingSyncGl = null;
  let contextLost = false;
  let userPaused = false;
  let arenaHidden = false;

  try {
    userPaused = window.localStorage.getItem(STORAGE_KEY_PAUSED) === '1';
  } catch (_) {}

  const isArenaActive = () => {
    const arenaEl = document.getElementById('arenaView');
    return Boolean(arenaEl && !arenaEl.classList.contains('hidden'));
  };

  const syncStageVisibility = () => {
    arenaHidden = isArenaActive();
    const shouldShow = !userPaused && !arenaHidden && !contextLost;

    stageEl.style.opacity = shouldShow ? '1' : '0';
    stageEl.style.visibility = shouldShow ? 'visible' : 'hidden';
    document.body.classList.toggle('cyberaura-3d-active', shouldShow);

    if (toggleBtn) {
      // Hide toggle button when inside Practice Arena labs to keep lab workspace 100% uncluttered
      toggleBtn.classList.toggle('hidden', arenaHidden);
      toggleBtn.setAttribute('aria-pressed', String(!userPaused));
    }
    if (toggleLabel) {
      toggleLabel.textContent = userPaused ? '3D Off' : '3D On';
    }
    if (toggleIndicator) {
      toggleIndicator.className = userPaused
        ? 'inline-block w-2 h-2 rounded-full bg-cream-muted/50 shrink-0'
        : 'inline-block w-2 h-2 rounded-full bg-gold shrink-0';
    }

    if (shouldShow && !document.hidden) {
      startLoop();
    } else {
      stopLoop();
    }
  };

  // Cached scroll height so tick() NEVER forces layout reflow during scroll
  let cachedMaxScroll = 1;
  const refreshScrollMetrics = () => {
    const scrollEl = document.scrollingElement || document.documentElement;
    const totalHeight = Math.max(
      scrollEl ? scrollEl.scrollHeight : 0,
      document.documentElement ? document.documentElement.scrollHeight : 0
    );
    cachedMaxScroll = Math.max(1, totalHeight - window.innerHeight);
  };

  const readScrollProgress = () => {
    const scrollTop = window.scrollY || (document.documentElement ? document.documentElement.scrollTop : 0) || 0;
    targetScrollT = Math.max(0, Math.min(1, scrollTop / cachedMaxScroll));
  };

  const triggerPulse = () => {
    if (userPaused || arenaHidden || contextLost) return;
    pulseProgress = 0.0;
    pulseBoost = 2.4;
    // Align pulse ring color with current section accent
    pulseMat.color.copy(accentLight.color);
    pulseRing.rotation.set(
      coreAssembly.rotation.x * 0.4 + dampedPtrY * 0.4,
      coreAssembly.rotation.y * 0.4 + dampedPtrX * 0.4,
      0
    );
    pulseRing2.rotation.set(
      -coreAssembly.rotation.x * 0.3,
      coreAssembly.rotation.y * 0.3 + 0.6,
      0.5
    );
  };

  // Sample piecewise-smooth keyframe stops along t in [0..1]
  const sampleScrollStops = (t, out) => {
    const stops = SCROLL_STOPS;
    let i = 0;
    while (i < stops.length - 2 && t > stops[i + 1].t) {
      i++;
    }
    const a = stops[i];
    const b = stops[i + 1];
    const span = Math.max(0.0001, b.t - a.t);
    const raw = Math.max(0, Math.min(1, (t - a.t) / span));
    // Smoothstep curve for graceful deceleration into each section
    const u = raw * raw * (3 - 2 * raw);

    const mobileScale = window.innerWidth < 960 ? 0.22 : 1.0;
    const mobileZPad = window.innerWidth < 960 ? 1.55 : 0.0;

    out.coreX = THREE.MathUtils.lerp(a.coreX, b.coreX, u) * mobileScale;
    out.coreY = THREE.MathUtils.lerp(a.coreY, b.coreY, u);
    out.coreZ = THREE.MathUtils.lerp(a.coreZ, b.coreZ, u);
    out.camX = THREE.MathUtils.lerp(a.camX, b.camX, u) * mobileScale;
    out.camY = THREE.MathUtils.lerp(a.camY, b.camY, u);
    out.camZ = THREE.MathUtils.lerp(a.camZ, b.camZ, u) + mobileZPad;
    out.explode = THREE.MathUtils.lerp(a.explode, b.explode, u);
    out.tiltX = THREE.MathUtils.lerp(a.tiltX, b.tiltX, u);
    out.tiltZ = THREE.MathUtils.lerp(a.tiltZ, b.tiltZ, u);
    out.speed = THREE.MathUtils.lerp(a.speed, b.speed, u);

    _colorA.setHex(a.accentHex);
    _colorB.setHex(b.accentHex);
    _targetAccentColor.copy(_colorA).lerp(_colorB, u);

    _colorA.setHex(a.rimHex);
    _colorB.setHex(b.rimHex);
    _targetRimColor.copy(_colorA).lerp(_colorB, u);
  };

  const sampled = {
    coreX: 0,
    coreY: 0,
    coreZ: 0,
    camX: 0,
    camY: 0,
    camZ: 7.55,
    explode: 0,
    tiltX: 0,
    tiltZ: 0,
    speed: 1,
  };

  const clearPendingSync = () => {
    if (pendingSync && pendingSyncGl) {
      try {
        pendingSyncGl.deleteSync(pendingSync);
      } catch (_) {}
    }
    pendingSync = null;
    pendingSyncGl = null;
  };

  // Keep software WebGL paced via requestAnimationFrame + fenceSync check
  // (never stalls on scroll-throttled setTimeout chains)
  const SOFTWARE_MIN_FRAME_MS = 50;

  const scheduleNextFrame = () => {
    if (userPaused || arenaHidden || document.hidden || contextLost) return;
    rafId = requestAnimationFrame(tick);
  };

  const stopLoop = () => {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    if (timerId) {
      clearTimeout(timerId);
      timerId = 0;
    }
    clearPendingSync();
  };

  const tick = () => {
    rafId = 0;
    timerId = 0;
    if (userPaused || arenaHidden || document.hidden || contextLost) return;

    const now = performance.now();

    // Software-GL pacing: wait for prior GPU fence and honor frame budget inside RAF
    if (isSoftwareGl) {
      if (pendingSync && pendingSyncGl) {
        const status = pendingSyncGl.getSyncParameter(pendingSync, pendingSyncGl.SYNC_STATUS);
        if (status === pendingSyncGl.UNSIGNALED) {
          scheduleNextFrame();
          return;
        }
        clearPendingSync();
      }
      if (lastRenderPerf && now - lastRenderPerf < SOFTWARE_MIN_FRAME_MS) {
        scheduleNextFrame();
        return;
      }
    }

    // Always sample live scroll progress directly inside RAF so scrolling never stalls updates
    readScrollProgress();

    const dt = Math.min(0.05, Math.max(0.001, (now - lastPerf) * 0.001));
    lastPerf = now;

    // Derive smooth scroll-velocity spin impulse (scrolling in either direction adds forward spin)
    const scrollDelta = Math.abs(targetScrollT - lastTargetScrollT);
    lastTargetScrollT = targetScrollT;
    if (scrollDelta > 0.00001) {
      const instantBoost = Math.min(2.6, (scrollDelta / dt) * 6.5);
      scrollSpinBoost = Math.max(scrollSpinBoost, instantBoost);
    }
    scrollSpinBoost = THREE.MathUtils.damp(scrollSpinBoost, 0.0, 4.2, dt);

    // 1. Exponentially damped scroll & pointer parallax
    dampedScrollT = THREE.MathUtils.damp(dampedScrollT, targetScrollT, 4.8, dt);
    dampedPtrX = THREE.MathUtils.damp(dampedPtrX, targetPtrX, 5.2, dt);
    dampedPtrY = THREE.MathUtils.damp(dampedPtrY, targetPtrY, 5.2, dt);

    sampleScrollStops(dampedScrollT, sampled);

    curCoreX = THREE.MathUtils.damp(curCoreX, sampled.coreX, 4.2, dt);
    curCoreY = THREE.MathUtils.damp(curCoreY, sampled.coreY, 4.2, dt);
    curCoreZ = THREE.MathUtils.damp(curCoreZ, sampled.coreZ, 4.2, dt);
    curExplode = THREE.MathUtils.damp(curExplode, sampled.explode, 4.4, dt);
    curTiltX = THREE.MathUtils.damp(curTiltX, sampled.tiltX, 4.0, dt);
    curTiltZ = THREE.MathUtils.damp(curTiltZ, sampled.tiltZ, 4.0, dt);
    curSpeed = THREE.MathUtils.damp(curSpeed, sampled.speed, 3.5, dt);

    // Decay click velocity boost smoothly
    pulseBoost = THREE.MathUtils.damp(pulseBoost, 0.0, 3.2, dt);
    const activeSpinRate = curSpeed + scrollSpinBoost * 0.75 + pulseBoost * 0.85;
    elapsed += dt * activeSpinRate;
    coreSpinY += dt * (0.58 * curSpeed + scrollSpinBoost * 1.35 + pulseBoost * 0.85);

    // 2. Smoothly blend camera position & target with pointer parallax
    camera.position.x = THREE.MathUtils.damp(camera.position.x, sampled.camX + dampedPtrX * 0.48, 3.8, dt);
    camera.position.y = THREE.MathUtils.damp(camera.position.y, sampled.camY - dampedPtrY * 0.34, 3.8, dt);
    camera.position.z = THREE.MathUtils.damp(camera.position.z, sampled.camZ, 3.8, dt);

    _camTarget.set(curCoreX * 0.38, curCoreY * 0.45, curCoreZ * 0.35);
    camera.lookAt(_camTarget);

    // 3. Position & orient Defense Core + Defense-in-Depth ring expansion
    // Keep continuous monotonic spin separate from scroll/pointer tilt so upward/downward scroll never cancels rotation
    const breatheY = Math.sin(elapsed * 0.9) * 0.1;
    rootRig.position.set(curCoreX, curCoreY + breatheY, curCoreZ);
    rootRig.rotation.x = curTiltX + dampedPtrY * 0.24;
    rootRig.rotation.y = Math.sin(dampedScrollT * Math.PI * 2) * 0.38 + dampedPtrX * 0.34;
    rootRig.rotation.z = curTiltZ - dampedPtrX * 0.08;

    innerCoreMesh.rotation.y = coreSpinY * 1.1;
    innerCoreMesh.rotation.x = elapsed * 0.28;
    energyHeartMesh.rotation.y = -coreSpinY * 1.45;
    energyHeartMesh.rotation.z = elapsed * 0.42;
    latticeCage.rotation.y = coreSpinY * 0.62;
    latticeCage.rotation.x = -elapsed * 0.14;

    // Concentric Defense-in-Depth layer separation during Curriculum scroll stop
    ringLayer1.position.z = curExplode * 0.65;
    ringLayer1.rotation.z = elapsed * 0.52;
    ringLayer1.rotation.x = 0.28 + curExplode * 0.25;

    ringLayer2.position.z = -curExplode * 0.55;
    ringLayer2.position.y = curExplode * 0.28;
    ringLayer2.rotation.z = -elapsed * 0.38;
    ringLayer2.rotation.y = 0.3 + coreSpinY * 0.55;

    ringLayer3.position.z = curExplode * 1.15;
    ringLayer3.position.y = -curExplode * 0.32;
    ringLayer3.rotation.z = elapsed * 0.3;
    ringLayer3.rotation.x = -0.55 - curExplode * 0.22;

    opticArcGroup.rotation.y = coreSpinY * 0.72;
    opticArcGroup.rotation.x = -elapsed * 0.16;

    // 4. Lighting & emissive mood transitions
    accentLight.color.lerp(_targetAccentColor, Math.min(1, dt * 4.5));
    rimLight.color.lerp(_targetRimColor, Math.min(1, dt * 4.5));
    energyHeartMat.emissive.copy(accentLight.color);
    energyHeartMat.emissiveIntensity = 1.45 + Math.sin(elapsed * 2.2) * 0.22 + pulseBoost * 0.65;

    // 5. Update Instanced Live Packet Swarm (zero heap allocations)
    for (let i = 0; i < PACKET_COUNT; i++) {
      const p = packetData[i];
      const theta = p.angle + elapsed * p.speed;
      const rad = p.radius + curExplode * (p.band === 2 ? 0.58 : p.band === 1 ? 0.26 : -0.05) + pulseBoost * 0.08;
      const lx = Math.cos(theta) * rad;
      const ly = Math.sin(theta) * rad;

      // Apply band inclination
      const cosX = Math.cos(p.inclX);
      const sinX = Math.sin(p.inclX);
      const ry = ly * cosX;
      const rz = ly * sinX;

      const cosZ = Math.cos(p.inclZ);
      const sinZ = Math.sin(p.inclZ);
      const fx = lx * cosZ - ry * sinZ;
      const fy = lx * sinZ + ry * cosZ;

      _dummy.position.set(fx, fy, rz + (p.band - 1) * curExplode * 0.48);
      _dummy.rotation.set(theta * 1.3, elapsed * 1.2 + i, 0);
      const s = p.scale * (1.0 + pulseBoost * 0.12);
      _dummy.scale.set(s, s, s);
      _dummy.updateMatrix();
      packetMesh.setMatrixAt(i, _dummy.matrix);
    }
    packetMesh.instanceMatrix.needsUpdate = true;

    // 6. Click Packet Ripple Shockwave update
    if (pulseProgress < 1.0) {
      pulseProgress = Math.min(1.0, pulseProgress + dt * 1.15);
      const easeOut = 1 - Math.pow(1 - pulseProgress, 3);
      const s1 = 0.85 + easeOut * 4.4;
      pulseRing.scale.set(s1, s1, s1);
      pulseMat.opacity = (1 - pulseProgress) * 0.72;

      const p2 = Math.max(0, Math.min(1, (pulseProgress - 0.14) / 0.86));
      const ease2 = 1 - Math.pow(1 - p2, 3);
      const s2 = 0.75 + ease2 * 3.8;
      pulseRing2.scale.set(s2, s2, s2);
      pulseRing2Mat.opacity = p2 > 0 ? (1 - p2) * 0.45 : 0;
    } else {
      pulseMat.opacity = 0;
      pulseRing2Mat.opacity = 0;
    }

    // Gentle floor parallax
    polarGrid.rotation.y = elapsed * 0.04;

    renderer.render(scene, camera);
    lastRenderPerf = now;

    if (isSoftwareGl) {
      const gl = renderer.getContext();
      if (gl && typeof gl.fenceSync === 'function') {
        clearPendingSync();
        pendingSync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        pendingSyncGl = gl;
        gl.flush();
      }
    }

    scheduleNextFrame();
  };

  const startLoop = () => {
    if (rafId || timerId || userPaused || arenaHidden || document.hidden || contextLost) return;
    lastPerf = performance.now();
    lastRenderPerf = 0;
    readScrollProgress();
    lastTargetScrollT = targetScrollT;
    rafId = requestAnimationFrame(tick);
  };

  // Event Listeners (Strictly passive — never blocks native scroll or clicks!)
  window.addEventListener('scroll', readScrollProgress, { passive: true });
  document.addEventListener('scroll', readScrollProgress, { passive: true });

  const isTouchOnly =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(hover: none) and (pointer: coarse)').matches;

  if (!isTouchOnly) {
    window.addEventListener(
      'pointermove',
      (e) => {
        if (e.pointerType === 'touch') return;
        targetPtrX = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
        targetPtrY = (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
      },
      { passive: true }
    );
  }

  window.addEventListener(
    'pointerdown',
    (e) => {
      const target = e.target;
      // Ignore toggle button, open modals, and form input controls
      if (toggleBtn && target && toggleBtn.contains(target)) return;
      if (document.querySelector('[role="dialog"]:not(.hidden)')) return;
      if (
        target &&
        typeof target.closest === 'function' &&
        target.closest('input, textarea, select, option, [contenteditable="true"]')
      ) {
        return;
      }
      triggerPulse();
    },
    { passive: true }
  );

  window.addEventListener(
    'resize',
    () => {
      const w = Math.max(1, window.innerWidth);
      const h = Math.max(1, window.innerHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.5));
      renderer.setSize(w, h);
      refreshScrollMetrics();
      readScrollProgress();
    },
    { passive: true }
  );

  if (typeof ResizeObserver !== 'undefined') {
    let bodyResizeTimer = 0;
    const bodyResizeObserver = new ResizeObserver(() => {
      if (bodyResizeTimer) return;
      bodyResizeTimer = window.setTimeout(() => {
        bodyResizeTimer = 0;
        refreshScrollMetrics();
      }, 150);
    });
    bodyResizeObserver.observe(document.body);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      stopLoop();
    } else {
      syncStageVisibility();
    }
  });

  window.addEventListener('cyberaura:viewchange', () => {
    refreshScrollMetrics();
    readScrollProgress();
    syncStageVisibility();
  });

  // WebGL context loss & restoration safety
  canvas.addEventListener(
    'webglcontextlost',
    (e) => {
      e.preventDefault();
      contextLost = true;
      stopLoop();
      syncStageVisibility();
    },
    false
  );

  canvas.addEventListener(
    'webglcontextrestored',
    () => {
      contextLost = false;
      syncStageVisibility();
    },
    false
  );

  const setPaused = (paused) => {
    userPaused = Boolean(paused);
    try {
      window.localStorage.setItem(STORAGE_KEY_PAUSED, userPaused ? '1' : '0');
    } catch (_) {}
    syncStageVisibility();
  };

  const togglePause = () => setPaused(!userPaused);

  if (toggleBtn) {
    toggleBtn.addEventListener('click', togglePause);
  }

  // Expose lightweight runtime controller
  window.CyberAura3D = {
    togglePause,
    setPaused,
    isPaused: () => userPaused,
    isActive: () => !userPaused && !arenaHidden && !contextLost,
    triggerPulse,
  };

  // Pre-warm shaders once on hardware GPUs
  if (!isSoftwareGl) {
    try {
      renderer.compile(scene, camera);
    } catch (_) {}
  }

  refreshScrollMetrics();
  readScrollProgress();
  dampedScrollT = targetScrollT;
  lastTargetScrollT = targetScrollT;
  syncStageVisibility();
}
