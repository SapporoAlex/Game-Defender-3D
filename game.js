// Defender: Hold the Line — Level 1 vertical slice.
// Third-person squad defence: you + AI soldiers hold a firing line against waves of attackers.
// Coordinates: X right, Y up, Z toward the player's base. Enemies spawn at -Z and march to +Z.
(() => {
  "use strict";

  // ------------------------------------------------------------------ config
  const LINE_Z = 45; // enemies that reach this z breach the line
  const FIELD_X = 72; // playable half-width
  const SPAWN_Z = [-150, -190];
  const PLAYER_START = { x: 0, z: 14 };
  const MAX_SQUAD = 8;
  const GRAVITY_PARTICLE = 18;

  const ENEMY_TYPES = {
    rifle: { hp: 70, speed: 3.7, range: 55, dmg: 10, rate: 0.5, spread: 0.045, scale: 1, breach: 1, burst: true },
    runner: { hp: 40, speed: 6.4, range: 0, dmg: 14, rate: 0.7, spread: 0, scale: 0.95, breach: 1, melee: true },
    heavy: { hp: 260, speed: 2.1, range: 65, dmg: 14, rate: 0.28, spread: 0.05, scale: 1.22, breach: 3 },
    commander: { hp: 1700, speed: 1.7, range: 85, dmg: 16, rate: 0.2, spread: 0.035, scale: 1.9, breach: 12, boss: true },
    rpg: { hp: 90, speed: 3.1, range: 75, dmg: 8, vehMul: 7, rocket: true, rate: 2.4, spread: 0.03, scale: 1, breach: 1, burst: true, splash: 22 },
    warlord: { hp: 3200, speed: 1.6, range: 90, dmg: 18, vehMul: 3, rate: 0.18, spread: 0.035, scale: 2.1, breach: 15, boss: true, splash: 30 },
    tankE: { hp: 900, speed: 2.4, range: 95, dmg: 30, splash: 45, vehMul: 2.5, rocket: true, rate: 2.2, spread: 0.02, scale: 1.2, r: 2.3, h: 2.4, vehicle: true, armor: 0.15, breach: 6 },
    overlord: { hp: 3200, speed: 1.4, range: 110, dmg: 36, splash: 60, vehMul: 2.2, rocket: true, rate: 1.5, spread: 0.02, scale: 1.6, r: 3.6, h: 3.8, vehicle: true, armor: 0.12, modelScale: 1.6, boss: true, breach: 20 }
  };

  const LEVELS = [
    {
      name: "Level 1 — Field", theme: "field", lineHp: 20, squadStart: 5, reinforcements: 2, vehicle: null, drones: false, bossName: "COMMANDER",
      waves: [
        { rifle: 8 },
        { rifle: 10, runner: 4 },
        { rifle: 12, runner: 6, heavy: 1 },
        { rifle: 12, runner: 8, heavy: 2 },
        { rifle: 14, runner: 8, heavy: 3 }
      ],
      boss: { commander: 1, rifle: 8, heavy: 1 }
    },
    {
      name: "Level 2 — Mud", theme: "mud", lineHp: 25, squadStart: 6, reinforcements: 2, vehicle: "apc", drones: false, bossName: "WARLORD",
      waves: [
        { rifle: 10, runner: 4 },
        { rifle: 12, runner: 6, rpg: 2 },
        { rifle: 12, runner: 8, heavy: 2 },
        { rifle: 14, runner: 6, heavy: 2, rpg: 4 },
        { rifle: 16, runner: 10, heavy: 3, rpg: 4 },
        { rifle: 16, runner: 10, heavy: 4, rpg: 6 }
      ],
      boss: { warlord: 1, rifle: 10, heavy: 2, rpg: 4 }
    },
    {
      name: "Level 3 — Snow", theme: "snow", lineHp: 30, squadStart: 6, reinforcements: 2, vehicle: "tank", drones: true, bossName: "OVERLORD",
      waves: [
        { rifle: 12, runner: 6, heavy: 1 },
        { rifle: 12, runner: 6, rpg: 4, heavy: 2 },
        { rifle: 10, rpg: 4, heavy: 2, tankE: 1 },
        { rifle: 14, runner: 8, rpg: 4, tankE: 2 },
        { rifle: 14, runner: 8, heavy: 4, rpg: 6, tankE: 2 },
        { rifle: 16, runner: 10, heavy: 4, rpg: 6, tankE: 3 }
      ],
      boss: { overlord: 1, tankE: 2, rifle: 10, heavy: 3, rpg: 4 }
    }
  ];
  let LEVEL = LEVELS[0];

  const THEMES = {
    field: {
      fog: 0xc9dcec, fogN: 90, fogF: 340, skyTop: 0x3f78c4, hemiSky: 0xdbeaff, hemiGround: 0x586b3a, hemiI: 0.9, sunC: 0xfff0d0, sunI: 2.0, exposure: 1.05,
      base: "#5d8b3b", speckle: ["#4f7d33", "#6b9a42", "#7aa84a", "#5a8537", "#6f8f3c", "#8aa84f", "#486f2e"], flowers: true,
      trees: 150, leaf1: 0x2f5f2a, leaf2: 0x3a7032, hill1: 0x587a45, hill2: 0x4c6e3d, rain: false, mud: false
    },
    mud: {
      fog: 0x8d958f, fogN: 40, fogF: 240, skyTop: 0x59636c, hemiSky: 0x9aa3a8, hemiGround: 0x4a3f30, hemiI: 0.85, sunC: 0xd8d0c0, sunI: 1.15, exposure: 1.0,
      base: "#5a4733", speckle: ["#4a3a29", "#6b5640", "#3e3022", "#7a6446", "#52402c", "#5f5a3a", "#55623a"], flowers: false,
      trees: 60, leaf1: 0x3b4a2a, leaf2: 0x44532f, hill1: 0x4a5240, hill2: 0x3e4538, rain: true, mud: true
    },
    snow: {
      fog: 0xdde6ee, fogN: 35, fogF: 250, skyTop: 0x7e97b2, hemiSky: 0xe8f0ff, hemiGround: 0x9aa8b4, hemiI: 1.0, sunC: 0xe6efff, sunI: 1.5, exposure: 0.95,
      base: "#e4ecf1", speckle: ["#d6e2ea", "#f4f8fb", "#c9d8e2", "#ffffff", "#bfd0dc", "#dfe9f0"], flowers: false,
      trees: 110, leaf1: 0x27443a, leaf2: 0xe9f1f5, hill1: 0xcfd9e1, hill2: 0xb9c6d1, rain: false, snow: true, mud: false
    }
  };

  const PREP = params_fast() ? 3 : 20; // seconds between waves
  function params_fast() {
    return new URLSearchParams(location.search).has("fast");
  }
  const CRATES = [{ x: -7, z: 22 }, { x: 7, z: 22 }];
  const WEAPONS = {
    rifle: { name: "ASSAULT RIFLE", mag: 30, resMax: 150, dmg: 34, rate: 0.1, spread: [0.007, 0.0025], reload: 1.7, kick: 0.006, vol: 0.3 },
    pistol: { name: "PISTOL", mag: 12, resMax: 48, dmg: 50, rate: 0.24, spread: [0.004, 0.0015], reload: 1.2, kick: 0.012, vol: 0.22 }
  };
  const WEAPON_ORDER = ["rifle", "pistol", "shovel"];
  const kit = { gren: 4, grenMax: 4, mines: 4, minesMax: 4 };

  const ORDERS = {
    advance: { label: "ADVANCING", z: -14 },
    hold: { label: "HOLDING", z: 14 },
    fallback: { label: "FALLING BACK", z: 33 }
  };

  // ----------------------------------------------------------------- helpers
  const rnd = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerpAngle = (a, b, t) => {
    let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (d < -Math.PI) d += Math.PI * 2;
    return a + d * t;
  };
  const $ = (id) => document.getElementById(id);
  const params = new URLSearchParams(location.search);

  // ---------------------------------------------------------------- renderer
  const canvas = $("view");
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  const FOG_COLOR = 0xc9dcec;
  scene.fog = new THREE.Fog(FOG_COLOR, 90, 340);
  const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 1600);
  scene.add(camera);

  const hemi = new THREE.HemisphereLight(0xdbeaff, 0x586b3a, 0.9);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff0d0, 2.0);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 10, far: 260 });
  sun.shadow.bias = -0.0005;
  scene.add(sun, sun.target);

  // sky dome with a vertical gradient (re-painted per theme)
  const skyGeo = new THREE.SphereGeometry(1200, 24, 16);
  skyGeo.setAttribute("color", new THREE.Float32BufferAttribute(new Float32Array(skyGeo.attributes.position.count * 3), 3));
  const skyMesh = new THREE.Mesh(skyGeo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
  skyMesh.name = "sky";
  scene.add(skyMesh);
  function paintSky(topHex, horHex) {
    const top = new THREE.Color(topHex), hor = new THREE.Color(horHex);
    const pos = skyGeo.attributes.position, col = skyGeo.attributes.color;
    for (let i = 0; i < pos.count; i++) {
      const t = clamp(pos.getY(i) / 700, 0, 1);
      const c = hor.clone().lerp(top, Math.pow(t, 0.7));
      col.setXYZ(i, c.r, c.g, c.b);
    }
    col.needsUpdate = true;
  }

  // rain (line segments recycled around the camera)
  const RAIN_N = 1800;
  const rainPos = new Float32Array(RAIN_N * 6);
  const rainSeed = Array.from({ length: RAIN_N }, () => ({ x: rnd(-40, 40), y: rnd(0, 40), z: rnd(-40, 40) }));
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute("position", new THREE.BufferAttribute(rainPos, 3));
  const rain = new THREE.LineSegments(rainGeo, new THREE.LineBasicMaterial({ color: 0xb8c6d4, transparent: true, opacity: 0.35, fog: false }));
  rain.frustumCulled = false;
  rain.visible = false;
  scene.add(rain);
  function updateRain(dt) {
    if (!rain.visible) return;
    const cp = camera.position;
    for (let i = 0; i < RAIN_N; i++) {
      const d = rainSeed[i];
      d.y -= 38 * dt;
      if (d.y < 0) d.y += 40;
      const o = i * 6;
      rainPos[o] = cp.x + d.x;
      rainPos[o + 1] = d.y;
      rainPos[o + 2] = cp.z + d.z;
      rainPos[o + 3] = cp.x + d.x + 0.06;
      rainPos[o + 4] = d.y + 0.9;
      rainPos[o + 5] = cp.z + d.z + 0.12;
    }
    rainGeo.attributes.position.needsUpdate = true;
  }

  const SNOW_N = 2600;
  const snowPos = new Float32Array(SNOW_N * 3);
  const snowSeed = Array.from({ length: SNOW_N }, () => ({ x: rnd(-45, 45), y: rnd(0, 35), z: rnd(-45, 45), p: rnd(0, 6) }));
  const snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute("position", new THREE.BufferAttribute(snowPos, 3));
  const snow = new THREE.Points(snowGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.1, transparent: true, opacity: 0.9, fog: false, depthWrite: false }));
  snow.frustumCulled = false;
  snow.visible = false;
  scene.add(snow);
  let snowT = 0;
  function updateSnow(dt) {
    if (!snow.visible) return;
    snowT += dt;
    const cp = camera.position;
    for (let i = 0; i < SNOW_N; i++) {
      const d = snowSeed[i];
      d.y -= 3.4 * dt;
      d.x += Math.sin(snowT * 0.8 + d.p) * 0.6 * dt;
      if (d.y < 0) d.y += 35;
      snowPos[i * 3] = cp.x + d.x;
      snowPos[i * 3 + 1] = d.y;
      snowPos[i * 3 + 2] = cp.z + d.z;
    }
    snowGeo.attributes.position.needsUpdate = true;
  }

  let TH = THEMES.field;
  function applyTheme(th) {
    TH = th;
    scene.fog.color.setHex(th.fog);
    scene.fog.near = th.fogN;
    scene.fog.far = th.fogF;
    paintSky(th.skyTop, th.fog);
    hemi.color.setHex(th.hemiSky);
    hemi.groundColor.setHex(th.hemiGround);
    hemi.intensity = th.hemiI;
    sun.color.setHex(th.sunC);
    sun.intensity = th.sunI;
    renderer.toneMappingExposure = th.exposure;
    rain.visible = !!th.rain;
    snow.visible = !!th.snow;
  }

  // -------------------------------------------------------------- materials
  const matCache = new Map();
  function mat(color, o) {
    const k = color + (o ? JSON.stringify(o) : "");
    if (!matCache.has(k)) matCache.set(k, new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.85, metalness: 0.05, flatShading: true }, o)));
    return matCache.get(k);
  }
  const geoCache = new Map();
  function box(w, h, d) {
    const k = `${w}|${h}|${d}`;
    if (!geoCache.has(k)) geoCache.set(k, new THREE.BoxGeometry(w, h, d));
    return geoCache.get(k);
  }
  function mesh(geo, m, x = 0, y = 0, z = 0, shadow = true) {
    const o = new THREE.Mesh(geo, m);
    o.position.set(x, y, z);
    o.castShadow = shadow;
    o.receiveShadow = true;
    return o;
  }

  // ------------------------------------------------------------------- world
  const covers = []; // AABB colliders: {minx,maxx,minz,maxz,h}
  const worldGroup = new THREE.Group();
  scene.add(worldGroup);

  function groundTexture(th) {
    const c = document.createElement("canvas");
    c.width = c.height = 256;
    const x = c.getContext("2d");
    x.fillStyle = th.base;
    x.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2600; i++) {
      x.fillStyle = th.speckle[(Math.random() * th.speckle.length) | 0];
      const s = 1 + Math.random() * 3;
      x.fillRect(Math.random() * 256, Math.random() * 256, s, s * (1 + Math.random() * 2));
    }
    if (th.flowers) {
      for (let i = 0; i < 60; i++) {
        x.fillStyle = Math.random() < 0.5 ? "#d9d36a" : "#e8e8e0";
        x.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
      }
    } else if (th.mud) {
      for (let i = 0; i < 40; i++) {
        x.fillStyle = "rgba(25,18,10,.35)";
        x.beginPath();
        x.ellipse(Math.random() * 256, Math.random() * 256, 2 + Math.random() * 7, 1 + Math.random() * 3, 0, 0, 7);
        x.fill();
      }
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(70, 100);
    t.anisotropy = renderer.capabilities.getMaxAnisotropy();
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  function addCover(x, z, w, d = 1) {
    const g = new THREE.Group();
    const bag = mat(0xb8a074);
    const bag2 = mat(0xa28c62);
    for (let row = 0; row < 3; row++) {
      const off = row % 2 ? 0.25 : 0;
      g.add(mesh(box(w - off * 2, 0.36, d), row % 2 ? bag2 : bag, off ? 0 : 0, 0.18 + row * 0.36, 0));
    }
    g.position.set(x, 0, z);
    worldGroup.add(g);
    covers.push({ minx: x - w / 2, maxx: x + w / 2, minz: z - d / 2, maxz: z + d / 2, h: 1.08 });
  }

  function buildWorld() {
    while (worldGroup.children.length) worldGroup.remove(worldGroup.children[0]);
    covers.length = 0;
    // ground
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(700, 1100), new THREE.MeshStandardMaterial({ map: groundTexture(TH), roughness: 1 }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(0, 0, -400);
    ground.receiveShadow = true;
    worldGroup.add(ground);

    // trench / dirt strip in front of the line
    const trench = mesh(new THREE.PlaneGeometry(FIELD_X * 2 + 30, 5), new THREE.MeshStandardMaterial({ color: 0x4a3a28, roughness: 1 }), 0, 0.03, LINE_Z - 4, false);
    trench.rotation.x = -Math.PI / 2;
    worldGroup.add(trench);

    // defence line wall + floodlight posts
    for (let x = -FIELD_X - 10; x < FIELD_X + 10; x += 6) {
      const g = new THREE.Group();
      for (let row = 0; row < 3; row++) {
        const off = row % 2 ? 0.5 : 0;
        g.add(mesh(box(5.6, 0.4, 1.3), mat(row % 2 ? 0xa28c62 : 0xb8a074), off, 0.2 + row * 0.4, 0));
      }
      g.position.set(x, 0, LINE_Z);
      worldGroup.add(g);
    }
    for (let x = -60; x <= 60; x += 30) {
      worldGroup.add(mesh(box(0.25, 5, 0.25), mat(0x333333), x, 2.5, LINE_Z + 1.5));
      worldGroup.add(mesh(box(1.2, 0.5, 0.6), mat(0xfff2b0, { emissive: 0xffe9a0, emissiveIntensity: 0.8 }), x, 5, LINE_Z + 1.2, false));
    }
    // red line marker painted in front of the wall
    const mark = mesh(new THREE.PlaneGeometry(FIELD_X * 2 + 30, 0.7), new THREE.MeshBasicMaterial({ color: 0xff4136, transparent: true, opacity: 0.8 }), 0, 0.06, LINE_Z - 1.4, false);
    mark.rotation.x = -Math.PI / 2;
    worldGroup.add(mark);

    // flag (blue / yellow)
    worldGroup.add(mesh(box(0.2, 11, 0.2), mat(0xcccccc), 0, 5.5, LINE_Z + 8));
    worldGroup.add(mesh(box(4.2, 1.3, 0.08), mat(0x1f5fbf, { roughness: 0.6 }), 2.2, 10.2, LINE_Z + 8, false));
    worldGroup.add(mesh(box(4.2, 1.3, 0.08), mat(0xffd500, { roughness: 0.6 }), 2.2, 8.9, LINE_Z + 8, false));

    // camp behind the line: tents, crates
    for (const tx of [-45, -22, 30, 52]) {
      const tent = new THREE.Group();
      tent.add(mesh(box(6, 2.4, 8), mat(0x6b7a4a), 0, 1.2, 0));
      const roof = mesh(box(6.6, 0.3, 8.6), mat(0x5b6a3c), 0, 3, 0);
      tent.add(roof);
      tent.position.set(tx, 0, LINE_Z + 14 + (tx % 3));
      worldGroup.add(tent);
    }
    for (let i = 0; i < 12; i++) {
      const s = rnd(1, 1.6);
      worldGroup.add(mesh(box(s, s, s), mat(0x7a5a33), rnd(-60, 60), s / 2, LINE_Z + rnd(6, 26)));
    }

    // cover in the field
    const spots = [
      [-20, -5, 6], [18, -12, 6], [-42, -22, 8], [38, -28, 8], [0, -34, 7], [-14, -52, 7],
      [24, -58, 7], [-52, -68, 6], [52, -72, 6], [4, -80, 8]
    ];
    for (const [x, z, w] of spots) addCover(x, z, w);

    // ammo crates at the start position (press E / A nearby to resupply)
    for (const c of CRATES) {
      const g = new THREE.Group();
      g.add(mesh(box(2.4, 1.2, 1.5), mat(0x4a5a3a), 0, 0.6, 0));
      g.add(mesh(box(2.5, 0.16, 1.6), mat(0x2a3220), 0, 1.25, 0));
      g.add(mesh(box(0.6, 0.5, 0.05), new THREE.MeshBasicMaterial({ color: 0xf2e6a0 }), 0, 0.7, 0.78, false));
      g.add(mesh(box(0.5, 0.35, 0.8), mat(0x6a5a30), 0.5, 1.5, 0.1));
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.6, 4), new THREE.MeshBasicMaterial({ color: 0xffd500, fog: false }));
      cone.rotation.x = Math.PI;
      cone.position.set(0, 3.1, 0);
      g.add(cone);
      g.position.set(c.x, 0, c.z);
      worldGroup.add(g);
      covers.push({ minx: c.x - 1.25, maxx: c.x + 1.25, minz: c.z - 0.8, maxz: c.z + 0.8, h: 1.3 });
    }

    // trees, rocks (instanced)
    const treeCount = TH.trees;
    const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.3, 0.4, 3, 6), mat(0x5a3d22), treeCount);
    const leaves = new THREE.InstancedMesh(new THREE.ConeGeometry(2.4, 7, 7), mat(TH.leaf1), treeCount);
    const leaves2 = new THREE.InstancedMesh(new THREE.ConeGeometry(1.8, 5, 7), mat(TH.leaf2), treeCount);
    const m4 = new THREE.Matrix4();
    for (let i = 0; i < treeCount; i++) {
      let x, z;
      if (Math.random() < 0.6) {
        x = (Math.random() < 0.5 ? -1 : 1) * rnd(FIELD_X + 6, FIELD_X + 130);
        z = rnd(-380, 70);
      } else {
        x = rnd(-170, 170);
        z = rnd(-380, -140);
      }
      const s = rnd(0.8, 1.5);
      m4.makeScale(s, s, s).setPosition(x, 1.5 * s, z);
      trunk.setMatrixAt(i, m4);
      m4.makeScale(s, s, s).setPosition(x, 5.5 * s, z);
      leaves.setMatrixAt(i, m4);
      m4.makeScale(s, s, s).setPosition(x, 8.5 * s, z);
      leaves2.setMatrixAt(i, m4);
    }
    for (const m of [trunk, leaves, leaves2]) {
      m.castShadow = true;
      m.receiveShadow = true;
      worldGroup.add(m);
    }
    const rocks = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1.2, 0), mat(0x7b7f80), 60);
    for (let i = 0; i < 60; i++) {
      const s = rnd(0.5, 1.8);
      m4.makeScale(s * 1.3, s * 0.8, s).setPosition(rnd(-110, 110), 0.3 * s, rnd(-300, 30));
      rocks.setMatrixAt(i, m4);
    }
    rocks.castShadow = rocks.receiveShadow = true;
    worldGroup.add(rocks);

    if (TH.mud) {
      // craters, puddles and burnt-out wrecks
      const crater = new THREE.CircleGeometry(1, 20);
      for (let i = 0; i < 26; i++) {
        const r = rnd(1.8, 4.2), x = rnd(-FIELD_X, FIELD_X), z = rnd(-260, 38);
        const c = new THREE.Mesh(crater, new THREE.MeshStandardMaterial({ color: 0x2e241a, roughness: 1 }));
        c.rotation.x = -Math.PI / 2;
        c.scale.set(r, r * rnd(0.7, 1), 1);
        c.position.set(x, 0.04, z);
        c.receiveShadow = true;
        worldGroup.add(c);
      }
      for (let i = 0; i < 40; i++) {
        const r = rnd(1.5, 5);
        const p = new THREE.Mesh(crater, new THREE.MeshStandardMaterial({ color: 0x7f929c, roughness: 0.1, metalness: 0.3 }));
        p.rotation.x = -Math.PI / 2;
        p.scale.set(r * rnd(1, 1.8), r, 1);
        p.position.set(rnd(-FIELD_X, FIELD_X), 0.06, rnd(-250, 40));
        worldGroup.add(p);
      }
      for (let i = 0; i < 7; i++) {
        const g = new THREE.Group();
        g.add(mesh(box(2, 1, 4.2), mat(0x2b2b2b), 0, 0.7, 0));
        g.add(mesh(box(1.8, 0.8, 1.8), mat(0x1f1f1f), 0, 1.5, 0.3));
        g.position.set(rnd(-60, 60), 0, rnd(-230, -20));
        g.rotation.y = rnd(0, 6.28);
        worldGroup.add(g);
      }
    }

    if (TH.snow) {
      const disc = new THREE.CircleGeometry(1, 20);
      for (let i = 0; i < 40; i++) {
        const r = rnd(1.5, 5);
        const p = new THREE.Mesh(disc, new THREE.MeshStandardMaterial({ color: 0xb4d3e6, roughness: 0.12, metalness: 0.2 }));
        p.rotation.x = -Math.PI / 2;
        p.scale.set(r * rnd(1, 1.8), r, 1);
        p.position.set(rnd(-FIELD_X, FIELD_X), 0.05, rnd(-250, 40));
        worldGroup.add(p);
      }
      const drift = new THREE.SphereGeometry(1, 10, 6);
      for (let i = 0; i < 18; i++) {
        const d = new THREE.Mesh(drift, new THREE.MeshStandardMaterial({ color: 0xf2f7fa, roughness: 1 }));
        d.scale.set(rnd(3, 8), rnd(0.5, 1.2), rnd(3, 7));
        d.position.set(rnd(-FIELD_X - 20, FIELD_X + 20), 0, rnd(-260, 30));
        d.receiveShadow = true;
        worldGroup.add(d);
      }
      for (let i = 0; i < 6; i++) {
        const g = new THREE.Group();
        g.add(mesh(box(2, 1, 4.2), mat(0x2b2b2b), 0, 0.7, 0));
        g.add(mesh(box(1.8, 0.8, 1.8), mat(0x1f1f1f), 0, 1.5, 0.3));
        g.add(mesh(box(2.1, 0.2, 4.3), mat(0xf4f8fb), 0, 1.25, 0));
        g.position.set(rnd(-60, 60), 0, rnd(-230, -20));
        g.rotation.y = rnd(0, 6.28);
        worldGroup.add(g);
      }
    }

    // distant hills
    for (let i = 0; i < 9; i++) {
      const h = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10), mat(i % 2 ? TH.hill1 : TH.hill2, { flatShading: false, fog: true }));
      h.scale.set(rnd(90, 160), rnd(25, 60), rnd(60, 110));
      h.position.set(-420 + i * 105 + rnd(-30, 30), -8, -430 + rnd(-30, 30));
      worldGroup.add(h);
    }
  }

  // ---------------------------------------------------------------- soldiers
  function buildSoldier(o) {
    const root = new THREE.Group();
    root.rotation.order = "YXZ";
    const body = new THREE.Group();
    body.scale.setScalar(o.scale || 1);
    root.add(body);
    const mU = mat(o.uniform), mP = mat(o.pants), mH = mat(o.helmet), mSkin = mat(0xd2a679), mD = mat(0x1c1c1c);

    const mkLeg = (x) => {
      const g = new THREE.Group();
      g.position.set(x, 0.9, 0);
      g.add(mesh(box(0.2, 0.9, 0.22), mP, 0, -0.45, 0));
      g.add(mesh(box(0.22, 0.12, 0.34), mD, 0, -0.86, -0.05));
      body.add(g);
      return g;
    };
    const legL = mkLeg(-0.13), legR = mkLeg(0.13);

    body.add(mesh(box(0.52, 0.62, 0.3), mU, 0, 1.25, 0));
    if (o.vest) body.add(mesh(box(0.54, 0.4, 0.34), mat(o.vest), 0, 1.3, 0));
    body.add(mesh(box(0.34, 0.4, 0.14), mat(o.pack || 0x3a3a2a), 0, 1.3, 0.22));
    body.add(mesh(new THREE.SphereGeometry(0.15, 8, 6), mSkin, 0, 1.72, 0));
    const helm = mesh(new THREE.SphereGeometry(0.19, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.62), mH, 0, 1.76, 0);
    body.add(helm);
    if (o.band) body.add(mesh(box(0.1, 0.12, 0.32), mat(o.band), 0.28, 1.4, 0, false)); // armband

    const mkArm = (x, rx, rz) => {
      const g = new THREE.Group();
      g.position.set(x, 1.52, 0);
      g.rotation.set(rx, 0, rz);
      g.add(mesh(box(0.13, 0.55, 0.13), mU, 0, -0.26, 0));
      body.add(g);
      return g;
    };
    const armR = mkArm(0.33, 1.3, -0.1), armL = mkArm(-0.33, 1.15, 0.5);

    let muzzle = new THREE.Object3D();
    let rifleG = null, pistolG = null, shovelG = null;
    if (o.rifle !== false) {
      rifleG = new THREE.Group();
      body.add(rifleG);
      rifleG.add(mesh(box(0.07, 0.1, 0.9), mD, 0.1, 1.27, -0.5));
      rifleG.add(mesh(box(0.06, 0.16, 0.12), mD, 0.1, 1.17, -0.3));
      muzzle.position.set(0.1, 1.28, -0.98);
      rifleG.add(muzzle);
      if (o.extras) {
        pistolG = new THREE.Group();
        pistolG.add(mesh(box(0.05, 0.12, 0.24), mD, 0.12, 1.3, -0.5));
        pistolG.add(mesh(box(0.05, 0.14, 0.06), mD, 0.12, 1.2, -0.42));
        pistolG.visible = false;
        body.add(pistolG);
        shovelG = new THREE.Group();
        shovelG.position.set(0.15, 1.35, -0.3);
        shovelG.add(mesh(box(0.045, 0.045, 0.75), mat(0x6b4a2a), 0, 0, -0.35));
        shovelG.add(mesh(box(0.2, 0.03, 0.26), mat(0x9aa0a4), 0, 0, -0.82));
        shovelG.visible = false;
        body.add(shovelG);
      }
    } else {
      body.add(mesh(box(0.04, 0.04, 0.3), mat(0xcccccc), 0.1, 1.28, -0.5)); // knife
      muzzle.position.set(0.1, 1.3, -0.6);
      body.add(muzzle);
    }
    if (o.shoulder) {
      body.add(mesh(box(0.3, 0.12, 0.34), mat(o.shoulder), 0.33, 1.58, 0));
      body.add(mesh(box(0.3, 0.12, 0.34), mat(o.shoulder), -0.33, 1.58, 0));
    }
    let marker = null;
    if (o.marker) {
      marker = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.28, 4), new THREE.MeshBasicMaterial({ color: o.marker, fog: false }));
      marker.rotation.x = Math.PI;
      marker.position.set(0, 2.35, 0);
      root.add(marker);
    }
    return { root, body, legL, legR, armL, armR, muzzle, marker, rifle: rifleG, pistol: pistolG, shovel: shovelG };
  }

  const FRIEND_LOOK = { uniform: 0x4d6b3a, pants: 0x3f5530, helmet: 0x3a4d2a, vest: 0x2e3f22, band: 0x2f7be0, marker: 0x4aa8ff };
  const PLAYER_LOOK = { uniform: 0x56753f, pants: 0x3f5530, helmet: 0x2f3f22, vest: 0x24331a, band: 0xffd500, pack: 0x2c3a20, extras: true };
  const ENEMY_LOOK = {
    rifle: { uniform: 0x6a4a4a, pants: 0x3b2c2c, helmet: 0x232323, vest: 0x3d2323 },
    runner: { uniform: 0x8a8a7a, pants: 0x4a4a42, helmet: 0x6a6a5a, rifle: false },
    heavy: { uniform: 0x3a3a44, pants: 0x25252d, helmet: 0x15151a, vest: 0x55272a, shoulder: 0x7a1e1e, scale: 1.22 },
    commander: { uniform: 0x42242a, pants: 0x25171a, helmet: 0x111111, vest: 0x2a1015, shoulder: 0xc01c28, scale: 1.9, pack: 0x7a1e1e },
    rpg: { uniform: 0x5a4a3a, pants: 0x3b2f25, helmet: 0x2b2b2b, vest: 0x8a5a1a, shoulder: 0xc77d1a },
    warlord: { uniform: 0x2a2f38, pants: 0x1a1d22, helmet: 0x0e0e10, vest: 0x15171b, shoulder: 0xd49a1a, scale: 2.1, pack: 0xd49a1a }
  };

  // ------------------------------------------------------------------- state
  const G = {
    mode: "menu", // menu | playing | paused | won | lost
    time: 0,
    level: LEVEL,
    waveIdx: -1,
    waveState: "idle", // idle | intermission | spawning | fighting
    timer: 0,
    spawnQueue: [],
    spawnTimer: 0,
    line: LEVEL.lineHp,
    kills: 0,
    friends: [],
    enemies: [],
    corpses: [],
    pickups: [],
    order: "hold",
    bossSpawned: false,
    boss: null,
    freeLook: false,
    levelIdx: 0,
    nextLevel: 0,
    inVeh: false,
    apcHeat: 0,
    apcLock: false,
    cannonCd: 0,
    droneCharges: 3,
    pilotCd: 0,
    piloting: false
  };

  const keys = Object.create(null);
  const mouse = { fire: false, ads: false };
  let locked = false;
  let shake = 0;
  let recoilKick = 0;
  let firstPerson = false;

  const player = {
    team: "friend", isPlayer: true,
    x: PLAYER_START.x, z: PLAYER_START.z, yaw: 0, pitch: 0.05,
    hp: 100, maxHp: 100, alive: true, r: 0.5, h: 1.85,
    ammo: 30, mag: 30, reloadT: 0, fireCd: 0, walk: 0, speed: 0,
    model: null
  };

  // --------------------------------------------------------------------- APC
  let apc = null;
  const _mzApc = new THREE.Vector3();

  function buildApc() {
    const root = new THREE.Group();
    root.rotation.order = "YXZ";
    const olive = mat(0x78905a), dark = mat(0x2a2f34), tan = mat(0x8a9c68);
    const hull = new THREE.Group();
    root.add(hull);
    hull.add(mesh(box(3.1, 1.2, 6.2), olive, 0, 1.15, 0));
    const nose = mesh(box(3.0, 0.9, 1.9), olive, 0, 1.05, -3.45);
    nose.rotation.x = 0.4;
    hull.add(nose);
    hull.add(mesh(box(3.3, 0.35, 6.4), dark, 0, 0.55, 0));
    hull.add(mesh(box(2.6, 0.7, 3.0), tan, 0, 1.95, 1.0));
    hull.add(mesh(box(0.5, 0.3, 0.9), mat(0x111111), 1.1, 2.4, 2.2)); // hatch / antenna base
    const wheels = [];
    for (const z of [-2.2, -0.75, 0.75, 2.2]) {
      for (const sx of [-1, 1]) {
        const w = new THREE.Group();
        w.position.set(sx * 1.7, 0.62, z);
        const cyl = new THREE.CylinderGeometry(0.62, 0.62, 0.5, 10);
        cyl.rotateZ(Math.PI / 2);
        w.add(mesh(cyl, dark));
        hull.add(w);
        wheels.push(w);
      }
    }
    const turret = new THREE.Group();
    turret.position.set(0, 2.45, -0.9);
    hull.add(turret);
    turret.add(mesh(box(1.7, 0.7, 1.8), olive, 0, 0, 0));
    const gun = new THREE.Group();
    gun.position.set(0, 0.15, -0.8);
    turret.add(gun);
    const barrel = new THREE.CylinderGeometry(0.08, 0.08, 2.4, 8);
    barrel.rotateX(Math.PI / 2);
    gun.add(mesh(barrel, dark, 0, 0, -1.2));
    gun.add(mesh(box(0.35, 0.3, 0.9), dark, 0, 0, -0.2));
    const muzzle = new THREE.Object3D();
    muzzle.position.set(0, 0, -2.5);
    gun.add(muzzle);
    return { root, hull, wheels, turret, gun, muzzle };
  }

  const VEH = {
    apc: { hp: 700, r: 2.3, h: 2.7, max: 11, rev: 4.5, turn: 1.5, armor: 0.4, name: "APC" },
    tank: { hp: 1400, r: 2.6, h: 2.7, max: 8.5, rev: 3.5, turn: 1.1, armor: 0.15, name: "TANK" }
  };

  function buildTankVeh() {
    const root = new THREE.Group();
    root.rotation.order = "YXZ";
    const olive = mat(0x6c8352), dark = mat(0x23272b), white = mat(0xe8eef0);
    const hull = new THREE.Group();
    root.add(hull);
    hull.add(mesh(box(3.0, 1.1, 6.8), olive, 0, 1.05, 0));
    const nose = mesh(box(2.9, 0.8, 2.0), olive, 0, 1.0, -3.6);
    nose.rotation.x = 0.42;
    hull.add(nose);
    for (const sx of [-1, 1]) hull.add(mesh(box(0.85, 1.0, 7.3), dark, sx * 1.85, 0.6, 0));
    const wheels = [];
    for (let i = 0; i < 6; i++) {
      for (const sx of [-1, 1]) {
        const w = new THREE.Group();
        w.position.set(sx * 2.3, 0.55, -3 + i * 1.2);
        const cyl = new THREE.CylinderGeometry(0.46, 0.46, 0.3, 10);
        cyl.rotateZ(Math.PI / 2);
        w.add(mesh(cyl, mat(0x3a4045)));
        hull.add(w);
        wheels.push(w);
      }
    }
    const turret = new THREE.Group();
    turret.position.set(0, 1.95, 0.4);
    hull.add(turret);
    turret.add(mesh(box(2.5, 0.95, 3.0), olive, 0, 0, 0));
    turret.add(mesh(box(2.55, 0.2, 0.7), white, 0, 0.2, 0.9));
    const cup = new THREE.CylinderGeometry(0.4, 0.4, 0.3, 8);
    turret.add(mesh(cup, dark, -0.6, 0.6, 0.6));
    const gun = new THREE.Group();
    gun.position.set(0, 0.2, -1.4);
    turret.add(gun);
    const barrel = new THREE.CylinderGeometry(0.14, 0.14, 4.8, 8);
    barrel.rotateX(Math.PI / 2);
    gun.add(mesh(barrel, dark, 0, 0, -2.3));
    gun.add(mesh(box(0.4, 0.4, 0.7), dark, 0, 0, -4.8));
    const muzzle = new THREE.Object3D();
    muzzle.position.set(0, 0, -5.2);
    gun.add(muzzle);
    const mg = new THREE.CylinderGeometry(0.05, 0.05, 1.0, 6);
    mg.rotateX(Math.PI / 2);
    turret.add(mesh(mg, dark, 0.75, 0.62, -0.9));
    const muzzle2 = new THREE.Object3D();
    muzzle2.position.set(0.75, 0.62, -1.5);
    turret.add(muzzle2);
    return { root, hull, wheels, turret, gun, muzzle, muzzle2 };
  }

  function spawnApc(x, z, kind = "apc") {
    const spec = VEH[kind];
    const model = kind === "tank" ? buildTankVeh() : buildApc();
    scene.add(model.root);
    apc = { team: "friend", isVehicle: true, kind, spec, name: spec.name, armor: spec.armor, x, z, yaw: 0, speed: 0, hp: spec.hp, maxHp: spec.hp, alive: true, r: spec.r, h: spec.h, model, smokeT: 0, wheel: 0, wreckCover: null };
    model.root.position.set(x, 0, z);
  }

  function removeApc() {
    if (!apc) return;
    scene.remove(apc.model.root);
    if (apc.wreckCover) covers.splice(covers.indexOf(apc.wreckCover), 1);
    apc = null;
  }

  function damageApc(d) {
    if (!apc || !apc.alive) return;
    apc.hp -= d;
    if (G.inVeh) {
      shake = Math.min(1, shake + 0.06);
      play("hurt", 0.25, 0.2);
    }
    if (apc.hp <= 0) destroyApc();
  }

  function destroyApc() {
    apc.hp = 0;
    apc.alive = false;
    apc.speed = 0;
    spawnFx(apc.x, 1.6, apc.z, 0xff8a1f, 45, 14, 0.22, 1.1);
    puff(apc.x, 1.5, apc.z, 0x222222, 2.2, 12);
    play("boom", 0.8);
    apc.model.root.traverse((o) => {
      if (o.isMesh) o.material = mat(0x1a1a1a);
    });
    apc.wreckCover = { minx: apc.x - 1.7, maxx: apc.x + 1.7, minz: apc.z - 3.2, maxz: apc.z + 3.2, h: 2.2 };
    covers.push(apc.wreckCover);
    if (G.inVeh) {
      exitVehicle();
      msg(`${apc.name} DESTROYED`, 2);
    }
  }

  function enterVehicle() {
    G.inVeh = true;
    G.apcHeat = 0;
    player.yaw = apc.yaw;
    mouse.fire = false;
    msg(apc.kind === "tank" ? "TANK: W/S drive · A/D steer · Click = CANNON · Right-click = MG" : "APC: W/S drive · A/D steer · Click = MG", 3);
  }
  function exitVehicle() {
    G.inVeh = false;
    const side = 3.6;
    player.x = apc.x + Math.cos(apc.yaw) * side;
    player.z = apc.z - Math.sin(apc.yaw) * side;
    player.x = clamp(player.x, -FIELD_X, FIELD_X);
    player.z = Math.min(player.z, LINE_Z - 2);
    pushOutCovers(player);
    apc.speed = 0;
  }
  function toggleVehicle() {
    if (!apc || !apc.alive || G.piloting) return;
    if (G.inVeh) return exitVehicle();
    if (Math.hypot(apc.x - player.x, apc.z - player.z) < 5.5) enterVehicle();
  }

  function updateDriving(dt) {
    const lk = 1.9 * dt;
    if (keys.ArrowLeft) player.yaw += lk;
    if (keys.ArrowRight) player.yaw -= lk;
    if (keys.ArrowUp) player.pitch += lk * 0.7;
    if (keys.ArrowDown) player.pitch -= lk * 0.7;
    player.pitch = clamp(player.pitch, -0.35, 0.9);

    const throttle = clamp((keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0) - pad.ly, -1, 1);
    const steer = clamp((keys.KeyA ? 1 : 0) - (keys.KeyD ? 1 : 0) - pad.lx, -1, 1);
    const target = throttle > 0 ? apc.spec.max * throttle : apc.spec.rev * throttle;
    const accel = throttle ? 9 : 7;
    apc.speed += clamp(target - apc.speed, -accel * dt, accel * dt);
    const grip = clamp(Math.abs(apc.speed) / 2.5 + 0.35, 0, 1);
    apc.yaw += steer * apc.spec.turn * dt * grip * (apc.speed < -0.1 ? -1 : 1);
    apc.x += -Math.sin(apc.yaw) * apc.speed * dt;
    apc.z += -Math.cos(apc.yaw) * apc.speed * dt;
    apc.z = Math.min(apc.z, LINE_Z - 3.4);
    apc.x = clamp(apc.x, -FIELD_X + 2.5, FIELD_X - 2.5);
    pushOutCovers(apc);

    // run over infantry
    if (Math.abs(apc.speed) > 3.5) {
      for (const e of [...G.enemies]) {
        if (Math.hypot(e.x - apc.x, e.z - apc.z) < apc.r + e.r + 0.3 && e.def.scale < 1.5) {
          spawnFx(e.x, 0.6, e.z, 0xcc3322, 6, 4, 0.12, 0.4);
          killUnit(e);
        }
      }
    }

    // weapons: APC = MG on click; tank = cannon on click, coax MG on right-click
    player.fireCd -= dt;
    const mgTrig = apc.kind === "tank" ? mouse.ads : mouse.fire;
    G.apcHeat = Math.max(0, G.apcHeat - dt * (mgTrig ? 0.12 : 0.35));
    if (G.apcLock && G.apcHeat < 0.35) G.apcLock = false;
    if (mgTrig && !G.apcLock && player.fireCd <= 0) shootApc();
    G.cannonCd = Math.max(0, G.cannonCd - dt);
    if (apc.kind === "tank" && mouse.fire && G.cannonCd <= 0) fireCannon();

    player.x = apc.x;
    player.z = apc.z;
    player.speed = 0;
    player.model.root.visible = false;
  }

  function shootApc() {
    player.fireCd = 0.075;
    G.apcHeat += 0.03;
    if (G.apcHeat >= 1) {
      G.apcHeat = 1;
      G.apcLock = true;
      msg("GUN OVERHEATED", 1.2);
    }
    const cp = Math.cos(player.pitch), f = _v.set(-Math.sin(player.yaw) * cp, Math.sin(player.pitch), -Math.cos(player.yaw) * cp).clone();
    (apc.kind === "tank" ? apc.model.muzzle2 : apc.model.muzzle).getWorldPosition(_mzApc);
    // find what the crosshair is on, then fire from the barrel toward it
    const probe = castRay(camPos.x, camPos.y, camPos.z, f.x, f.y, f.z, 220, G.enemies);
    const P = new THREE.Vector3(camPos.x + f.x * probe.t, camPos.y + f.y * probe.t, camPos.z + f.z * probe.t);
    let dir = P.clone().sub(_mzApc);
    if (dir.length() < 5) dir = f.clone();
    dir.normalize();
    fireShot(player, _mzApc.x, _mzApc.y, _mzApc.z, dir.x, dir.y, dir.z, 0.012 + (Math.abs(apc.speed) > 1 ? 0.006 : 0), 24, _mzApc.clone(), 300);
    shake = Math.min(1, shake + 0.015);
    play("fire", 0.3, 0.05);
  }

  function fireCannon() {
    G.cannonCd = 1.6;
    const cp = Math.cos(player.pitch);
    const f = new THREE.Vector3(-Math.sin(player.yaw) * cp, Math.sin(player.pitch), -Math.cos(player.yaw) * cp);
    apc.model.muzzle.getWorldPosition(_mzApc);
    const probe = castRay(camPos.x, camPos.y, camPos.z, f.x, f.y, f.z, 300, G.enemies);
    const P = new THREE.Vector3(camPos.x + f.x * probe.t, camPos.y + f.y * probe.t, camPos.z + f.z * probe.t);
    let dir = P.clone().sub(_mzApc);
    if (dir.length() < 6) dir = f.clone();
    dir.normalize();
    const hit = castRay(_mzApc.x, _mzApc.y, _mzApc.z, dir.x, dir.y, dir.z, 320, G.enemies);
    const end = _mzApc.clone().addScaledVector(dir, hit.t);
    tracer(_mzApc.clone(), end, 0xffb050);
    flashAt(_mzApc, 1.1);
    puff(_mzApc.x, _mzApc.y, _mzApc.z, 0x999999, 1.2, 4);
    shake = Math.min(1, shake + 0.3);
    rumble(0.9, 0.5, 220);
    if (hit.kind !== "none") explode(end.x, Math.max(end.y, 0.5), end.z, 7, 280);
  }

  // area damage to enemies (player explosives); ignores armour
  function explode(x, y, z, radius, dmg) {
    spawnFx(x, y, z, 0xff8a1f, 28, 12, 0.2, 0.9);
    spawnFx(x, y, z, 0xffd27a, 12, 16, 0.12, 0.5);
    puff(x, y, z, 0x333333, 1.8, 6);
    flashAt(new THREE.Vector3(x, y, z), radius * 0.45);
    play("boom", 0.55, 0.08);
    let any = false;
    for (const e of [...G.enemies]) {
      const d = Math.hypot(e.x - x, e.z - z), reach = radius + e.r;
      if (d < reach && y < e.h + 3) {
        damageUnit(e, dmg * (1 - 0.65 * (d / reach)), false, true);
        any = true;
      }
    }
    if (any) hitMarker(false);
    if (Math.hypot(x - camPos.x, z - camPos.z) < 35) shake = Math.min(1, shake + 0.2);
  }

  function updateApcVisual(dt) {
    if (!apc) return;
    const m = apc.model;
    m.root.position.set(apc.x, 0, apc.z);
    m.root.rotation.y = apc.yaw;
    if (apc.alive) {
      apc.wheel += (apc.speed * dt) / 0.62;
      for (const w of m.wheels) w.rotation.x = apc.wheel;
      m.root.rotation.x = clamp(-apc.speed * 0.002, -0.03, 0.03);
      if (G.inVeh) {
        m.turret.rotation.y = player.yaw - apc.yaw;
        m.gun.rotation.x = clamp(player.pitch, -0.12, 0.6);
      }
      if (apc.hp < apc.maxHp * 0.35) {
        apc.smokeT -= dt;
        if (apc.smokeT <= 0) {
          apc.smokeT = 0.12;
          puff(apc.x + rnd(-0.8, 0.8), 2.4, apc.z + rnd(-1.5, 1.5), 0x2a2a2a, 0.9, 1);
        }
      }
    } else {
      apc.smokeT -= dt;
      if (apc.smokeT <= 0) {
        apc.smokeT = 0.2;
        puff(apc.x + rnd(-1, 1), 2.3, apc.z + rnd(-1.5, 1.5), 0x1a1a1a, 1.2, 1);
      }
    }
  }

  function enemyTargets() {
    const t = [];
    if (player.alive && !G.inVeh) t.push(player);
    for (const f of G.friends) t.push(f);
    if (apc && apc.alive) t.push(apc);
    return t;
  }

  // ------------------------------------------------------------------ drones
  const strikeDrones = [];
  const bombs = [];
  let pilot = null;

  function buildDrone(color, scale = 1) {
    const root = new THREE.Group();
    root.add(mesh(box(0.5, 0.18, 0.7), mat(0x1c1f22), 0, 0, 0));
    root.add(mesh(box(0.2, 0.12, 0.25), mat(color), 0, 0.14, -0.1));
    const rotors = [];
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const arm = mesh(box(0.7, 0.05, 0.07), mat(0x2b2f33), sx * 0.35, 0, sz * 0.35);
      arm.rotation.y = sx * sz * 0.78;
      root.add(arm);
      const r = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.02, 10), new THREE.MeshBasicMaterial({ color: 0xdddddd, transparent: true, opacity: 0.35 }));
      r.position.set(sx * 0.62, 0.1, sz * 0.5);
      root.add(r);
      rotors.push(r);
    }
    root.scale.setScalar(scale);
    scene.add(root);
    return { root, rotors };
  }

  function pickDroneTarget() {
    let best = null, bs = -1e9;
    for (const e of G.enemies) {
      if (!e.alive) continue;
      let sc = e.z;
      if (e.def.vehicle) sc += 400;
      else if (e.def.scale > 1.1) sc += 60;
      if (sc > bs) {
        bs = sc;
        best = e;
      }
    }
    return best;
  }

  function launchStrike() {
    if (!LEVEL.drones || G.piloting || G.droneCharges <= 0 || !player.alive) return;
    const target = pickDroneTarget();
    if (!target) return msg("NO TARGETS", 1);
    G.droneCharges--;
    const model = buildDrone(0xff4136, 1.4);
    strikeDrones.push({ x: player.x, y: 2.2, z: player.z, target, model, t: 0 });
    play("reinf", 0.5, 0.2);
  }

  function updateStrikeDrones(dt) {
    for (let i = strikeDrones.length - 1; i >= 0; i--) {
      const d = strikeDrones[i];
      d.t += dt;
      if (!d.target || !d.target.alive) d.target = pickDroneTarget();
      let done = false;
      if (!d.target || d.t > 16) {
        explode(d.x, d.y, d.z, 3, 0);
        done = true;
      } else {
        const tx = d.target.x, ty = 1.3, tz = d.target.z;
        const dx = tx - d.x, dy = ty - d.y, dz = tz - d.z, dist = Math.hypot(dx, dy, dz) || 1;
        if (d.t < 0.7) {
          d.y += 14 * dt;
          d.x += (dx / dist) * 12 * dt;
          d.z += (dz / dist) * 12 * dt;
        } else {
          const sp = 30 * dt;
          d.x += (dx / dist) * sp;
          d.y += (dy / dist) * sp;
          d.z += (dz / dist) * sp;
          if (dist < 2.0) {
            explode(d.x, 1, d.z, 6.5, 190);
            done = true;
          }
        }
        d.model.root.rotation.y = Math.atan2(-dx, -dz);
        d.model.root.rotation.x = d.t < 0.7 ? 0 : 0.5;
        for (const r of d.model.rotors) r.material.opacity = 0.2 + Math.random() * 0.3;
      }
      d.model.root.position.set(d.x, d.y, d.z);
      if (done) {
        scene.remove(d.model.root);
        strikeDrones.splice(i, 1);
      }
    }
  }

  function togglePilot() {
    if (!LEVEL.drones || G.inVeh || !player.alive) return;
    if (G.piloting) return endPilot("DRONE RECALLED");
    if (G.pilotCd > 0) return msg(`BOMBER RECHARGING (${Math.ceil(G.pilotCd)}s)`, 1);
    G.piloting = true;
    mouse.fire = false;
    pilot = { x: player.x, y: 4, z: player.z - 3, vx: 0, vz: 0, battery: 24, bombs: 6, bombCd: 0, model: buildDrone(0xffd500, 1.8) };
    msg("BOMBER: WASD fly · Space up · Shift down · Click bomb · F recall", 3);
  }
  function endPilot(text) {
    if (pilot) scene.remove(pilot.model.root);
    pilot = null;
    G.piloting = false;
    G.pilotCd = 12;
    mouse.fire = false;
    if (text) msg(text, 1.6);
  }

  function updatePilot(dt) {
    poseUnit(player, dt, false);
    player.model.root.visible = true;
    const lk = 1.9 * dt;
    if (keys.ArrowLeft) player.yaw += lk;
    if (keys.ArrowRight) player.yaw -= lk;
    if (keys.ArrowUp) player.pitch += lk * 0.7;
    if (keys.ArrowDown) player.pitch -= lk * 0.7;
    const fx_ = -Math.sin(player.yaw), fz_ = -Math.cos(player.yaw), rx = Math.cos(player.yaw), rz = -Math.sin(player.yaw);
    let mx = 0, mz = 0;
    if (keys.KeyW) { mx += fx_; mz += fz_; }
    if (keys.KeyS) { mx -= fx_; mz -= fz_; }
    if (keys.KeyD) { mx += rx; mz += rz; }
    if (keys.KeyA) { mx -= rx; mz -= rz; }
    mx += fx_ * -pad.ly + rx * pad.lx;
    mz += fz_ * -pad.ly + rz * pad.lx;
    const ml = Math.hypot(mx, mz) || 1;
    const tvx = (mx / ml) * 17 * (mx || mz ? 1 : 0), tvz = (mz / ml) * 17 * (mx || mz ? 1 : 0);
    pilot.vx += (tvx - pilot.vx) * Math.min(1, dt * 5);
    pilot.vz += (tvz - pilot.vz) * Math.min(1, dt * 5);
    pilot.x = clamp(pilot.x + pilot.vx * dt, -FIELD_X, FIELD_X);
    pilot.z = clamp(pilot.z + pilot.vz * dt, -260, LINE_Z - 2);
    if (keys.Space || pad.rb) pilot.y += 11 * dt;
    if (keys.ShiftLeft || keys.ShiftRight || pad.lb) pilot.y -= 11 * dt;
    pilot.y = clamp(pilot.y, 2, 70);
    pilot.battery -= dt;
    pilot.bombCd -= dt;
    if (mouse.fire && pilot.bombCd <= 0 && pilot.bombs > 0) dropBomb();
    const m = pilot.model;
    m.root.position.set(pilot.x, pilot.y, pilot.z);
    m.root.rotation.y = player.yaw;
    m.root.rotation.x = -(mx || mz ? 0.25 : 0);
    for (const r of m.rotors) r.material.opacity = 0.2 + Math.random() * 0.3;
    if (pilot.battery <= 0) endPilot("DRONE BATTERY DEPLETED");
    else if (pilot.bombs <= 0 && pilot.bombCd < -2) endPilot("OUT OF BOMBS — DRONE RETURNING");
  }

  function dropBomb() {
    pilot.bombs--;
    pilot.bombCd = 0.7;
    const mesh_ = new THREE.Mesh(sphereGeo, new THREE.MeshBasicMaterial({ color: 0x222222 }));
    mesh_.scale.set(0.25, 0.25, 0.4);
    scene.add(mesh_);
    bombs.push({ x: pilot.x, y: pilot.y - 0.4, z: pilot.z, vx: pilot.vx, vz: pilot.vz, vy: 0, mesh: mesh_ });
    play("reinf", 0.3, 0.1);
  }

  function updateBombs(dt) {
    for (let i = bombs.length - 1; i >= 0; i--) {
      const b = bombs[i];
      b.vy -= 22 * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.z += b.vz * dt;
      b.mesh.position.set(b.x, b.y, b.z);
      if (b.y <= 0.3) {
        explode(b.x, 0.5, b.z, 6.5, 170);
        scene.remove(b.mesh);
        bombs.splice(i, 1);
      }
    }
  }

  function clearDrones() {
    for (const d of strikeDrones) scene.remove(d.model.root);
    strikeDrones.length = 0;
    for (const b of bombs) scene.remove(b.mesh);
    bombs.length = 0;
    if (pilot) scene.remove(pilot.model.root);
    pilot = null;
    G.piloting = false;
    G.pilotCd = 0;
    G.droneCharges = 3;
    G.cannonCd = 0;
  }

  // ------------------------------------------------------------------- audio
  const SND = {};
  const sndLast = {};
  function loadAudio() {
    const files = {
      fire: "fire.mp3", boom: "explosion.mp3", hurt: "damage.mp3", death: "death.mp3", heal: "health.mp3",
      clear: "clear.mp3", wave: "level up.mp3", empty: "ammo out.mp3", boss: "b1e.mp3", bossDie: "b1d.mp3",
      win: "win.mp3", boss2: "b2e.mp3", bossDie2: "b2d.mp3", music: "Alpha Mission - Jimena Contreras.mp3", reinf: "ammo.mp3"
    };
    for (const [k, f] of Object.entries(files)) {
      const a = new Audio(encodeURI("assets/" + f));
      a.preload = "auto";
      SND[k] = a;
    }
  }
  function play(name, vol = 1, gap = 0.05) {
    const a = SND[name];
    if (!a) return;
    const now = performance.now() / 1000;
    if (now - (sndLast[name] || 0) < gap) return;
    sndLast[name] = now;
    const c = a.cloneNode();
    c.volume = clamp(vol, 0, 1);
    c.play().catch(() => {});
  }
  function music(on) {
    const m = SND.music;
    if (!m) return;
    m.loop = true;
    m.volume = 0.12;
    if (on) m.play().catch(() => {});
    else {
      m.pause();
      m.currentTime = 0;
    }
  }

  // --------------------------------------------------------------- particles
  const fx = [];
  const sphereGeo = new THREE.SphereGeometry(1, 6, 5);
  const tracerGeo = new THREE.BoxGeometry(1, 1, 1);
  const tracerPool = [];
  function spawnFx(x, y, z, color, n, speed, size, life, gravity = GRAVITY_PARTICLE) {
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(sphereGeo, new THREE.MeshBasicMaterial({ color, transparent: true }));
      m.position.set(x, y, z);
      m.scale.setScalar(size * rnd(0.6, 1.3));
      scene.add(m);
      const a = Math.random() * Math.PI * 2;
      const s = speed * rnd(0.3, 1);
      fx.push({ m, vx: Math.cos(a) * s, vy: rnd(0.3, 1) * speed, vz: Math.sin(a) * s, life: life * rnd(0.6, 1), max: life, g: gravity, grow: 0 });
    }
  }
  function flashAt(v, size = 0.28) {
    const m = new THREE.Mesh(sphereGeo, new THREE.MeshBasicMaterial({ color: 0xffe9a0, transparent: true }));
    m.position.copy(v);
    m.scale.setScalar(size);
    scene.add(m);
    fx.push({ m, vx: 0, vy: 0, vz: 0, life: 0.06, max: 0.06, g: 0, grow: 0 });
  }
  function puff(x, y, z, color, size = 0.5, n = 5) {
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(sphereGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.7 }));
      m.position.set(x, y, z);
      m.scale.setScalar(size * 0.4);
      scene.add(m);
      fx.push({ m, vx: rnd(-1, 1), vy: rnd(0.5, 2), vz: rnd(-1, 1), life: 0.7, max: 0.7, g: -1, grow: size * 2 });
    }
  }
  function tracer(a, b, color) {
    let t = tracerPool.pop();
    if (!t) {
      t = new THREE.Mesh(tracerGeo, new THREE.MeshBasicMaterial({ color, transparent: true, fog: false }));
      scene.add(t);
    }
    t.material.color.setHex(color);
    t.visible = true;
    const len = a.distanceTo(b);
    t.position.copy(a).add(b).multiplyScalar(0.5);
    t.lookAt(b);
    t.scale.set(0.035, 0.035, len);
    t.material.opacity = 0.9;
    fx.push({ tracer: t, life: 0.07, max: 0.07 });
  }
  function updateFx(dt) {
    for (let i = fx.length - 1; i >= 0; i--) {
      const p = fx[i];
      p.life -= dt;
      if (p.tracer) {
        p.tracer.material.opacity = Math.max(0, p.life / p.max) * 0.9;
        if (p.life <= 0) {
          p.tracer.visible = false;
          tracerPool.push(p.tracer);
          fx.splice(i, 1);
        }
        continue;
      }
      if (p.life <= 0) {
        scene.remove(p.m);
        p.m.material.dispose();
        fx.splice(i, 1);
        continue;
      }
      p.vy -= p.g * dt;
      p.m.position.x += p.vx * dt;
      p.m.position.y = Math.max(0.03, p.m.position.y + p.vy * dt);
      p.m.position.z += p.vz * dt;
      if (p.grow) p.m.scale.addScalar(p.grow * dt);
      p.m.material.opacity = clamp(p.life / p.max, 0, 1);
    }
  }

  // --------------------------------------------------------------- ray casts
  const _v = new THREE.Vector3();

  function rayAABB(ox, oy, oz, dx, dy, dz, c, maxT) {
    let tmin = 0, tmax = maxT;
    const slabs = [
      [ox, dx, c.minx, c.maxx],
      [oy, dy, 0, c.h],
      [oz, dz, c.minz, c.maxz]
    ];
    for (const [o, d, lo, hi] of slabs) {
      if (Math.abs(d) < 1e-9) {
        if (o < lo || o > hi) return -1;
      } else {
        let t1 = (lo - o) / d, t2 = (hi - o) / d;
        if (t1 > t2) [t1, t2] = [t2, t1];
        if (t1 > tmin) tmin = t1;
        if (t2 < tmax) tmax = t2;
        if (tmin > tmax) return -1;
      }
    }
    // origin inside the box: ignore (shooter standing at its own cover)
    return tmin > 0.001 ? tmin : -1;
  }

  // Returns {t, kind: 'ground'|'cover'|'unit'|'none', unit, y}
  function castRay(ox, oy, oz, dx, dy, dz, maxT, targets) {
    let best = { t: maxT, kind: "none" };
    if (dy < -1e-6) {
      const t = -oy / dy;
      if (t > 0 && t < best.t) best = { t, kind: "ground" };
    }
    for (const c of covers) {
      const t = rayAABB(ox, oy, oz, dx, dy, dz, c, best.t);
      if (t > 0 && t < best.t) best = { t, kind: "cover" };
    }
    const a = dx * dx + dz * dz;
    if (a > 1e-8) {
      for (const u of targets) {
        if (!u.alive) continue;
        const cx = ox - u.x, cz = oz - u.z;
        const b = cx * dx + cz * dz;
        const cc = cx * cx + cz * cz - u.r * u.r;
        const disc = b * b - a * cc;
        if (disc < 0) continue;
        const t = (-b - Math.sqrt(disc)) / a;
        if (t <= 0 || t >= best.t) continue;
        const y = oy + dy * t;
        if (y < 0 || y > u.h) continue;
        best = { t, kind: "unit", unit: u, y };
      }
    }
    return best;
  }

  // ------------------------------------------------------------------ combat
  function hurtPlayer(dmg) {
    if (!player.alive || G.mode !== "playing") return;
    player.hp -= dmg;
    shake = Math.min(1, shake + 0.18);
    $("hurt").style.transition = "none";
    $("hurt").style.opacity = String(clamp(0.5 + dmg / 30, 0.5, 1));
    requestAnimationFrame(() => {
      $("hurt").style.transition = "opacity .6s";
      $("hurt").style.opacity = "0";
    });
    play("hurt", 0.35, 0.15);
    rumble(0.7, 0.9, 160);
    if (player.hp <= 0) {
      player.hp = 0;
      player.alive = false;
      endGame(false, "You were killed in action.");
    }
  }

  function damageUnit(u, dmg, headshot, heavy) {
    if (!u.alive) return;
    if (u.isVehicle) return damageApc(dmg);
    if (u.isPlayer) return hurtPlayer(dmg);
    if (u.def && u.def.armor && !heavy) dmg *= u.def.armor;
    u.hp -= dmg;
    if (u.hp <= 0) killUnit(u, headshot);
  }

  function killUnit(u, headshot) {
    u.alive = false;
    u.deathT = 0;
    u.fallDir = Math.random() < 0.5 ? 1 : -1;
    if (u.team === "enemy") {
      G.kills++;
      G.enemies.splice(G.enemies.indexOf(u), 1);
      puff(u.x, 0.5, u.z, 0x8a7a55, 0.7, 4);
      play("death", 0.25, 0.12);
      if (u.def.vehicle) {
        spawnFx(u.x, 1.5, u.z, 0xff8a1f, 30, 12, 0.2, 1);
        puff(u.x, 1.5, u.z, 0x222222, 2, 8);
        play("boom", 0.6, 0.1);
        u.model.root.traverse((o) => {
          if (o.isMesh) o.material = mat(0x1a1a1a);
        });
      }
      if (u.def.boss) {
        play(G.levelIdx ? "bossDie2" : "bossDie", 1);
        spawnFx(u.x, 1.5, u.z, 0xff8a1f, 35, 14, 0.2, 1.1);
        puff(u.x, 1, u.z, 0x222222, 1.6, 10);
      }
    } else {
      G.friends.splice(G.friends.indexOf(u), 1);
      play("death", 0.3, 0.12);
      puff(u.x, 0.5, u.z, 0x8a7a55, 0.7, 4);
      if (u.model.marker) u.model.marker.visible = false;
      msg("Soldier down!", 1.2);
    }
    G.corpses.push(u);
  }

  const hitEl = $("hit");
  let hitTimer = 0;
  function hitMarker(head) {
    hitEl.className = "on" + (head ? " head" : "");
    clearTimeout(hitTimer);
    hitTimer = setTimeout(() => (hitEl.className = ""), 90);
  }

  // shooter fires along (dx,dy,dz) from origin; applies damage to units on the opposing team
  function fireShot(shooter, ox, oy, oz, dx, dy, dz, spread, dmg, muzzleV, maxT = 160) {
    const sx = rnd(-spread, spread), sy = rnd(-spread, spread);
    _v.set(dx + sx, dy + sy, dz + sx * 0.5).normalize();
    const targets = shooter.team === "friend" ? G.enemies : enemyTargets();
    const hit = castRay(ox, oy, oz, _v.x, _v.y, _v.z, maxT, targets);
    const end = new THREE.Vector3(ox + _v.x * hit.t, oy + _v.y * hit.t, oz + _v.z * hit.t);
    if (shooter.team === "enemy" && shooter.def && shooter.def.rocket && hit.kind !== "none") {
      // rockets / shells splash infantry around the impact
      spawnFx(end.x, Math.max(0.5, end.y), end.z, 0xff8a1f, 8, 7, 0.18, 0.5);
      for (const t of enemyTargets()) {
        if (t.isVehicle || t === hit.unit) continue;
        const d = Math.hypot(t.x - end.x, t.z - end.z);
        if (d < 4 + t.r) damageUnit(t, (shooter.def.splash || shooter.def.dmg) * (1 - 0.6 * (d / (4 + t.r))), false);
      }
    }
    if (muzzleV) {
      tracer(muzzleV, end, shooter.team === "friend" ? 0xfff0a0 : shooter.def && shooter.def.rocket ? 0xffa030 : 0xff6a4a);
      flashAt(muzzleV, shooter.isPlayer ? 0.2 : 0.3);
    }
    if (hit.kind === "ground") puff(end.x, 0.1, end.z, 0x7b6a48, 0.4, 3);
    else if (hit.kind === "cover") puff(end.x, end.y, end.z, 0xc8b078, 0.3, 3);
    else if (hit.kind === "unit") {
      const veh = hit.unit.isVehicle;
      const head = !veh && !(hit.unit.def && hit.unit.def.vehicle) && hit.y > hit.unit.h * 0.85;
      if (veh) {
        dmg *= (shooter.def && shooter.def.vehMul) || hit.unit.armor || 0.4;
        if (shooter.def && shooter.def.rocket) {
          spawnFx(end.x, end.y, end.z, 0xff8a1f, 12, 8, 0.25, 0.5);
          play("boom", 0.3, 0.25);
        }
      }
      spawnFx(end.x, end.y, end.z, 0xffd27a, 3, 3, 0.07, 0.3);
      if (shooter.isPlayer) {
        hitMarker(head);
        damageUnit(hit.unit, head ? dmg * 2.5 : dmg, head);
      } else {
        damageUnit(hit.unit, dmg, head);
      }
    }
    return hit;
  }

  // ----------------------------------------------------------------- spawning
  function addSoldierModel(look) {
    const m = buildSoldier(look);
    scene.add(m.root);
    return m;
  }

  function addEnemyTankModel(def) {
    const k = def.modelScale || 1;
    const root = new THREE.Group();
    root.rotation.order = "YXZ";
    const body = new THREE.Group();
    body.scale.setScalar(k);
    root.add(body);
    const hullM = mat(def.boss ? 0x2d2a35 : 0x5e5543), dark = mat(0x1c1c1f), accent = mat(def.boss ? 0xb3202a : 0x7a2a2a);
    body.add(mesh(box(3.2, 1.1, 6.6), hullM, 0, 1.0, 0));
    const nose = mesh(box(3.1, 0.8, 1.9), hullM, 0, 0.95, -3.5);
    nose.rotation.x = 0.4;
    body.add(nose);
    for (const sx of [-1, 1]) body.add(mesh(box(0.8, 1.0, 7.0), dark, sx * 1.85, 0.6, 0));
    const tur = new THREE.Group();
    tur.position.set(0, 1.9, 0.3);
    body.add(tur);
    tur.add(mesh(box(2.3, 0.9, 2.8), hullM, 0, 0, 0));
    tur.add(mesh(box(2.35, 0.2, 0.6), accent, 0, 0.1, 0.7));
    const barrel = new THREE.CylinderGeometry(0.13, 0.13, 4.4, 8);
    barrel.rotateX(Math.PI / 2);
    tur.add(mesh(barrel, dark, 0, 0.15, -3.1));
    const muzzle = new THREE.Object3D();
    muzzle.position.set(0, 0.15, -5.3);
    tur.add(muzzle);
    scene.add(root);
    return { root, body, legL: new THREE.Group(), legR: new THREE.Group(), armL: new THREE.Group(), armR: new THREE.Group(), muzzle, marker: null };
  }

  function spawnFriend(x, z) {
    const model = addSoldierModel(FRIEND_LOOK);
    const u = {
      team: "friend", x, z, yaw: 0, hp: 100, maxHp: 100, alive: true, r: 0.5, h: 1.85,
      cd: rnd(0, 0.5), thinkT: rnd(0, 0.3), target: null, walk: rnd(0, 6), speed: 0, model, slot: 0, aimYaw: 0
    };
    G.friends.push(u);
    return u;
  }

  function spawnEnemy(type, x, z) {
    const def = ENEMY_TYPES[type];
    const model = def.vehicle ? addEnemyTankModel(def) : addSoldierModel(ENEMY_LOOK[type]);
    const u = {
      team: "enemy", type, def, x, z, yaw: Math.PI, hp: def.hp, maxHp: def.hp, alive: true,
      r: def.r || 0.5 * def.scale, h: def.h || 1.85 * def.scale, cd: rnd(0.2, 1), thinkT: rnd(0, 0.3), target: null,
      walk: rnd(0, 6), speed: 0, model, phase: "move", phaseT: rnd(1, 4), laneX: x + rnd(-10, 10), melee: 0
    };
    G.enemies.push(u);
    if (def.boss) {
      G.boss = u;
      $("boss").firstElementChild.textContent = LEVEL.bossName;
      $("boss").classList.remove("hidden");
      play(G.levelIdx ? "boss2" : "boss", 1);
      msg(`THE ${LEVEL.bossName} APPROACHES`, 3);
    }
    return u;
  }

  function startWave(i) {
    G.waveIdx = i;
    const isBoss = i >= LEVEL.waves.length;
    const spec = isBoss ? LEVEL.boss : LEVEL.waves[i];
    const q = [];
    for (const [type, n] of Object.entries(spec)) for (let k = 0; k < n; k++) q.push(type);
    // shuffle; commander always first
    q.sort(() => Math.random() - 0.5);
    const ci = q.findIndex((t) => ENEMY_TYPES[t].boss);
    if (ci > 0) q.unshift(q.splice(ci, 1)[0]);
    G.spawnQueue = q;
    G.spawnTimer = 1;
    G.waveState = "spawning";
    G.droneCharges = 3;
    if (isBoss) G.bossSpawned = true;
    if (!isBoss) {
      msg(`WAVE ${i + 1}`, 2.2);
      play("wave", 0.6);
    }
  }

  function updateSpawning(dt) {
    if (G.waveState !== "spawning") return;
    G.spawnTimer -= dt;
    if (G.spawnTimer > 0) return;
    const batch = Math.min(G.spawnQueue.length, 3 + ((Math.random() * 3) | 0));
    const cx = rnd(-FIELD_X + 15, FIELD_X - 15);
    for (let k = 0; k < batch; k++) {
      const type = G.spawnQueue.shift();
      spawnEnemy(type, clamp(cx + rnd(-14, 14), -FIELD_X + 3, FIELD_X - 3), rnd(SPAWN_Z[1], SPAWN_Z[0]));
    }
    G.spawnTimer = rnd(3.5, 6);
    if (G.spawnQueue.length === 0) G.waveState = "fighting";
  }

  function updateWaveFlow(dt) {
    if (G.waveState === "fighting" && G.enemies.length === 0) {
      if (G.waveIdx >= LEVEL.waves.length) {
        endGame(true);
        return;
      }
      play("clear", 0.7);
      G.waveState = "intermission";
      G.timer = PREP;
      msg(G.waveIdx === LEVEL.waves.length - 1 ? "FINAL ASSAULT INCOMING — PREPARE" : `WAVE CLEARED — ${PREP}s TO PREPARE`, 3);
      // reinforcements, repairs, medkit
      const add = Math.min(LEVEL.reinforcements, MAX_SQUAD - G.friends.length);
      for (let i = 0; i < add; i++) spawnFriend(rnd(-20, 20), LINE_Z + 6);
      if (add > 0) play("reinf", 0.6);
      for (const f of G.friends) f.hp = Math.min(f.maxHp, f.hp + 35);
      G.line = Math.min(LEVEL.lineHp, G.line + 2);
      spawnPickup(rnd(-12, 12), PLAYER_START.z + rnd(6, 14));
      if (LEVEL.vehicle) {
        if (apc && !apc.alive) {
          removeApc();
          spawnApc(0, LINE_Z - 14, LEVEL.vehicle);
          setTimeout(() => msg(`A NEW ${apc ? apc.name : "VEHICLE"} HAS BEEN DELIVERED`, 2.2), 2600);
        } else if (apc) apc.hp = Math.min(apc.maxHp, apc.hp + apc.maxHp * 0.4);
      }
    } else if (G.waveState === "intermission") {
      G.timer -= dt;
      if (G.timer <= 0) startWave(G.waveIdx + 1);
    }
  }

  // ----------------------------------------------------------------- pickups
  function spawnPickup(x, z) {
    const g = new THREE.Group();
    g.add(mesh(box(0.8, 0.5, 0.55), mat(0xe9eef0), 0, 0, 0));
    g.add(mesh(box(0.2, 0.52, 0.57), new THREE.MeshBasicMaterial({ color: 0xe02424 }), 0, 0, 0, false));
    g.add(mesh(box(0.62, 0.52, 0.2), new THREE.MeshBasicMaterial({ color: 0xe02424 }), 0, 0, 0, false));
    g.position.set(x, 0.8, z);
    scene.add(g);
    G.pickups.push({ x, z, g });
  }

  // -------------------------------------------------------------- collisions
  function pushOutCovers(u) {
    for (const c of covers) {
      const px = clamp(u.x, c.minx, c.maxx), pz = clamp(u.z, c.minz, c.maxz);
      let dx = u.x - px, dz = u.z - pz;
      const d2 = dx * dx + dz * dz;
      if (d2 < u.r * u.r) {
        if (d2 < 1e-6) {
          // inside: push to the nearest side on z
          u.z = u.z < (c.minz + c.maxz) / 2 ? c.minz - u.r : c.maxz + u.r;
        } else {
          const d = Math.sqrt(d2);
          u.x = px + (dx / d) * u.r;
          u.z = pz + (dz / d) * u.r;
        }
      }
    }
    if (apc && apc.alive && u !== apc) {
      const dx = u.x - apc.x, dz = u.z - apc.z, d = Math.hypot(dx, dz), m = apc.r + u.r;
      if (d < m && d > 1e-4) {
        u.x = apc.x + (dx / d) * m;
        u.z = apc.z + (dz / d) * m;
      }
    }
    u.x = clamp(u.x, -FIELD_X, FIELD_X);
  }

  function separate(list, i) {
    const u = list[i];
    for (let j = i + 1; j < list.length; j++) {
      const o = list[j];
      const dx = u.x - o.x, dz = u.z - o.z;
      const d2 = dx * dx + dz * dz;
      const m = u.r + o.r + 0.15;
      if (d2 < m * m && d2 > 1e-6) {
        const d = Math.sqrt(d2), push = (m - d) * 0.5;
        u.x += (dx / d) * push;
        u.z += (dz / d) * push;
        o.x -= (dx / d) * push;
        o.z -= (dz / d) * push;
      }
    }
  }

  // ------------------------------------------------------------- unit models
  function poseUnit(u, dt, moving) {
    const m = u.model;
    if (u.alive) {
      u.walk += dt * (u.speed * 2.2);
      const sw = moving ? Math.sin(u.walk) * 0.75 : 0;
      m.legL.rotation.x = sw;
      m.legR.rotation.x = -sw;
      m.armL.rotation.x = 1.15 + (moving ? Math.sin(u.walk * 2) * 0.03 : 0);
      m.body.position.y = moving ? Math.abs(Math.sin(u.walk)) * 0.05 : 0;
      m.root.position.set(u.x, 0, u.z);
      m.root.rotation.y = u.yaw;
    } else {
      u.deathT += dt;
      if (u.def && u.def.vehicle) {
        m.root.position.set(u.x, 0, u.z);
        m.root.rotation.y = u.yaw;
        return;
      }
      const k = Math.min(1, u.deathT / 0.5);
      m.root.rotation.x = k * 1.5 * (u.fallDir || 1);
      m.root.position.set(u.x, -0.05 + k * 0.0, u.z);
      m.body.position.y = -k * 0.45;
    }
  }

  // -------------------------------------------------------------------- AI
  function nearest(from, list, maxD) {
    let best = null, bd = maxD * maxD;
    for (const o of list) {
      if (!o.alive) continue;
      const dx = o.x - from.x, dz = o.z - from.z, d = dx * dx + dz * dz;
      if (d < bd) {
        bd = d;
        best = o;
      }
    }
    return best;
  }

  function moveToward(u, tx, tz, speed, dt) {
    const dx = tx - u.x, dz = tz - u.z, d = Math.hypot(dx, dz);
    if (d < 0.05) return 0;
    const s = Math.min(speed, d / dt);
    u.x += (dx / d) * s * dt;
    u.z += (dz / d) * s * dt;
    return s;
  }

  function aimAt(shooter, target, spread, dmg) {
    const m = shooter.model.muzzle;
    m.getWorldPosition(_mz);
    const ox = shooter.x, oy = 1.4 * (shooter.def ? shooter.def.scale : 1), oz = shooter.z;
    const tx = target.x, ty = 1.25 * (target.def ? target.def.scale : 1), tz = target.z;
    const dx = tx - ox, dy = ty - oy, dz = tz - oz;
    const len = Math.hypot(dx, dy, dz) || 1;
    fireShot(shooter, ox, oy, oz, dx / len, dy / len, dz / len, spread + len * 0.00018, dmg, _mz.clone());
  }
  const _mz = new THREE.Vector3();

  function updateFriend(u, dt, idx, total) {
    // slot position from order
    const ord = ORDERS[G.order];
    const slotX = (idx - (total - 1) / 2) * Math.min(9, 60 / Math.max(total, 1)) + (idx % 2 ? 2 : -2);
    const slotZ = ord.z + (idx % 2) * 2.8;

    u.thinkT -= dt;
    if (u.thinkT <= 0) {
      u.thinkT = rnd(0.3, 0.55);
      u.target = nearest(u, G.enemies, 95);
    }
    if (u.target && !u.target.alive) u.target = null;

    const dxs = slotX - u.x, dzs = slotZ - u.z, ds = Math.hypot(dxs, dzs);
    let moving = false;
    if (ds > 1.5) {
      const speed = ds > 18 ? 6.2 : 4.2;
      u.speed = moveToward(u, slotX, slotZ, speed, dt);
      moving = true;
    } else u.speed = 0;

    if (u.target) {
      const want = Math.atan2(-(u.target.x - u.x), -(u.target.z - u.z));
      u.yaw = lerpAngle(u.yaw, want, Math.min(1, dt * 9));
      u.cd -= dt;
      if (u.cd <= 0 && Math.abs(((want - u.yaw + Math.PI) % (Math.PI * 2)) - Math.PI) < 0.35) {
        u.cd = rnd(0.45, 0.9);
        aimAt(u, u.target, 0.03, 26);
        play("fire", 0.1, 0.09);
      }
    } else if (moving) {
      u.yaw = lerpAngle(u.yaw, Math.atan2(-dxs, -dzs), Math.min(1, dt * 8));
    } else {
      u.yaw = lerpAngle(u.yaw, 0, Math.min(1, dt * 3));
    }
    pushOutCovers(u);
    poseUnit(u, dt, moving);
  }

  function breach(u) {
    G.line -= u.def.breach;
    spawnFx(u.x, 1, u.z, 0xff4136, 10, 6, 0.2, 0.5);
    play("boom", 0.4, 0.1);
    msg(G.line > 0 ? "THEY ARE THROUGH THE LINE!" : "LINE BROKEN", 1.2);
    u.alive = false;
    G.enemies.splice(G.enemies.indexOf(u), 1);
    scene.remove(u.model.root);
    if (u === G.boss) G.boss = null;
    if (G.line <= 0) {
      G.line = 0;
      endGame(false, "The enemy broke through your line.");
    }
  }

  function updateEnemy(u, dt) {
    const def = u.def;
    u.thinkT -= dt;
    if (u.thinkT <= 0) {
      u.thinkT = rnd(0.25, 0.5);
      u.target = nearest(u, enemyTargets(), def.melee ? 60 : def.range + 10);
      if (def.rocket && apc && apc.alive && Math.hypot(apc.x - u.x, apc.z - u.z) < def.range) u.target = apc;
    }
    if (u.target && !u.target.alive) u.target = null;

    let moving = false;
    let tx = u.laneX, tz = LINE_Z;

    if (def.melee) {
      // runners charge the nearest defender, otherwise the line
      if (u.target) {
        tx = u.target.x;
        tz = u.target.z;
        const d = Math.hypot(tx - u.x, tz - u.z);
        if (d < 1.2 + (u.target.r || 0.5)) {
          u.melee -= dt;
          u.speed = 0;
          if (u.melee <= 0) {
            u.melee = def.rate;
            damageUnit(u.target, def.dmg, false);
            if (u.target.isPlayer) play("hurt", 0.3, 0.2);
          }
          u.yaw = lerpAngle(u.yaw, Math.atan2(-(tx - u.x), -(tz - u.z)), Math.min(1, dt * 12));
          pushOutCovers(u);
          poseUnit(u, dt, false);
          return;
        }
      }
      u.speed = moveToward(u, tx, tz, def.speed, dt);
      moving = true;
      u.yaw = lerpAngle(u.yaw, Math.atan2(-(tx - u.x), -(tz - u.z)), Math.min(1, dt * 8));
    } else {
      const inRange = u.target && Math.hypot(u.target.x - u.x, u.target.z - u.z) < def.range;
      u.phaseT -= dt;
      if (def.burst) {
        if (u.phase === "move" && inRange && u.phaseT <= 0) {
          u.phase = "fire";
          u.phaseT = rnd(1.4, 2.8);
        } else if (u.phase === "fire" && (u.phaseT <= 0 || !inRange)) {
          u.phase = "move";
          u.phaseT = rnd(1.8, 3.5);
        }
      } else u.phase = inRange ? "both" : "move";

      if (u.phase !== "fire") {
        u.speed = moveToward(u, tx, tz, def.speed, dt);
        moving = true;
      } else u.speed = 0;

      if (inRange && (u.phase === "fire" || u.phase === "both")) {
        const want = Math.atan2(-(u.target.x - u.x), -(u.target.z - u.z));
        u.yaw = lerpAngle(u.yaw, want, Math.min(1, dt * 8));
        u.cd -= dt;
        if (u.cd <= 0) {
          u.cd = def.rate * rnd(0.8, 1.4);
          aimAt(u, u.target, def.spread * (moving ? 1.5 : 1), def.dmg);
          play("fire", u.def.boss ? 0.35 : 0.12, 0.09);
        }
      } else {
        u.yaw = lerpAngle(u.yaw, Math.atan2(-(tx - u.x), -(tz - u.z)), Math.min(1, dt * 6));
      }
    }

    pushOutCovers(u);
    if (u.z >= LINE_Z - 1) return breach(u);
    poseUnit(u, dt, moving);
  }

  // --------------------------------------------- loadout, throwables, controller
  const pad = { active: false, lx: 0, ly: 0, rx: 0, ry: 0, fire: false, ads: false, sprint: false, lb: false, rb: false, prev: [] };
  let padRef = null;
  const grenades = [];
  const mines = [];

  function rumble(strong, weak, ms) {
    try {
      const a = padRef && padRef.vibrationActuator;
      if (a && a.playEffect) a.playEffect("dual-rumble", { duration: ms, strongMagnitude: strong, weakMagnitude: weak });
    } catch (e) {}
  }
  function clearMouse() {
    mouse.fire = mouse.ads = mouse.mFire = mouse.mAds = mouse.kFire = false;
  }

  function resetLoadout() {
    player.wp = { rifle: { ammo: WEAPONS.rifle.mag, res: WEAPONS.rifle.resMax }, pistol: { ammo: WEAPONS.pistol.mag, res: WEAPONS.pistol.resMax } };
    player.weapon = "rifle";
    player.reloadT = player.swapT = player.meleeT = player.meleeCd = player.grenCd = 0;
    kit.gren = kit.grenMax;
    kit.mines = kit.minesMax;
    for (const g of grenades) scene.remove(g.mesh);
    grenades.length = 0;
    for (const m of mines) scene.remove(m.mesh);
    mines.length = 0;
  }

  function setWeapon(w) {
    if (player.weapon === w || G.inVeh || G.piloting) return;
    player.weapon = w;
    player.reloadT = 0;
    player.swapT = 0.25;
    play("reinf", 0.2, 0.1);
  }
  function cycleWeapon() {
    setWeapon(WEAPON_ORDER[(WEAPON_ORDER.indexOf(player.weapon) + 1) % WEAPON_ORDER.length]);
  }

  function startReload() {
    const w = WEAPONS[player.weapon];
    if (!w || player.reloadT > 0 || G.inVeh || G.piloting) return;
    const st = player.wp[player.weapon];
    if (st.ammo >= w.mag) return;
    if (st.res <= 0) return msg("NO AMMO — RESUPPLY AT A CRATE", 1.4);
    player.reloadT = w.reload;
    player.reloadWeapon = player.weapon;
    play("empty", 0.4, 0.3);
  }
  function finishReload() {
    const w = WEAPONS[player.reloadWeapon], st = player.wp[player.reloadWeapon];
    if (!w || !st) return;
    const take = Math.min(w.mag - st.ammo, st.res);
    st.ammo += take;
    st.res -= take;
  }

  function shootPlayer() {
    const w = WEAPONS[player.weapon], st = player.wp[player.weapon];
    st.ammo--;
    player.fireCd = w.rate;
    const cp = Math.cos(player.pitch);
    const dx = -Math.sin(player.yaw) * cp, dy = Math.sin(player.pitch), dz = -Math.cos(player.yaw) * cp;
    const origin = camRayOrigin();
    player.model.muzzle.getWorldPosition(_mz);
    const spread = (mouse.ads ? w.spread[1] : w.spread[0]) + (player.speed > 0 ? 0.01 : 0) + recoilKick * 0.4;
    fireShot(player, origin.x, origin.y, origin.z, dx, dy, dz, spread, w.dmg, firstPerson ? null : _mz.clone(), 400);
    if (firstPerson) {
      _mz.set(origin.x + dx * 0.8 + Math.cos(player.yaw) * 0.15, origin.y - 0.2, origin.z + dz * 0.8 - Math.sin(player.yaw) * 0.15);
      flashAt(_mz, 0.14);
    }
    recoilKick = Math.min(0.05, recoilKick + w.kick * 2);
    player.pitch += w.kick + recoilKick * 0.15;
    play("fire", w.vol, 0.05);
    rumble(0, 0.35, 40);
    if (st.ammo <= 0 && st.res > 0) startReload();
  }

  function meleeSwing() {
    if (player.meleeCd > 0 || G.inVeh || G.piloting || !player.alive) return;
    player.meleeCd = 0.55;
    player.meleeT = 0.35;
    player.reloadT = 0;
    const [fx_, fz_] = forwardVec(player.yaw);
    let hit = false;
    for (const e of [...G.enemies]) {
      const dx = e.x - player.x, dz = e.z - player.z, d = Math.hypot(dx, dz);
      if (d < 2.5 + e.r && (dx * fx_ + dz * fz_) / (d || 1) > 0.2) {
        damageUnit(e, 80, false);
        puff(e.x, 1.2, e.z, 0xcc3322, 0.4, 3);
        hit = true;
      }
    }
    if (hit) {
      hitMarker(false);
      play("damage", 0.4, 0.1);
      shake = Math.min(1, shake + 0.1);
      rumble(0.5, 0.3, 90);
    }
  }

  function throwGrenade() {
    if (G.inVeh || G.piloting || !player.alive || G.mode !== "playing") return;
    if (player.grenCd > 0) return;
    if (kit.gren <= 0) return msg("NO GRENADES — RESUPPLY AT A CRATE", 1.4);
    kit.gren--;
    player.grenCd = 0.9;
    const cp = Math.cos(player.pitch + 0.18);
    const dx = -Math.sin(player.yaw) * cp, dy = Math.sin(player.pitch + 0.18), dz = -Math.cos(player.yaw) * cp;
    const m = new THREE.Mesh(sphereGeo, new THREE.MeshStandardMaterial({ color: 0x3b4a2a }));
    m.scale.setScalar(0.14);
    scene.add(m);
    grenades.push({ x: player.x + dx * 0.7, y: 1.55, z: player.z + dz * 0.7, vx: dx * 18, vy: dy * 18 + 3.5, vz: dz * 18, fuse: 2.4, mesh: m });
    play("reinf", 0.3, 0.1);
  }

  function updateGrenades(dt) {
    for (let i = grenades.length - 1; i >= 0; i--) {
      const g = grenades[i];
      g.fuse -= dt;
      g.vy -= 22 * dt;
      const ox = g.x, oz = g.z;
      g.x += g.vx * dt;
      g.y += g.vy * dt;
      g.z += g.vz * dt;
      if (g.y < 0.14) {
        g.y = 0.14;
        g.vy = Math.abs(g.vy) * 0.35;
        g.vx *= 0.6;
        g.vz *= 0.6;
      }
      for (const c of covers) {
        if (g.y < c.h && g.x > c.minx - 0.1 && g.x < c.maxx + 0.1 && g.z > c.minz - 0.1 && g.z < c.maxz + 0.1) {
          g.x = ox;
          g.z = oz;
          g.vx *= -0.4;
          g.vz *= -0.4;
        }
      }
      g.x = clamp(g.x, -FIELD_X, FIELD_X);
      g.mesh.position.set(g.x, g.y, g.z);
      if (g.fuse <= 0) {
        explode(g.x, Math.max(g.y, 0.4), g.z, 6.5, 200);
        scene.remove(g.mesh);
        grenades.splice(i, 1);
      }
    }
  }

  function placeMine() {
    if (G.inVeh || G.piloting || !player.alive || G.mode !== "playing") return;
    if (kit.mines <= 0) return msg("NO MINES — RESUPPLY AT A CRATE", 1.4);
    if (mines.length >= 16) return msg("MINE LIMIT REACHED", 1.2);
    const [fx_, fz_] = forwardVec(player.yaw);
    const x = clamp(player.x + fx_ * 1.8, -FIELD_X + 1, FIELD_X - 1);
    const z = Math.min(player.z + fz_ * 1.8, LINE_Z - 4);
    const g = new THREE.Group();
    const disc = new THREE.CylinderGeometry(0.38, 0.42, 0.12, 12);
    g.add(mesh(disc, mat(0x4a4f3a), 0, 0.06, 0));
    const lightMat = new THREE.MeshBasicMaterial({ color: 0xffcc00 });
    const light = new THREE.Mesh(sphereGeo, lightMat);
    light.scale.setScalar(0.07);
    light.position.y = 0.15;
    g.add(light);
    g.position.set(x, 0, z);
    scene.add(g);
    kit.mines--;
    mines.push({ x, z, armT: 1.2, mesh: g, lightMat });
    play("ammo", 0.5, 0.1);
  }

  function updateMines(dt) {
    for (let i = mines.length - 1; i >= 0; i--) {
      const m = mines[i];
      m.armT -= dt;
      const on = Math.floor(G.time * 2.5) % 2 === 0;
      m.lightMat.color.setHex(m.armT > 0 ? 0xffcc00 : on ? 0xff2020 : 0x550000);
      if (m.armT > 0) continue;
      for (const e of G.enemies) {
        if (Math.hypot(e.x - m.x, e.z - m.z) < 1.5 + e.r * 0.5) {
          explode(m.x, 0.4, m.z, 6, 260);
          scene.remove(m.mesh);
          mines.splice(i, 1);
          break;
        }
      }
    }
  }

  function nearCrate() {
    for (const c of CRATES) if (Math.hypot(c.x - player.x, c.z - player.z) < 4.2) return c;
    return null;
  }
  function resupply() {
    player.wp.rifle.res = WEAPONS.rifle.resMax;
    player.wp.pistol.res = WEAPONS.pistol.resMax;
    kit.gren = kit.grenMax;
    kit.mines = kit.minesMax;
    play("ammo", 0.7, 0.2);
    msg("RESUPPLIED — ammo · grenades · mines", 1.6);
  }
  function interact() {
    if (G.piloting || G.mode !== "playing") return;
    if (G.inVeh) return toggleVehicle();
    const c = nearCrate();
    const dv = apc && apc.alive ? Math.hypot(apc.x - player.x, apc.z - player.z) : 1e9;
    if (c && Math.hypot(c.x - player.x, c.z - player.z) <= dv) return resupply();
    toggleVehicle();
  }
  function skipPrep() {
    if (G.mode === "playing" && G.waveState === "intermission" && G.timer > 1) G.timer = 0.01;
  }

  // ---- gamepad (Xbox / standard mapping)
  const dz = (v, d = 0.16) => {
    const a = Math.abs(v);
    return a < d ? 0 : (Math.sign(v) * (a - d)) / (1 - d);
  };
  function pollPad() {
    const list = navigator.getGamepads ? navigator.getGamepads() : [];
    let gp = null;
    for (const p of list) if (p && p.connected) { gp = p; break; }
    if (!gp) {
      pad.active = false;
      padRef = null;
      pad.lx = pad.ly = pad.rx = pad.ry = 0;
      pad.fire = pad.ads = pad.sprint = pad.lb = pad.rb = false;
      mouse.fire = !!(mouse.mFire || mouse.kFire);
      mouse.ads = !!mouse.mAds;
      return;
    }
    padRef = gp;
    if (!pad.active) {
      pad.active = true;
      msg("CONTROLLER CONNECTED", 1.5);
    }
    const b = (i) => gp.buttons[i];
    const down = (i) => !!(b(i) && b(i).pressed);
    pad.lx = dz(gp.axes[0] || 0);
    pad.ly = dz(gp.axes[1] || 0);
    pad.rx = dz(gp.axes[2] || 0);
    pad.ry = dz(gp.axes[3] || 0);
    pad.fire = !!(b(7) && b(7).value > 0.35);
    pad.ads = !!(b(6) && b(6).value > 0.35);
    pad.sprint = down(10);
    pad.lb = down(4);
    pad.rb = down(5);
    const now = gp.buttons.map((x) => x.pressed);
    const edge = (i) => now[i] && !pad.prev[i];
    if (G.mode === "playing") {
      if (edge(0)) interact();
      if (edge(1)) meleeSwing();
      if (edge(2)) startReload();
      if (edge(3)) cycleWeapon();
      if (edge(4)) placeMine();
      if (edge(5)) throwGrenade();
      if (edge(8)) togglePilot();
      if (edge(9)) pause();
      if (edge(11)) firstPerson = !firstPerson;
      if (edge(12)) launchStrike();
      if (edge(13)) skipPrep();
      if (edge(14)) {
        const ks = Object.keys(ORDERS);
        setOrder(ks[(ks.indexOf(G.order) + 1) % ks.length]);
      }
    } else if (!$("overlay").classList.contains("hidden")) {
      if (edge(0) || edge(9)) $("go").click();
    }
    pad.prev = now;
    mouse.fire = !!(mouse.mFire || mouse.kFire || pad.fire);
    mouse.ads = !!(mouse.mAds || pad.ads);
  }
  function padLook(dt) {
    if (!pad.active) return;
    const k = mouse.ads && !G.inVeh && !G.piloting ? 0.5 : 1;
    player.yaw -= pad.rx * 2.9 * dt * k;
    player.pitch = clamp(player.pitch - pad.ry * 2.2 * dt * k, -1.15, 1.2);
  }

  // ------------------------------------------------------------------ player
  function forwardVec(yaw) {
    return [-Math.sin(yaw), -Math.cos(yaw)];
  }

  function updatePlayer(dt) {
    if (!player.alive) return;
    if (G.piloting && pilot) return updatePilot(dt);
    if (G.inVeh && apc && apc.alive) return updateDriving(dt);
    // look (arrow keys as fallback)
    const lk = 1.9 * dt;
    if (keys.ArrowLeft) player.yaw += lk;
    if (keys.ArrowRight) player.yaw -= lk;
    if (keys.ArrowUp) player.pitch += lk * 0.7;
    if (keys.ArrowDown) player.pitch -= lk * 0.7;
    player.pitch = clamp(player.pitch, -1.15, 1.2);

    const [fx_, fz_] = forwardVec(player.yaw);
    const rx = Math.cos(player.yaw), rz = -Math.sin(player.yaw);
    const fwd = clamp((keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0) - pad.ly, -1, 1);
    const str = clamp((keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0) + pad.lx, -1, 1);
    const mx = fx_ * fwd + rx * str, mz = fz_ * fwd + rz * str;
    const ml = Math.hypot(mx, mz);
    const mag = Math.min(1, ml);
    const sprint = keys.ShiftLeft || keys.ShiftRight || pad.sprint;
    const speed = sprint && !mouse.ads ? 8 : mouse.ads ? 2.6 : 5.2;
    if (ml > 0.01) {
      player.x += (mx / ml) * speed * mag * dt;
      player.z += (mz / ml) * speed * mag * dt;
      player.speed = speed * mag;
    } else player.speed = 0;
    player.z = Math.min(player.z, LINE_Z - 2);
    pushOutCovers(player);

    // weapons
    player.fireCd -= dt;
    player.swapT = Math.max(0, player.swapT - dt);
    player.meleeCd = Math.max(0, player.meleeCd - dt);
    player.meleeT = Math.max(0, player.meleeT - dt);
    player.grenCd = Math.max(0, player.grenCd - dt);
    if (player.reloadT > 0) {
      player.reloadT -= dt;
      if (player.reloadT <= 0) finishReload();
    }
    if (keys.KeyR) startReload();
    const w = WEAPONS[player.weapon];
    if (mouse.fire && player.reloadT <= 0 && player.fireCd <= 0 && player.swapT <= 0) {
      const st = w && player.wp[player.weapon];
      if (!w) meleeSwing();
      else if (st.ammo <= 0) {
        player.fireCd = 0.4;
        if (st.res > 0) startReload();
        else msg("NO AMMO — RESUPPLY AT A CRATE", 1.2);
      } else shootPlayer();
    }
    recoilKick *= Math.pow(0.0005, dt);

    poseUnit(player, dt, ml > 0.01);
    const m = player.model;
    const swing = player.meleeT > 0;
    if (m.rifle) m.rifle.visible = player.weapon === "rifle" && !swing;
    if (m.pistol) m.pistol.visible = player.weapon === "pistol" && !swing;
    if (m.shovel) {
      m.shovel.visible = player.weapon === "shovel" || swing;
      m.shovel.rotation.x = swing ? -1.0 + (1 - player.meleeT / 0.35) * 1.6 : -0.2;
    }
    m.root.visible = !firstPerson;
  }

  const _origin = new THREE.Vector3();
  function camRayOrigin() {
    if (G.piloting && pilot) return _origin.set(pilot.x, pilot.y + 0.9, pilot.z);
    if (G.inVeh && apc) return _origin.set(apc.x, apc.kind === "tank" ? 3.9 : 3.3, apc.z);
    const rx = Math.cos(player.yaw), rz = -Math.sin(player.yaw);
    const side = firstPerson ? 0 : mouse.ads ? 0.5 : 0.8;
    return _origin.set(player.x + rx * side, firstPerson ? 1.62 : 1.95, player.z + rz * side);
  }

  // ------------------------------------------------------------------ camera
  const camPos = new THREE.Vector3();
  function updateCamera(dt) {
    const origin = camRayOrigin();
    const cp = Math.cos(player.pitch + recoilKick * 0.5), sp = Math.sin(player.pitch + recoilKick * 0.5);
    const fwd = _v.set(-Math.sin(player.yaw) * cp, sp, -Math.cos(player.yaw) * cp);
    const dist = G.piloting ? 6.5 : G.inVeh ? (apc && apc.kind === "tank" ? 11.5 : 10) : firstPerson ? 0 : mouse.ads ? 2.4 : 4.2;
    camPos.copy(origin).addScaledVector(fwd, -dist);
    camPos.y = Math.max(0.5, camPos.y);
    if (shake > 0) {
      camPos.x += rnd(-1, 1) * shake * 0.12;
      camPos.y += rnd(-1, 1) * shake * 0.12;
      shake = Math.max(0, shake - dt * 1.6);
    }
    camera.position.copy(camPos);
    camera.lookAt(camPos.x + fwd.x, camPos.y + fwd.y, camPos.z + fwd.z);
    const targetFov = mouse.ads && !G.inVeh && !G.piloting ? 42 : 70;
    camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 12);
    camera.updateProjectionMatrix();

    sun.position.set(player.x - 45, 85, player.z + 30);
    sun.target.position.set(player.x, 0, player.z);
    skyMesh.position.copy(camera.position);
  }

  // --------------------------------------------------------------------- HUD
  let msgTimer = 0;
  function msg(text, secs = 2) {
    const el = $("msg");
    el.textContent = text;
    el.classList.add("on");
    clearTimeout(msgTimer);
    msgTimer = setTimeout(() => el.classList.remove("on"), secs * 1000);
  }

  const mini = $("mini");
  const mctx = mini.getContext("2d");
  function drawMini() {
    const w = mini.width, h = mini.height;
    mctx.clearRect(0, 0, w, h);
    const zTop = player.z - 130, zSpan = 175; // visible z range
    const px = (x) => ((x + FIELD_X) / (FIELD_X * 2)) * w;
    const pz = (z) => ((z - zTop) / zSpan) * h;
    // line
    mctx.fillStyle = "rgba(255,65,54,.9)";
    mctx.fillRect(0, pz(LINE_Z) - 1, w, 3);
    mctx.fillStyle = "rgba(120,90,50,.9)";
    for (const c of covers) mctx.fillRect(px(c.minx), pz(c.minz), Math.max(2, px(c.maxx) - px(c.minx)), 3);
    mctx.fillStyle = "#ef4444";
    for (const e of G.enemies) {
      const y = pz(e.z);
      if (y < -3 || y > h) continue;
      const s = e.def.boss ? 7 : e.type === "heavy" ? 5 : 3;
      mctx.fillRect(px(e.x) - s / 2, y - s / 2, s, s);
    }
    mctx.fillStyle = "#60a5fa";
    for (const f of G.friends) mctx.fillRect(px(f.x) - 2, pz(f.z) - 2, 4, 4);
    if (apc) {
      mctx.fillStyle = apc.alive ? "#9ca3af" : "#444";
      mctx.fillRect(px(apc.x) - 3, pz(apc.z) - 5, 6, 10);
    }
    mctx.fillStyle = "#fb923c";
    for (const m of mines) mctx.fillRect(px(m.x) - 2, pz(m.z) - 2, 4, 4);
    mctx.fillStyle = "#22d3ee";
    for (const d of strikeDrones) mctx.fillRect(px(d.x) - 2, pz(d.z) - 2, 4, 4);
    if (pilot) mctx.fillRect(px(pilot.x) - 3, pz(pilot.z) - 3, 6, 6);
    mctx.fillStyle = "#ffe14d";
    mctx.beginPath();
    mctx.arc(px(player.x), pz(player.z), 4, 0, 7);
    mctx.fill();
    mctx.strokeStyle = "#ffe14d";
    mctx.beginPath();
    mctx.moveTo(px(player.x), pz(player.z));
    mctx.lineTo(px(player.x) - Math.sin(player.yaw) * 14, pz(player.z) - Math.cos(player.yaw) * 14);
    mctx.stroke();
  }

  function updateHud() {
    $("lineTxt").textContent = `${Math.ceil(G.line)} / ${LEVEL.lineHp}`;
    $("lineBar").firstElementChild.style.width = (G.line / LEVEL.lineHp) * 100 + "%";
    if (G.inVeh && apc) {
      $("hpTxt").textContent = `${apc.name} ${Math.ceil((apc.hp / apc.maxHp) * 100)}%`;
      $("hpBar").firstElementChild.style.width = (apc.hp / apc.maxHp) * 100 + "%";
    } else {
      $("hpTxt").textContent = Math.ceil(player.hp);
      $("hpBar").firstElementChild.style.width = (player.hp / player.maxHp) * 100 + "%";
    }
    const pr = $("prompt");
    if (G.piloting) pr.textContent = "F — recall drone";
    else if (G.inVeh) pr.textContent = `E — exit ${apc.name}`;
    else {
      const c = nearCrate();
      const dv = apc && apc.alive ? Math.hypot(apc.x - player.x, apc.z - player.z) : 1e9;
      const K = pad.active ? "A" : "E";
      if (c && Math.hypot(c.x - player.x, c.z - player.z) <= dv) pr.textContent = `${K} — resupply (ammo · grenades · mines)`;
      else if (dv < 5.5) pr.textContent = `${K} — enter ${apc.name}`;
      else pr.textContent = "";
    }
    const bossWave = G.waveIdx >= LEVEL.waves.length;
    $("wave").textContent = bossWave ? "FINAL WAVE" : G.waveIdx < 0 ? "" : `WAVE ${G.waveIdx + 1} / ${LEVEL.waves.length}`;
    $("sub").textContent =
      G.waveState === "intermission" ? `PREP ${Math.ceil(G.timer)}s — mines · resupply · reload · ${pad.active ? "D-pad↓" : "N"} start now` : `Hostiles: ${G.enemies.length + G.spawnQueue.length}   Kills: ${G.kills}`;
    $("ammo").innerHTML = G.piloting && pilot
      ? `BOMBS ${pilot.bombs}<small> BATT ${Math.ceil(pilot.battery)}s</small>`
      : G.inVeh && apc && apc.kind === "tank"
        ? `${G.cannonCd > 0 ? "RELOAD" : "CANNON"}<small> MG ${Math.round(G.apcHeat * 100)}%${G.apcLock ? " !" : ""}</small>`
        : G.inVeh
          ? `${G.apcLock ? "OVERHEAT" : "GUN"}<small> ${Math.round(G.apcHeat * 100)}%</small>`
          : player.weapon === "shovel"
            ? `SHOVEL<small> melee</small>`
            : `${player.wp[player.weapon].ammo}<small> / ${player.wp[player.weapon].res}</small>`;
    const wdef = WEAPONS[player.weapon];
    $("kit").textContent = G.inVeh || G.piloting ? "" : `${wdef ? wdef.name : "SHOVEL"}  ·  GRENADES ${kit.gren}  ·  MINES ${kit.mines}`;
    $("order").textContent = `ORDER: ${ORDERS[G.order].label}`;
    $("squad").textContent = `SQUAD: ${G.friends.length} soldier${G.friends.length === 1 ? "" : "s"}` + (LEVEL.drones ? `  ·  STRIKE (Q): ${G.droneCharges}  ·  BOMBER (F): ${G.pilotCd > 0 ? Math.ceil(G.pilotCd) + "s" : "READY"}` : "");
    $("reload").style.opacity = player.reloadT > 0 && !G.inVeh ? 1 : 0;
    $("reload").textContent = player.reloadT > 0 ? "RELOADING…" : "";
    $("crosshair").classList.toggle("ads", mouse.ads);
    if (G.boss && G.boss.alive) $("bossBar").firstElementChild.style.width = (G.boss.hp / G.boss.maxHp) * 100 + "%";
    else $("boss").classList.add("hidden");
  }

  // --------------------------------------------------------------- game flow
  let objectsCleanup = [];
  function resetGame() {
    clearDrones();
    removeApc();
    G.inVeh = false;
    G.apcHeat = 0;
    G.apcLock = false;
    for (const u of [...G.friends, ...G.enemies, ...G.corpses]) scene.remove(u.model.root);
    for (const p of G.pickups) scene.remove(p.g);
    G.friends = [];
    G.enemies = [];
    G.corpses = [];
    G.pickups = [];
    G.boss = null;
    G.bossSpawned = false;
    G.line = LEVEL.lineHp;
    G.kills = 0;
    G.waveIdx = -1;
    G.waveState = "idle";
    G.spawnQueue = [];
    G.order = "hold";
    Object.assign(player, { x: PLAYER_START.x, z: PLAYER_START.z, yaw: 0, pitch: 0.05, hp: player.maxHp, alive: true, fireCd: 0 });
    resetLoadout();
    $("boss").classList.add("hidden");
    if (LEVEL.vehicle) spawnApc(0, 31, LEVEL.vehicle);
    for (let i = 0; i < LEVEL.squadStart; i++) {
      spawnFriend(rnd(-20, 20), LINE_Z + 8);
    }
    G.waveState = "intermission";
    G.timer = PREP;
    G.waveIdx = -1;
    msg(LEVEL.drones ? "PREP TIME — mines (T) · crate (E) · tank + drones (Q/F)" : LEVEL.vehicle ? "AN APC IS WAITING — PRESS E" : "DEFEND THE LINE", 4);
  }

  function showOverlay(title, sub, text, btn) {
    $("overlay").querySelector("h1").textContent = title;
    $("ovSub").textContent = sub;
    $("ovText").textContent = text;
    $("go").textContent = btn;
    $("overlay").querySelector("table").classList.toggle("hidden", G.mode === "won" || G.mode === "lost");
    $("overlay").classList.remove("hidden");
    $("hud").classList.add("hidden");
  }

  function endGame(won, reason) {
    if (G.mode !== "playing") return;
    G.mode = won ? "won" : "lost";
    clearMouse();
    if (document.pointerLockElement) document.exitPointerLock();
    music(false);
    const stats = `Kills: ${G.kills}   Squad survivors: ${G.friends.length}   Line: ${Math.ceil(G.line)}/${LEVEL.lineHp}.`;
    if (won) {
      const last = G.levelIdx >= LEVELS.length - 1;
      G.nextLevel = last ? 0 : G.levelIdx + 1;
      const next = LEVELS[G.nextLevel];
      const text = last
        ? `${stats} Three levels held — campaign complete.`
        : `${stats} Next: ${next.name}${next.vehicle ? (next.drones ? " — a tank and drones are at your command." : " — an APC is waiting for you behind the line.") : "."}`;
      play("win", 0.7);
      setTimeout(() => showOverlay(last ? "CAMPAIGN COMPLETE" : "LEVEL CLEARED", "The line holds.", text, last ? "PLAY AGAIN" : "NEXT LEVEL"), 1800);
    } else {
      G.nextLevel = G.levelIdx;
      play("empty", 0.7);
      setTimeout(() => showOverlay("FALL BACK!", "Mission failed", `${reason} ${stats}`, "TRY AGAIN"), 1500);
    }
  }

  function begin(idx = 0) {
    G.levelIdx = idx;
    LEVEL = LEVELS[idx];
    if (TH !== THEMES[LEVEL.theme] || !worldBuilt) {
      TH = THEMES[LEVEL.theme];
      applyTheme(TH);
      buildWorld();
      worldBuilt = true;
    }
    resetGame();
    G.mode = "playing";
    $("overlay").classList.add("hidden");
    $("hud").classList.remove("hidden");
    music(true);
    if (!params.has("auto")) tryLock();
  }

  function tryLock() {
    try {
      const p = canvas.requestPointerLock();
      if (p && p.catch) p.catch(() => {});
    } catch (e) {}
  }

  function pause() {
    if (G.mode !== "playing") return;
    G.mode = "paused";
    clearMouse();
    for (const k in keys) keys[k] = false;
    showOverlay("PAUSED", LEVEL.name, "Take a breath, commander.", "RESUME");
  }
  function resume() {
    G.mode = "playing";
    $("overlay").classList.add("hidden");
    $("hud").classList.remove("hidden");
    if (!params.has("auto")) tryLock();
  }

  // ------------------------------------------------------------------- input
  $("go").addEventListener("click", () => {
    if (!SND.fire) loadAudio();
    if (G.mode === "paused") resume();
    else begin(G.nextLevel);
  });
  document.addEventListener("pointerlockchange", () => {
    locked = document.pointerLockElement === canvas;
    if (!locked && G.mode === "playing" && !params.has("auto")) pause();
  });
  document.addEventListener("mousemove", (e) => {
    if (!locked || G.mode !== "playing") return;
    const s = 0.0022 * (mouse.ads ? 0.55 : 1);
    player.yaw -= e.movementX * s;
    player.pitch = clamp(player.pitch - e.movementY * s, -1.15, 1.2);
  });
  canvas.addEventListener("mousedown", (e) => {
    if (G.mode !== "playing") return;
    if (!locked && !params.has("auto")) tryLock();
    if (e.button === 0) mouse.mFire = true;
    if (e.button === 2) mouse.mAds = true;
  });
  window.addEventListener("mouseup", (e) => {
    if (e.button === 0) mouse.mFire = false;
    if (e.button === 2) mouse.mAds = false;
  });
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());
  window.addEventListener("keydown", (e) => {
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) e.preventDefault();
    keys[e.code] = true;
    if (e.repeat) return;
    if (G.mode === "playing") {
      if (e.code === "Digit1") setWeapon("rifle");
      if (e.code === "Digit2") setWeapon("pistol");
      if (e.code === "Digit3") setWeapon("shovel");
      if (e.code === "KeyZ") setOrder("advance");
      if (e.code === "KeyX") setOrder("hold");
      if (e.code === "KeyC") setOrder("fallback");
      if (e.code === "KeyH") firstPerson = !firstPerson;
      if (e.code === "KeyV") meleeSwing();
      if (e.code === "KeyG") throwGrenade();
      if (e.code === "KeyT") placeMine();
      if (e.code === "KeyN") skipPrep();
      if (e.code === "KeyE") interact();
      if (e.code === "KeyQ") launchStrike();
      if (e.code === "KeyF") togglePilot();
      if (e.code === "KeyP") pause();
      if (e.code === "Space" && !G.piloting && !G.inVeh) mouse.kFire = true;
    } else if ((e.code === "Enter" || e.code === "Space") && G.mode !== "menu") {
      if (G.mode === "paused") $("go").click();
    }
  });
  window.addEventListener("keyup", (e) => {
    keys[e.code] = false;
    if (e.code === "Space") mouse.kFire = false;
  });
  window.addEventListener("wheel", (e) => {
    if (G.mode === "playing" && e.deltaY !== 0) cycleWeapon();
  });
  window.addEventListener("blur", () => {
    for (const k in keys) keys[k] = false;
    clearMouse();
  });

  function setOrder(o) {
    if (G.order === o) return;
    G.order = o;
    msg(`SQUAD: ${ORDERS[o].label}`, 1.2);
    play("reinf", 0.35, 0.2);
  }

  function resize() {
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
  }
  window.addEventListener("resize", resize);

  // -------------------------------------------------------------------- loop
  function update(dt) {
    G.time += dt;
    padLook(dt);
    updatePlayer(dt);
    updateGrenades(dt);
    updateMines(dt);
    updateApcVisual(dt);
    updateStrikeDrones(dt);
    updateBombs(dt);
    G.pilotCd = Math.max(0, G.pilotCd - dt);

    const total = G.friends.length;
    for (let i = 0; i < G.friends.length; i++) separate(G.friends, i);
    for (let i = 0; i < total; i++) {
      const f = G.friends[i];
      if (f) updateFriend(f, dt, i, total);
    }
    for (let i = 0; i < G.enemies.length; i++) separate(G.enemies, i);
    for (const e of [...G.enemies]) updateEnemy(e, dt);
    if (G.mode !== "playing") return;

    for (let i = G.corpses.length - 1; i >= 0; i--) {
      const c = G.corpses[i];
      poseUnit(c, dt, false);
      if (c.def && c.def.vehicle && c.deathT < 8 && Math.random() < dt * 6) puff(c.x + rnd(-1, 1), 2.2, c.z + rnd(-1, 1), 0x1a1a1a, 1.1, 1);
      if (c.deathT > 9) {
        scene.remove(c.model.root);
        G.corpses.splice(i, 1);
      } else if (c.deathT > 7) c.model.root.position.y -= dt * 0.5;
    }

    for (let i = G.pickups.length - 1; i >= 0; i--) {
      const p = G.pickups[i];
      p.g.rotation.y += dt * 1.5;
      p.g.position.y = 0.8 + Math.sin(G.time * 3) * 0.1;
      if (Math.hypot(p.x - player.x, p.z - player.z) < 1.8) {
        player.hp = player.maxHp;
        scene.remove(p.g);
        G.pickups.splice(i, 1);
        play("heal", 0.6);
        msg("HEALTH RESTORED", 1.2);
      }
    }

    updateSpawning(dt);
    updateWaveFlow(dt);
    updateFx(dt);
  }

  let last = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    pollPad();
    if (G.mode === "playing") {
      update(dt);
      updateHud();
      drawMini();
    } else {
      updateFx(dt);
    }
    updateCamera(dt);
    updateRain(dt);
    updateSnow(dt);
    renderer.render(scene, camera);
  }

  // -------------------------------------------------------------------- init
  const startIdx = clamp((parseInt(params.get("level") || "1", 10) || 1) - 1, 0, LEVELS.length - 1);
  G.nextLevel = startIdx;
  let worldBuilt = false;
  TH = THEMES[LEVELS[startIdx].theme];
  applyTheme(TH);
  buildWorld();
  worldBuilt = true;
  player.model = addSoldierModel(PLAYER_LOOK);
  // menu backdrop: idle squad on the field
  resize();
  camera.position.set(0, 3, 30);
  requestAnimationFrame(frame);
  $("loading").classList.add("hidden");
  if (params.has("auto")) {
    loadAudio();
    begin(startIdx);
  }

  window.__g = { step: (n, d = 0.05) => { for (let i = 0; i < n; i++) { pollPad(); update(d); } }, kit, grenades, mines, pad, WEAPONS, resupply, throwGrenade, placeMine, meleeSwing, setWeapon, get apc() { return apc; }, get pilot() { return pilot; }, strikeDrones, explode, killAll: () => { G.spawnQueue.length = 0; [...G.enemies].forEach((e) => killUnit(e)); }, G, player, camera, scene, setOrder, ENEMY_TYPES, spawnEnemy, spawnFriend, startWave, firstPerson: () => (firstPerson = !firstPerson) };
})();
