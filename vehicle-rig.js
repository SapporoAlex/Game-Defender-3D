// vehicle-rig.js — procedural tracked vehicles: bevelled armour hulls, real scrolling track belts,
// dished road wheels, detailed turrets and guns. Pure THREE, no audio, no assets.
// Needs soldier-rig.js loaded first (shares its geometry kit).
//
//   VehicleRig.apc()                  -> { root, hull, wheels, turret, gun, muzzle, animate(dt, speed) }   (Bradley-style IFV)
//   VehicleRig.tank()                 -> { root, hull, wheels, turret, gun, muzzle, muzzle2, animate }      (Abrams-style MBT)
//   VehicleRig.enemyTank(boss)        -> { group, muzzle, animate }  (T-72-style, added to the game's `body`)
//   VehicleRig.boss(body, kind, opts) -> { muzzle, turret, animate[, shell, frame] }  kind: washer | desant | terminator | hedgehog
(function (global) {
  "use strict";
  const THREE = global.THREE, K = global.SoldierRig.kit;
  const { xf, rbox, cyl, cylZ, ell, merge } = K;

  // ------------------------------------------------------------------ materials
  const VM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.22 });
  VM.userData.heat = "veh";

  // ------------------------------------------------------------------ part helpers (each returns a merge() part)
  const B = (w, h, d, r, x, y, z, c, o = {}) => ({ g: rbox(w, h, d, r, x, y, z, o.rot || [0, 0, 0], o.seg || 2), c, k: o.k, camo: o.camo });
  const CZ = (r, len, x, y, z, c, o = {}) => ({ g: cylZ(r, len, x, y, z, o.seg || 12), c, k: o.k });                         // along z
  const CX = (r, len, x, y, z, c, o = {}) => ({ g: cyl(r, r, len, x, y, z, [0, 0, Math.PI / 2], o.seg || 14), c, k: o.k });  // along x
  const CY = (r0, r1, h, x, y, z, c, o = {}) => ({ g: cyl(r0, r1, h, x, y, z, [0, 0, 0], o.seg || 14), c, k: o.k });          // upright
  const EL = (rx, ry, rz, x, y, z, c, o = {}) => ({ g: ell(rx, ry, rz, x, y, z, o.rot || [0, 0, 0], o.ws || 16, o.hs || 10), c, k: o.k, camo: o.camo });
  const PR = (pts, w, bev, x, y, z, c, o = {}) => ({ g: xf(prism(pts, w, bev), x, y, z), c, camo: o.camo, k: o.k });
  function M(parts, shadow = true) {
    const m = new THREE.Mesh(merge(parts), VM);
    m.castShadow = shadow;
    m.receiveShadow = true;
    return m;
  }
  // side-profile polygon [[z, y], ...] (z negative = forward) extruded across the vehicle's width, bevelled edges
  function prism(pts, width, bevel) {
    const b = bevel === undefined ? 0.05 : bevel;
    const sh = new THREE.Shape();
    pts.forEach(([z, y], i) => (i ? sh.lineTo(z, y) : sh.moveTo(z, y)));
    sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, { depth: Math.max(0.02, width - 2 * b), bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 2, curveSegments: 1 });
    g.rotateY(-Math.PI / 2);
    g.computeBoundingBox();
    g.translate(-(g.boundingBox.min.x + g.boundingBox.max.x) / 2, 0, 0);
    return g;
  }

  // ------------------------------------------------------------------ track belts
  let TRACK_CANVAS = null;
  function trackCanvas() {
    if (TRACK_CANVAS) return TRACK_CANVAS;
    const c = document.createElement("canvas");
    c.width = 128; c.height = 64;
    const x = c.getContext("2d");
    x.fillStyle = "#1f1e1b"; x.fillRect(0, 0, 128, 64);
    x.fillStyle = "#4a4741"; x.fillRect(5, 3, 118, 58);              // shoe plate
    x.fillStyle = "#5c5851"; x.fillRect(5, 3, 118, 6); x.fillRect(5, 55, 118, 6);
    x.fillStyle = "#2c2a26"; x.fillRect(48, 22, 32, 20);             // centre guide slot
    x.fillStyle = "#6a665d";                                          // grousers
    for (const gx of [16, 30, 98, 112]) x.fillRect(gx, 9, 5, 46);
    x.fillStyle = "#171614";                                          // pins
    for (const py of [5, 59]) for (const px of [8, 120]) { x.beginPath(); x.arc(px, py, 3, 0, 7); x.fill(); }
    for (let i = 0; i < 350; i++) { x.fillStyle = `rgba(${Math.random() > 0.5 ? "200,190,170" : "0,0,0"},${Math.random() * 0.1})`; x.fillRect(Math.random() * 128, Math.random() * 64, 2, 2); }
    TRACK_CANVAS = c;
    return c;
  }
  function hull2D(pts) {
    pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const lo = [], up = [];
    for (const p of pts) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
    for (let i = pts.length - 1; i >= 0; i--) { const p = pts[i]; while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
    lo.pop(); up.pop();
    return lo.concat(up);
  }
  // one belt loop wrapped round a set of wheel circles [{z, y, r}]; uv.x runs along the loop (one tile per link)
  function belt(circles, width, thick, pitch) {
    const pts = [];
    for (const c of circles) for (let i = 0; i < 20; i++) { const a = (i / 20) * Math.PI * 2; pts.push([c.z + Math.cos(a) * c.r, c.y + Math.sin(a) * c.r]); }
    const H = hull2D(pts), n = H.length;
    const cum = [0];
    for (let i = 1; i <= n; i++) cum.push(cum[i - 1] + Math.hypot(H[i % n][0] - H[i - 1][0], H[i % n][1] - H[i - 1][1]));
    const L = cum[n], N = Math.max(4, Math.round(L / pitch));
    const pos = [], nor = [], uv = [], idx = [];
    const w2 = width / 2;
    for (let i = 0; i <= n; i++) {
      const p = H[i % n], a = H[(i - 1 + n) % n], b = H[(i + 1) % n];
      let tz = b[0] - a[0], ty = b[1] - a[1];
      const tl = Math.hypot(tz, ty) || 1;
      tz /= tl; ty /= tl;
      const nz = ty, ny = -tz; // outward for a counter-clockwise loop
      const u = (cum[i] / L) * N;
      const oz = p[0] + nz * thick, oy = p[1] + ny * thick;
      // outer face, inner face, two edge walls (8 verts per sample)
      const push = (x, y, z, nx_, ny_, nz_, uu, vv) => { pos.push(x, y, z); nor.push(nx_, ny_, nz_); uv.push(uu, vv); };
      push(-w2, oy, oz, 0, ny, nz, u, 0); push(w2, oy, oz, 0, ny, nz, u, 1);
      push(-w2, p[1], p[0], 0, -ny, -nz, u, 0); push(w2, p[1], p[0], 0, -ny, -nz, u, 1);
      push(-w2, p[1], p[0], -1, 0, 0, u, 0); push(-w2, oy, oz, -1, 0, 0, u, 1);
      push(w2, p[1], p[0], 1, 0, 0, u, 0); push(w2, oy, oz, 1, 0, 0, u, 1);
    }
    for (let i = 0; i < n; i++) {
      const a = i * 8, b = (i + 1) * 8;
      for (let s = 0; s < 8; s += 2) idx.push(a + s, a + s + 1, b + s, a + s + 1, b + s + 1, b + s);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeBoundingSphere();
    return { g, N, L };
  }
  function beltMaterial(tint) {
    const tex = new THREE.CanvasTexture(trackCanvas());
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    const m = new THREE.MeshStandardMaterial({ map: tex, bumpMap: tex, bumpScale: 2.2, color: tint || 0xb8b2a4, roughness: 0.85, metalness: 0.35, side: THREE.DoubleSide });
    m.userData.heat = "veh";
    return m;
  }

  // dished road wheel (axle along x, origin at the axle)
  const WHEEL_GEO = new Map();
  function wheelGeo(r, w) {
    const key = r + "|" + w;
    if (WHEEL_GEO.has(key)) return WHEEL_GEO.get(key);
    const parts = [CX(r, w, 0, 0, 0, 0x151515, { seg: 22 }), CX(r * 0.66, w + 0.04, 0, 0, 0, 0x5b6063, { seg: 20 }), CX(r * 0.3, w + 0.1, 0, 0, 0, 0x34383a, { seg: 12 }), CX(r * 0.12, w + 0.14, 0, 0, 0, 0x8a8f92, { seg: 8 })];
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; parts.push(CX(r * 0.045, w + 0.09, 0, Math.sin(a) * r * 0.48, Math.cos(a) * r * 0.48, 0x25282a, { seg: 6 })); }
    const g = merge(parts);
    WHEEL_GEO.set(key, g);
    return g;
  }

  // tracks + wheels for one vehicle. spec: {x, w, roads:[{z,y,r}], idler, sprocket, rollers?, tint}
  function undercarriage(hull, spec) {
    const anim = { wheels: [], belts: [] };
    const bm = beltMaterial(spec.tint);
    const circles = spec.roads.concat([spec.idler, spec.sprocket]);
    const bl = belt(circles, spec.w, 0.07, 0.21);
    anim.belts.push({ tex: bm.map, k: bl.N / bl.L });
    for (const sx of [-1, 1]) {
      const m = new THREE.Mesh(bl.g, bm);
      m.position.x = sx * spec.x;
      m.castShadow = true;
      m.receiveShadow = true;
      hull.add(m);
      const add = (c, w, extra) => {
        const g = new THREE.Group();
        g.position.set(sx * spec.x + sx * (spec.w * 0.5 - w * 0.5 - 0.02), c.y, c.z);
        const mm = new THREE.Mesh(wheelGeo(c.r, w), VM);
        mm.castShadow = true;
        g.add(mm);
        hull.add(g);
        anim.wheels.push({ g, r: c.r });
        void extra;
      };
      for (const c of spec.roads) add(c, spec.ww || 0.26);
      add(spec.idler, spec.ww || 0.26);
      add(spec.sprocket, spec.ww || 0.26);
    }
    return anim;
  }
  function makeAnimate(anim) {
    return function (dt, speed) {
      const d = (speed || 0) * dt;
      for (const w of anim.wheels) w.g.rotation.x -= d / w.r;
      for (const b of anim.belts) b.tex.offset.x -= d * b.k;
    };
  }

  // ======================================================================= Bradley-style IFV
  function apc() {
    const OL = 0x6e7a4c, TAN = 0x80895c, DK = 0x23272a, BLK = 0x111315, RUB = 0x1d1f20, MET = 0x4a4e50;
    const root = new THREE.Group();
    root.rotation.order = "YXZ";
    const hull = new THREE.Group();
    root.add(hull);
    const parts = [
      PR([[-3.75, 0.82], [-3.5, 0.62], [3.2, 0.62], [3.2, 2.0], [0.9, 2.1], [-0.5, 2.1], [-3.5, 1.1], [-3.75, 0.95]], 2.9, 0.07, 0, 0, 0, OL, { camo: 0.16 }),
      PR([[0.6, 1.95], [3.2, 1.95], [3.2, 2.12], [0.9, 2.14]], 2.7, 0.04, 0, 0, 0, TAN, { camo: 0.12 }),            // rear deck plate
      B(2.8, 0.22, 0.4, 0.05, 0, 0.64, -3.72, DK),                                                                // lower nose plate
      B(0.52, 0.1, 0.4, 0.03, -0.85, 2.14, -1.9, BLK),                                                            // driver's hatch
      CY(0.26, 0.28, 0.07, -0.85, 2.16, -1.9, MET),
      B(2.9, 0.8, 0.12, 0.04, 0, 1.52, 3.3, DK),                                                                   // rear ramp
      B(2.2, 0.14, 0.1, 0.03, 0, 2.02, 3.3, MET),
      B(0.7, 0.35, 0.9, 0.08, -0.9, 2.2, 0.6, BLK),                                                                // troop hatch
      B(0.45, 0.06, 0.45, 0.02, 0.95, 2.16, 0.9, BLK),
      CZ(0.03, 3.8, 0.0, 2.2, 0.75, DK),                                                                           // hull spine rail
      CY(0.02, 0.025, 1.9, 1.3, 3.05, 2.9, BLK, { seg: 6 }), B(0.12, 0.1, 0.12, 0.03, 1.3, 2.15, 2.9, BLK)         // antenna + base
    ];
    for (const sx of [-1, 1]) {
      parts.push(B(0.16, 0.75, 3.6, 0.04, sx * 1.52, 1.62, 1.25, OL, { rot: [0, 0, sx * 0.28], camo: 0.12 }));       // sloped upper side
      for (let i = 0; i < 5; i++) parts.push(B(0.11, 0.62, 1.02, 0.03, sx * 2.14, 1.06, -2.4 + i * 1.12, i % 2 ? OL : TAN, { camo: 0.14 })); // side skirt plates
      parts.push(B(0.68, 0.06, 1.25, 0.02, sx * 1.78, 1.2, -3.1, OL, { rot: [-0.08, 0, 0], camo: 0.1 }));            // front fender: a plate from the hull edge out over the track
      parts.push(CZ(0.085, 0.07, sx * 1.15, 1.05, -3.77, 0xe0d9a8));                                                // headlight
      parts.push(B(0.18, 0.12, 0.1, 0.03, sx * 1.15, 1.18, -3.74, BLK));
      parts.push(B(0.12, 0.2, 0.1, 0.03, sx * 0.8, 0.8, -3.74, MET));                                               // tow hook
      parts.push(B(0.5, 0.4, 0.62, 0.06, sx * 1.15, 2.35, 2.72, DK));                                               // stowage box
      parts.push(B(0.14, 0.1, 0.08, 0.02, sx * 0.9, 1.72, 3.38, 0xaa2222));                                          // tail lights
    }
    for (let i = 0; i < 6; i++) parts.push(B(0.9, 0.03, 0.09, 0.01, 0.85, 2.17, 1.95 + i * 0.2, DK)); // engine louvres
    parts.push(B(1.6, 0.1, 0.42, 0.03, 0, 1.18, -3.32, OL, { rot: [-0.32, 0, 0] }));                     // trim vane, folded flat on the glacis
    hull.add(M(parts));
    // tracks, road wheels, idler, sprocket
    const anim = undercarriage(hull, {
      x: 1.8, w: 0.5, ww: 0.24,
      roads: [0, 1, 2, 3, 4, 5].map((i) => ({ z: -2.6 + i * 1.04, y: 0.47, r: 0.4 })),
      idler: { z: -3.45, y: 0.78, r: 0.34 }, sprocket: { z: 3.3, y: 0.78, r: 0.5 }
    });
    // turret
    const turret = new THREE.Group();
    turret.position.set(0, 2.55, -0.55);
    hull.add(turret);
    const tp = [
      PR([[-1.05, -0.43], [1.25, -0.43], [1.25, 0.43], [-0.45, 0.43], [-1.05, 0.0]], 2.0, 0.06, 0, 0, 0.1, OL, { camo: 0.16 }),
      B(2.1, 0.1, 2.0, 0.03, 0, 0.47, 0.3, TAN, { camo: 0.1 }),                                           // roof plate
      CY(0.31, 0.32, 0.3, 0.55, 0.62, 0.5, BLK),                                                          // commander cupola
      CY(0.24, 0.24, 0.06, 0.55, 0.8, 0.5, MET),
      B(0.26, 0.24, 0.34, 0.05, -0.35, 0.58, -0.2, BLK),                                                  // gunner sight
      B(0.2, 0.06, 0.02, 0.01, -0.35, 0.6, -0.39, 0x3a5a70),
      CZ(0.025, 0.7, 0.55, 0.95, 0.12, BLK),                                                              // commander MG
      B(1.9, 0.2, 0.4, 0.04, 0, 0.1, 1.35, DK),                                                           // rear stowage basket
      B(0.5, 0.85, 1.3, 0.08, -1.28, 0.2, 0.05, OL, { camo: 0.12 }),                                      // TOW pod
      B(0.24, 0.24, 0.16, 0.04, -1.28, 0.42, -0.68, BLK), B(0.24, 0.24, 0.16, 0.04, -1.28, -0.02, -0.68, BLK),
      B(0.18, 0.18, 0.12, 0.04, -1.13, 0.7, -0.5, BLK)
    ];
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; tp.push(B(0.12, 0.07, 0.05, 0.015, 0.55 + Math.cos(a) * 0.3, 0.74, 0.5 + Math.sin(a) * 0.3, 0x1c2c38, { rot: [0, -a + Math.PI / 2, 0] })); }
    for (const sz of [-0.2, 0.05, 0.3]) tp.push(CX(0.07, 0.2, 1.08, 0.3, sz, BLK, { seg: 8 }));          // smoke launchers
    turret.add(M(tp));
    const gun = new THREE.Group();
    gun.position.set(-0.1, 0.12, -1.35);
    turret.add(gun);
    const gp = [
      B(0.44, 0.44, 0.74, 0.1, 0, 0, 0, DK), CZ(0.125, 2.0, 0, 0, -1.25, DK, { seg: 14 }), CZ(0.05, 1.2, 0, 0, -2.55, BLK, { seg: 8 }), CZ(0.075, 0.2, 0, 0, -3.1, BLK, { seg: 10 }),
      B(0.3, 0.3, 0.5, 0.06, 0.65, 0, 0.1, TAN), CZ(0.03, 0.5, 0.65, 0, -0.35, BLK, { seg: 8 })
    ];
    for (let i = 0; i < 5; i++) gp.push(CZ(0.14, 0.05, 0, 0, -0.55 - i * 0.4, OL, { seg: 14 })); // shroud rings
    gun.add(M(gp));
    const muzzle = new THREE.Object3D();
    muzzle.position.set(0, 0, -3.1);
    gun.add(muzzle);
    return { root, hull, wheels: [], turret, gun, muzzle, animate: makeAnimate(anim) };
  }

  // ======================================================================= Abrams-style MBT (player)
  function tank() {
    const OL = 0x6c8352, TAN = 0x7d8a5e, DK = 0x23272b, BLK = 0x111315, MET = 0x4a4e50;
    const root = new THREE.Group();
    root.rotation.order = "YXZ";
    const hull = new THREE.Group();
    root.add(hull);
    const parts = [
      PR([[-3.95, 1.0], [-3.7, 0.72], [3.8, 0.72], [3.8, 1.5], [3.5, 1.62], [-1.9, 1.62], [-3.95, 1.1]], 3.0, 0.08, 0, 0, 0, OL, { camo: 0.16 }),
      B(0.5, 0.1, 0.3, 0.03, 0, 1.64, -2.75, BLK), CY(0.3, 0.32, 0.12, 0, 1.68, -2.75, MET),                // driver's hatch
      CZ(0.02, 3.0, 1.0, 1.72, 0.3, 0x5a4a30),                                                                   // spare log / pole
      B(0.6, 0.3, 0.5, 0.05, 1.1, 1.8, 3.1, DK), B(0.6, 0.3, 0.5, 0.05, -1.1, 1.8, 3.1, DK),                   // rear stowage
      CX(0.2, 0.7, 0, 1.78, 3.3, 0x3a3f2a, { seg: 12 })                                                          // fuel drum
    ];
    for (let i = 0; i < 9; i++) parts.push(B(2.0, 0.04, 0.1, 0.012, 0, 1.64, 2.0 + i * 0.17, DK));               // engine grille
    for (const sx of [-1, 1]) {
      for (let i = 0; i < 6; i++) parts.push(B(0.12, 0.78, 1.14, 0.04, sx * 2.34, 1.02, -3.2 + i * 1.12, i % 2 ? OL : TAN, { camo: 0.14 })); // armoured skirts
      parts.push(B(0.7, 0.07, 7.3, 0.02, sx * 1.9, 1.5, 0.0, OL, { camo: 0.1 }));                                // fender over the tracks
      parts.push(B(0.2, 0.14, 0.12, 0.04, sx * 1.3, 1.1, -3.98, BLK)); parts.push(CZ(0.09, 0.06, sx * 1.3, 1.12, -4.02, 0xe0d9a8));
      parts.push(B(0.16, 0.22, 0.1, 0.03, sx * 0.9, 0.9, -3.97, MET));                                           // tow eye
      parts.push(B(0.14, 0.1, 0.08, 0.02, sx * 1.2, 1.4, 3.84, 0xaa2222));
    }
    hull.add(M(parts));
    const anim = undercarriage(hull, {
      x: 1.9, w: 0.7, ww: 0.3,
      roads: [0, 1, 2, 3, 4, 5, 6].map((i) => ({ z: -3.0 + i * 1.0, y: 0.5, r: 0.44 })),
      idler: { z: -3.85, y: 0.82, r: 0.4 }, sprocket: { z: 3.75, y: 0.85, r: 0.5 }
    });
    const turret = new THREE.Group();
    turret.position.set(0, 1.95, 0.4);
    hull.add(turret);
    const tp = [
      PR([[-1.45, -0.45], [-1.5, 0.05], [-0.95, 0.5], [1.0, 0.52], [1.8, 0.34], [1.9, -0.45]], 2.3, 0.1, 0, 0, 0, OL, { camo: 0.16 }),
      B(0.7, 0.8, 1.6, 0.16, 1.05, 0.02, -0.85, OL, { rot: [0, 0.3, 0], camo: 0.14 }),                            // cheek armour
      B(0.7, 0.8, 1.6, 0.16, -1.05, 0.02, -0.85, OL, { rot: [0, -0.3, 0], camo: 0.14 }),
      B(1.2, 0.62, 0.5, 0.14, 0, 0.18, -1.6, DK),                                                                   // gun mantlet
      CY(0.34, 0.36, 0.3, -0.65, 0.62, 0.6, BLK), CY(0.26, 0.26, 0.06, -0.65, 0.8, 0.6, MET),                        // commander's cupola
      CZ(0.03, 0.8, -0.65, 0.98, 0.35, BLK),                                                                         // .50 cal
      CY(0.4, 0.4, 0.07, 0.65, 0.56, 0.85, MET),                                                                     // loader's hatch
      B(0.38, 0.24, 0.3, 0.05, 0.7, 0.58, -0.6, BLK),                                                                // sight
      B(2.4, 0.75, 0.85, 0.12, 0, 0.0, 2.1, TAN, { camo: 0.12 }),                                                    // bustle rack
      CZ(0.05, 1.0, 0.75, 0.62, -0.9, DK, { seg: 8 }), B(0.18, 0.18, 0.3, 0.04, 0.75, 0.62, -0.4, DK),               // roof MG
      CY(0.012, 0.02, 2.2, 0.9, 1.5, 1.9, BLK, { seg: 6 }), CY(0.012, 0.02, 1.6, -0.9, 1.25, 1.9, BLK, { seg: 6 })   // antennas
    ];
    for (const sx of [-1, 1]) for (let i = 0; i < 4; i++) tp.push(CX(0.06, 0.26, sx * 1.4, 0.34, -0.5 + i * 0.2, BLK, { seg: 8 })); // smoke dischargers
    turret.add(M(tp));
    const gun = new THREE.Group();
    gun.position.set(0, 0.2, -1.4);
    turret.add(gun);
    gun.add(M([
      B(0.5, 0.5, 0.9, 0.1, 0, 0, 0, DK), CZ(0.145, 4.7, 0, 0, -2.6, DK, { seg: 14 }), CZ(0.19, 2.2, 0, 0, -1.9, 0x30363a, { seg: 14 }),
      CZ(0.2, 0.4, 0, 0, -3.9, DK, { seg: 14 }), CZ(0.17, 0.16, 0, 0, -4.95, BLK, { seg: 14 }), CZ(0.15, 0.1, 0, 0, -5.12, MET, { seg: 14 })
    ]));
    const muzzle = new THREE.Object3D();
    muzzle.position.set(0, 0, -5.2);
    gun.add(muzzle);
    const muzzle2 = new THREE.Object3D();
    muzzle2.position.set(0.75, 0.62, -1.5);
    turret.add(muzzle2);
    return { root, hull, wheels: [], turret, gun, muzzle, muzzle2, animate: makeAnimate(anim) };
  }

  // ======================================================================= enemy hull + tracks (T-72 family)
  function enemyHull(body, hullC, opts = {}) {
    const DK = 0x1c1c1f, BLK = 0x101113, MET = 0x44484b, acc = opts.accent || 0x7a2a2a;
    const parts = [
      PR([[-3.8, 0.95], [-3.55, 0.7], [3.4, 0.7], [3.55, 0.95], [3.55, 1.5], [3.3, 1.58], [-1.7, 1.58], [-3.8, 1.05]], 3.0, 0.08, 0, 0, 0, hullC, { camo: opts.camo === undefined ? 0.16 : opts.camo }),
      B(0.5, 0.1, 0.3, 0.03, 0, 1.6, -2.6, BLK), CY(0.28, 0.3, 0.1, 0, 1.64, -2.6, MET),
      B(2.8, 0.12, 0.4, 0.04, 0, 1.25, -3.75, MET, { rot: [0.3, 0, 0] }),                                          // dozer blade stowage
      CX(0.2, 0.7, -0.6, 1.76, 3.2, 0x3a3f2a, { seg: 12 }), CX(0.2, 0.7, 0.2, 1.76, 3.2, 0x3a3f2a, { seg: 12 }),    // fuel drums
      CZ(0.1, 3.0, 1.15, 1.72, 0.6, 0x5a4a30, { seg: 8 }),                                                          // unditching log
      B(0.12, 0.1, 0.12, 0.03, 1.25, 2.15, 2.6, BLK)
    ];
    for (let i = 0; i < 8; i++) parts.push(B(1.8, 0.04, 0.1, 0.012, 0, 1.6, 1.9 + i * 0.17, DK));                  // engine louvres
    for (const sx of [-1, 1]) {
      parts.push(B(0.8, 0.07, 7.0, 0.02, sx * 1.85, 1.42, 0, hullC, { camo: 0.1 }));                                // fender
      parts.push(B(0.18, 0.2, 0.1, 0.03, sx * 1.2, 1.15, -3.78, acc));
      if (opts.skirts) for (let i = 0; i < 5; i++) parts.push(B(0.1, 0.62, 1.3, 0.03, sx * 2.35, 1.05, -2.6 + i * 1.3, hullC, { camo: 0.12 }));
    }
    body.add(M(parts));
    const anim = undercarriage(body, {
      x: 1.85, w: 0.72, ww: 0.28, tint: opts.beltTint,
      roads: [0, 1, 2, 3, 4, 5].map((i) => ({ z: -2.7 + i * 1.08, y: 0.5, r: 0.42 })),
      idler: { z: -3.65, y: 0.82, r: 0.4 }, sprocket: { z: 3.55, y: 0.84, r: 0.46 }
    });
    return anim;
  }
  // rounded dome turret (T-72 style) at the game's turret mount
  function domeTurret(tur, c, o = {}) {
    const DK = 0x1c1c1f, BLK = 0x101113, MET = 0x44484b;
    const tp = [
      EL(1.4, 0.48, 1.65, 0, 0.06, 0, c, { camo: 0.16, ws: 22, hs: 12 }),
      CY(1.3, 1.34, 0.22, 0, -0.28, 0, c, { seg: 22 }),
      EL(0.7, 0.34, 0.9, 1.0, 0.04, -0.7, c, { camo: 0.14 }), EL(0.7, 0.34, 0.9, -1.0, 0.04, -0.7, c, { camo: 0.14 }), // cheeks
      CY(0.3, 0.32, 0.22, -0.55, 0.52, 0.4, BLK), CY(0.22, 0.22, 0.05, -0.55, 0.65, 0.4, MET),                       // commander cupola
      CZ(0.03, 0.7, -0.55, 0.82, 0.1, BLK),
      CY(0.34, 0.34, 0.06, 0.6, 0.45, 0.55, MET),                                                                     // loader hatch
      B(0.7, 0.4, 0.5, 0.1, 0.3, 0.38, -0.9, DK),                                                                     // IR searchlight housing
      B(1.8, 0.16, 0.5, 0.05, 0, -0.05, 1.7, DK),                                                                     // rear stowage
      CY(0.012, 0.02, 2.0, 0.9, 1.3, 1.2, BLK, { seg: 6 })
    ];
    for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) tp.push(CX(0.07, 0.3, sx * 1.1, 0.5, -0.7 + i * 0.24, BLK, { seg: 8 })); // smoke dischargers
    if (o.era) for (const sx of [-1, 1]) for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) tp.push(B(0.34, 0.3, 0.07, 0.02, sx * (0.45 + i * 0.3), 0.1 + j * 0.34 - 0.1, -1.62, o.era));
    tur.add(M(tp));
    // 125 mm smooth-bore
    tur.add(M([
      CZ(0.13, 4.4, 0, 0.15, -3.1, DK, { seg: 12 }), CZ(0.17, 1.6, 0, 0.15, -2.0, 0x30363a, { seg: 12 }), CZ(0.18, 0.3, 0, 0.15, -3.9, DK, { seg: 12 }), CZ(0.15, 0.1, 0, 0.15, -5.3, BLK, { seg: 12 }),
      B(0.9, 0.55, 0.5, 0.1, 0, 0.15, -1.55, DK)
    ]));
  }

  function enemyTank(boss) {
    const group = new THREE.Group();
    const hullC = boss ? 0x2d2a35 : 0x5e5543, acc = boss ? 0xb3202a : 0x7a2a2a;
    const anim = enemyHull(group, hullC, { accent: acc });
    const tur = new THREE.Group();
    tur.position.set(0, 1.9, 0.3);
    group.add(tur);
    domeTurret(tur, hullC, { era: boss ? 0x8a2028 : 0x4a4a3c });
    tur.add(M([B(1.9, 0.14, 0.6, 0.03, 0, 0.12, 0.8, acc)]));
    const muzzle = new THREE.Object3D();
    muzzle.position.set(0, 0.15, -5.3);
    tur.add(muzzle);
    return { group, muzzle, turret: tur, animate: makeAnimate(anim) };
  }

  // ======================================================================= "hedgehog" / turtle-shell armour
  // A welded steel shed over the tank (cope-cage evolved into a full enclosure), sheeted in dark green camo
  // and bristling with bundles of unwound cable strands to catch FPV drones. Every panel is its own mesh so
  // the game can knock pieces off as the boss takes damage.
  const _up = new THREE.Vector3(0, 1, 0), _q = new THREE.Quaternion(), _d = new THREE.Vector3();
  function lcg(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
  function strand(parts, x, y, z, dx, dy, dz, len, c) {
    const g = new THREE.CylinderGeometry(0.008, 0.02, len, 3, 1);
    g.translate(0, len / 2, 0);
    _d.set(dx, dy, dz).normalize();
    _q.setFromUnitVectors(_up, _d);
    g.applyQuaternion(_q);
    g.translate(x, y, z);
    parts.push({ g, c });
  }
  // a bundle of wire strands fanning out of one welded point, roughly along normal n
  function tuft(parts, R, x, y, z, nx, ny, nz, n = 9) {
    for (let i = 0; i < n; i++) {
      const sp = 0.75;
      strand(parts, x, y, z, nx + (R() - 0.5) * sp * 2, ny + (R() - 0.5) * sp * 2 + 0.15, nz + (R() - 0.5) * sp * 2, 0.45 + R() * 0.6, R() < 0.35 ? 0x80705a : 0x5c5d55);
    }
    parts.push(CY(0.05, 0.06, 0.06, x, y, z, 0x2a2b28, { seg: 6 }));
  }
  const SHELL_C = 0x6d8247, RIB_C = 0x4a5833;
  // one sheet panel: a thin camo box in its own local frame, with ribs and wire tufts, placed/rotated as a mesh
  function shellPanel(w, h, R, o = {}) {
    const parts = [B(w, h, 0.07, 0.02, 0, 0, 0, o.c || SHELL_C, { camo: 0.3 })];
    for (const fx of [-0.5, 0, 0.5]) parts.push(B(0.06, h * 0.96, 0.1, 0.015, fx * w * 0.92, 0, 0.03, RIB_C));
    parts.push(B(w * 0.96, 0.06, 0.1, 0.015, 0, h * 0.3, 0.03, RIB_C));
    if (R() < 0.6) parts.push(B(w * (0.3 + R() * 0.3), h * (0.25 + R() * 0.3), 0.075, 0.02, (R() - 0.5) * w * 0.5, (R() - 0.5) * h * 0.4, 0.01, [0x4f6034, 0x858a58, 0x6e6444][Math.floor(R() * 3)], { camo: 0.5 })); // patched sheet (brown / khaki camo blotches)
    const nT = o.tufts === undefined ? Math.max(2, Math.round(w * h * 1.3)) : o.tufts;
    for (let i = 0; i < nT; i++) tuft(parts, R, (R() - 0.5) * w * 0.85, (R() - 0.5) * h * 0.8, 0.05, 0, 0, 1, 7 + Math.floor(R() * 5));
    const m = M(parts);
    if (o.pos) m.position.set(...o.pos);
    if (o.rot) m.rotation.set(...o.rot);
    m.userData.shell = true;
    return m;
  }
  function gable(W, h, R) { // triangular end piece under the roof ridge
    const sh = new THREE.Shape();
    sh.moveTo(-W, 0); sh.lineTo(W, 0); sh.lineTo(0, h); sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.07, bevelEnabled: false });
    g.translate(0, 0, -0.035);
    const parts = [{ g, c: SHELL_C, camo: 0.3 }];
    for (let i = 0; i < 2; i++) tuft(parts, R, (R() - 0.5) * W * 0.8, h * 0.3, 0.05, 0, 0.2, 1, 8);
    const m = M(parts);
    m.userData.shell = true;
    return m;
  }

  function hedgehog(body) {
    const R = lcg(7331);
    const hullC = 0x5e5543;
    const anim = enemyHull(body, hullC, { accent: 0x7a2a2a });
    const tur = new THREE.Group();
    tur.position.set(0, 1.9, 0.3);
    body.add(tur);
    domeTurret(tur, hullC, { era: 0x4a4a3c });
    const muzzle = new THREE.Object3D();
    muzzle.position.set(0, 0.15, -5.3);
    tur.add(muzzle);

    const shell = [], frame = [];
    // --- the shed on the turret (rotates with it, like the real ones)
    const W = 2.45, F = -2.9, Rr = 3.3, E = 0.95, T = 2.05, Y0 = -0.15;
    const segs = 3, segL = (Rr - F) / segs;
    const a = Math.atan2(T - E, W), L = Math.hypot(W, T - E);
    for (let i = 0; i < segs; i++) {
      const zc = F + segL * (i + 0.5);
      for (const sx of [-1, 1]) {
        // roof slope: panel's local +z (its outer face) must point up and out
        const rp = shellPanel(L + 0.08, segL * 0.96, R);
        rp.position.set(sx * W / 2, (E + T) / 2 + 0.04, zc);
        rp.rotation.set(-Math.PI / 2, 0, 0); // face up first, then tilt toward the side
        rp.rotation.order = "ZXY";
        rp.rotation.z = -sx * a;
        tur.add(rp);
        shell.push(rp);
        // side wall
        const wp = shellPanel(segL * 0.96, E - Y0, R);
        wp.position.set(sx * W, (E + Y0) / 2, zc);
        wp.rotation.y = sx * Math.PI / 2;
        tur.add(wp);
        shell.push(wp);
      }
    }
    // front wall with a slot for the gun, and the rear wall
    const sideW = W - 0.38;
    for (const sx of [-1, 1]) {
      const fp = shellPanel(sideW, E - Y0, R);
      fp.position.set(sx * (0.38 + sideW / 2), (E + Y0) / 2, F);
      fp.rotation.y = Math.PI;
      tur.add(fp); shell.push(fp);
    }
    { const tp = shellPanel(0.8, E - 0.5, R, { tufts: 1 }); tp.position.set(0, (E + 0.5) / 2, F); tp.rotation.y = Math.PI; tur.add(tp); shell.push(tp); }
    for (const sx of [-1, 1]) {
      const bp = shellPanel(W, E - Y0, R);
      bp.position.set(sx * W / 2, (E + Y0) / 2, Rr);
      tur.add(bp); shell.push(bp);
    }
    { const g = gable(W, T - E, R); g.position.set(0, E, F); g.rotation.y = Math.PI; tur.add(g); shell.push(g); }
    { const g = gable(W, T - E, R); g.position.set(0, E, Rr); tur.add(g); shell.push(g); }
    // welded frame: posts, eaves, ridge and rafters (falls apart last)
    const BAR = 0x3a3f32;
    for (const half of [0, 1]) {
      const z0 = half ? (F + Rr) / 2 : F, z1 = half ? Rr : (F + Rr) / 2, zm = (z0 + z1) / 2, zl = z1 - z0;
      const p = [];
      for (const sx of [-1, 1]) {
        p.push(B(0.09, 0.09, zl, 0.02, sx * W, E, zm, BAR));                      // eave beam
        p.push(B(0.09, 0.09, zl, 0.02, sx * W, Y0, zm, BAR));                     // sill
        for (const zz of [z0, z1]) {
          p.push(B(0.09, E - Y0, 0.09, 0.02, sx * W, (E + Y0) / 2, zz, BAR));     // post
          p.push(B(L, 0.09, 0.09, 0.02, sx * W / 2, (E + T) / 2, zz, BAR, { rot: [0, 0, -sx * a] })); // rafter
        }
      }
      p.push(B(0.1, 0.1, zl, 0.02, 0, T, zm, BAR));                               // ridge beam
      for (let i = 0; i < 3; i++) tuft(p, R, (R() - 0.5) * 0.4, T + 0.05, z0 + R() * zl, 0, 1, 0, 10); // wire on the ridge
      const fm = M(p);
      fm.userData.shell = true;
      fm.userData.frame = -Y0; // height of its lowest bar below its origin (it lands upright on that)
      tur.add(fm);
      frame.push(fm);
    }
    // --- skirts bolted to the hull sides and a sloped plate over the nose
    for (const sx of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const sp = shellPanel(2.5, 1.15, R);
        sp.position.set(sx * 2.62, 1.0, -2.55 + i * 2.55);
        sp.rotation.y = sx * Math.PI / 2;
        body.add(sp); shell.push(sp);
      }
    }
    { const np = shellPanel(5.1, 1.2, R); np.position.set(0, 1.15, -4.15); np.rotation.set(-0.5, Math.PI, 0); np.rotation.order = "YXZ"; body.add(np); shell.push(np); }
    { const rp = shellPanel(5.1, 1.0, R); rp.position.set(0, 1.05, 3.95); body.add(rp); shell.push(rp); }
    return { muzzle, turret: tur, shell, frame, animate: makeAnimate(anim) };
  }

  // ======================================================================= boss vehicles
  function washerMesh(k) {
    const W = 0xe6eaec;
    const parts = [
      B(0.95 * k, 1.05 * k, 0.9 * k, 0.09 * k, 0, 0, 0, W, { seg: 3 }),
      { g: xf(new THREE.TorusGeometry(0.31 * k, 0.045 * k, 8, 18), 0, -0.05 * k, -0.46 * k), c: 0xb9c0c4 },     // door rim
      EL(0.27 * k, 0.27 * k, 0.07 * k, 0, -0.05 * k, -0.46 * k, 0x3a5a78),                                      // glass
      B(0.85 * k, 0.16 * k, 0.06, 0.02, 0, 0.42 * k, -0.46 * k, 0x9aa4aa),
      CZ(0.05, 0.08, 0.25 * k, 0.42 * k, -0.5 * k, 0xd33030, { seg: 8 }), CZ(0.04, 0.06, 0.05 * k, 0.42 * k, -0.5 * k, 0x2a2a2a, { seg: 8 }),
      B(0.05, 0.03, 0.05, 0.01, -0.3 * k, 0.42 * k, -0.5 * k, 0x44bb44)
    ];
    return M(parts);
  }
  function washerAt(x, y, z, yaw, k) {
    const g = washerMesh(k || 1);
    g.position.set(x, y, z);
    g.rotation.y = yaw;
    return g;
  }

  function boss(body, kind, opts = {}) {
    const muzzle = new THREE.Object3D();
    const DK = 0x1d1d1f, STEEL = 0x3c4144;
    let anim, tur = null, jammer = null;
    if (kind === "hedgehog") return hedgehog(body);
    if (kind === "washer") {
      anim = enemyHull(body, 0x6a5a40, { accent: 0x4a3a28, camo: 0.2 });
      tur = new THREE.Group();
      tur.position.set(0, 1.9, 0.3);
      body.add(tur);
      tur.add(M([EL(1.25, 0.42, 1.5, 0, 0.08, 0, 0x6a5a40, { camo: 0.2, ws: 20 }), CY(1.15, 1.18, 0.2, 0, -0.28, 0, 0x6a5a40, { seg: 20 }), CZ(0.14, 4.0, 0, 0.1, -3.0, DK, { seg: 12 }), CZ(0.18, 0.3, 0, 0.1, -4.6, DK), B(0.8, 0.5, 0.5, 0.1, 0, 0.1, -1.4, DK)]));
      muzzle.position.set(0, 0.1, -5.0);
      tur.add(muzzle);
      for (const [x, y, z, yw] of [[-0.9, 2.55, 0.5, 0.1], [0.9, 2.55, 0.9, -0.2], [0, 3.55, 0.7, 0.4], [-0.9, 2.7, 1.8, 1.4], [0.9, 2.7, 2.0, 3.1]]) tur.add(washerAt(x, y - 1.9, z - 0.3, yw, 1));
      for (const [x, y, z, yw] of [[-1.0, 2.1, -1.8, 0.2], [1.0, 2.1, -2.0, -0.3], [-1.0, 2.1, 2.2, 3], [1.0, 2.1, 2.4, 3.3], [0, 2.1, 3.0, 3.14]]) body.add(washerAt(x, y, z, yw, 1));
      for (const sx of [-1, 1]) body.add(washerAt(sx * 2.15, 1.75, 0.2, sx * 1.57, 0.9));
      body.add(M([B(0.06, 0.06, 5.5, 0.02, 0, 3.1, 0, 0x2a2a2a), B(3.4, 0.06, 0.06, 0.02, 0, 3.1, -0.8, 0x2a2a2a), B(0.05, 0.9, 0.05, 0.015, -1.8, 2.8, 1.4, 0x2a2a2a)])); // ratchet straps
    } else if (kind === "desant") {
      anim = enemyHull(body, 0x5d6a45, { accent: 0x3a4a2a, camo: 0.22 });
      tur = new THREE.Group();
      tur.position.set(0, 1.95, 0.4);
      body.add(tur);
      domeTurret(tur, 0x5d6a45);
      muzzle.position.set(0, 0.15, -5.3);
      tur.add(muzzle);
      const rails = [];
      for (const sx of [-1, 1]) { rails.push(CY(0.03, 0.03, 1.2, sx * 0.6, 2.1, 2.8, DK, { seg: 6 })); rails.push(CZ(0.03, 3.2, sx * 1.25, 1.75, 0.8, DK, { seg: 6 })); }
      body.add(M(rails));
      const R = opts.rider;
      if (R) {
        const place = [[-1.0, 1.55, -2.2, 0.5], [1.0, 1.55, -2.0, -0.4], [-1.1, 1.55, 2.2, 2.7], [1.1, 1.55, 2.4, -2.7], [-1.0, 1.55, 0.2, 1.57], [1.0, 1.55, 0.4, -1.57], [0, 2.4, 1.1, 3.14], [-0.5, 2.4, -0.3, 1.0], [0.6, 2.4, -0.2, -1.0]];
        for (const [x, y, z, yw] of place) {
          const sol = R();
          sol.root.scale.setScalar(0.85);
          sol.root.position.set(x, y, z);
          sol.root.rotation.y = yw;
          body.add(sol.root);
          (body.userData.riders = body.userData.riders || []).push({ model: sol, root: sol.root, muzzle: sol.muzzle, baseYaw: yw, cd: 0.3 + Math.random() * 1.7, target: null, thinkT: Math.random() * 0.5 });
        }
      }
    } else { // terminator: BMPT-style twin-cannon turret on a T-72 hull
      anim = enemyHull(body, 0x5c6a58, { accent: 0x8a2028, camo: 0.2, skirts: true });
      body.add(M([B(3.0, 0.14, 1.2, 0.04, 0, 1.64, -2.4, STEEL)]));
      for (const sx of [-1, 1]) body.add(M([CZ(0.13, 1.4, sx * 0.7, 1.6, -3.7, STEEL), CZ(0.05, 1.4, sx * 0.7, 1.6, -4.5, DK)])); // hull grenade launchers
      tur = new THREE.Group();
      tur.position.set(0, 1.95, 0.3);
      body.add(tur);
      const tp = [
        PR([[-1.5, -0.5], [-1.5, 0.3], [-0.8, 0.62], [1.2, 0.62], [1.55, 0.3], [1.55, -0.5]], 3.0, 0.1, 0, 0, 0, 0x5c6a58, { camo: 0.2 }),
        B(2.8, 0.3, 1.2, 0.06, 0, 0.8, -0.6, STEEL), CX(0.35, 0.5, -0.8, 0.9, 0.7, DK, { seg: 12 }), B(0.5, 0.3, 0.5, 0.06, 0.8, 0.9, 0.5, DK)
      ];
      for (const sx of [-1, 1]) { // twin 30mm cannons + ATGM pods
        tp.push(CZ(0.15, 4.2, sx * 0.55, 0.35, -3.0, DK), CZ(0.2, 0.7, sx * 0.55, 0.35, -4.9, STEEL), B(0.5, 0.55, 0.9, 0.08, sx * 0.55, 0.3, -1.3, STEEL));
        tp.push(B(0.6, 0.7, 1.15, 0.1, sx * 1.75, 0.3, 0.3, STEEL));
        for (const ty of [0.1, 0.52]) tp.push(CZ(0.15, 0.12, sx * 1.75, ty, -0.3, DK));
        for (const sz of [-0.35, 0, 0.35]) tp.push(CX(0.08, 0.3, sx * 1.4, 0.75, -0.9 + sz * 0.6, DK, { seg: 8 }));
      }
      tur.add(M(tp));
      muzzle.position.set(0, 0.35, -5.4);
      tur.add(muzzle);
      // seeker jammer: a green box between the cannons. A separate mesh so it can be shot off the turret.
      jammer = new THREE.Group();
      jammer.position.set(0, 0.42, -1.55);
      jammer.add(M([
        B(0.56, 0.5, 0.8, 0.06, 0, 0, 0, 0x3f8f2f), B(0.46, 0.06, 0.6, 0.02, 0, 0.27, 0.02, 0x2c6620),          // housing + lid
        B(0.4, 0.3, 0.04, 0.02, 0, 0.02, -0.41, 0x1a1d1a), B(0.3, 0.06, 0.02, 0.01, 0, 0.08, -0.43, 0x9cff6a),   // emitter face + glowing strip
        CY(0.018, 0.018, 0.5, -0.18, 0.5, 0.25, DK, { seg: 5 }), CY(0.018, 0.018, 0.38, 0.18, 0.44, 0.25, DK, { seg: 5 }) // whip antennas
      ]));
      tur.add(jammer);
      for (const [i, c] of [[0, 0xf2f2f2], [1, 0x1f4fb0], [2, 0xd32b2b]]) { // Russian tricolour on the turret rear
        const f = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.13, 0.05), new THREE.MeshBasicMaterial({ color: c }));
        f.position.set(0, 0.2 + (2 - i) * 0.14, 1.58);
        tur.add(f);
      }
      body.add(M([CY(0.02, 0.03, 2.0, 1.2, 4.0, 2.6, DK, { seg: 6 })]));
    }
    return { muzzle, turret: tur, jammer, animate: makeAnimate(anim) };
  }

  global.VehicleRig = { apc, tank, enemyTank, boss, version: 1 };
})(window);
