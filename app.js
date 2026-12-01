/* ============================================================
   성주희 · 반도체 FAB 33년 — 히어로 3D 씬
   Three.js (r170) · 순수 ESM, 빌드 도구 없음
   UI(탭·패널)는 ui.js가 담당하고, 여기서는 3D만 다룹니다.
   ============================================================ */

const CAPS = window.__CAPS || [];
const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const IS_SMALL = () => window.innerWidth < 720;

/* ============================================================
   3D
   ============================================================ */
const canvas = document.getElementById('wafer-canvas');
const stageFrame = document.getElementById('stageFrame');
const nodeLabels = Array.prototype.slice.call(document.querySelectorAll('.node-label'));
const labelSize = nodeLabels.map(() => ({ w: 96, h: 30 }));

async function boot() {
  let THREE, OrbitControls;
  try {
    THREE = await import('three');
    ({ OrbitControls } = await import('three/addons/controls/OrbitControls.js'));
  } catch (err) {
    console.warn('[3D] 모듈을 불러오지 못했습니다.', err);
    document.body.classList.add('no-3d');
    return;
  }

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, IS_SMALL() ? 1.8 : 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
  } catch (e) {
    console.warn('[3D] WebGL 초기화 실패', e);
    document.body.classList.add('no-3d');
    return;
  }
  document.body.classList.add('has-3d');

  /* ---------- 환경 맵 ---------- */
  function buildEnv() {
    const c = document.createElement('canvas');
    c.width = 1024; c.height = 512;
    const ctx = c.getContext('2d');
    // 어두운 스튜디오 — 표면은 어두운 거울, 지평선에 얇은 광원 띠
    const g = ctx.createLinearGradient(0, 0, 0, 512);
    g.addColorStop(0.00, '#101a26');
    g.addColorStop(0.14, '#172536');
    g.addColorStop(0.26, '#28405a');
    g.addColorStop(0.34, '#a8c2d9');
    g.addColorStop(0.40, '#eef8ff');
    g.addColorStop(0.44, '#7e95ad');
    g.addColorStop(0.468, '#ffffff');
    g.addColorStop(0.50, '#5b7390');
    g.addColorStop(0.58, '#1d2f44');
    g.addColorStop(0.72, '#080f19');
    g.addColorStop(1.00, '#03050a');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 1024, 512);

    // 수직 광원 바 — 표면에 반사 스트라이프를 만든다
    const bars = [
      [80, 0.22, 0.66, 'rgba(235,248,255,0.85)', 46],
      [280, 0.26, 0.60, 'rgba(120,225,255,0.7)', 30],
      [520, 0.30, 0.62, 'rgba(210,235,255,0.4)', 18],
      [700, 0.28, 0.58, 'rgba(240,195,130,0.55)', 26],
      [880, 0.24, 0.60, 'rgba(130,180,255,0.45)', 22]
    ];
    ctx.filter = 'blur(10px)';
    bars.forEach(([x, v0, v1, col, w]) => {
      const grd = ctx.createLinearGradient(x - w, 0, x + w, 0);
      grd.addColorStop(0, 'rgba(0,0,0,0)');
      grd.addColorStop(0.5, col);
      grd.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grd;
      ctx.fillRect(x - w, v0 * 512, w * 2, (v1 - v0) * 512);
    });
    ctx.filter = 'none';

    const tex = new THREE.CanvasTexture(c);
    tex.mapping = THREE.EquirectangularReflectionMapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    const rt = pmrem.fromEquirectangular(tex);
    pmrem.dispose(); tex.dispose();
    return rt.texture;
  }

  const scene = new THREE.Scene();
  scene.environment = buildEnv();

  const camera = new THREE.PerspectiveCamera(IS_SMALL() ? 48 : 37, 1, 0.1, 240);
  const HOME = {
    pos: new THREE.Vector3(0, IS_SMALL() ? 7.9 : 6.9, IS_SMALL() ? 15.6 : 14.0),
    tgt: new THREE.Vector3(0, 0.75, 0)
  };
  camera.position.copy(HOME.pos);

  const controls = new OrbitControls(camera, canvas);
  controls.target.copy(HOME.tgt);
  controls.enablePan = false;
  controls.enableDamping = true;
  controls.dampingFactor = 0.065;
  controls.rotateSpeed = 0.55;
  controls.zoomSpeed = 0.65;
  controls.minDistance = 8.2;
  controls.maxDistance = 30;
  controls.minPolarAngle = 0.3;
  controls.maxPolarAngle = 1.45;
  controls.update();

  /* ---------- 텍스처 ---------- */
  function radialTexture(inner, mid, size = 256) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    g.addColorStop(0, inner);
    g.addColorStop(0.4, mid);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, size, size);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }
  const glowTex = radialTexture('rgba(255,255,255,0.98)', 'rgba(190,235,255,0.24)');
  const dotTex = radialTexture('rgba(255,255,255,1)', 'rgba(170,225,255,0.3)', 64);

  /* ---------- 루트 ---------- */
  const root = new THREE.Group();
  scene.add(root);

  // 뒤편 아우라
  const aura = new THREE.Sprite(new THREE.SpriteMaterial({
    map: radialTexture('rgba(60,130,200,0.45)', 'rgba(30,90,170,0.12)'),
    transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false
  }));
  aura.scale.setScalar(30);
  aura.position.set(0, 1, -6);
  root.add(aura);

  const waferGroup = new THREE.Group();
  waferGroup.rotation.x = -0.05;
  root.add(waferGroup);

  const R = 5.0;
  const TH = 0.3;
  const TOP = TH / 2;

  // 무지개 회절 텍스처 (얇은 막 간섭)
  function rainbowTexture() {
    const s = 512;
    const c = document.createElement('canvas');
    c.width = c.height = s;
    const ctx = c.getContext('2d');
    const grd = ctx.createConicGradient ? ctx.createConicGradient(0, s / 2, s / 2) : ctx.createLinearGradient(0, 0, s, s);
    [
      [0.0, 'rgba(120,235,255,1)'],
      [0.13, 'rgba(150,175,255,0.85)'],
      [0.26, 'rgba(228,150,235,0.65)'],
      [0.40, 'rgba(255,205,140,0.9)'],
      [0.54, 'rgba(120,235,255,0.95)'],
      [0.68, 'rgba(180,255,225,0.8)'],
      [0.82, 'rgba(255,180,200,0.6)'],
      [1.0, 'rgba(120,235,255,1)']
    ].forEach(([p, col]) => grd.addColorStop(p, col));
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, s, s);
    const vg = ctx.createRadialGradient(s / 2, s / 2, s * 0.1, s / 2, s / 2, s / 2);
    vg.addColorStop(0, 'rgba(0,0,0,0.96)');
    vg.addColorStop(0.66, 'rgba(0,0,0,0.5)');
    vg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, s, s);
    ctx.globalCompositeOperation = 'source-over';
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }
  const rainbowTex = rainbowTexture();

  /* ---------- 웨이퍼 본체 ---------- */
  const waferMat = new THREE.MeshPhysicalMaterial({
    color: 0x8ba1b6,
    metalness: 1.0,
    roughness: 0.05,
    clearcoat: 1.0,
    clearcoatRoughness: 0.02,
    iridescence: 1.0,
    iridescenceIOR: 2.0,
    iridescenceThicknessRange: [80, 1100],
    envMapIntensity: 1.7
  });
  const sideMat = new THREE.MeshStandardMaterial({
    color: 0x4c6076, metalness: 1.0, roughness: 0.26, envMapIntensity: 1.0
  });
  const wafer = new THREE.Mesh(
    new THREE.CylinderGeometry(R, R, TH, 180, 1),
    [sideMat, waferMat, sideMat]
  );
  waferGroup.add(wafer);

  // 가장자리 하이라이트
  const edgeTop = new THREE.Mesh(
    new THREE.TorusGeometry(R - 0.006, 0.012, 8, 260),
    new THREE.MeshBasicMaterial({ color: 0xc8ecff, transparent: true, opacity: 0.45 })
  );
  edgeTop.rotation.x = Math.PI / 2;
  edgeTop.position.y = TOP;
  waferGroup.add(edgeTop);

  const edgeGlow = new THREE.Mesh(
    new THREE.TorusGeometry(R + 0.02, 0.05, 8, 260),
    new THREE.MeshBasicMaterial({ color: 0x62e4ff, transparent: true, opacity: 0.14, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  edgeGlow.rotation.x = Math.PI / 2;
  waferGroup.add(edgeGlow);

  // 노치
  const notch = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, TH * 1.04, 0.14),
    new THREE.MeshStandardMaterial({ color: 0x060b14, metalness: 0.7, roughness: 0.45 })
  );
  notch.position.set(0, 0, -R + 0.03);
  waferGroup.add(notch);

  // 다이 패턴
  const PITCH = 0.34;

  // 다이 윗면 베벨 노멀맵 — 낱개 다이가 각각 빛을 다르게 받게 한다
  function dieNormalMap() {
    const s = 64;
    const c = document.createElement('canvas');
    c.width = c.height = s;
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(s, s);
    const bev = 9;
    const height = (x, z) => {
      const d = Math.min(x, z, s - 1 - x, s - 1 - z);
      const t = Math.min(d / bev, 1);
      return t * t * (3 - 2 * t);
    };
    for (let z = 0; z < s; z++) {
      for (let x = 0; x < s; x++) {
        const hL = height(Math.max(x - 1, 0), z), hR = height(Math.min(x + 1, s - 1), z);
        const hD = height(x, Math.max(z - 1, 0)), hU = height(x, Math.min(z + 1, s - 1));
        let nx = (hL - hR) * 2.2, ny = (hD - hU) * 2.2, nz = 1;
        const len = Math.hypot(nx, ny, nz);
        nx /= len; ny /= len; nz /= len;
        const i = (z * s + x) * 4;
        img.data[i] = (nx * 0.5 + 0.5) * 255;
        img.data[i + 1] = (ny * 0.5 + 0.5) * 255;
        img.data[i + 2] = (nz * 0.5 + 0.5) * 255;
        img.data[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  }
  const dieNrm = dieNormalMap();

  const dieGeo = new THREE.BoxGeometry(PITCH * 0.94, 0.016, PITCH * 0.94);
  const dieMat = new THREE.MeshStandardMaterial({
    color: 0xffffff, metalness: 0.95, roughness: 0.17,
    normalMap: dieNrm, normalScale: new THREE.Vector2(0.7, 0.7),
    envMapIntensity: 1.05
  });
  const positions = [];
  const lim = Math.ceil(R / PITCH);
  for (let ix = -lim; ix <= lim; ix++) {
    for (let iz = -lim; iz <= lim; iz++) {
      const x = ix * PITCH, z = iz * PITCH;
      if (Math.hypot(x, z) < R - 0.26) positions.push([x, z]);
    }
  }
  const dies = new THREE.InstancedMesh(dieGeo, dieMat, positions.length);
  const dummy = new THREE.Object3D();
  const col = new THREE.Color();
  const SWEEP = new THREE.Vector2(-0.82, 0.57).normalize(); // 대각선 광원 방향
  positions.forEach(([x, z], i) => {
    dummy.position.set(x, TOP + 0.009, z);
    dummy.rotation.set(0, (Math.random() - 0.5) * 0.03, 0);
    dummy.scale.set(1, 0.75 + Math.random() * 0.6, 1);
    dummy.updateMatrix();
    dies.setMatrixAt(i, dummy.matrix);

    const r = Math.random();
    if (r > 0.99) col.setHex(0xf4fbff);       // 계측 마크처럼 밝은 다이
    else if (r > 0.94) col.setHex(0xc4d6e6);
    else col.setHex(0xa8bccd);

    // 스튜디오 스윕: 한쪽은 밝고 반대쪽은 어둡게, 가장자리는 빛을 받아 밝게
    const dir = (x * SWEEP.x + z * SWEEP.y) / R;              // -1 .. 1
    const sweep = 0.62 + 0.55 * (0.5 + dir * 0.5);
    const rad = Math.hypot(x, z) / R;
    const edge = 1 + 0.55 * Math.pow(rad, 4);
    col.multiplyScalar((0.62 + Math.random() * 0.55) * sweep * edge * 1.15);
    dies.setColorAt(i, col);
  });
  dies.instanceMatrix.needsUpdate = true;
  if (dies.instanceColor) dies.instanceColor.needsUpdate = true;
  waferGroup.add(dies);

  // 무지개 회절 오버레이 — 가장자리로 갈수록 진해진다
  const rainbow = new THREE.Mesh(
    new THREE.CircleGeometry(R - 0.05, 128),
    new THREE.MeshBasicMaterial({
      map: rainbowTex, transparent: true, opacity: 0.1,
      blending: THREE.AdditiveBlending, depthWrite: false
    })
  );
  rainbow.rotation.x = -Math.PI / 2;
  rainbow.position.y = TOP + 0.055;
  waferGroup.add(rainbow);

  const rainbowRim = new THREE.Mesh(
    new THREE.RingGeometry(R - 0.55, R - 0.02, 160),
    new THREE.MeshBasicMaterial({
      map: rainbowTex, transparent: true, opacity: 0.4,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
    })
  );
  rainbowRim.rotation.x = -Math.PI / 2;
  rainbowRim.position.y = TOP + 0.058;
  waferGroup.add(rainbowRim);

  // 스크라이브 라인
  (function scribe() {
    const size = 1024;
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, size, size);
    const n = Math.round((R * 2) / PITCH);
    const step = size / n;
    ctx.strokeStyle = 'rgba(120,215,255,0.5)';
    ctx.lineWidth = 1.0;
    for (let i = 0; i <= n; i++) {
      const p = (i + 0.5) * step;
      ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, size); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(size, p); ctx.stroke();
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    const grid = new THREE.Mesh(
      new THREE.CircleGeometry(R - 0.16, 120),
      new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: 0.26, depthWrite: false, blending: THREE.AdditiveBlending })
    );
    grid.rotation.x = -Math.PI / 2;
    grid.position.y = TOP + 0.028;
    waferGroup.add(grid);
  })();

  // 스캔 스윕 (메트롤로지 느낌)
  const sweep = (function () {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 32;
    const ctx = c.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, 256, 0);
    g.addColorStop(0, 'rgba(120,235,255,0)');
    g.addColorStop(0.82, 'rgba(120,235,255,0.45)');
    g.addColorStop(1, 'rgba(200,250,255,0.95)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 12, 256, 8);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(R, 0.34),
      new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    m.rotation.x = -Math.PI / 2;
    m.position.set(R / 2, TOP + 0.05, 0);
    const pivot = new THREE.Group();
    pivot.position.y = 0;
    pivot.add(m);
    waferGroup.add(pivot);
    return pivot;
  })();

  // 중앙 마커
  (function marker() {
    const g = new THREE.Group();
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.5, 0.525, 72),
      new THREE.MeshBasicMaterial({ color: 0x8fe6ff, transparent: true, opacity: 0.4, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    g.add(ring);
    for (let i = 0; i < 2; i++) {
      const bar = new THREE.Mesh(
        new THREE.PlaneGeometry(1.5, 0.01),
        new THREE.MeshBasicMaterial({ color: 0xbfe9ff, transparent: true, opacity: 0.28 })
      );
      bar.rotation.x = -Math.PI / 2;
      bar.rotation.z = i * Math.PI / 2;
      g.add(bar);
    }
    g.position.y = TOP + 0.055;
    waferGroup.add(g);
  })();

  /* ---------- 궤도 링 ---------- */
  const orbitGroup = new THREE.Group();
  root.add(orbitGroup);

  const rings = [
    { r: 6.15, tube: 0.009, color: 0x62e4ff, op: 0.4, rot: [0.36, 0, -0.16], speed: 0.1 },
    { r: 6.95, tube: 0.006, color: 0xd8b673, op: 0.3, rot: [-0.22, 0, 0.3], speed: -0.07 },
    { r: 7.9, tube: 0.005, color: 0x8fd4ff, op: 0.18, rot: [0.14, 0, -0.34], speed: 0.05 }
  ].map(cfg => {
    const g = new THREE.Group();
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(cfg.r, cfg.tube, 6, 240),
      new THREE.MeshBasicMaterial({ color: cfg.color, transparent: true, opacity: cfg.op, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    ring.rotation.x = Math.PI / 2;
    g.add(ring);
    g.rotation.set(cfg.rot[0], cfg.rot[1], cfg.rot[2]);
    orbitGroup.add(g);
    return { group: g, cfg, ring };
  });

  const sparks = rings.slice(0, 2).map((r, i) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTex, color: i === 0 ? 0x9beeff : 0xf0d7a4,
      transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false
    }));
    s.scale.setScalar(0.9);
    r.group.add(s);
    return { sprite: s, radius: r.cfg.r, phase: i * Math.PI, speed: i === 0 ? 0.34 : 0.21 };
  });

  /* ---------- 파티클 ---------- */
  const particles = (function () {
    const count = IS_SMALL() ? 420 : 1400;
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(count * 3);
    const colArr = new Float32Array(count * 3);
    const c = new THREE.Color();
    for (let i = 0; i < count; i++) {
      const rad = 7 + Math.pow(Math.random(), 0.65) * 16;
      const th = Math.random() * Math.PI * 2;
      const y = (Math.random() - 0.42) * 12;
      pos[i * 3] = Math.cos(th) * rad;
      pos[i * 3 + 1] = y;
      pos[i * 3 + 2] = Math.sin(th) * rad;
      const pick = Math.random();
      if (pick > 0.92) c.setHex(0xf0d7a4);
      else if (pick > 0.55) c.setHex(0x8fe6ff);
      else c.setHex(0xd6e9ff);
      c.multiplyScalar(0.35 + Math.random() * 0.6);
      colArr[i * 3] = c.r; colArr[i * 3 + 1] = c.g; colArr[i * 3 + 2] = c.b;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colArr, 3));
    const mat = new THREE.PointsMaterial({
      size: 0.07, map: dotTex, transparent: true, opacity: 0.8,
      vertexColors: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true
    });
    const p = new THREE.Points(geo, mat);
    scene.add(p);
    return p;
  })();

  /* ---------- 노드 ---------- */
  const nodeGroup = new THREE.Group();
  root.add(nodeGroup);

  const NODE_R = 5.35;
  const nodes = CAPS.map((cap, i) => {
    const angle = (i * Math.PI / 2) + Math.PI / 7;
    const y = [1.15, 1.6, 1.25, 1.7][i];
    const pos = new THREE.Vector3(Math.cos(angle) * NODE_R, y, Math.sin(angle) * NODE_R);

    const g = new THREE.Group();
    g.position.copy(pos);
    nodeGroup.add(g);

    const accent = new THREE.Color(cap.color);
    const coreMat = new THREE.MeshPhysicalMaterial({
      color: accent,
      metalness: 0.92,
      roughness: 0.14,
      emissive: accent,
      emissiveIntensity: 0.45,
      clearcoat: 1,
      envMapIntensity: 1.6
    });
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), coreMat);
    g.add(core);

    const shell = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.4, 0),
      new THREE.MeshBasicMaterial({ color: accent, wireframe: true, transparent: true, opacity: 0.1 })
    );
    g.add(shell);

    const halo = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTex, color: accent, transparent: true, opacity: 0.5,
      blending: THREE.AdditiveBlending, depthWrite: false
    }));
    halo.scale.setScalar(2.2);
    g.add(halo);

    const ringA = new THREE.Mesh(
      new THREE.TorusGeometry(0.5, 0.0065, 6, 84),
      new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    ringA.rotation.set(Math.PI / 2.3, 0.45, 0);
    g.add(ringA);

    const ringB = new THREE.Mesh(
      new THREE.TorusGeometry(0.66, 0.0035, 6, 84),
      new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    ringB.rotation.set(-Math.PI / 3, -0.5, 0.35);
    g.add(ringB);

    // 웨이퍼 → 노드 빔
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.005, 0.02, y, 8, 1, true),
      new THREE.MeshBasicMaterial({
        color: accent, transparent: true, opacity: 0.16,
        blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
      })
    );
    beam.position.set(0, -y / 2, 0);
    g.add(beam);

    // 웨이퍼 위 펄스
    const pulse = new THREE.Mesh(
      new THREE.RingGeometry(0.2, 0.24, 56),
      new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending })
    );
    pulse.rotation.x = -Math.PI / 2;
    pulse.position.set(0, -y + TOP + 0.07, 0);
    g.add(pulse);

    return { group: g, core, shell, halo, ringA, ringB, beam, pulse, baseY: y, cap, index: i, accent };
  });

  nodes.forEach(n => { n.core.userData.nodeIndex = n.index; });
  const nodeHits = nodes.map(n => n.core);

  /* ---------- 조명 ---------- */
  scene.add(new THREE.HemisphereLight(0x93bde6, 0x040910, 0.3));

  const key = new THREE.DirectionalLight(0xeaf6ff, 3.0);
  key.position.set(7, 12, 8);
  scene.add(key);

  const rim = new THREE.DirectionalLight(0x3b82ff, 2.1);
  rim.position.set(-11, 3.5, -9);
  scene.add(rim);

  const warm = new THREE.DirectionalLight(0xffc98a, 0.7);
  warm.position.set(3, -4, -10);
  scene.add(warm);

  const orbitLight = new THREE.PointLight(0x62e4ff, 22, 30, 2.4);
  orbitLight.position.set(7.5, 3, 0);
  scene.add(orbitLight);

  const goldLight = new THREE.PointLight(0xffd9a0, 8, 24, 2.4);
  goldLight.position.set(-6, -2.5, 5);
  scene.add(goldLight);

  /* ---------- 카메라 이동 ---------- */
  const UP = new THREE.Vector3(0, 1, 0);
  let tween = null;

  function flyTo(i) {
    const node = nodes[i];
    if (!node) return;
    const world = new THREE.Vector3();
    node.group.getWorldPosition(world);
    const az = Math.atan2(world.z, world.x);
    // 노드가 있는 방향에서 바라보되, 웨이퍼 전체가 프레임에 남도록 거리 유지
    const dist = IS_SMALL() ? 17.4 : 15.2;
    const hgt = IS_SMALL() ? 9.0 : 7.8;
    const camTo = new THREE.Vector3(Math.cos(az) * dist, hgt, Math.sin(az) * dist);
    const tgtTo = new THREE.Vector3(Math.cos(az) * 1.1, 0.55, Math.sin(az) * 1.1);

    if (REDUCED) {
      camera.position.copy(camTo);
      controls.target.copy(tgtTo);
      controls.update();
      return;
    }
    tween = { t: 0, dur: 1.1, p0: camera.position.clone(), p1: camTo, t0: controls.target.clone(), t1: tgtTo };
  }

  function flyHome() {
    if (REDUCED) {
      camera.position.copy(HOME.pos);
      controls.target.copy(HOME.tgt);
      controls.update();
      return;
    }
    tween = { t: 0, dur: 1.0, p0: camera.position.clone(), p1: HOME.pos.clone(), t0: controls.target.clone(), t1: HOME.tgt.clone() };
  }

  controls.addEventListener('start', () => { tween = null; });
  window.__focusCapability = (i) => flyTo(i);

  /* ---------- 입력 ---------- */
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let down = null;

  canvas.addEventListener('pointerdown', (e) => {
    down = { x: e.clientX, y: e.clientY };
    stageFrame.classList.add('is-engaged');
  });

  canvas.addEventListener('pointerup', (e) => {
    if (!down) return;
    const dist = Math.hypot(e.clientX - down.x, e.clientY - down.y);
    down = null;
    if (dist > 8) return;

    const rect = canvas.getBoundingClientRect();
    pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);

    const hits = raycaster.intersectObjects([...nodeHits, wafer], false);
    if (!hits.length) return;
    const hit = hits[0].object;
    if (hit === wafer) { flyHome(); return; }
    const idx = hit.userData.nodeIndex;
    if (typeof idx === 'number' && typeof window.__selectCapability === 'function') window.__selectCapability(idx);
  });

  /* ---------- 리사이즈 ---------- */
  let baseFov = camera.fov;
  function resize() {
    const w = stageFrame.clientWidth;
    const h = stageFrame.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    baseFov = camera.fov;
    camera.updateProjectionMatrix();
  }
  resize();
  measureLabels();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(measureLabels);
  if ('ResizeObserver' in window) new ResizeObserver(resize).observe(stageFrame);
  window.addEventListener('resize', resize, { passive: true })
  ;

  /* ---------- 스크롤 ---------- */
  let scrollP = 0;
  const onScroll = () => {
    const vh = window.innerHeight || 1;
    scrollP = Math.min(Math.max(window.scrollY / (vh * 0.85), 0), 1);
  };
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });

  /* ---------- 보임 ---------- */
  let onScreen = true, docVisible = true;
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([en]) => { onScreen = en.isIntersecting; }, { threshold: 0.01 }).observe(stageFrame);
  }
  document.addEventListener('visibilitychange', () => { docVisible = !document.hidden; });

  /* ---------- 라벨 ---------- */
  const _v = new THREE.Vector3();
  const _p = new THREE.Vector3();
  const _s = new THREE.Vector3();

  function measureLabels() {
    nodeLabels.forEach((el, i) => {
      labelSize[i].w = el.offsetWidth || 96;
      labelSize[i].h = el.offsetHeight || 30;
    });
  }

  function placeLabels() {
    const w = stageFrame.clientWidth;
    const h = stageFrame.clientHeight;
    if (!w || !h) return;

    const pts = [];
    nodes.forEach((n, i) => {
      n.group.getWorldPosition(_v);
      _p.copy(_v).project(camera);
      const behind = _p.z > 1;
      const sx = (_p.x * 0.5 + 0.5) * w;
      const sy = (-_p.y * 0.5 + 0.5) * h;

      const vx = sx - w / 2, vy = sy - h / 2;
      const len = Math.hypot(vx, vy) || 1;
      const off = 38;
      const px = sx + (vx / len) * off;
      const py = sy + (vy / len) * off;

      const pad = 8;
      const halfW = labelSize[i].w / 2 + pad;
      const halfH = labelSize[i].h / 2 + pad;
      pts.push({
        i, behind,
        x: Math.min(Math.max(px, halfW), w - halfW),
        y: Math.min(Math.max(py, halfH), h - halfH),
        halfW, halfH
      });
    });

    // 라벨끼리 겹치면 서로 밀어낸다
    for (let iter = 0; iter < 6; iter++) {
      for (let a = 0; a < pts.length; a++) {
        for (let b = a + 1; b < pts.length; b++) {
          const A = pts[a], B = pts[b];
          if (A.behind || B.behind) continue;
          const dx = B.x - A.x, dy = B.y - A.y;
          const ox = A.halfW + B.halfW - Math.abs(dx);
          const oy = A.halfH + B.halfH - Math.abs(dy);
          if (ox > 0 && oy > 0) {
            if (ox / (A.halfW + B.halfW) > oy / (A.halfH + B.halfH)) {
              const push = (ox / 2) * (dx >= 0 ? 1 : -1);
              A.x -= push; B.x += push;
            } else {
              const push = (oy / 2) * (dy >= 0 ? 1 : -1);
              A.y -= push; B.y += push;
            }
          }
        }
      }
      pts.forEach(p => {
        p.x = Math.min(Math.max(p.x, p.halfW), w - p.halfW);
        p.y = Math.min(Math.max(p.y, p.halfH), h - p.halfH);
      });
    }

    pts.forEach(p => {
      const el = nodeLabels[p.i];
      if (!el) return;
      el.style.transform = `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0) translate(-50%, -50%)`;
      el.style.opacity = p.behind ? '0' : '1';
      el.style.pointerEvents = p.behind ? 'none' : 'auto';
    });
  }

  /* ---------- 루프 ---------- */
  const clock = new THREE.Clock();
  let t = 0;
  let fovNow = camera.fov;
  let active = window.__activeCap || 0;

  function frame() {
    requestAnimationFrame(frame);
    if (!onScreen || !docVisible) return;

    const dt = Math.min(clock.getDelta(), 0.05);
    t += dt;
    active = window.__activeCap || 0;

    if (!REDUCED) {
      waferGroup.rotation.y += dt * 0.075;
      orbitGroup.rotation.y -= dt * 0.04;
      particles.rotation.y += dt * 0.006;
      sweep.rotation.y -= dt * 0.55;

      sparks.forEach(s => {
        const a = t * s.speed + s.phase;
        s.sprite.position.set(Math.cos(a) * s.radius, 0, Math.sin(a) * s.radius);
        s.sprite.material.opacity = 0.5 + Math.sin(t * 2 + s.phase) * 0.28;
      });

      rings.forEach(r => { r.group.rotation.y += dt * r.cfg.speed * 0.1; });

      orbitLight.position.set(Math.cos(t * 0.32) * 8.5, 3 + Math.sin(t * 0.46) * 1.5, Math.sin(t * 0.32) * 8.5);
      aura.material.opacity = 0.46 + Math.sin(t * 0.5) * 0.08;
    }

    nodes.forEach((n, i) => {
      const isActive = i === active;
      const bob = Math.sin(t * 0.9 + i * 1.7) * 0.07;
      n.group.position.y = n.baseY + bob;
      n.core.rotation.y += dt * (isActive ? 0.8 : 0.32);
      n.core.rotation.x += dt * 0.12;
      n.shell.rotation.y -= dt * 0.25;
      n.shell.rotation.z += dt * 0.1;
      const sc = isActive ? 1.3 : 1;
      n.group.scale.lerp(_s.set(sc, sc, sc), 0.08);
      n.halo.material.opacity = (isActive ? 0.5 : 0.28) + Math.sin(t * 1.5 + i) * 0.06;
      n.ringA.rotation.z += dt * (isActive ? 0.85 : 0.32);
      n.ringB.rotation.y -= dt * (isActive ? 0.6 : 0.2);
      const p = (t * 0.5 + i * 0.42) % 1;
      n.pulse.scale.setScalar(1 + p * 2.6);
      n.pulse.material.opacity = (1 - p) * (isActive ? 0.55 : 0.24);
      n.beam.material.opacity = (isActive ? 0.3 : 0.13) + Math.sin(t * 1.5 + i) * 0.04;
    });

    // 스크롤 반응
    const fovTarget = baseFov + scrollP * 6;
    if (Math.abs(fovTarget - fovNow) > 0.01) {
      fovNow += (fovTarget - fovNow) * 0.1;
      camera.fov = fovNow;
      camera.updateProjectionMatrix();
    }
    waferGroup.position.y = -scrollP * 0.6;
    nodeGroup.position.y = -scrollP * 0.6;
    orbitGroup.position.y = -scrollP * 0.6;
    waferGroup.rotation.x = -0.05 - scrollP * 0.16;

    if (tween) {
      tween.t += dt;
      const k = Math.min(tween.t / tween.dur, 1);
      const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      camera.position.lerpVectors(tween.p0, tween.p1, e);
      controls.target.lerpVectors(tween.t0, tween.t1, e);
      if (k >= 1) tween = null;
    }

    controls.update();
    placeLabels();
    renderer.render(scene, camera);
  }

  // 초기 진입: 살짝 멀리서 다가오기
  if (!REDUCED) {
    const start = HOME.pos.clone().multiplyScalar(1.22).add(new THREE.Vector3(0, 1.6, 0));
    camera.position.copy(start);
    tween = { t: 0, dur: 1.5, p0: start, p1: HOME.pos.clone(), t0: controls.target.clone(), t1: HOME.tgt.clone() };
  }

  frame();
}

boot().catch(err => {
  console.warn('[3D] 초기화 중 오류', err);
  document.body.classList.add('no-3d');
});

window.addEventListener('orientationchange', () => setTimeout(() => window.dispatchEvent(new Event('resize')), 250));
