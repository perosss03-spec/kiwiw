/*
 * Modello 3D procedurale di una Kiwi Go.
 * Corpo in alluminio anodizzato a sezione ovale piatta, anello cromato, pod trasparente con
 * liquido colorato, bocchino e logo "K" che funge da LED. Nessun asset esterno: tutta la
 * geometria è generata qui e three.js è incluso in /vendor (funziona anche offline).
 * Il modello è illustrativo: non è un file CAD né una replica dimensionale del prodotto.
 */
import * as THREE from 'three';
import { BASES, TASTES } from './palette.js';

const TAU = Math.PI * 2;
const STAGE_LIFT_DEFAULT = 0.17; // alza il modello per lasciare spazio al selettore di vista
const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/* ------------------------------------------------------------------ geometria */

function superPoint(theta, a, b, n) {
  const c = Math.cos(theta);
  const s = Math.sin(theta);
  return [Math.sign(c) * a * Math.pow(Math.abs(c), 2 / n), Math.sign(s) * b * Math.pow(Math.abs(s), 2 / n)];
}

/**
 * Solido "loft": sezione superellittica (ovale piatto) estrusa in verticale, con raccordi
 * arrotondati alle estremità e normali morbide. L'origine è al centro della base.
 */
function buildLoft({ a, b, n = 3, height, fb = 0.04, ft = 0.04, steps = 9, radial = 96, gradient = null }) {
  const rings = [];
  for (let i = 0; i <= steps; i++) {
    const psi = (i / steps) * Math.PI / 2;
    rings.push({ y: fb * (1 - Math.cos(psi)), inset: fb * (1 - Math.sin(psi)) });
  }
  for (let i = 0; i <= steps; i++) {
    const psi = (i / steps) * Math.PI / 2;
    rings.push({ y: height - ft + ft * Math.sin(psi), inset: ft * (1 - Math.cos(psi)) });
  }

  const pos = [];
  const uv = [];
  const col = [];
  rings.forEach((ring) => {
    for (let j = 0; j < radial; j++) {
      const [x, z] = superPoint((j / radial) * TAU, Math.max(0.001, a - ring.inset), Math.max(0.001, b - ring.inset), n);
      pos.push(x, ring.y, z);
      uv.push(j / radial, ring.y / height);
      if (gradient) {
        const k = gradient[0] + (gradient[1] - gradient[0]) * (ring.y / height);
        col.push(k, k, k);
      }
    }
  });

  const index = [];
  // Il verso dei triangoli è deciso una volta sola controllando una faccia laterale.
  const probe = (i0, i1, i2, wanted) => {
    const p = (i) => new THREE.Vector3(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
    const n0 = new THREE.Vector3().subVectors(p(i1), p(i0)).cross(new THREE.Vector3().subVectors(p(i2), p(i0)));
    return n0.dot(wanted) >= 0;
  };
  const q0 = steps * radial; // anello al termine del raccordo inferiore (parete verticale)
  const sideFlip = !probe(q0, q0 + 1, q0 + radial, new THREE.Vector3(pos[q0 * 3], 0, pos[q0 * 3 + 2]));
  for (let r = 0; r < rings.length - 1; r++) {
    for (let j = 0; j < radial; j++) {
      const j2 = (j + 1) % radial;
      const i00 = r * radial + j;
      const i01 = r * radial + j2;
      const i10 = (r + 1) * radial + j;
      const i11 = (r + 1) * radial + j2;
      if (!sideFlip) index.push(i00, i01, i10, i01, i11, i10);
      else index.push(i00, i10, i01, i01, i10, i11);
    }
  }

  // Tappi piatti
  const bottomCenter = pos.length / 3;
  pos.push(0, 0, 0); uv.push(0.5, 0); if (gradient) col.push(gradient[0], gradient[0], gradient[0]);
  const topCenter = pos.length / 3;
  pos.push(0, height, 0); uv.push(0.5, 1); if (gradient) col.push(gradient[1], gradient[1], gradient[1]);
  const lastRing = (rings.length - 1) * radial;
  const bottomFlip = !probe(bottomCenter, 0, 1, new THREE.Vector3(0, -1, 0));
  const topFlip = !probe(topCenter, lastRing, lastRing + 1, new THREE.Vector3(0, 1, 0));
  for (let j = 0; j < radial; j++) {
    const j2 = (j + 1) % radial;
    if (!bottomFlip) index.push(bottomCenter, j, j2); else index.push(bottomCenter, j2, j);
    if (!topFlip) index.push(topCenter, lastRing + j, lastRing + j2); else index.push(topCenter, lastRing + j2, lastRing + j);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  if (gradient) geometry.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

function stadiumShape(w, h) {
  const r = Math.min(w, h) / 2;
  const s = new THREE.Shape();
  s.moveTo(-w / 2 + r, -h / 2);
  s.lineTo(w / 2 - r, -h / 2);
  s.absarc(w / 2 - r, 0, r, -Math.PI / 2, Math.PI / 2, false);
  s.lineTo(-w / 2 + r, h / 2);
  s.absarc(-w / 2 + r, 0, r, Math.PI / 2, Math.PI * 1.5, false);
  return s;
}

/* ------------------------------------------------------------------ texture */

function drawK(canvas) {
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 40;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(86, 48); ctx.lineTo(86, 208);
  ctx.moveTo(176, 50); ctx.lineTo(92, 132);
  ctx.moveTo(122, 104); ctx.lineTo(178, 208);
  ctx.stroke();
}

function drawLabel(canvas, text, color) {
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = color;
  ctx.font = '700 40px ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif';
  ctx.textBaseline = 'middle';
  const gap = 9;
  const widths = [...text].map((ch) => ctx.measureText(ch).width);
  const total = widths.reduce((s, w) => s + w, 0) + gap * (text.length - 1);
  let x = (canvas.width - total) / 2;
  [...text].forEach((ch, i) => { ctx.fillText(ch, x, canvas.height / 2 + 2); x += widths[i] + gap; });
}

function softShadowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(0,0,0,1)');
  grad.addColorStop(0.45, 'rgba(0,0,0,.45)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

/* ------------------------------------------------------------------ ambiente da studio */

function buildStudio(theme) {
  const dark = theme === 'dark';
  const k = dark ? 0.8 : 1;
  const s = new THREE.Scene();
  s.add(new THREE.Mesh(
    new THREE.BoxGeometry(18, 14, 18),
    new THREE.MeshBasicMaterial({ color: new THREE.Color().setScalar(dark ? 0.05 : 0.46), side: THREE.BackSide })
  ));
  const panel = (w, h, position, intensity, tint = 0xffffff) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(tint).multiplyScalar(intensity), side: THREE.DoubleSide })
    );
    m.position.set(...position);
    m.lookAt(0, 0, 0);
    s.add(m);
  };
  panel(1.7, 10, [-6.5, 1, 2.8], 7.5 * k);                 // striscia sinistra
  panel(1.1, 10, [6.8, 1, 1.4], 5 * k, 0xe6f3ff);          // striscia destra, leggermente fredda
  panel(8, 8, [0, 8, 0.5], 3.4 * k);                       // luce zenitale
  panel(9, 1.1, [0, 0.4, -7.5], 4.2 * k, 0xe4ffe8);        // taglio posteriore verdino
  panel(12, 4, [0, -1, 8], 0.9 * k);                       // riempimento frontale
  return s;
}

const THEME_RIG = {
  light: { envIntensity: 1.0, key: 1.0, shadow: 0.26 },
  dark:  { envIntensity: 1.05, key: 0.7, shadow: 0.6 }
};

/* ------------------------------------------------------------------ montaggio */

export async function mountDeviceScene(canvas, initialConfig = {}, options = {}) {
  const snapshot = Boolean(options.snapshot);
  const STAGE_LIFT = snapshot ? 0 : STAGE_LIFT_DEFAULT;
  if (!canvas || (!snapshot && !canvas.isConnected)) return null;

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  } catch (error) {
    console.warn('WebGL non disponibile: resta attivo il modello di ripiego.', error);
    return null;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1;
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 60);

  let theme = options.theme === 'dark' ? 'dark' : 'light';
  let config = { deviceType: 'Kiwi Go', baseColor: 'Silver', taste: 'Mint', ...initialConfig };

  /* ambiente (riflessi) */
  const pmrem = new THREE.PMREMGenerator(renderer);
  let envTarget = null;
  function applyEnvironment() {
    const studio = buildStudio(theme);
    const next = pmrem.fromScene(studio, 0.03);
    studio.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
    envTarget?.dispose();
    envTarget = next;
    scene.environment = next.texture;
    scene.environmentIntensity = THEME_RIG[theme].envIntensity;
  }
  applyEnvironment();

  const keyLight = new THREE.DirectionalLight(0xffffff, THEME_RIG[theme].key);
  keyLight.position.set(2.5, 4, 5);
  scene.add(keyLight);

  /* gerarchia: tilt (inclinazione + galleggiamento) > spin (rotazione) > model */
  const tilt = new THREE.Group();
  tilt.rotation.z = -0.16;
  tilt.rotation.x = 0.05;
  scene.add(tilt);
  const spin = new THREE.Group();
  tilt.add(spin);
  const model = new THREE.Group();
  spin.add(model);

  /* ombra a terra */
  const shadowTexture = softShadowTexture();
  const shadowMaterial = new THREE.MeshBasicMaterial({ map: shadowTexture, transparent: true, opacity: THEME_RIG[theme].shadow, depthWrite: false, color: 0x000000 });
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5), shadowMaterial);
  shadow.rotation.x = -Math.PI / 2;
  scene.add(shadow);

  /* materiali persistenti */
  const baseDef = () => BASES[config.baseColor] || BASES.Silver;
  const tasteHex = () => TASTES[config.taste] || TASTES.Altro;

  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: baseDef().hex, metalness: baseDef().metalness, roughness: baseDef().roughness,
    clearcoat: 0.25, clearcoatRoughness: 0.35
  });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe9edf0, metalness: 1, roughness: 0.1 });
  const graphiteMat = new THREE.MeshStandardMaterial({ color: 0x3b4146, metalness: 0.75, roughness: 0.34 });
  const shellMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff, transparent: true, opacity: 0.2, roughness: 0.05, metalness: 0,
    clearcoat: 1, clearcoatRoughness: 0.04, depthWrite: false
  });
  // Strato di soli riflessi. Fusione personalizzata: aggiunge luce ma lascia invariata l'alpha,
  // altrimenti su un canvas trasparente l'additiva produrrebbe nero opaco.
  const glossMat = new THREE.MeshStandardMaterial({
    color: 0x000000, roughness: 0.04, metalness: 0, transparent: true, opacity: 1, depthWrite: false,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
    blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor
  });
  const liquidMat = new THREE.MeshPhysicalMaterial({
    color: tasteHex(), roughness: 0.32, metalness: 0, transparent: true, opacity: 0.92,
    emissive: new THREE.Color(tasteHex()), emissiveIntensity: 0.22, clearcoat: 0.6, clearcoatRoughness: 0.2,
    vertexColors: true, depthWrite: false
  });
  const tubeMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.42, roughness: 0.2, depthWrite: false });
  const mouthMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.28, metalness: 0, clearcoat: 0.8, clearcoatRoughness: 0.2 });
  const slotMat = new THREE.MeshBasicMaterial({ color: 0x0b0d0e });

  const kCanvas = document.createElement('canvas');
  kCanvas.width = kCanvas.height = 256;
  drawK(kCanvas);
  const kTexture = new THREE.CanvasTexture(kCanvas);
  kTexture.colorSpace = THREE.SRGBColorSpace;
  kTexture.anisotropy = 4;
  const ledMat = new THREE.MeshBasicMaterial({ map: kTexture, transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2 });

  const labelCanvas = document.createElement('canvas');
  labelCanvas.width = 256; labelCanvas.height = 64;
  const labelTexture = new THREE.CanvasTexture(labelCanvas);
  labelTexture.colorSpace = THREE.SRGBColorSpace;
  labelTexture.anisotropy = 4;
  const labelMat = new THREE.MeshBasicMaterial({ map: labelTexture, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });

  /* colori animati verso il bersaglio */
  const targets = {
    body: new THREE.Color(baseDef().hex), metalness: baseDef().metalness, roughness: baseDef().roughness,
    taste: new THREE.Color(tasteHex())
  };
  const white = new THREE.Color(0xffffff);
  const tmpColor = new THREE.Color();
  let led = 0.2;           // 0 = spento, 1 = acceso
  let podKick = 0;         // rimbalzo quando cambia la configurazione
  let ledOff = new THREE.Color(0x777777);
  const ledOn = new THREE.Color(0x4dff6a);

  function luminance(hex) { const c = new THREE.Color(hex); return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b; }
  function paintDecals() {
    const light = luminance(baseDef().hex) > 0.34;
    ledOff = new THREE.Color(light ? 0x3a4046 : 0xb9c0c5);
    drawLabel(labelCanvas, config.deviceType === 'Kiwi Go+' ? 'GO+' : 'GO', light ? 'rgba(20,26,30,.62)' : 'rgba(235,240,243,.6)');
    labelTexture.needsUpdate = true;
  }

  function applyTasteColors(immediate) {
    const t = targets.taste;
    const set = (target, source) => { if (immediate) target.copy(source); else target.lerp(source, 0.2); };
    set(liquidMat.color, t);
    set(liquidMat.emissive, t);
    set(shellMat.color, tmpColor.copy(t).lerp(white, 0.5));
    set(mouthMat.color, tmpColor.copy(t).lerp(white, 0.5));
  }

  /* geometrie ricostruibili (cambia con il modello) */
  const disposables = [];
  let total = 2.5;
  let podCenterY = 1.9;
  let podGroup = null;

  function buildModel() {
    model.children.slice().forEach((child) => model.remove(child));
    disposables.splice(0).forEach((g) => g.dispose());
    const add = (geometry, material, parent = model, order = 0) => {
      disposables.push(geometry);
      const mesh = new THREE.Mesh(geometry, material);
      mesh.renderOrder = order;
      parent.add(mesh);
      return mesh;
    };

    const plus = config.deviceType === 'Kiwi Go+';
    const A = 0.23, B = 0.125;
    const bodyH = plus ? 1.74 : 1.58;

    // Corpo
    add(buildLoft({ a: A, b: B, n: 3.1, height: bodyH, fb: 0.045, ft: 0.04 }), bodyMat);
    // Anello cromato alla bocca del corpo
    const collar = add(buildLoft({ a: A + 0.003, b: B + 0.003, n: 3.1, height: 0.03, fb: 0.01, ft: 0.01, steps: 5 }), chromeMat);
    collar.position.y = bodyH - 0.03;

    // LED / logo K e sigla modello
    const ledGeometry = new THREE.PlaneGeometry(0.19, 0.19);
    disposables.push(ledGeometry);
    const ledMesh = new THREE.Mesh(ledGeometry, ledMat);
    ledMesh.position.set(0, bodyH * 0.42, B + 0.0012);
    ledMesh.renderOrder = 5;
    model.add(ledMesh);
    const labelGeometry = new THREE.PlaneGeometry(0.2, 0.05);
    disposables.push(labelGeometry);
    const label = new THREE.Mesh(labelGeometry, labelMat);
    label.position.set(0, 0.2, B + 0.0012);
    label.renderOrder = 5;
    model.add(label);

    // Pod
    const pa = 0.212, pb = 0.109, podH = 0.62;
    podGroup = new THREE.Group();
    podGroup.position.y = bodyH - 0.006;
    model.add(podGroup);

    add(buildLoft({ a: pa + 0.004, b: pb + 0.004, n: 2.9, height: 0.045, fb: 0.01, ft: 0.01, steps: 4 }), graphiteMat, podGroup);

    const podBase = 0.05;
    const liquidH = podH * 0.8;
    const liquid = add(buildLoft({ a: pa - 0.024, b: pb - 0.022, n: 2.7, height: liquidH, fb: 0.03, ft: 0.02, steps: 6, gradient: [0.72, 1] }), liquidMat, podGroup, 1);
    liquid.position.y = podBase + 0.012;
    const tube = add(new THREE.CylinderGeometry(0.026, 0.026, podH - 0.06, 24), tubeMat, podGroup, 2);
    tube.position.y = podBase + (podH - 0.06) / 2 + 0.015;
    const coil = add(new THREE.CylinderGeometry(0.05, 0.05, 0.075, 24), graphiteMat, podGroup, 2);
    coil.position.y = podBase + 0.05;

    const shellGeometry = buildLoft({ a: pa, b: pb, n: 2.8, height: podH, fb: 0.03, ft: 0.07, steps: 8 });
    const shell = add(shellGeometry, shellMat, podGroup, 3);
    shell.position.y = podBase;
    const gloss = new THREE.Mesh(shellGeometry, glossMat);
    gloss.position.y = podBase;
    gloss.renderOrder = 4;
    podGroup.add(gloss);

    // Bocchino
    const mouth = add(buildLoft({ a: 0.118, b: 0.06, n: 2.4, height: 0.16, fb: 0.03, ft: 0.06, steps: 7, radial: 72 }), mouthMat, podGroup, 0);
    mouth.position.y = podBase + podH - 0.04;
    const slotGeometry = new THREE.ShapeGeometry(stadiumShape(0.1, 0.022), 16);
    disposables.push(slotGeometry);
    const slot = new THREE.Mesh(slotGeometry, slotMat);
    slot.rotation.x = -Math.PI / 2;
    slot.position.y = podBase + podH - 0.04 + 0.16 + 0.0008;
    podGroup.add(slot);

    total = bodyH + podBase + podH + 0.12;
    podCenterY = bodyH + podBase + podH * 0.5;
    model.position.y = -total / 2;
    paintDecals();
    fit();
  }

  /* ------------------------------------------------------------ camera e viste */
  let baseDist = 6;
  const view = { zoom: 1, targetY: 0, zoomTarget: 1, targetYTarget: 0, focus: 0, focusTarget: 0 };
  let rot = 0.55;
  let rotTarget = null;
  let vel = 0;
  let lastInteraction = -10;
  const isReduced = reducedMotion();
  const clock = new THREE.Clock();

  function fit() {
    const w = options.size?.[0] || Math.max(1, canvas.clientWidth || canvas.parentElement?.clientWidth || 320);
    const h = options.size?.[1] || Math.max(1, canvas.clientHeight || canvas.parentElement?.clientHeight || 380);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    const t = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
    const distV = (total * (snapshot ? 1.1 : 1.36)) / 2 / t;
    const distH = (snapshot ? 0.95 : 1.15 * 1.35) / 2 / (t * camera.aspect);
    baseDist = Math.max(distV, distH);
    shadow.position.y = -total / 2 - 0.2 + STAGE_LIFT;
  }

  const VIEWS = {
    full:    () => ({ zoom: 1, y: 0, rot: 0.55 }),
    pod:     () => ({ zoom: 0.5, y: 0, rot: 0.3, focus: 1 }),
    profile: () => ({ zoom: 1, y: 0, rot: Math.PI / 2 })
  };
  function setView(name) {
    const v = (VIEWS[name] || VIEWS.full)();
    view.zoomTarget = v.zoom;
    view.targetYTarget = v.y;
    view.focusTarget = v.focus || 0;
    const k = Math.round((rot - v.rot) / TAU); // angolo equivalente più vicino
    rotTarget = v.rot + k * TAU;
    vel = 0;
    lastInteraction = clock.elapsedTime;
    if (isReduced) { view.zoom = view.zoomTarget; view.targetY = view.targetYTarget; view.focus = view.focusTarget; rot = rotTarget; rotTarget = null; }
  }

  /* ------------------------------------------------------------ interazione */
  canvas.style.touchAction = 'pan-y';
  canvas.style.cursor = 'grab';
  let drag = null;
  function pulse() { led = 1; podKick = 1; }
  function onPointerDown(e) {
    drag = { id: e.pointerId, y: e.clientY, lastX: e.clientX, lastT: performance.now(), t0: performance.now(), moved: 0 };
    canvas.setPointerCapture?.(e.pointerId);
    canvas.style.cursor = 'grabbing';
    rotTarget = null;
    vel = 0;
    lastInteraction = clock.elapsedTime;
  }
  function onPointerMove(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const now = performance.now();
    const dx = e.clientX - drag.lastX;
    const dt = Math.max(1, now - drag.lastT) / 1000;
    drag.moved += Math.abs(dx) + Math.abs(e.clientY - drag.y) * 0.2;
    rot += dx * 0.011;
    vel = THREE.MathUtils.lerp(vel, (dx * 0.011) / dt, 0.4);
    drag.lastX = e.clientX;
    drag.lastT = now;
    lastInteraction = clock.elapsedTime;
  }
  function onPointerUp(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const quick = performance.now() - drag.t0 < 380;
    if (drag.moved < 6 && quick) pulse();
    if (performance.now() - drag.lastT > 90) vel = 0;
    drag = null;
    canvas.style.cursor = 'grab';
    lastInteraction = clock.elapsedTime;
  }
  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerUp);

  /* ------------------------------------------------------------ ciclo di rendering */
  let frame = 0;
  let disposed = false;
  let onScreen = true;
  const lookAt = new THREE.Vector3();
  const focusPoint = new THREE.Vector3();

  function tick() {
    if (disposed) return;
    frame = 0;
    if (!snapshot) {
      if (document.hidden || !onScreen) return;
      frame = requestAnimationFrame(tick);
    }

    const dt = Math.min(0.05, clock.getDelta());
    const t = clock.elapsedTime;

    // colori e finitura verso il bersaglio
    const f = 1 - Math.exp(-9 * dt);
    bodyMat.color.lerp(targets.body, f);
    bodyMat.metalness += (targets.metalness - bodyMat.metalness) * f;
    bodyMat.roughness += (targets.roughness - bodyMat.roughness) * f;
    applyTasteColors(false);

    // rotazione
    if (drag) {
      // comanda l'utente
    } else if (rotTarget !== null) {
      rot = THREE.MathUtils.damp(rot, rotTarget, 5, dt);
      if (Math.abs(rot - rotTarget) < 0.002) { rot = rotTarget; rotTarget = null; }
    } else {
      rot += vel * dt;
      vel *= Math.exp(-3.2 * dt);
      const idle = t - lastInteraction > 3.2;
      if (idle && !isReduced && Math.abs(vel) < 0.08) rot += 0.32 * dt;
    }
    spin.rotation.y = rot;

    // zoom e punto di mira
    view.zoom = THREE.MathUtils.damp(view.zoom, view.zoomTarget, 5, dt);
    view.targetY = THREE.MathUtils.damp(view.targetY, view.targetYTarget, 5, dt);
    view.focus = THREE.MathUtils.damp(view.focus, view.focusTarget, 5, dt);
    // punto di mira: centro del pod in coordinate mondo (segue inclinazione e rotazione)
    spin.rotation.y = rot;
    tilt.updateMatrixWorld(true);
    focusPoint.set(0, podCenterY + 0.02, 0);
    model.localToWorld(focusPoint);
    const dist = baseDist * view.zoom;
    lookAt.set(focusPoint.x * view.focus, view.targetY + (focusPoint.y - view.targetY) * view.focus, 0);
    camera.position.set(lookAt.x, lookAt.y + dist * 0.14, dist);
    camera.lookAt(lookAt);

    // galleggiamento, LED e rimbalzo del pod
    const bob = isReduced ? 0 : Math.sin(t * 1.15) * 0.025;
    tilt.position.y = bob + STAGE_LIFT;
    shadowMaterial.opacity = THEME_RIG[theme].shadow * (1 - bob * 3.2);
    const s = 1 - bob * 1.6;
    shadow.scale.set(s, s, s);

    podKick = Math.max(0, podKick - dt * 2.4);
    if (podGroup) podGroup.scale.y = 1 + Math.sin(podKick * Math.PI) * 0.018;
    const idleLed = 0.2 + (isReduced ? 0 : 0.06 * Math.sin(t * 1.6));
    led = Math.max(idleLed, led - dt * 0.9);
    ledMat.color.lerpColors(ledOff, ledOn, Math.min(1, Math.max(0, (led - 0.25) / 0.75)));
    ledMat.opacity = 0.42 + 0.58 * led;

    renderer.render(scene, camera);
  }
  function start() { if (!frame && !disposed) { clock.getDelta(); frame = requestAnimationFrame(tick); } }

  const resizeObserver = new ResizeObserver(() => { if (!disposed) { fit(); renderer.render(scene, camera); } });
  const intersection = new IntersectionObserver((entries) => { onScreen = entries[0]?.isIntersecting ?? true; if (onScreen) start(); });
  const onVisibility = () => { if (!document.hidden) start(); };
  if (!snapshot) {
    resizeObserver.observe(canvas.parentElement || canvas);
    intersection.observe(canvas);
    document.addEventListener('visibilitychange', onVisibility);
  }

  applyTasteColors(true);
  buildModel();
  const first = VIEWS.full();
  rot = first.rot;
  view.zoom = view.zoomTarget = first.zoom;
  view.targetY = view.targetYTarget = first.y;
  view.focus = view.focusTarget = 0;
  let snapshotUrl = null;
  if (snapshot) {
    // Immagine statica: colori subito a regime, nessuna animazione, ombra a terra spenta.
    bodyMat.color.copy(targets.body);
    applyTasteColors(true);
    rot = 0.5;
    shadow.visible = false;
    led = 0.2;
    tick();
    snapshotUrl = canvas.toDataURL('image/png');
  } else {
    start();
  }

  /* ------------------------------------------------------------ API */
  const api = {
    update(next = {}) {
      if (disposed) return;
      const rebuild = next.deviceType && next.deviceType !== config.deviceType;
      config = { ...config, ...next };
      const base = baseDef();
      targets.body.set(base.hex);
      targets.metalness = base.metalness;
      targets.roughness = base.roughness;
      targets.taste.set(tasteHex());
      if (rebuild) buildModel(); else paintDecals();
      pulse();
    },
    setTheme(next) {
      if (disposed || (next !== 'light' && next !== 'dark') || next === theme) return;
      theme = next;
      applyEnvironment();
      keyLight.intensity = THEME_RIG[theme].key;
    },
    setView,
    dispose() {
      if (disposed) return;
      disposed = true;
      if (frame) cancelAnimationFrame(frame);
      resizeObserver.disconnect();
      intersection.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerUp);
      disposables.forEach((g) => g.dispose());
      [bodyMat, chromeMat, graphiteMat, shellMat, glossMat, liquidMat, tubeMat, mouthMat, slotMat, ledMat, labelMat, shadowMaterial].forEach((m) => m.dispose());
      [kTexture, labelTexture, shadowTexture].forEach((tex) => tex.dispose());
      shadow.geometry.dispose();
      envTarget?.dispose();
      pmrem.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    }
  };
  if (snapshot) { api.dispose(); return snapshotUrl; }
  return api;
}
