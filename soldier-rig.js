// soldier-rig.js — procedural humanoid soldier: smooth anatomical meshes on a real bone hierarchy,
// driven by IK locomotion (planted feet, hip bob, counter-rotating torso), two-hand weapon holds,
// reload, recoil, hit flinch and a collapse death. Pure THREE, no audio, no assets.
//
//   const m = SoldierRig.build(look);           // same fields the game already uses:
//   m.root m.body m.legL m.legR m.armL m.armR m.muzzle m.marker m.rifle m.pistol m.shovel m.javelin
//   m.update(dt, { speed, aim, crouch, reload, dead, dir })   // call every frame
//   m.kick()  (a shot was fired)   m.flinch(side)  (took a hit)
(function (global) {
  "use strict";
  const THREE = global.THREE;
  const V3 = THREE.Vector3, Q = THREE.Quaternion, M4 = THREE.Matrix4, EU = THREE.Euler, Col = THREE.Color;
  const DOWN = new V3(0, -1, 0);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const sstep = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

  // ------------------------------------------------------------ proportions (metres, ~1.8 m soldier)
  const TH = 0.45, SH = 0.44, ANK = 0.08;           // thigh, shin, ankle height above sole
  const UA = 0.30, FA = 0.27;                       // upper arm, forearm
  const HIP_Y = 0.95;                               // pelvis height when standing
  const HIP_J = -0.02, HIP_X = 0.095;               // hip joint offset from pelvis
  const SPINE_Y = 0.07, CHEST_Y = 0.21, SHO_X = 0.205, SHO_Y = 0.27, HEAD_Y = 0.53;

  // ------------------------------------------------------------------ geometry helpers
  function xf(g, x, y, z, rx, ry, rz, sx, sy, sz) {
    const m = new M4().compose(new V3(x, y, z), new Q().setFromEuler(new EU(rx || 0, ry || 0, rz || 0, "YXZ")), new V3(sx === undefined ? 1 : sx, sy === undefined ? 1 : sy, sz === undefined ? 1 : sz));
    g.applyMatrix4(m);
    return g;
  }
  const ell = (rx, ry, rz, x = 0, y = 0, z = 0, rot = [0, 0, 0], ws = 14, hs = 10) => xf(new THREE.SphereGeometry(1, ws, hs), x, y, z, rot[0], rot[1], rot[2], rx, ry, rz);
  // rounded box: BoxGeometry whose vertices are pulled onto a rounded surface (smooth normals)
  function rbox(w, h, d, r, x = 0, y = 0, z = 0, rot = [0, 0, 0], seg = 3) {
    r = Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4);
    const g = new THREE.BoxGeometry(w, h, d, seg, seg, seg);
    const p = g.attributes.position, n = g.attributes.normal, v = new V3(), inner = new V3(), dir = new V3();
    const hx = w / 2 - r, hy = h / 2 - r, hz = d / 2 - r;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      inner.set(clamp(v.x, -hx, hx), clamp(v.y, -hy, hy), clamp(v.z, -hz, hz));
      dir.subVectors(v, inner);
      if (dir.lengthSq() < 1e-12) dir.fromBufferAttribute(n, i);
      dir.normalize();
      p.setXYZ(i, inner.x + dir.x * r, inner.y + dir.y * r, inner.z + dir.z * r);
      n.setXYZ(i, dir.x, dir.y, dir.z);
    }
    return xf(g, x, y, z, rot[0], rot[1], rot[2]);
  }
  // tapered capsule hanging from y=0 down to y=-len (optionally with a muscle bulge)
  function limb(len, rTop, rBot, o = {}) {
    const bulge = o.bulge || 0, at = o.at || 0.5, seg = o.seg || 12, sx = o.sx || 1, sz = o.sz || 1;
    const pts = [], capB = rBot * 0.85, capT = rTop * 0.85;
    for (let i = 0; i <= 4; i++) { const a = (i / 4) * Math.PI / 2; pts.push(new THREE.Vector2(Math.max(rBot * Math.sin(a), 1e-4), -len - capB * Math.cos(a))); }
    for (let i = 1; i <= 7; i++) {
      const t = i / 7, r = (rBot + (rTop - rBot) * t) * (1 + bulge * Math.exp(-Math.pow((t - at) / 0.2, 2)));
      pts.push(new THREE.Vector2(r, -len + t * len));
    }
    for (let i = 1; i <= 4; i++) { const a = (i / 4) * Math.PI / 2; pts.push(new THREE.Vector2(Math.max(rTop * Math.cos(a), 1e-4), capT * Math.sin(a))); }
    const g = new THREE.LatheGeometry(pts, seg);
    return sx !== 1 || sz !== 1 ? xf(g, 0, 0, 0, 0, 0, 0, sx, 1, sz) : g;
  }
  const cyl = (r0, r1, len, x, y, z, rot = [0, 0, 0], seg = 10) => xf(new THREE.CylinderGeometry(r0, r1, len, seg), x, y, z, rot[0], rot[1], rot[2]);
  const cylZ = (r, len, x, y, z, seg = 10) => cyl(r, r, len, x, y, z, [Math.PI / 2, 0, 0], seg);

  // cheap camouflage mottling baked into vertex colours
  function mottle(x, y, z) {
    return Math.sin(x * 31.7 + Math.sin(y * 23.1) * 2.1) * Math.sin(z * 29.3 + Math.sin(x * 17.7) * 1.9) * 0.55 + Math.sin(y * 41 + x * 13 + z * 19) * Math.sin(z * 11 + y * 7) * 0.45;
  }
  const _c = new Col();
  let _camoMode = 0, _camoCols = []; // 1 = fine digital pixels, 2 = woodland; applied (in the cloth shader) to parts coloured as the uniform / trousers
  // parts: [{g, c:hex, camo:amount, k:brightness}] -> one BufferGeometry with vertex colours
  function merge(parts) {
    let vc = 0, ic = 0;
    for (const p of parts) { vc += p.g.attributes.position.count; ic += p.g.index ? p.g.index.count : p.g.attributes.position.count; }
    const camoA = new Float32Array(vc), pos = new Float32Array(vc * 3), nor = new Float32Array(vc * 3), col = new Float32Array(vc * 3), idx = new Uint32Array(ic);
    let vo = 0, io = 0;
    for (const p of parts) {
      const P = p.g.attributes.position, N = p.g.attributes.normal, I = p.g.index || { count: P.count, getX: (i) => i };
      _c.setHex(p.c);
      const cw = _camoMode && !p.rgb && _camoCols.indexOf(p.c) >= 0 ? _camoMode : 0;
      const k = p.k === undefined ? 1 : p.k, camo = p.camo || 0;
      if (p.rgb) _c.setRGB(_c.r * p.rgb[0], _c.g * p.rgb[1], _c.b * p.rgb[2], THREE.LinearSRGBColorSpace); // per-channel tint (may exceed 1)
      for (let i = 0; i < P.count; i++) {
        const x = P.getX(i), y = P.getY(i), z = P.getZ(i);
        pos.set([x, y, z], (vo + i) * 3);
        nor.set([N.getX(i), N.getY(i), N.getZ(i)], (vo + i) * 3);
        const s = k * (1 + camo * clamp(mottle(x, y, z) * 1.5, -1, 1));
        col.set([_c.r * s, _c.g * s, _c.b * s], (vo + i) * 3);
        camoA[vo + i] = cw;
      }
      for (let i = 0; i < I.count; i++) idx[io + i] = I.getX(i) + vo;
      vo += P.count; io += I.count;
      p.g.dispose();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    g.setAttribute("camo", new THREE.BufferAttribute(camoA, 1));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.computeBoundingSphere();
    return g;
  }

  // ---------------------------------------------------------------------------------- materials
  const SKIN_HEX = 0xd2a679; // the game's thermal view recognises this exact colour as "hot skin"
  const MATS = {};
  function mats() {
    if (!MATS.cloth) {
      MATS.cloth = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0.02 });
      MATS.cloth.userData.heat = "warm";
      MATS.cloth.onBeforeCompile = function (sh) {
        const base = THREE.Material.prototype.onBeforeCompile; if (base) base.call(this, sh);
        sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute float camo; varying float vCamo; varying vec3 vCP;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvCamo = camo; vCP = transformed;");
        sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>
varying float vCamo; varying vec3 vCP;
float cmh(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float cmn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(cmh(i), cmh(i + vec3(1, 0, 0)), f.x), mix(cmh(i + vec3(0, 1, 0)), cmh(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(cmh(i + vec3(0, 0, 1)), cmh(i + vec3(1, 0, 1)), f.x), mix(cmh(i + vec3(0, 1, 1)), cmh(i + vec3(1, 1, 1)), f.x), f.y), f.z); }`).replace("#include <color_fragment>", `#include <color_fragment>
if (vCamo > 0.5) { // camouflage printed on the uniform: 1 = fine digital pixels (friendly), 2 = woodland blotches (enemy)
  vec3 q = vCP, tone;
  float lk = clamp(dot(diffuseColor.rgb, vec3(0.333)) / 0.14, 0.55, 1.35); // keep the baked shading / mottle
  vec3 avg;
  if (vCamo < 1.5) {
    float v = cmh(floor(q * 44.0)) * 0.32 + cmh(floor(q * 22.0) + 11.0) * 0.4 + cmn(q * 6.0) * 0.5;
    tone = v < 0.5 ? vec3(0.022, 0.03, 0.02) : v < 0.68 ? vec3(0.06, 0.09, 0.04) : v < 0.86 ? vec3(0.13, 0.19, 0.08) : vec3(0.33, 0.3, 0.15);
    avg = vec3(0.11, 0.14, 0.06);
  } else {
    float n1 = cmn(q * 8.0 + 3.0), n2 = cmn(q * 15.0 + 9.0), n3 = cmn(q * 5.0 + 1.0);
    tone = vec3(0.21, 0.23, 0.1);
    if (n3 > 0.55) tone = vec3(0.26, 0.15, 0.06);
    if (n1 < 0.38) tone = vec3(0.05, 0.09, 0.04);
    if (n2 > 0.72) tone = vec3(0.03, 0.03, 0.025);
    avg = vec3(0.17, 0.16, 0.07);
  }
  tone = mix(tone, avg, smoothstep(9.0, 30.0, length(vViewPosition))); // fades to the average colour with distance (no shimmer)
  diffuseColor.rgb = tone * lk;
}`);
      };
      MATS.skin = new THREE.MeshStandardMaterial({ color: SKIN_HEX, vertexColors: true, roughness: 0.62, metalness: 0 });
      MATS.skin.userData.heat = "hot";
      MATS.gear = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.35 });
      MATS.gear.userData.heat = "gear";
    }
    return MATS;
  }

  // -------------------------------------------------------------------- per-look geometry (cached + shared)
  const GEO = new Map();
  // ----- variation: skin tones, head-wear / face-wear and kit are rolled per soldier (cached per combination)
  // skin tints: linear per-channel multipliers on SKIN_HEX (#d2a679), so they can lighten as well as darken.
  // European range, from fair/rosy to light olive; sRGB result noted on each.
  const TONES = [
    [1, 1, 1],              // #d2a679 light tan
    [1.26, 1.41, 2.17],     // #e9c2ac fair, rosy
    [1.18, 1.25, 1.65],     // #e2b898 light
    [1.2, 1.35, 1.85],      // #e4bea0 fair, neutral
    [0.97, 0.92, 1.02]      // #cfa07a light olive
  ];
  const pick = (a) => a[(Math.random() * a.length) | 0];
  function resolveLook(o) {
    const r = Object.assign({}, o);
    if (r.toneI === undefined) r.toneI = r.vary ? (Math.random() * TONES.length) | 0 : 0;
    if (r.eye === undefined) r.eye = pick([0x2a1c10, 0x3a2a18, 0x2c4a6a, 0x3c5a3a]);
    r.head = r.head || (r.heads ? pick(r.heads) : "helmet");
    r.kit = (r.kit || []).concat((r.kitOpt || []).filter(() => Math.random() < 0.5));
    return r;
  }
  function geometryFor(o) {
    const key = JSON.stringify([o.uniform, o.pants, o.helmet, o.vest, o.pack, o.shoulder, o.band, o.mask, o.nvg, o.rifle === false, o.toneI, o.head, o.kit.join(), o.eye, o.cap, o.scarf, o.patch, o.camo]);
    if (GEO.has(key)) return GEO.get(key);
    const U = o.uniform, P = o.pants, H = o.helmet, V = o.vest || null, BOOT = 0x1d1a17, GLOVE = 0x24211e;
    const kit = new Set(o.kit), tok = new Set(o.head.split("|"));
    const tone = TONES[o.toneI] || TONES[0];
    const G = {};
    _camoMode = o.camo === "pixel" ? 1 : o.camo === "woodland" ? 2 : 0; _camoCols = [o.uniform, o.pants];

    // pelvis + belt + belt kit
    const hips = [
      { g: ell(0.186, 0.118, 0.136, 0, -0.012, 0.004), c: P, camo: 0.12 },
      { g: ell(0.2, 0.075, 0.15, 0, 0.115, 0.002), c: U, camo: 0.13 },                     // jacket hem bloused over the belt
      { g: ell(0.192, 0.032, 0.142, 0, 0.066, 0), c: 0x2a2620 },
      { g: rbox(0.03, 0.03, 0.012, 0.006, 0, 0.066, -0.142), c: 0x8a8670 },               // buckle
      { g: rbox(0.075, 0.095, 0.05, 0.016, -0.19, 0.0, -0.035), c: 0x4b4636 },
      { g: rbox(0.07, 0.085, 0.05, 0.016, 0.19, 0.0, 0.0), c: 0x4b4636 }
    ];
    if (kit.has("holster")) {
      hips.push({ g: rbox(0.055, 0.14, 0.075, 0.022, 0.222, -0.09, -0.02), c: 0x1d1b18 });
      hips.push({ g: rbox(0.03, 0.05, 0.045, 0.012, 0.222, 0.0, -0.005), c: 0x101010 });
    }
    if (kit.has("canteen")) {
      hips.push({ g: rbox(0.08, 0.125, 0.055, 0.024, -0.1, -0.06, 0.155), c: 0x4a5238 });
      hips.push({ g: cyl(0.02, 0.02, 0.03, -0.1, 0.012, 0.155, [0, 0, 0], 8), c: 0x222 });
    }
    if (kit.has("satchel")) {
      hips.push({ g: rbox(0.22, 0.18, 0.075, 0.034, 0.195, -0.05, 0.07), c: 0x6b5a3a, camo: 0.06 });
      hips.push({ g: rbox(0.22, 0.05, 0.08, 0.02, 0.195, 0.02, 0.07), c: 0x5a4a2e });
    }
    G.hips = merge(hips);

    const thigh = [
      { g: limb(TH, 0.112, 0.082, { bulge: 0.07, at: 0.4, seg: 14, sz: 1.06 }), c: P, camo: 0.14 },
      { g: ell(0.108, 0.1, 0.118, 0, -0.01, 0.002), c: P, camo: 0.13 },                     // seat / hip: blends into the pelvis
      { g: ell(0.084, 0.07, 0.09, 0, -TH + 0.02, -0.004), c: P, camo: 0.13, k: 0.95 },        // fabric bunched over the knee
      { g: rbox(0.05, 0.15, 0.11, 0.024, 0.098, -0.21, 0.004), c: P, camo: 0.1, k: 0.86 },   // baggy cargo pocket
      { g: rbox(0.054, 0.035, 0.115, 0.012, 0.1, -0.135, 0.004), c: P, k: 0.8 }              // pocket flap
    ];
    for (const [y, k] of [[-0.3, 0.86], [-0.36, 0.9]]) thigh.push({ g: ell(0.1, 0.012, 0.104, 0, y, -0.006, [0.12, 0, 0]), c: P, k }); // folds
    if (kit.has("stripe")) for (const sx of [-1, 1]) thigh.push({ g: rbox(0.012, 0.38, 0.06, 0.005, sx * 0.104, -0.22, 0), c: 0xe4e4e4 });
    if (kit.has("thighplate")) thigh.push({ g: rbox(0.08, 0.2, 0.11, 0.032, 0, -0.2, -0.085), c: 0x2a2a30 });
    G.thigh = merge(thigh);
    G.shin = merge([
      { g: limb(SH, 0.08, 0.066, { bulge: 0.08, at: 0.6, seg: 14 }), c: P, camo: 0.14 },
      { g: ell(0.082, 0.07, 0.086, 0, 0.0, 0.0), c: P, camo: 0.13 },                         // knee: rounds the joint
      { g: ell(0.074, 0.05, 0.076, 0, -SH + 0.185, 0), c: P, camo: 0.12, k: 0.93 },           // trousers bloused over the boot tops
      { g: ell(0.072, 0.01, 0.074, 0, -SH + 0.25, -0.004, [0.1, 0, 0]), c: P, k: 0.86 },      // fold
      { g: ell(0.062, 0.066, 0.042, 0, -0.025, -0.07), c: 0x2e2c28 },                      // knee pad
      { g: xf(limb(0.14, 0.056, 0.052), 0, -SH + 0.15, 0), c: BOOT },                    // boot shaft
      { g: xf(limb(0.012, 0.058, 0.058), 0, -SH + 0.14, 0), c: 0x0d0c0b }                // boot cuff
    ]);
    G.foot = merge([
      { g: rbox(0.092, 0.07, 0.26, 0.03, 0, -0.04, -0.06), c: BOOT },
      { g: rbox(0.096, 0.022, 0.27, 0.011, 0, -0.07, -0.06), c: 0x0d0c0b },
      { g: ell(0.046, 0.034, 0.05, 0, -0.035, -0.165), c: BOOT, k: 1.1 },
      { g: rbox(0.07, 0.012, 0.09, 0.005, 0, -0.012, -0.05), c: 0x3a3630 }              // laces
    ]);

    G.spine = merge([
      { g: ell(0.182, 0.15, 0.13, 0, 0.09, 0), c: U, camo: 0.12 },
      { g: ell(0.17, 0.012, 0.128, 0, 0.05, -0.01, [0.1, 0, 0]), c: U, k: 0.88 }             // fold across the waist
    ]);

    // chest: ribcage, shoulders, neck, vest + kit
    const chest = [
      { g: ell(0.205, 0.225, 0.148, 0, 0.1, 0), c: U, camo: 0.14 },
      { g: ell(0.232, 0.092, 0.13, 0, 0.25, 0.0), c: U, camo: 0.14 },
      { g: xf(limb(0.1, 0.044, 0.05), 0, 0.42, 0), c: SKIN_HEX, rgb: tone, k: 0.88 },               // neck
      { g: ell(0.088, 0.036, 0.084, 0, 0.352, 0.004), c: U, k: 0.9 }                    // collar
    ];
    for (const sx of [-1, 1]) chest.push({ g: ell(0.076, 0.078, 0.088, sx * (SHO_X - 0.018), SHO_Y - 0.035, 0), c: U, camo: 0.14 }); // shoulder: the sleeve meets the body in one curve
    if (V) {
      chest.push({ g: rbox(0.33, 0.34, 0.07, 0.035, 0, 0.1, -0.135), c: V, camo: 0.08 });  // front plate
      chest.push({ g: rbox(0.32, 0.33, 0.06, 0.03, 0, 0.1, 0.13), c: V, camo: 0.08 });    // back plate
      chest.push({ g: ell(0.222, 0.09, 0.16, 0, -0.01, 0), c: V, k: 0.92 });               // cummerbund
      chest.push({ g: rbox(0.14, 0.07, 0.014, 0.006, 0, 0.21, -0.175), c: V, k: 1.3 });   // admin panel
      for (const sx of [-0.1, 0, 0.1]) chest.push({ g: rbox(0.075, 0.125, 0.06, 0.018, sx, -0.01, -0.188), c: V, k: 0.8 }); // mag pouches
      chest.push({ g: rbox(0.055, 0.11, 0.045, 0.015, -0.155, 0.2, -0.152), c: 0x1f1f1f });     // radio
      for (const sx of [-0.105, 0.105]) chest.push({ g: rbox(0.065, 0.04, 0.28, 0.016, sx, 0.33, 0), c: V, k: 1.05 }); // straps
    }
    if (kit.has("antenna")) chest.push({ g: cyl(0.004, 0.006, 0.34, -0.155, 0.42, -0.148, [0, 0, 0.06], 5), c: 0x101010 });
    if (kit.has("grenades")) for (const [x, y] of [[0.14, 0.06], [0.185, 0.1]]) {
      chest.push({ g: ell(0.024, 0.036, 0.024, x, y, -0.212), c: 0x4a5a2c });
      chest.push({ g: rbox(0.01, 0.014, 0.016, 0.004, x, y + 0.04, -0.212), c: 0x9a9a9a });
    }
    if (kit.has("bandolier")) {
      const rz = 0.62, len = 0.56, dx = -Math.sin(rz), dy = Math.cos(rz);
      chest.push({ g: rbox(0.045, len, 0.03, 0.012, 0, 0.1, -0.188, [0, 0, rz]), c: 0x3a2e1e });
      for (let i = 0; i < 9; i++) { const t = (i / 8 - 0.5) * (len - 0.06); chest.push({ g: cylZ(0.0115, 0.045, dx * t, 0.1 + dy * t, -0.208, 6), c: 0xb08a30 }); }
    }
    if (kit.has("satchel")) chest.push({ g: rbox(0.034, 0.52, 0.02, 0.009, 0, 0.1, -0.186, [0, 0, -0.55]), c: 0x5c4a30 });
    if (kit.has("neckguard")) chest.push({ g: ell(0.118, 0.052, 0.1, 0, 0.365, -0.012), c: 0x2a2a30 });
    if (kit.has("rockets")) for (const sx of [-1, 1]) {
      chest.push({ g: cyl(0.032, 0.032, 0.42, sx * 0.09, 0.3, 0.3, [0, 0, 0.1 * sx], 10), c: 0x5a5f3a });
      chest.push({ g: xf(new THREE.ConeGeometry(0.05, 0.12, 10), sx * 0.09 + sx * 0.0, 0.575, 0.3, 0, 0, 0.1 * sx), c: 0x8a2a1a });
      chest.push({ g: cyl(0.036, 0.036, 0.02, sx * 0.09, 0.14, 0.3, [0, 0, 0.1 * sx], 10), c: 0x222222 });
    }
    if (kit.has("ammobox")) {
      chest.push({ g: rbox(0.23, 0.16, 0.11, 0.02, 0, -0.04, 0.295), c: 0x4a4f35 });
      chest.push({ g: rbox(0.12, 0.022, 0.024, 0.008, 0, 0.05, 0.295), c: 0x1a1a1a });
    }
    if (o.shoulder) for (const sx of [-1, 1]) chest.push({ g: ell(0.11, 0.058, 0.122, sx * 0.265, 0.3, 0, [0, 0, -sx * 0.25]), c: o.shoulder });
    if (!kit.has("rockets") && !kit.has("nopack")) {
      chest.push({ g: rbox(0.29, 0.34, 0.13, 0.045, 0, 0.1, 0.22), c: o.pack || 0x3a3a2a, camo: 0.12 }); // assault pack
      chest.push({ g: rbox(0.24, 0.09, 0.12, 0.03, 0, 0.3, 0.22), c: o.pack || 0x3a3a2a, k: 0.85 });     // pack flap
      chest.push({ g: rbox(0.16, 0.012, 0.012, 0.005, 0, 0.18, 0.29), c: 0x1a1a1a });                    // buckle strap
    } else if (kit.has("rockets")) chest.push({ g: rbox(0.27, 0.3, 0.1, 0.04, 0, 0.1, 0.215), c: o.pack || 0x3a3a2a, camo: 0.12 });
    if (kit.has("hood")) chest.push({ g: ell(0.112, 0.07, 0.1, 0, 0.385, 0.045), c: U, k: 0.82 });
    G.chest = merge(chest);

    // sleeves, elbow pads, patch, gloves
    const ua = [
      { g: limb(UA, 0.074, 0.062, { bulge: 0.05, at: 0.45, seg: 14 }), c: U, camo: 0.14 },
      { g: ell(0.066, 0.058, 0.07, 0, -UA + 0.01, 0.004), c: U, camo: 0.13, k: 0.95 },       // sleeve gathered at the elbow
      { g: ell(0.072, 0.008, 0.074, 0, -0.2, 0, [0, 0, 0.15]), c: U, k: 0.86 }               // fold
    ];
    if (o.band) ua.push({ g: xf(limb(0.07, 0.073, 0.073), 0, -0.13, 0), c: o.band });
    if (o.patch) for (const sx of [-1, 1]) ua.push({ g: rbox(0.012, 0.06, 0.05, 0.004, sx * 0.073, -0.1, 0), c: o.patch });
    G.upperArm = merge(ua);
    const fa = [
      { g: limb(FA, 0.062, 0.05, { bulge: 0.05, at: 0.35, seg: 14 }), c: U, camo: 0.14 },
      { g: ell(0.064, 0.058, 0.066, 0, 0.0, 0.002), c: U, camo: 0.13 },                       // elbow: rounds the joint
      { g: xf(limb(0.035, 0.054, 0.054), 0, -FA + 0.075, 0), c: U, k: 0.85 },               // sleeve cuff
      { g: xf(limb(0.05, 0.037, 0.036), 0, -FA + 0.05, 0), c: GLOVE }
    ];
    if (o.rifle !== false) fa.push({ g: ell(0.066, 0.06, 0.05, 0, -0.01, 0.03), c: 0x2c2a26 });  // elbow pad
    G.foreArm = merge(fa);
    G.hand = merge([
      { g: rbox(0.062, 0.05, 0.095, 0.022, 0, 0, 0), c: GLOVE },
      { g: ell(0.02, 0.022, 0.05, 0.036, 0.0, -0.01), c: GLOVE, k: 1.1 },
      { g: rbox(0.058, 0.012, 0.03, 0.005, 0, 0.022, 0.03), c: 0x3a3732 }               // knuckle guard
    ]);

    // ---- face (skin material, tinted by the soldier's tone)
    const stubble = tok.has("stubble");
    const masked = tok.has("mask");
    const sk = (g, k = 1) => ({ g, c: 0xffffff, rgb: tone, k }); // skin material is SKIN_HEX; the vertex colour tints it
    const skin = [
      sk(ell(0.088, 0.108, 0.1, 0, 0, 0)),
      sk(ell(0.072, 0.068, 0.08, 0, -0.06, -0.024), stubble ? 0.8 : 0.98),                // jaw
      sk(ell(0.032, 0.03, 0.03, 0, -0.103, -0.072), stubble ? 0.78 : 0.98),               // chin
      ...(masked ? [] : [sk(ell(0.034, 0.034, 0.03, -0.052, -0.03, -0.068), 1.02), sk(ell(0.034, 0.034, 0.03, 0.052, -0.03, -0.068), 1.02)]), // cheeks
      sk(rbox(0.02, 0.05, 0.026, 0.009, 0, -0.006, -0.1, [0.25, 0, 0]), 1.04),            // nose bridge
      sk(ell(0.015, 0.014, 0.017, 0, -0.03, -0.117), 1.06),                               // nose tip
      sk(ell(0.01, 0.009, 0.011, -0.015, -0.032, -0.108), 0.96),                          // nostril wings
      sk(ell(0.01, 0.009, 0.011, 0.015, -0.032, -0.108), 0.96),
      sk(rbox(0.106, 0.017, 0.032, 0.007, 0, 0.034, -0.086), 0.9),                         // brow ridge
      sk(ell(0.013, 0.032, 0.022, -0.088, -0.004, 0.005), 0.95),                          // ears
      sk(ell(0.013, 0.032, 0.022, 0.088, -0.004, 0.005), 0.95),
      sk(ell(0.026, 0.008, 0.01, -0.032, 0.029, -0.095), 0.3),                            // eyebrows
      sk(ell(0.026, 0.008, 0.01, 0.032, 0.029, -0.095), 0.3)
    ];
    G.headSkin = merge(skin);

    // ---- gear mesh: eyes, lips, head-wear, face-wear
    const hg = [];
    for (const sx of [-1, 1]) {
      hg.push({ g: ell(0.0125, 0.0085, 0.01, sx * 0.033, 0.013, -0.094), c: 0xe9e5da });   // eye whites
      hg.push({ g: ell(0.0058, 0.0058, 0.005, sx * 0.033, 0.013, -0.1), c: o.eye });         // irises
      hg.push({ g: ell(0.0025, 0.0025, 0.003, sx * 0.033, 0.013, -0.1035), c: 0x050505 });  // pupils
    }
    const wear = tok.has("helmet") ? "helmet" : tok.has("shemagh") ? "shemagh" : tok.has("beanie") ? "beanie" : tok.has("cap") ? "cap" : tok.has("hood") ? "hood" : tok.has("headband") ? "headband" : "bare";
    const maskC = wear === "shemagh" ? (o.scarf || 0xb5a98a) : (o.mask || 0x242424);
    if (!masked) { // lips + beard
      hg.push({ g: ell(0.02, 0.0065, 0.009, 0, -0.063, -0.1), c: 0x9a5a50, k: 0.9 });
      hg.push({ g: ell(0.017, 0.0075, 0.009, 0, -0.073, -0.097), c: 0x93544b, k: 0.9 });
      if (tok.has("beard")) {
        hg.push({ g: ell(0.074, 0.056, 0.058, 0, -0.082, -0.05), c: 0x2a2018, camo: 0.2 });
        hg.push({ g: ell(0.032, 0.012, 0.014, 0, -0.054, -0.098), c: 0x2a2018 });           // moustache
        hg.push({ g: ell(0.01, 0.045, 0.06, -0.082, -0.04, -0.02), c: 0x2a2018 });          // sideburns
        hg.push({ g: ell(0.01, 0.045, 0.06, 0.082, -0.04, -0.02), c: 0x2a2018 });
      }
    } else { // balaclava / scarf over the lower face, eye slit left open
      hg.push({ g: ell(0.09, wear === "shemagh" ? 0.082 : 0.064, 0.091, 0, wear === "shemagh" ? -0.07 : -0.056, -0.021), c: maskC, camo: wear === "shemagh" ? 0.1 : 0 });
      if (wear !== "shemagh") hg.push({ g: ell(0.09, 0.028, 0.094, 0, -0.012, -0.016), c: maskC, k: 0.9 });
      hg.push({ g: rbox(0.03, 0.036, 0.02, 0.009, 0, -0.025, -0.115, [0.2, 0, 0]), c: maskC, k: 0.95 }); // nose ridge under the cloth
    }
    // the cap / helmet only covers the crown, so the back and sides of the skull get short-cropped hair (or the balaclava)
    // instead of bare skin showing under it
    if (wear === "helmet" || wear === "beanie" || wear === "cap")
      hg.push({ g: ell(0.093, 0.078, 0.07, 0, -0.016, 0.045), c: masked ? maskC : 0x1b1511, camo: masked ? 0 : 0.1 });
    if (wear === "helmet") {
      hg.push({ g: xf(new THREE.SphereGeometry(1, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.56), 0, 0.03, 0.012, -0.16, 0, 0, 0.123, 0.118, 0.142), c: H, camo: 0.2 });
      hg.push({ g: rbox(0.2, 0.022, 0.07, 0.01, 0, 0.012, -0.108), c: H, k: 0.85 });
      for (const sx of [-1, 1]) hg.push({ g: rbox(0.02, 0.07, 0.15, 0.008, sx * 0.118, -0.005, 0.02), c: H, k: 0.8 });
      hg.push({ g: rbox(0.2, 0.024, 0.05, 0.01, 0, 0.014, 0.098, [-0.12, 0, 0]), c: H, k: 0.85 });                      // rear rim, mirrors the front brim
      hg.push({ g: rbox(0.07, 0.03, 0.02, 0.008, 0, 0.004, 0.128), c: 0x1a1a1a, k: 1 });                              // neat rear retention pad
      if (o.nvg) hg.push({ g: rbox(0.055, 0.045, 0.05, 0.015, 0, 0.082, -0.135), c: 0x1a1a1a });
      else hg.push({ g: rbox(0.05, 0.03, 0.03, 0.01, 0, 0.088, -0.138), c: H, k: 0.7 });  // shroud with nothing on it
      for (const sx of [-1, 1]) hg.push({ g: rbox(0.012, 0.075, 0.012, 0.005, sx * 0.076, -0.07, -0.02, [0, 0, 0.35 * sx]), c: 0x1a1a1a }); // chin strap
      hg.push({ g: rbox(0.03, 0.012, 0.012, 0.004, 0, -0.098, -0.07), c: 0x1a1a1a });
    } else if (wear === "shemagh") {
      const c = o.scarf || 0xb5a98a;
      hg.push({ g: ell(0.097, 0.097, 0.108, 0, 0.028, 0.014), c, camo: 0.1 });
      hg.push({ g: rbox(0.1, 0.17, 0.04, 0.016, 0, -0.07, 0.108), c, k: 0.92 });        // tail hanging at the back
      hg.push({ g: xf(new THREE.TorusGeometry(0.094, 0.01, 6, 18), 0, 0.05, -0.006, Math.PI / 2, 0, 0, 1, 1.08, 1), c: 0x3a3226 }); // agal cord
    } else if (wear === "beanie") {
      const c = o.cap || 0x2a2a2e;
      hg.push({ g: xf(new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), 0, 0.028, 0.012, -0.08, 0, 0, 0.1, 0.1, 0.114), c, k: 1 });
      hg.push({ g: ell(0.1, 0.022, 0.114, 0, 0.012, 0.01), c, k: 0.82 });
    } else if (wear === "cap") {
      const c = o.cap || 0x2f3a2c;
      hg.push({ g: xf(new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), 0, 0.03, 0.012, -0.05, 0, 0, 0.1, 0.095, 0.112), c });
      hg.push({ g: rbox(0.1, 0.011, 0.08, 0.005, 0, 0.026, -0.138, [0.12, 0, 0]), c, k: 0.8 });
    } else if (wear === "hood") {
      hg.push({ g: xf(new THREE.SphereGeometry(1, 16, 9, 0, Math.PI * 2, 0, Math.PI * 0.62), 0, 0.02, 0.025, -0.05, 0, 0, 0.112, 0.112, 0.13), c: U, k: 0.78 });
    } else if (wear === "headband") {
      hg.push({ g: ell(0.094, 0.092, 0.106, 0, 0.03, 0.016), c: 0x1b1511, camo: 0.1 });  // hair
      hg.push({ g: xf(new THREE.TorusGeometry(0.094, 0.012, 6, 18), 0, 0.05, -0.002, Math.PI / 2, 0, 0, 1, 1.08, 1), c: o.patch || 0xc01c28 });
      hg.push({ g: rbox(0.03, 0.05, 0.012, 0.005, 0.07, 0.03, 0.095), c: o.patch || 0xc01c28 });
    } else { // bare head: cropped hair
      hg.push({ g: ell(0.094, 0.092, 0.106, 0, 0.028, 0.016), c: 0x1b1511, camo: 0.1 });
    }
    if (tok.has("glasses")) { // wrap-around shooting glasses
      hg.push({ g: rbox(0.056, 0.032, 0.014, 0.01, -0.032, 0.013, -0.104), c: 0x1a2a38, k: 1 });
      hg.push({ g: rbox(0.056, 0.032, 0.014, 0.01, 0.032, 0.013, -0.104), c: 0x1a2a38, k: 1 });
      hg.push({ g: rbox(0.03, 0.01, 0.012, 0.004, 0, 0.02, -0.106), c: 0x101010 });
      for (const sx of [-1, 1]) hg.push({ g: rbox(0.006, 0.009, 0.1, 0.003, sx * 0.087, 0.018, -0.05), c: 0x101010 });
    }
    if (tok.has("visor")) { // heavy's armoured face plate
      hg.push({ g: rbox(0.17, 0.1, 0.03, 0.016, 0, -0.02, -0.118), c: 0x202428 });
      hg.push({ g: rbox(0.13, 0.016, 0.012, 0.005, 0, 0.008, -0.138), c: 0x050505 });
      hg.push({ g: rbox(0.08, 0.034, 0.03, 0.012, 0, -0.07, -0.13), c: 0x2a2f34 });
      for (let i = -1; i <= 1; i++) hg.push({ g: rbox(0.012, 0.022, 0.01, 0.004, i * 0.02, -0.075, -0.148), c: 0x0a0a0a });
    }
    G.headGear = merge(hg);

    if (o.nvg) { // flip-down night-vision binocular goggles
      G.nvg = merge([
        { g: rbox(0.115, 0.034, 0.05, 0.012, 0, 0.018, -0.138), c: 0x151515 },
        ...[-1, 1].flatMap((sx) => [
          { g: cylZ(0.034, 0.09, sx * 0.036, 0.008, -0.185, 12), c: 0x171717 },
          { g: cylZ(0.038, 0.014, sx * 0.036, 0.008, -0.235, 12), c: 0x0f0f0f }
        ])
      ]);
      const lens = [];
      for (const sx of [-1, 1]) lens.push({ g: xf(new THREE.CircleGeometry(0.029, 14), sx * 0.036, 0.008, -0.2425, 0, Math.PI), c: 0x55ff77 });
      G.lens = merge(lens);
    }
    G.knife = o.rifle === false ? merge([
      { g: rbox(0.03, 0.03, 0.11, 0.01, 0, 0, 0.0), c: 0x2a2018 },
      { g: rbox(0.012, 0.04, 0.26, 0.004, 0, 0, -0.17), c: 0xc4c8cc }
    ]) : null;
    _camoMode = 0;
    GEO.set(key, G);
    return G;
  }

  // ---------------------------------------------------------------------------------- weapons
  const weaponGeo = {};
  const MAG_PART = () => ({ g: rbox(0.03, 0.15, 0.052, 0.012, 0, -0.115, -0.42, [-0.16, 0, 0]), c: 0x1c1c1e });
  function magGeometry() { // the rifle magazine on its own (first-person reloads)
    if (!weaponGeo.mag) weaponGeo.mag = merge([MAG_PART()]);
    return weaponGeo.mag;
  }
  function pistolMagGeometry() {
    if (!weaponGeo.pmag) weaponGeo.pmag = merge([{ g: rbox(0.024, 0.09, 0.03, 0.008, 0, -0.065, -0.014, [0.18, 0, 0]), c: 0x101010 }]);
    return weaponGeo.pmag;
  }
  function rifleGeometry(noMag) {
    const key = noMag ? "rifleNoMag" : "rifle";
    if (weaponGeo[key]) return weaponGeo[key];
    const dk = 0x1c1c1e, gr = 0x2d2e30, tan = 0x6b6247;
    // origin: centre of the butt plate, barrel along -z
    weaponGeo[key] = merge([
      { g: rbox(0.04, 0.085, 0.2, 0.014, 0, -0.012, -0.1), c: dk },                    // stock
      { g: rbox(0.044, 0.1, 0.02, 0.008, 0, -0.012, 0.0), c: 0x101010 },               // butt pad
      { g: rbox(0.052, 0.09, 0.3, 0.016, 0, 0, -0.36), c: gr },                         // receiver
      { g: rbox(0.036, 0.04, 0.09, 0.012, 0, 0.065, -0.32), c: dk },                   // optic
      { g: rbox(0.03, 0.025, 0.012, 0.006, 0, 0.068, -0.272), c: 0x0a0a0a },            // optic rear lens
      { g: rbox(0.034, 0.105, 0.042, 0.013, 0, -0.085, -0.3, [0.32, 0, 0]), c: dk },   // pistol grip
      ...(noMag ? [] : [MAG_PART()]),                                                    // magazine
      { g: rbox(0.06, 0.066, 0.26, 0.02, 0, 0, -0.62), c: tan, k: 0.95 },              // handguard
      { g: rbox(0.026, 0.07, 0.034, 0.01, 0, -0.065, -0.62), c: dk },                  // vertical foregrip
      { g: cylZ(0.0115, 0.16, 0, 0.008, -0.82, 8), c: 0x0d0d0d },                       // barrel
      { g: cylZ(0.017, 0.06, 0, 0.008, -0.89, 8), c: 0x111111 },                        // flash hider
      { g: rbox(0.012, 0.04, 0.012, 0.004, 0, 0.04, -0.8), c: 0x111111 }                // front sight
    ]);
    return weaponGeo[key];
  }
  function pistolGeometry() {
    if (weaponGeo.pistol) return weaponGeo.pistol;
    weaponGeo.pistol = merge([
      { g: rbox(0.03, 0.04, 0.18, 0.011, 0, 0.022, -0.09), c: 0x1b1b1d },
      { g: rbox(0.028, 0.032, 0.13, 0.01, 0, -0.008, -0.07), c: 0x2a2a2d },
      { g: rbox(0.03, 0.1, 0.042, 0.012, 0, -0.06, -0.016, [0.18, 0, 0]), c: 0x151515 }
    ]);
    return weaponGeo.pistol;
  }
  function shovelGeometry() {
    if (weaponGeo.shovel) return weaponGeo.shovel;
    weaponGeo.shovel = merge([
      { g: cylZ(0.02, 0.8, 0, 0, -0.38, 8), c: 0x6b4a2a },
      { g: rbox(0.06, 0.05, 0.05, 0.02, 0, 0, 0.0), c: 0x4a3420 },
      { g: rbox(0.2, 0.03, 0.27, 0.012, 0, 0, -0.9), c: 0x9aa0a4, k: 1 }
    ]);
    return weaponGeo.shovel;
  }
  function javelinGeometry() {
    if (weaponGeo.jav) return weaponGeo.jav;
    weaponGeo.jav = {
      launcher: merge([
        { g: rbox(0.2, 0.17, 0.26, 0.04, -0.17, 0.02, -0.28), c: 0x3a3f33 },
        { g: rbox(0.08, 0.08, 0.06, 0.02, -0.17, 0.02, -0.45), c: 0x111111 },
        { g: rbox(0.05, 0.12, 0.05, 0.018, 0, -0.12, -0.05), c: 0x2a2a2a }
      ]),
      tube: merge([
        { g: cylZ(0.075, 1.2, 0, 0, -0.1, 12), c: 0x56603f },
        { g: cylZ(0.1, 0.16, 0, 0, -0.66, 12), c: 0x3b4030 },
        { g: cylZ(0.1, 0.16, 0, 0, 0.46, 12), c: 0x3b4030 }
      ])
    };
    return weaponGeo.jav;
  }

  // weapon carry configs (body space). low = carried at the ready, aim = shouldered / extended
  const WCFG = {
    rifle: { low: { p: [0.11, 1.2, -0.15], r: [-0.38, 0.3, 0] }, run: { p: [0.13, 1.24, -0.1], r: [-0.25, 0.18, 0] }, aim: { p: [0.1, 1.52, -0.15], r: [0, 0, 0] }, gr: [0, -0.078, -0.3], gl: [0, -0.04, -0.62], wr: [0, -0.034, 0.05], wl: [0, -0.05, 0.07] },
    pistol: { low: { p: [0.11, 1.14, -0.2], r: [-0.5, 0.2, 0] }, run: { p: [0.12, 1.2, -0.16], r: [-0.3, 0.15, 0] }, aim: { p: [0.045, 1.52, -0.36], r: [0, 0, 0] }, gr: [0, -0.052, -0.016], gl: [-0.012, -0.075, -0.03], wr: [0, -0.034, 0.05], wl: [0, -0.04, 0.05] },
    shovel: { low: { p: [0.15, 1.3, -0.25], r: [0, 0, 0] }, run: { p: [0.15, 1.3, -0.25], r: [0, 0, 0] }, aim: { p: [0.15, 1.32, -0.25], r: [0, 0, 0] }, gr: [0, 0, -0.1], gl: [0, 0, -0.38], wr: [0, -0.03, 0.05], wl: [0, -0.03, 0.05] },
    javelin: { low: { p: [0.2, 1.64, 0.0], r: [0, 0, 0] }, run: { p: [0.2, 1.64, 0.0], r: [0, 0, 0] }, aim: { p: [0.2, 1.64, 0.0], r: [0, 0, 0] }, gr: [0, -0.1, 0.12], gl: [0, -0.1, -0.42], wr: [0, -0.03, 0.05], wl: [0, -0.03, 0.05] }
  };

  // ------------------------------------------------------------------------------------- IK
  const _u = new V3(), _p = new V3(), _e = new V3(), _d1 = new V3(), _d2 = new V3(), _tt = new V3();
  const _q1 = new Q(), _q2 = new Q();
  // two-bone IK in the parent space of `top`. top = root joint group, mid = middle joint group.
  // P root pos, T target, a/b bone lengths, pole = direction the middle joint should bend toward.
  function solve2(top, mid, P, T, a, b, pole, outQ) {
    _u.subVectors(T, P);
    let d = _u.length();
    if (d < 1e-5) { _u.set(0, -1, 0); d = 1e-5; } else _u.divideScalar(d);
    const dm = clamp(d, Math.abs(a - b) + 0.01, a + b - 0.004);
    const cosA = clamp((a * a + dm * dm - b * b) / (2 * a * dm), -1, 1), sinA = Math.sqrt(1 - cosA * cosA);
    _p.copy(pole).addScaledVector(_u, -pole.dot(_u));
    if (_p.lengthSq() < 1e-8) _p.set(0, 0, -1).addScaledVector(_u, _u.z);
    _p.normalize();
    _e.copy(P).addScaledVector(_u, a * cosA).addScaledVector(_p, a * sinA);
    _tt.copy(P).addScaledVector(_u, dm);
    _d1.subVectors(_e, P).normalize();
    _d2.subVectors(_tt, _e).normalize();
    _q1.setFromUnitVectors(DOWN, _d1);
    _q2.setFromUnitVectors(DOWN, _d2); // lower bone orientation in the parent frame
    top.quaternion.copy(_q1);
    mid.quaternion.copy(_q1).invert().multiply(_q2);
    if (outQ) outQ.copy(_q2);
  }

  // ------------------------------------------------------------------------------------- build
  function build(o) {
    o = resolveLook(o || {});
    const M = mats(), G = geometryFor(o);
    const mk = (geo, mat, shadow = true) => { const m = new THREE.Mesh(geo, mat); m.castShadow = shadow; m.receiveShadow = true; return m; };
    const grp = (parent, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); if (parent) parent.add(g); return g; };

    const root = new THREE.Group();
    root.rotation.order = "YXZ";
    const body = new THREE.Group();
    body.scale.setScalar(o.scale || 1);
    root.add(body);

    const hips = grp(body, 0, HIP_Y, 0); hips.add(mk(G.hips, M.cloth));
    const legs = [], feet = [];
    for (const sx of [-1, 1]) {
      const thigh = grp(hips, sx * HIP_X, HIP_J, 0); thigh.add(mk(G.thigh, M.cloth));
      const knee = grp(thigh, 0, -TH, 0); knee.add(mk(G.shin, M.cloth));
      const ankle = grp(knee, 0, -SH, 0); ankle.add(mk(G.foot, M.cloth));
      legs.push({ thigh, knee, ankle });
    }
    const spine = grp(hips, 0, SPINE_Y, 0); spine.add(mk(G.spine, M.cloth));
    const chest = grp(spine, 0, CHEST_Y, 0); chest.add(mk(G.chest, M.cloth));
    const head = grp(chest, 0, HEAD_Y, -0.01);
    head.add(mk(G.headSkin, M.skin));
    head.add(mk(G.headGear, M.cloth));
    if (G.nvg) {
      head.add(mk(G.nvg, M.gear, false));
      const lens = new THREE.Mesh(G.lens, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false })); // glowing green objectives
      lens.material.userData.heat = "gear";
      head.add(lens);
    }

    // arms
    const arms = [];
    for (const sx of [-1, 1]) {
      const sh = grp(chest, sx * SHO_X, SHO_Y, 0); sh.add(mk(G.upperArm, M.cloth));
      const el = grp(sh, 0, -UA, 0); el.add(mk(G.foreArm, M.cloth));
      const wr = grp(el, 0, -FA, 0);
      const hm = mk(G.hand, M.cloth, false); wr.add(hm);
      arms.push({ sh, el, wr, hm });
    }
    const armL = arms[0].sh, armR = arms[1].sh;

    // weapons live on a mount in body space; hands IK onto their grips
    const mount = grp(body, 0.1, 1.2, -0.1);
    const muzzle = new THREE.Object3D();
    let rifle = null, pistol = null, shovel = null, javelin = null;
    if (o.rifle !== false) {
      rifle = grp(mount); rifle.add(mk(rifleGeometry(), M.gear));
      muzzle.position.set(0, 0.008, -0.92); rifle.add(muzzle);
      if (o.extras) {
        pistol = grp(mount); pistol.add(mk(pistolGeometry(), M.gear)); pistol.visible = false;
        shovel = grp(mount); shovel.add(mk(shovelGeometry(), M.gear)); shovel.visible = false;
        javelin = grp(mount); javelin.visible = false;
        const jg = javelinGeometry();
        javelin.add(mk(jg.launcher, M.gear));
        const tube = mk(jg.tube, M.gear);
        javelin.add(tube);
        javelin.userData.tube = tube;
      }
    } else { // knife fighter: blade in the right hand
      const knife = mk(G.knife, M.gear);
      arms[1].wr.add(knife);
      knife.position.set(0, -0.04, -0.02);
      knife.rotation.x = -0.3;
      arms[1].wr.add(muzzle);
      muzzle.position.set(0, -0.2, -0.3);
    }
    let marker = null;
    if (o.marker) {
      marker = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.28, 4), new THREE.MeshBasicMaterial({ color: o.marker, fog: false }));
      marker.rotation.x = Math.PI;
      marker.position.set(0, 2.35, 0);
      root.add(marker);
    }

    const R = {
      root, body, hips, spine, chest, head, mount, legs, arms,
      legL: legs[0].thigh, legR: legs[1].thigh, armL, armR, muzzle, marker, rifle, pistol, shovel, javelin,
      hasWeapon: o.rifle !== false,
      st: { t: Math.random() * 10, phase: Math.random(), sp: 0, aim: 0, aimHold: 0, rec: 0, hit: 0, hitSide: 0, crouch: 0, reload: 0, dead: false, bob: 0, seed: Math.random() * 6.28 },
      update, kick, flinch, reset
    };
    R.update(0, { speed: 0 }); // settle into the idle pose straight away
    return R;
  }

  function kick() { this.st.rec = 1; this.st.aimHold = 1.6; }
  function flinch(side) { this.st.hit = 1; this.st.hitSide = side === undefined ? (Math.random() < 0.5 ? -1 : 1) : side; }
  function reset() {
    const st = this.st;
    st.dead = false; st.hit = 0; st.rec = 0; st.sp = 0; st.aim = 0; st.aimHold = 0;
    this.body.rotation.set(0, 0, 0); this.body.position.set(0, 0, 0);
    this.update(0, { speed: 0 });
  }

  // ----------------------------------------------------------------------------- animation
  const _M1 = new M4(), _M2 = new M4(), _M3 = new M4(), _Mc = new M4(), _Mi = new M4(), _Mh = new M4(), _Mhi = new M4();
  const _eu = new EU(0, 0, 0, "YXZ"), _qa = new Q(), _qb = new Q(), _qc = new Q(), _qw = new Q(), _qf = new Q(), _qchest = new Q(), _qh = new Q();
  const _v = new V3(), _gp = new V3(), _wp = new V3(), _sp = new V3(), _pole = new V3();
  const _posA = new V3(), _posB = new V3(), _mq = new Q();
  const _ankle = [new V3(), new V3()];

  function update(dt, s) {
    const R = this, st = R.st;
    s = s || {};
    dt = clamp(dt || 0, 0, 0.1);
    st.t += dt;
    if (s.dead !== undefined && s.dead !== null && s.dead >= 0) { if (!st.dead) { st.mp0 = R.mount.position.clone(); } deathPose(R, s.dead, s.dir || 1); st.dead = true; return; }
    if (st.dead) { st.dead = false; R.body.rotation.set(0, 0, 0); R.body.position.set(0, 0, 0); }

    st.rec *= Math.exp(-dt * 11);
    st.hit *= Math.exp(-dt * 5.5);
    st.aimHold = Math.max(0, st.aimHold - dt);
    const speed = s.speed || 0;
    st.sp += (speed - st.sp) * (1 - Math.exp(-dt * 9));
    const sp = st.sp < 0.04 ? 0 : st.sp;
    const mv = sstep(sp / 0.7), run = clamp((sp - 2.2) / 2.6, 0, 1);
    st.crouch += ((s.crouch || 0) - st.crouch) * (1 - Math.exp(-dt * 8));
    const cr = st.crouch;
    const aimT = s.aim !== undefined ? s.aim : st.aimHold > 0 ? 1 : 0;
    st.aim += (aimT - st.aim) * (1 - Math.exp(-dt * 10));
    const aim = st.aim;
    const reload = s.reload !== undefined && s.reload !== null && s.reload >= 0 ? s.reload : -1;

    // ------------------------------------------------ gait
    const L = clamp(0.4 + 0.58 * sp, 0.5, 2.9);
    st.phase += dt * (sp / L);
    const duty = 0.62 - 0.28 * run, S = L * duty;
    const lift = 0.05 + 0.05 * clamp(sp / 3, 0, 1) + 0.07 * run;
    const idleStag = 0.1 + 0.07 * aim + 0.08 * cr; // staggered idle stance (left foot forward) when aiming / crouched
    let capMin = 9;
    const pit = [0, 0];
    for (let i = 0; i < 2; i++) {
      const side = i === 0 ? -1 : 1;
      const p = (((st.phase + (i ? 0.5 : 0)) % 1) + 1) % 1;
      let f, ly, pitch;
      if (p < duty) { const k = p / duty; f = S * (0.5 - k); ly = 0; pitch = lerp(0.28, 0, sstep(k * 2)) - 0.45 * sstep((k - 0.55) / 0.45); }
      else { const k = (p - duty) / (1 - duty), e = sstep(k); f = S * (-0.5 + e); ly = lift * Math.pow(Math.sin(Math.PI * k), 0.75); pitch = lerp(-0.45, 0.3, sstep(k * 1.2)); }
      const ix = side * (0.108 + 0.01 * cr), iz = side < 0 ? -idleStag : idleStag * 0.8; // idle foot z (negative = forward)
      const gx = side * (0.098 - 0.012 * run), gz = -f;
      const x = lerp(ix, gx, mv), z = lerp(iz, gz, mv), y = ANK + ly * mv + Math.max(0, -pitch) * 0.035 * mv;
      _ankle[i].set(x, y, z);
      pit[i] = lerp(0, pitch, mv);
      const dx = x - side * HIP_X, dz = z;
      capMin = Math.min(capMin, y + Math.sqrt(Math.max(0.04, (TH + SH) * (TH + SH) * 0.975 * 0.975 - dx * dx - dz * dz)) - HIP_J);
    }
    const base = HIP_Y - cr * 0.3;
    let hipsY = Math.min(base, lerp(base, capMin, 0.72));
    st.bob = hipsY - base;
    // breathing / weight shift
    const breathe = Math.sin(st.t * 1.7 + st.seed);
    const sway = Math.sin(st.t * 0.6 + st.seed) * (1 - mv);
    const ph2 = st.phase * Math.PI * 2;
    const hips = R.hips;
    hips.position.set(Math.sin(ph2) * 0.012 * mv + sway * 0.006, hipsY, 0);
    hips.rotation.set(0.0 - (cr * 0.12), -Math.sin(ph2) * 0.1 * mv + (0.1 * aim) * 0, Math.sin(ph2) * 0.025 * mv + sway * 0.015);
    hips.updateMatrix();
    _Mh.copy(hips.matrix); _Mhi.copy(_Mh).invert();

    // legs: ankle targets in hips space
    for (let i = 0; i < 2; i++) {
      const lg = R.legs[i], side = i === 0 ? -1 : 1;
      _tt.copy(_ankle[i]).applyMatrix4(_Mhi);
      _sp.set(side * HIP_X, HIP_J, 0);
      _pole.set(side * 0.06, 0.0, -1);
      solve2(lg.thigh, lg.knee, _sp, _tt, TH, SH, _pole, _qa);
      // foot flat: counter the shin's world pitch, then add the gait pitch
      _qh.copy(hips.quaternion).multiply(_qa); // shin orientation in body space
      _eu.set(pit[i], 0, 0);
      _qb.setFromEuler(_eu);
      lg.ankle.quaternion.copy(_qh).invert().multiply(_qb);
    }

    // ------------------------------------------------ torso
    const lean = -(0.03 + 0.2 * run) - cr * 0.18;
    const spine = R.spine, chest = R.chest;
    const blade = 0.24 * aim;
    const kickR = st.rec;
    spine.rotation.set(lean * 0.5 + 0.012 * breathe + st.hit * 0.14 + kickR * 0.02, Math.sin(ph2) * 0.09 * mv + blade * 0.55 - hips.rotation.y * 0.5, -hips.rotation.z * 0.8 + st.hit * st.hitSide * 0.1);
    chest.rotation.set(lean * 0.5 - 0.01 * breathe + st.hit * 0.12 + kickR * 0.03, blade * 0.45 + Math.sin(ph2) * 0.04 * mv - hips.rotation.y * 0.3, st.hit * st.hitSide * 0.06);
    spine.updateMatrix(); chest.updateMatrix();
    _Mc.multiplyMatrices(_Mh, spine.matrix).multiply(chest.matrix);
    _Mi.copy(_Mc).invert();
    _qchest.copy(hips.quaternion).multiply(spine.quaternion).multiply(chest.quaternion);

    // head stays level, looks down the barrel
    _qa.copy(_qchest).invert();
    R.head.quaternion.copy(_qa);
    _eu.set(-0.04 * aim + Math.sin(st.t * 0.9 + st.seed) * 0.02 * (1 - aim) - st.hit * 0.18 + kickR * 0.02, -0.0 + Math.sin(st.t * 0.37 + st.seed * 2) * 0.1 * (1 - aim) * (1 - mv), -0.03 * aim);
    _qb.setFromEuler(_eu);
    R.head.quaternion.multiply(_qb);

    // ------------------------------------------------ arms + weapon
    const arms = R.arms;
    if (R.hasWeapon) {
      const w = activeWeapon(R), cfg = WCFG[w.name];
      const lowP = cfg.low, runP = cfg.run, aimP = cfg.aim;
      const carry = clamp(run * 1.4, 0, 1);
      let reloadK = 0;
      if (reload >= 0 && w.name === "rifle") reloadK = sstep(Math.min(reload / 0.12, (1 - reload) / 0.12));
      const aimEff = aim * (1 - reloadK * 0.55);
      // low / carry pose
      _posA.set(lerp(lowP.p[0], runP.p[0], carry), lerp(lowP.p[1], runP.p[1], carry), lerp(lowP.p[2], runP.p[2], carry));
      _posB.set(aimP.p[0], aimP.p[1], aimP.p[2]);
      const mq = _mq;
      _qa.setFromEuler(_eu.set(lerp(lowP.r[0], runP.r[0], carry), lerp(lowP.r[1], runP.r[1], carry), 0));
      _qb.setFromEuler(_eu.set(aimP.r[0], aimP.r[1], 0));
      mq.copy(_qa).slerp(_qb, aimEff);
      _posA.lerp(_posB, aimEff);
      // crouch lowers the hold, walking bobs it, recoil shoves it back and up
      _posA.y += st.bob * 0.7 - cr * 0.22 * (1 - aimEff * 0.2);
      _posA.x += Math.sin(ph2) * 0.012 * mv;
      _posA.z += kickR * 0.045;
      _qc.setFromEuler(_eu.set(kickR * 0.05 + reloadK * 0.18, 0, reloadK * 0.22 + Math.sin(ph2 * 2) * 0.01 * mv));
      mq.multiply(_qc);
      // swing the weapon along with the torso yaw/lean so it stays in front of the chest
      R.mount.position.copy(_posA);
      R.mount.quaternion.copy(mq);
      R.mount.updateMatrix();
      w.group.updateMatrix();
      _M1.multiplyMatrices(R.mount.matrix, w.group.matrix); // weapon -> body
      _qw.copy(R.mount.quaternion).multiply(w.group.quaternion);

      // right (trigger) hand + left (support) hand
      const reloadL = reload >= 0 && w.name === "rifle" ? reloadTarget(reload, R, _M1) : null;
      for (let i = 1; i >= 0; i--) {
        const arm = arms[i], right = i === 1;
        const g = right ? cfg.gr : cfg.gl, wo = right ? cfg.wr : cfg.wl;
        _gp.set(g[0], g[1], g[2]);
        _wp.set(wo[0], wo[1], wo[2]);
        if (!right && w.name === "pistol" && aim < 0.4) { _gp.set(0.05, -0.06, 0.0); _wp.set(0, -0.04, 0.05); } // one-handed at the ready
        // wrist target in body space
        _v.copy(_gp).applyMatrix4(_M1);
        _wp.applyQuaternion(_qw);
        _v.add(_wp);
        if (!right && reloadL) _v.copy(reloadL.bodyPos).add(_wp);
        _v.applyMatrix4(_Mi); // -> chest space
        const sx = right ? 1 : -1;
        _sp.set(sx * SHO_X, SHO_Y, 0);
        _pole.set(sx * (0.55 + 0.35 * aimEff), -1, 0.45 + 0.2 * aimEff);
        solve2(arm.sh, arm.el, _sp, _v, UA, FA, _pole, _qa);
        // hand takes the weapon's orientation
        _qb.copy(_qchest).multiply(_qa).invert().multiply(_qw);
        arm.wr.quaternion.copy(_qb);
        arm.hm.position.set(0, 0.03, -0.055);
        arm.hm.rotation.set(0, 0, 0);
        arm.hm.visible = true;
      }
    } else {
      // unarmed / knife: relaxed arm swing, knife hand forward
      const sw = Math.sin(ph2) * 0.9 * mv * (0.4 + 0.6 * run);
      for (let i = 0; i < 2; i++) {
        const arm = arms[i], side = i === 0 ? -1 : 1;
        const swing = (i === 0 ? 1 : -1) * sw;
        arm.sh.rotation.set(swing - 0.1 + (i ? -0.35 : 0) - lean * 0.2, 0, side * (0.1 + 0.05 * run));
        arm.el.rotation.set((i ? 1.25 : 0.45) + 0.6 * run + (swing > 0 ? swing * 0.35 : 0), 0, 0);
        arm.wr.rotation.set(0, 0, 0);
        arm.hm.position.set(0, -0.055, 0);
        arm.hm.rotation.set(Math.PI / 2, 0, 0);
      }
    }
    // hit flinch: arms jolt
    if (st.hit > 0.01) for (const a of arms) a.sh.rotation.x += st.hit * 0.0;
  }

  function activeWeapon(R) {
    for (const n of ["pistol", "javelin", "shovel"]) if (R[n] && R[n].visible) return { name: n, group: R[n] };
    return { name: "rifle", group: R.rifle };
  }

  // left hand path while reloading: handguard -> mag well -> belt pouch -> mag well -> handguard
  const _rl = { p: new V3(), bodyPos: new V3() };
  function reloadTarget(t, R, Mw) {
    const gl = WCFG.rifle.gl, well = new V3(0, -0.12, -0.4), pouch = new V3(-0.12, 1.02, -0.2);
    const wellB = well.clone().applyMatrix4(Mw), guardB = new V3(gl[0], gl[1], gl[2]).applyMatrix4(Mw);
    const pt = new V3();
    if (t < 0.18) pt.copy(guardB).lerp(wellB, sstep(t / 0.18));
    else if (t < 0.36) pt.copy(wellB).lerp(pouch, sstep((t - 0.18) / 0.18));
    else if (t < 0.52) pt.copy(pouch).add(new V3(0, 0.02 * Math.sin((t - 0.36) * 30), 0));
    else if (t < 0.72) pt.copy(pouch).lerp(wellB, sstep((t - 0.52) / 0.2));
    else if (t < 0.82) pt.copy(wellB).add(new V3(0, -0.015 * Math.sin((t - 0.72) * 31), 0)); // seat + slap
    else pt.copy(wellB).lerp(guardB, sstep((t - 0.82) / 0.18));
    _rl.bodyPos.copy(pt);
    _rl.p.set(0, 0, 0);
    return _rl;
  }

  // collapse: the hit snaps the torso, knees give, the body topples about the heels (arms flung wide),
  // the weapon slips out of the hands and the corpse settles with a small bounce
  function deathPose(R, t, D) {
    const body = R.body, hips = R.hips;
    const jerk = sstep(t / 0.12) * (1 - sstep((t - 0.12) / 0.4));          // impact snap, fades as the fall starts
    const stag = sstep(t / 0.3);
    const e = Math.pow(clamp((t - 0.18) / 0.6, 0, 1), 1.55);               // topple 0..1
    const settle = t > 0.78 ? Math.exp(-(t - 0.78) * 8) * Math.sin((t - 0.78) * 24) : 0;
    body.rotation.set(D * 1.5 * e + settle * 0.045 * D, 0, 0);
    body.position.set(0, 0.13 * Math.sin(Math.min(1, e) * 1.5) + Math.max(0, settle) * 0.025, 0);
    hips.position.set(0, HIP_Y - 0.16 * Math.sin(Math.PI * clamp(t / 0.8, 0, 1)), 0);
    hips.rotation.set(0, 0.25 * stag * D, 0.06 * stag);
    // torso arches away from the shot, then relaxes as it lands
    R.spine.rotation.set(D * (0.32 * jerk + 0.12 * stag * (1 - e)), 0.12 * D * stag, -0.05 * stag);
    R.chest.rotation.set(D * (0.26 * jerk + 0.1 * stag * (1 - e)), -0.1 * D * stag, 0);
    R.head.rotation.set(D * (0.35 * jerk + 0.25 * stag + 0.5 * e) - 0.0, 0.3 * e, 0.12 * e);
    const lg = R.legs, buck = stag * (1 - e);
    lg[0].thigh.rotation.set(0.05 + 0.5 * buck, 0, -0.05 - 0.1 * e);
    lg[1].thigh.rotation.set(0.35 * buck - 0.08 * e, 0, 0.05 + 0.2 * e);
    lg[0].knee.rotation.set(-0.9 * buck - 0.1 * e, 0, 0);
    lg[1].knee.rotation.set(-0.6 * buck - 0.3 * e, 0, 0);
    lg[0].ankle.rotation.set(0.35 * buck + 0.45 * e, 0, 0);
    lg[1].ankle.rotation.set(0.3 * buck + 0.5 * e, 0, 0);
    // arms fly out, then go limp
    const fl = sstep(t / 0.25), a = 0.25 + 0.85 * e + 0.25 * jerk;
    R.arms[0].sh.rotation.set(-D * 0.7 * fl, 0, -a);
    R.arms[1].sh.rotation.set(-D * 0.45 * fl, 0, a * 0.9);
    R.arms[0].el.rotation.set(0.4 + 0.5 * (1 - e), 0, 0);
    R.arms[1].el.rotation.set(0.3 + 0.7 * (1 - e), 0, 0);
    for (const arm of R.arms) { arm.wr.rotation.set(0, 0, 0); arm.hm.position.set(0, -0.055, 0); arm.hm.rotation.set(Math.PI / 2, 0, 0); }
    // weapon slips out of the hands and ends up lying beside the body
    if (R.hasWeapon) {
      const drop = sstep((t - 0.1) / 0.45), m0 = R.st.mp0 || R.mount.position;
      R.mount.position.set(lerp(m0.x, 0.5, drop), lerp(m0.y, 0.55, drop), lerp(m0.z, 0.12 * D, drop));
      _eu.set(lerp(R.st.mq0 ? R.st.mq0 : 0, Math.PI / 2, drop), 0, 0);
      R.mount.quaternion.setFromEuler(_eu);
    }
  }

  // ---------------------------------------------------------------------------------- first-person viewmodel
  // Weapon + gloved hands + sleeves, parented to the camera. Everything is built at half size and half distance
  // (looks identical on screen) so the gun never pokes through a wall in front of you.
  //   const vm = SoldierRig.viewModel(look); camera.add(vm.root);
  //   vm.update(dt, { weapon, reload (0..1 or -1), swap (0..1), melee (0..1, -1 idle), speed, aim, javAmmo }); vm.kick();
  function viewModel(look) {
    const M = mats(), U = look.uniform || 0x56753f, GLOVE = 0x2a2620; // dark gloves read against the tan handguard
    const mk = (geo, mat) => { const m = new THREE.Mesh(geo, mat); m.castShadow = false; m.receiveShadow = false; m.frustumCulled = false; return m; };
    const root = new THREE.Group();
    root.scale.setScalar(0.5);
    const hold = new THREE.Group(); // sway / bob / recoil / swap offsets
    root.add(hold);
    _camoMode = look.camo === "pixel" ? 1 : look.camo === "woodland" ? 2 : 0; _camoCols = [U];
    const handGeo = merge([
      { g: rbox(0.066, 0.054, 0.1, 0.024, 0, 0, 0), c: GLOVE },
      { g: ell(0.021, 0.023, 0.052, 0.038, 0.0, -0.012), c: GLOVE, k: 1.1 },
      { g: rbox(0.06, 0.013, 0.032, 0.005, 0, 0.024, 0.03), c: 0x3a3732 }
    ]);
    const armGeo = merge([ // wrist (y=0) up the forearm to past the elbow, in a loose sleeve with a cuff
      { g: xf(limb(0.3, 0.058, 0.046, { bulge: 0.05, at: 0.35, seg: 14 }), 0, 0, 0, Math.PI), c: U, camo: 0.14 },
      { g: xf(limb(0.035, 0.055, 0.055), 0, 0.075, 0, Math.PI), c: U, k: 0.85 },
      { g: xf(limb(0.05, 0.038, 0.037), 0, 0.0, 0, Math.PI), c: GLOVE }
    ]);
    // a hand with its forearm trailing back toward the elbow (dir, in the hand's parent space)
    function arm(dir) {
      const g = new THREE.Group();
      const h = mk(handGeo, M.cloth); g.add(h);
      const a = mk(armGeo, M.cloth);
      a.quaternion.setFromUnitVectors(new V3(0, 1, 0), new V3(...dir).normalize());
      a.position.set(0, -0.005, 0.03);
      g.add(a);
      return g;
    }
    const W = {};
    // rifle: butt at the origin, barrel along -z
    {
      const g = new THREE.Group();
      g.add(mk(rifleGeometry(true), M.gear));
      const mag = mk(magGeometry(), M.gear); g.add(mag);
      const rh = arm([0.35, -0.85, 0.3]); rh.position.set(0, -0.078, -0.3); rh.rotation.x = 0.35; g.add(rh);
      const lh = arm([-0.5, -0.86, -0.05]); lh.position.set(-0.045, -0.03, -0.6); lh.rotation.set(0.1, 0, 1.0); g.add(lh);
      W.rifle = { g, mag, lh, rest: { p: [0.19, -0.235, -0.12], r: [-0.02, 0.05, 0] }, aim: { p: [0.1, -0.15, 0.06], r: [0, 0.02, 0] }, grip: [-0.045, -0.03, -0.6], magAt: [0, 0, 0], magHand: [0, -0.17, -0.43] };
    }
    {
      const g = new THREE.Group();
      g.add(mk(pistolGeometry(), M.gear));
      const mag = mk(pistolMagGeometry(), M.gear); g.add(mag);
      const rh = arm([0.25, -0.8, 0.55]); rh.position.set(0, -0.052, -0.016); rh.rotation.x = 0.18; g.add(rh);
      const lh = arm([-0.45, -0.88, 0.1]); lh.position.set(-0.03, -0.07, -0.03); lh.rotation.set(0.1, 0, 0.7); g.add(lh);
      W.pistol = { g, mag, lh, rest: { p: [0.17, -0.2, -0.42], r: [-0.04, 0.08, 0] }, aim: { p: [0.06, -0.15, -0.36], r: [0, 0.02, 0] }, grip: [-0.03, -0.07, -0.03], magAt: [0, 0, 0], magHand: [0, -0.12, -0.02] };
    }
    {
      const g = new THREE.Group();
      g.add(mk(shovelGeometry(), M.gear));
      const rh = arm([0.3, -0.9, 0.3]); rh.position.set(0, -0.02, -0.1); g.add(rh);
      const lh = arm([-0.35, -0.9, 0.25]); lh.position.set(0, -0.02, -0.38); g.add(lh);
      W.shovel = { g, lh, rest: { p: [0.24, -0.3, -0.05], r: [0.75, 0.3, 0.3] }, aim: { p: [0.24, -0.3, -0.05], r: [0.75, 0.3, 0.3] }, grip: [0, -0.02, -0.38] };
    }
    {
      const g = new THREE.Group();
      const jg = javelinGeometry();
      const tube = mk(jg.tube, M.gear);
      g.add(mk(jg.launcher, M.gear)); g.add(tube);
      const rh = arm([0.3, -0.9, 0.3]); rh.position.set(0, -0.12, -0.05); g.add(rh);
      const lh = arm([-0.35, -0.9, 0.25]); lh.position.set(0, -0.1, -0.42); g.add(lh);
      W.javelin = { g, tube, lh, rest: { p: [0.34, -0.2, 0.25], r: [0.02, 0.04, 0] }, aim: { p: [0.34, -0.2, 0.25], r: [0.02, 0.04, 0] }, grip: [0, -0.1, -0.42] };
    }
    for (const k in W) { W[k].g.visible = false; hold.add(W[k].g); }
    const st = { t: 0, rec: 0, cur: null, aim: 0 };
    const ease = (a, b, t) => sstep((t - a) / (b - a));
    function update(dt, s) {
      st.t += dt;
      st.rec = Math.max(0, st.rec - dt * 9);
      const meleeOn = s.melee >= 0;
      const key = meleeOn ? "shovel" : s.weapon;
      if (key !== st.cur) { for (const k in W) W[k].g.visible = k === key; st.cur = key; }
      const w = W[key];
      if (!w) return;
      st.aim += ((s.aim ? 1 : 0) - st.aim) * Math.min(1, dt * 10);
      const P = w.rest.p.map((v, i) => lerp(v, w.aim.p[i], st.aim)), R = w.rest.r.map((v, i) => lerp(v, w.aim.r[i], st.aim));
      w.g.position.set(...P);
      w.g.rotation.set(...R);
      // walk bob + idle breathing
      const sp = clamp((s.speed || 0) / 6, 0, 1), ph = st.t * (6 + sp * 5);
      let bx = Math.sin(ph) * 0.012 * sp + Math.sin(st.t * 1.3) * 0.002, by = -Math.abs(Math.cos(ph)) * 0.012 * sp + Math.sin(st.t * 1.9) * 0.003;
      let rx = st.rec * 0.09, rz = 0, py = 0, pz = st.rec * 0.05;
      // weapon swap: dip out of view and back
      if (s.swap > 0) { py -= sstep(s.swap) * 0.35; rx -= sstep(s.swap) * 0.6; }
      // reload: tilt the gun over, pull the magazine down and out of view, push a new one up, hand back on the grip
      const r = s.reload;
      if (w.mag) {
        w.mag.visible = true;
        w.mag.position.set(0, 0, 0);
        w.lh.position.set(...w.grip);
      }
      if (r >= 0 && w.mag) {
        const tilt = ease(0, 0.18, r) * (1 - ease(0.82, 1, r));
        rz += tilt * 0.55; rx += tilt * -0.18; py += tilt * 0.03;
        let my = 0;
        if (r < 0.42) my = -ease(0.28, 0.42, r) * 0.5;          // old mag drops away
        else if (r < 0.5) w.mag.visible = false;
        else my = -(1 - ease(0.5, 0.7, r)) * 0.4;                // new mag rises into the well
        w.mag.position.y = my;
        // left hand: grip -> magazine -> follows it down/up -> back to the grip
        const toMag = ease(0.12, 0.28, r) * (1 - ease(0.72, 0.88, r));
        const hx = lerp(w.grip[0], w.magHand[0], toMag), hy = lerp(w.grip[1], w.magHand[1], toMag) + (r > 0.28 && r < 0.72 ? my : 0), hz = lerp(w.grip[2], w.magHand[2], toMag);
        w.lh.position.set(hx, hy, hz);
      }
      if (key === "shovel" && meleeOn) { const m = s.melee; rx += -1.1 * Math.sin(m * Math.PI); rz += 0.6 * Math.sin(m * Math.PI); bx -= 0.12 * Math.sin(m * Math.PI); }
      if (w.tube) w.tube.visible = s.javAmmo > 0;
      hold.position.set(bx, by + py, pz);
      hold.rotation.set(rx, 0, rz);
    }
    function kick() { st.rec = 1; }
    return { root, update, kick };
  }

  global.SoldierRig = { build, viewModel, version: 2, kit: { xf, ell, rbox, limb, cyl, cylZ, merge, mottle } };
})(window);
