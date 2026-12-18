// prop-rig.js — procedural drones and world props (trees, rocks, sandbags, crates, tents, flag, masts,
// burnt wrecks, broken brick). Pure THREE, silent, no assets. Needs soldier-rig.js loaded first.
(function (global) {
  "use strict";
  const THREE = global.THREE, K = global.SoldierRig.kit;
  const { xf, rbox, cyl, cylZ, ell, merge } = K;

  const PM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0.08 });
  const PM_METAL = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.5 });
  const rnd = (a, b) => a + Math.random() * (b - a);
  // small seeded rng so instanced models are stable between loads
  function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

  const B = (w, h, d, r, x, y, z, c, o = {}) => ({ g: rbox(w, h, d, r, x, y, z, o.rot || [0, 0, 0], o.seg || 2), c, k: o.k, camo: o.camo });
  const CY = (r0, r1, h, x, y, z, c, o = {}) => ({ g: cyl(r0, r1, h, x, y, z, o.rot || [0, 0, 0], o.seg || 10), c, k: o.k, camo: o.camo });
  const CX = (r, len, x, y, z, c, o = {}) => ({ g: cyl(r, r, len, x, y, z, [0, 0, Math.PI / 2], o.seg || 10), c, k: o.k });
  const CZ = (r, len, x, y, z, c, o = {}) => ({ g: cylZ(r, len, x, y, z, o.seg || 10), c, k: o.k });
  const EL = (rx, ry, rz, x, y, z, c, o = {}) => ({ g: ell(rx, ry, rz, x, y, z, o.rot || [0, 0, 0], o.ws || 10, o.hs || 7), c, k: o.k, camo: o.camo });
  const mesh = (parts, m, shadow = true) => { const o = new THREE.Mesh(merge(parts), m || PM); o.castShadow = shadow; o.receiveShadow = true; return o; };

  // ======================================================================= DRONES
  // quadcopter: shell, camera gimbal, four arms with motors, real blades inside a translucent blur disc.
  // returns { root, rotors } — game code only touches rotors[i].material.opacity; blades spin from onBeforeRender.
  function drone(color, scale) {
    const root = new THREE.Group();
    const DK = 0x1c1f22, MT = 0x2b2f33;
    const parts = [
      EL(0.27, 0.1, 0.36, 0, 0, 0, DK, { ws: 14, hs: 8 }), EL(0.16, 0.08, 0.2, 0, 0.1, -0.08, color, { ws: 12, hs: 8 }),
      B(0.34, 0.05, 0.4, 0.02, 0, -0.1, 0.02, MT),                                           // battery
      EL(0.09, 0.09, 0.09, 0, -0.1, -0.33, MT, { ws: 10, hs: 8 }), EL(0.04, 0.04, 0.03, 0, -0.1, -0.41, 0x0a1a24, { ws: 8, hs: 6 }), // gimbal + lens
      EL(0.02, 0.02, 0.02, 0.1, 0.1, 0.1, 0xff3a2a, { ws: 6, hs: 4 }), EL(0.02, 0.02, 0.02, -0.1, 0.1, 0.1, 0x30ff60, { ws: 6, hs: 4 }), // nav lights
      CY(0.012, 0.012, 0.4, 0.06, 0.2, 0.2, MT, { seg: 5 })                                    // antenna
    ];
    for (const sx of [-1, 1]) for (const z of [-0.22, 0.22]) parts.push(CY(0.01, 0.01, 0.22, sx * 0.26, -0.2, z, MT, { seg: 5 }), B(0.04, 0.012, 0.26, 0.005, sx * 0.26, -0.3, z, MT)); // skids
    const bodyMesh = mesh(parts, PM_METAL);
    root.add(bodyMesh);
    const rotors = [];
    const bladeGeo = merge([{ g: xf(rbox(0.64, 0.012, 0.05, 0.005, 0, 0, 0, [0, 0, 0], 1), 0, 0, 0), c: 0x15171a }, { g: xf(rbox(0.64, 0.012, 0.05, 0.005, 0, 0, 0, [0, 0, 0], 1), 0, 0, 0, 0, Math.PI / 2, 0), c: 0x15171a }]);
    const blurMat = new THREE.MeshBasicMaterial({ color: 0xdddddd, transparent: true, opacity: 0.35, depthWrite: false });
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const arm = new THREE.Mesh(merge([B(0.7, 0.045, 0.07, 0.02, 0.35, 0, 0, MT), CY(0.07, 0.07, 0.1, 0.7, 0.04, 0, DK, { seg: 10 })]), PM_METAL);
      arm.rotation.y = Math.atan2(-sz * 0.4, sx * 0.58);
      root.add(arm);
      const r = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.01, 14), blurMat.clone()); // blur disc (material opacity driven by the game)
      r.position.set(sx * 0.58, 0.1, sz * 0.4);
      const blades = new THREE.Mesh(bladeGeo, PM_METAL);
      blades.position.y = 0.005;
      r.add(blades);
      r.onBeforeRender = () => { blades.rotation.y += 1.7; };
      root.add(r);
      rotors.push(r);
    }
    root.scale.setScalar(scale || 1);
    return { root, rotors };
  }

  // ======================================================================= TREES (instanced geometry)
  // returns { trunk, foliage } geometries. Foliage vertex colours = leaf2/leaf1 ratio on upper tiers so one
  // material (colour leaf1, vertexColors) paints both greens; underside tiers are darker.
  // temperate broadleaf tree (oak-like): a forked trunk, spreading limbs with side branches and twigs, and a crown of puffy
  // leaf clusters. bare = true gives the winter version (same skeleton plus extra twigs, no leaves). Returns { trunk, foliage }.
  function treeGeos(leaf1, leaf2, bare) {
    const R = rng(11);
    const up = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion();
    const wood = [], tips = [];
    const barkC = bare ? 0x5b5148 : 0x5a4129, barkD = bare ? 0x463e37 : 0x45311e;
    // tapered limb from a to b (radius r0 at a, r1 at b)
    function limb(a, b, r0, r1, c, seg) {
      const d = new THREE.Vector3().subVectors(b, a), len = d.length();
      const g = new THREE.CylinderGeometry(r1, r0, len, seg || 6, 1, true); // open-ended: the ends are hidden inside the next limb
      g.translate(0, len / 2, 0);
      g.applyQuaternion(q.setFromUnitVectors(up, d.normalize()));
      g.translate(a.x, a.y, a.z);
      wood.push({ g, c, camo: 0.2 });
    }
    // trunk: slightly leaning, flared at the base with a couple of roots
    const T0 = new THREE.Vector3(0, -0.15, 0), T1 = new THREE.Vector3(0.12, 1.6, 0.05), T2 = new THREE.Vector3(0.05, 3.1, -0.08);
    limb(T0, T1, 0.5, 0.32, barkD, 9);
    limb(T1, T2, 0.32, 0.24, barkC, 8);
    for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.5; limb(new THREE.Vector3(Math.cos(a) * 0.62, -0.05, Math.sin(a) * 0.62), new THREE.Vector3(Math.cos(a) * 0.18, 0.7, Math.sin(a) * 0.18), 0.1, 0.2, barkD, 5); }
    // recursive branching: each limb forks into 2-3 smaller ones; ends become leaf (or twig) tips
    function grow(from, dir, len, rad, depth) {
      const to = from.clone().addScaledVector(dir, len);
      limb(from, to, rad, rad * 0.62, depth > 1 ? barkC : barkD, depth > 1 ? 5 : 6);
      if (depth === 0 || len < 0.55) { tips.push(to.clone()); return; }
      const mid = from.clone().lerp(to, 0.55);
      const n = 2;
      for (let i = 0; i < n; i++) {
        const dd = dir.clone();
        dd.x += (R() - 0.5) * 1.1; dd.z += (R() - 0.5) * 1.1; dd.y += (R() - 0.35) * 0.55;
        dd.normalize();
        grow(i === 0 ? to : mid, dd, len * (0.62 + R() * 0.16), rad * 0.62, depth - 1);
      }
    }
    const nMain = 5;
    for (let i = 0; i < nMain; i++) {
      const a = (i / nMain) * Math.PI * 2 + R() * 0.7, up_ = 0.62 + R() * 0.22;
      const dir = new THREE.Vector3(Math.cos(a) * (1 - up_ * 0.5), up_, Math.sin(a) * (1 - up_ * 0.5)).normalize();
      grow(i < 2 ? T2.clone() : T1.clone().lerp(T2, 0.5 + R() * 0.5), dir, 2.3 + R() * 0.8, 0.19, 2);
    }
    grow(T2.clone(), new THREE.Vector3(0.1, 1, 0.05).normalize(), 1.9, 0.16, 1); // leader
    if (bare) { // winter: fine twig fans at every tip so the crown still reads as a dense network of branches
      const tw = tips.slice();
      for (const t of tw) for (let i = 0; i < 3; i++) {
        const dd = new THREE.Vector3((R() - 0.5) * 1.6, 0.3 + R() * 0.9, (R() - 0.5) * 1.6).normalize();
        limb(t, t.clone().addScaledVector(dd, 0.7 + R() * 0.5), 0.03, 0.012, barkC, 4);
      }
    }
    const trunk = merge(wood);

    // foliage: puffy lumpy clusters around each tip (+ a few inner ones), smooth radial normals, light on top / dark beneath
    let foliage;
    if (bare) {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 0, 0, 0, 0], 3));
      g.setAttribute("normal", new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
      g.setAttribute("color", new THREE.Float32BufferAttribute([1, 1, 1, 1, 1, 1, 1, 1, 1], 3));
      g.setIndex([0, 1, 2]);
      g.computeBoundingSphere();
      foliage = g;
    } else {
      const c1 = new THREE.Color(leaf1), c2 = new THREE.Color(leaf2);
      const ratio = new THREE.Color(c2.r / Math.max(0.02, c1.r), c2.g / Math.max(0.02, c1.g), c2.b / Math.max(0.02, c1.b));
      const base = new THREE.IcosahedronGeometry(1, 1); // 80 tris, vertices are not shared so each is displaced independently below
      const BP = base.attributes.position, bn = BP.count;
      const pick = tips.slice().sort((a, b) => Math.atan2(a.z, a.x) - Math.atan2(b.z, b.x)).filter((_, i, arr) => i % Math.ceil(arr.length / 9) === 0); // ~9 tips spread round the crown
      const centres = pick.map((t) => t.clone().add(new THREE.Vector3((R() - 0.5) * 0.5, 0.3, (R() - 0.5) * 0.5)));
      for (let i = 0; i < 3; i++) centres.push(new THREE.Vector3((R() - 0.5) * 2.2, 4.3 + R() * 1.4, (R() - 0.5) * 2.2)); // fills the middle of the crown
      const P = new Float32Array(centres.length * bn * 3), N = new Float32Array(centres.length * bn * 3), C = new Float32Array(centres.length * bn * 3);
      const v = new THREE.Vector3(), col = new THREE.Color();
      const topY = 8.2;
      centres.forEach((cc, ci) => {
        const rad = 1.5 + R() * 0.7, ph = R() * 9, mixF = R();
        const sq = 0.72 + R() * 0.2; // slightly flattened
        for (let i = 0; i < bn; i++) {
          v.fromBufferAttribute(BP, i);
          const nx = v.x, ny = v.y, nz = v.z;
          const lump = 1 + Math.sin(nx * 3.1 + ph) * 0.16 + Math.sin(ny * 2.7 + ph * 1.3) * 0.14 + Math.sin(nz * 3.7 + ph * 0.7) * 0.12;
          const o = (ci * bn + i) * 3;
          P[o] = cc.x + nx * rad * lump; P[o + 1] = cc.y + ny * rad * lump * sq; P[o + 2] = cc.z + nz * rad * lump;
          const nl = Math.hypot(nx, ny * 0.8 + 0.25, nz) || 1; // normals tilt upward so the crown reads as one soft mass
          N[o] = nx / nl; N[o + 1] = (ny * 0.8 + 0.25) / nl; N[o + 2] = nz / nl;
          const hgt = Math.min(1, Math.max(0, (P[o + 1] - 2.8) / (topY - 2.8)));
          const sh = 0.55 + hgt * 0.5 + ny * 0.22 + (R() - 0.5) * 0.08;
          col.set(1, 1, 1).lerp(ratio, Math.min(1, mixF * 0.8 + hgt * 0.35));
          C[o] = col.r * sh; C[o + 1] = col.g * sh; C[o + 2] = col.b * sh;
        }
      });
      foliage = new THREE.BufferGeometry();
      foliage.setAttribute("position", new THREE.BufferAttribute(P, 3));
      foliage.setAttribute("normal", new THREE.BufferAttribute(N, 3));
      foliage.setAttribute("color", new THREE.BufferAttribute(C, 3));
      foliage.computeBoundingSphere();
    }
    return { trunk, foliage };
  }
  // the old conifer, kept for reference / other levels if wanted
  function pineGeos(leaf1, leaf2) {
    const R = rng(7);
    const c1 = new THREE.Color(leaf1), c2 = new THREE.Color(leaf2);
    const ratio = new THREE.Color(c2.r / Math.max(0.02, c1.r), c2.g / Math.max(0.02, c1.g), c2.b / Math.max(0.02, c1.b));
    const tiers = [], tp = [];
    const n = 6;
    for (let t = 0; t < n; t++) {
      const f = t / (n - 1);
      const rad = 2.7 * (1 - f * 0.85), h = 2.0 - f * 0.5, y = 2.4 + f * 5.2;
      const seg = 14, rings = 3;
      const pos = [], idx = [], col = [];
      pos.push(0, h, 0);
      const shade = 0.78 + f * 0.3, mixF = Math.min(1, f * 1.2);
      const cc = new THREE.Color().copy(new THREE.Color(1, 1, 1)).lerp(ratio, mixF);
      col.push(cc.r * shade * 1.25, cc.g * shade * 1.25, cc.b * shade * 1.25);
      for (let r = 1; r <= rings; r++) {
        const q = r / rings;
        for (let s = 0; s < seg; s++) {
          const a = (s / seg) * Math.PI * 2, jag = 1 + (R() - 0.5) * 0.28 + (r === rings ? (s % 2 ? 0.12 : -0.1) : 0);
          const rr = rad * q * jag;
          pos.push(Math.cos(a) * rr, h * (1 - q) - q * q * 0.55 + (R() - 0.5) * 0.08, Math.sin(a) * rr);
          const d = shade * (1.18 - q * 0.38);
          col.push(cc.r * d, cc.g * d, cc.b * d);
        }
      }
      for (let s = 0; s < seg; s++) idx.push(0, 1 + ((s + 1) % seg), 1 + s);
      for (let r = 1; r < rings; r++) for (let s = 0; s < seg; s++) {
        const a = 1 + (r - 1) * seg + s, b = 1 + (r - 1) * seg + ((s + 1) % seg), c = 1 + r * seg + s, d = 1 + r * seg + ((s + 1) % seg);
        idx.push(a, b, c, b, d, c);
      }
      // underside disc (dark) so it isn't see-through
      const base = pos.length / 3;
      pos.push(0, h * 0 - 0.5, 0); col.push(cc.r * 0.35, cc.g * 0.35, cc.b * 0.35);
      for (let s = 0; s < seg; s++) {
        const i = 1 + (rings - 1) * seg + s;
        pos.push(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]); col.push(cc.r * 0.4, cc.g * 0.4, cc.b * 0.4);
      }
      for (let s = 0; s < seg; s++) idx.push(base, base + 1 + s, base + 1 + ((s + 1) % seg));
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
      g.setIndex(idx);
      g.rotateY(R() * 6);
      g.translate(0, y, 0);
      g.computeVertexNormals();
      tiers.push(g);
    }
    // merge tiers
    let vc = 0, ic = 0;
    for (const g of tiers) { vc += g.attributes.position.count; ic += g.index.count; }
    const P = new Float32Array(vc * 3), N = new Float32Array(vc * 3), C = new Float32Array(vc * 3), I = new Uint32Array(ic);
    let vo = 0, io = 0;
    for (const g of tiers) {
      P.set(g.attributes.position.array, vo * 3); N.set(g.attributes.normal.array, vo * 3); C.set(g.attributes.color.array, vo * 3);
      for (let i = 0; i < g.index.count; i++) I[io + i] = g.index.array[i] + vo;
      vo += g.attributes.position.count; io += g.index.count;
    }
    const foliage = new THREE.BufferGeometry();
    foliage.setAttribute("position", new THREE.BufferAttribute(P, 3));
    foliage.setAttribute("normal", new THREE.BufferAttribute(N, 3));
    foliage.setAttribute("color", new THREE.BufferAttribute(C, 3));
    foliage.setIndex(new THREE.BufferAttribute(I, 1));
    foliage.computeBoundingSphere();
    const bark = 0x5a3d22;
    tp.push(CY(0.16, 0.42, 2.8, 0, 1.4, 0, bark, { seg: 8, camo: 0.25 }), CY(0.35, 0.55, 0.5, 0, 0.2, 0, 0x47301b, { seg: 8 }), CY(0.06, 0.16, 5.5, 0, 5.4, 0, bark, { seg: 6 }));
    for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.4; tp.push({ g: xf(cyl(0.05, 0.09, 0.9, 0, 0, 0, [0, 0, 0], 5), Math.cos(a) * 0.55, 0.12, Math.sin(a) * 0.55, Math.sin(a) * 0.9, 0, -Math.cos(a) * 0.9), c: 0x47301b }); } // root flare
    const trunk = merge(tp);
    return { trunk, foliage };
  }
  // dead / broken tree for the muddy levels
  function deadTreeGeo() {
    const R = rng(3), p = [CY(0.12, 0.36, 4.5, 0, 2.2, 0, 0x4a3a2a, { seg: 7, camo: 0.3 })];
    for (let i = 0; i < 5; i++) { const a = R() * 6.28, y = 2.2 + R() * 2.2; p.push({ g: xf(cyl(0.03, 0.1, 1.4, 0, 0.7, 0, [0, 0, 0], 5), 0, y, 0, Math.sin(a) * 0.9, 0, -Math.cos(a) * 0.9), c: 0x3d2f22 }); }
    return merge(p);
  }

  // ======================================================================= ROCKS
  function rockGeo(seed) {
    const R = rng(seed || 5);
    const g = new THREE.IcosahedronGeometry(1.2, 2);
    const P = g.attributes.position, v = new THREE.Vector3();
    const ph = [R() * 9, R() * 9, R() * 9];
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i);
      const n = Math.sin(v.x * 2.1 + ph[0]) * 0.18 + Math.sin(v.y * 2.7 + ph[1]) * 0.14 + Math.sin(v.z * 3.3 + ph[2]) * 0.12 + Math.sin((v.x + v.z) * 5) * 0.04;
      const k = 1 + n;
      v.multiplyScalar(k);
      if (v.y < -0.5) v.y = -0.5 + (v.y + 0.5) * 0.3; // flat-ish base so it sits in the ground
      P.setXYZ(i, v.x, v.y, v.z);
    }
    g.computeVertexNormals();
    return g;
  }

  // ======================================================================= SANDBAGS
  function sandbagGeo(w, d, rows, opt) {
    opt = opt || {};
    const R = rng(Math.round(w * 100 + d * 10 + (opt.seed || 0)));
    const parts = [];
    const bl = 0.74, bd = 0.46, bh = 0.2;
    const nx = Math.max(1, Math.round(w / bl)), nz = Math.max(1, Math.round(d / bd));
    const sx = w / nx, sz = d / nz;
    const tones = [0xb8a074, 0xa89468, 0xc2ab7c, 0x9c885f];
    for (let r = 0; r < rows; r++) {
      const off = r % 2 ? 0.5 : 0;
      const cols = r % 2 ? nx - (nx > 1 ? 1 : 0) : nx;
      for (let i = 0; i < cols; i++) {
        for (let j = 0; j < nz; j++) {
          const x = -w / 2 + sx * (i + 0.5 + (r % 2 && nx > 1 ? off : 0)), z = -d / 2 + sz * (j + 0.5);
          const c = tones[(R() * 4) | 0];
          parts.push({ g: ell(sx * 0.54, 0.2 * (1 + (R() - 0.5) * 0.12), sz * 0.55, x + (R() - 0.5) * 0.04, 0.2 + r * 0.34, z + (R() - 0.5) * 0.04, [0, (R() - 0.5) * 0.12, (R() - 0.5) * 0.06], 9, 6), c, camo: 0.12 });
          // tied end
          if (i === 0 || i === cols - 1 || R() < 0.12) parts.push(B(0.05, 0.05, sz * 0.5, 0.015, x + (i === 0 ? -sx * 0.5 : sx * 0.5), bh * 0.5 + r * bh, z, 0x6b5a3a));
        }
      }
    }
    return merge(parts);
  }

  // ======================================================================= WOODEN CRATES
  function crateGeo(kind) {
    const p = [];
    const W = 0x6a7a48, WD = 0x58683a, BAND = 0x2a3220, ROPE = 0x6a5a30;
    if (kind === "ammo") { // the resupply crate (2.4 x 1.2 x 1.5)
      p.push(B(2.4, 1.14, 1.5, 0.05, 0, 0.6, 0, W, { camo: 0.14 }), B(2.5, 0.14, 1.6, 0.04, 0, 1.22, 0, BAND));
      for (const x of [-0.9, 0, 0.9]) p.push(B(0.12, 1.2, 1.56, 0.03, x, 0.6, 0, WD));
      for (let i = 0; i < 5; i++) p.push(B(2.34, 0.02, 0.012, 0.004, 0, 0.12 + i * 0.22, 0.755, 0x3d4a28));   // plank seams
      p.push(B(0.7, 0.45, 0.04, 0.01, 0.0, 0.72, 0.77, 0xe8dc9c));                                          // stencil plate
      p.push(B(0.3, 0.2, 0.7, 0.04, 0.55, 1.4, 0.1, 0x6a5a30), B(0.26, 0.16, 0.5, 0.04, -0.4, 1.38, 0.0, 0x56482a)); // items on top
      p.push(CX(0.06, 0.3, 0.8, 1.38, -0.4, 0x2b2b2b));
    } else { // small supply box
      p.push(B(1, 1, 1, 0.05, 0, 0.5, 0, 0x7a5a33, { camo: 0.2 }));
      for (const x of [-0.32, 0.32]) p.push(B(0.1, 1.04, 1.04, 0.02, x, 0.5, 0, 0x5c4326));
      p.push(B(1.04, 0.1, 1.04, 0.02, 0, 0.98, 0, 0x5c4326), B(1.04, 0.1, 1.04, 0.02, 0, 0.02, 0, 0x5c4326));
      p.push(B(0.3, 0.02, 0.02, 0.005, 0, 0.8, 0.51, ROPE));
    }
    return merge(p);
  }

  // ======================================================================= TENT (6 x ~2.8 x 8, ridge along z)
  function tentGeo(variant) {
    const OL = variant ? 0x5b6a3c : 0x6b7a4a, p = [];
    const sh = new THREE.Shape();
    sh.moveTo(-3, 0); sh.lineTo(-2.9, 1.6); sh.quadraticCurveTo(-1.6, 2.7, 0, 3.0); sh.quadraticCurveTo(1.6, 2.7, 2.9, 1.6); sh.lineTo(3, 0); sh.lineTo(2.7, 0); sh.lineTo(2.62, 1.55); sh.quadraticCurveTo(1.5, 2.5, 0, 2.75); sh.quadraticCurveTo(-1.5, 2.5, -2.62, 1.55); sh.lineTo(-2.7, 0); sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, { depth: 8, bevelEnabled: false, curveSegments: 6 });
    g.translate(0, 0, -4);
    p.push({ g, c: OL, camo: 0.16 });
    p.push(B(6, 0.04, 8, 0.01, 0, 0.02, 0, 0x2a2a20));                                                    // groundsheet
    for (const sx of [-1, 1]) {
      p.push(B(0.06, 3.1, 0.06, 0.02, 0, 1.5, sx * 4.15, 0x6a5a3a));                                       // end poles
      for (const z of [-2.5, 0, 2.5]) { p.push(CY(0.02, 0.02, 2.2, sx * 3.7, 0.8, z, 0x7a6a40, { seg: 5, rot: [0, 0, sx * 0.9] })); p.push(CY(0.03, 0.03, 0.3, sx * 4.5, 0.05, z, 0x555555, { seg: 5, rot: [0, 0, sx * 0.5] })); } // guy ropes + pegs
    }
    p.push(B(1.3, 2.0, 0.05, 0.02, 0, 1.0, 4.05, 0x2a3220, { rot: [0, 0, 0] }), B(0.6, 1.9, 0.05, 0.02, -0.4, 1.0, 4.1, OL, { rot: [0, 0.4, 0] })); // door + flap
    return merge(p);
  }

  // ======================================================================= FLAG (cloth + pole, hitbox-compatible)
  function flagGeo() {
    const p = [CY(0.07, 0.11, 11, 0, 5.5, 0, 0xcccccc, { seg: 8 }), EL(0.16, 0.16, 0.16, 0, 11.1, 0, 0xe0c060, { ws: 10, hs: 8 }), B(0.5, 0.5, 0.5, 0.2, 0, 0.25, 0, 0x777777),
      B(0.1, 0.1, 0.4, 0.03, 0.1, 10.9, 0, 0x555555), B(0.1, 0.1, 0.4, 0.03, 0.1, 8.3, 0, 0x555555)];
    return merge(p);
  }
  function flagCloth() {
    const W = 4.2, H = 2.6, sx = 22, sy = 8;
    const g = new THREE.PlaneGeometry(W, H, sx, sy);
    const P = g.attributes.position, col = [];
    for (let i = 0; i < P.count; i++) {
      const u = P.getX(i) / W + 0.5, v = P.getY(i) / H + 0.5;
      const z = Math.sin(u * 9 - 0.5) * 0.07 * u + Math.sin(u * 5 + v * 3) * 0.03 * u;
      P.setZ(i, z);
      const top = v > 0.5, shade = 0.85 + Math.cos(u * 9 - 0.5) * 0.15 * u;
      const c = top ? [0.12, 0.37, 0.75] : [1, 0.84, 0];
      col.push(c[0] * shade, c[1] * shade, c[2] * shade);
    }
    g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    g.computeVertexNormals();
    g.translate(0.1 + W / 2, 9.55, 0);
    return g;
  }

  // ======================================================================= FLOODLIGHT MAST
  function mastGeo() {
    const p = [], ST = 0x3a3d40;
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) p.push(CY(0.04, 0.05, 5.4, sx * 0.22, 2.7, sz * 0.22, ST, { seg: 5, rot: [sz * 0.015, 0, -sx * 0.015] }));
    for (let i = 0; i < 6; i++) { const y = 0.5 + i * 0.9; p.push(B(0.5, 0.03, 0.03, 0.005, 0, y, 0.22, ST), B(0.5, 0.03, 0.03, 0.005, 0, y, -0.22, ST), B(0.03, 0.03, 0.5, 0.005, 0.22, y, 0, ST), B(0.03, 0.03, 0.5, 0.005, -0.22, y, 0, ST)); }
    p.push(B(2.1, 0.12, 0.5, 0.04, 0, 5.4, 0.2, ST), B(0.5, 0.4, 0.5, 0.05, 0, 0.2, 0, 0x4a4d50));
    return merge(p);
  }
  function mastLamps() {
    const p = [];
    for (let i = 0; i < 4; i++) p.push(B(0.42, 0.34, 0.12, 0.04, -0.75 + i * 0.5, 5.6, 0.5, 0xfff2b0));
    return merge(p);
  }

  // ======================================================================= BURNT-OUT VEHICLES (about 2 x 1 x 4.2)
  function wreckGeo(snow, seed) {
    const R = rng(seed || 1);
    const CH = 0x2a2724, RU = 0x4a3426, p = [];
    p.push(B(2.0, 0.55, 4.2, 0.12, 0, 0.62, 0, CH, { camo: 0.3 }), B(1.8, 0.8, 1.7, 0.2, 0, 1.3, 0.55, 0x1f1d1b, { camo: 0.3, rot: [0, 0, (R() - 0.5) * 0.08] }));
    p.push(B(1.9, 0.1, 1.3, 0.04, 0, 0.98, -1.4, RU, { rot: [-0.3, 0, 0.05] }));                           // buckled bonnet
    p.push(B(1.7, 0.04, 1.4, 0.02, 0, 1.72, 0.6, RU, { rot: [0.04, 0, 0.08] }));                            // roof panel
    for (const sx of [-1, 1]) for (const z of [-1.4, 1.5]) {
      if (R() < 0.8) p.push({ g: xf(cyl(0.44, 0.44, 0.3, 0, 0, 0, [0, 0, Math.PI / 2], 12), sx * 1.0, 0.44, z), c: 0x141414 }, CX(0.22, 0.32, sx * 1.0, 0.44, z, 0x6a3a22, { seg: 8 }));
      else p.push(CX(0.2, 0.3, sx * 1.0, 0.2, z, 0x3a2a20, { seg: 8 }));                                  // wheel burnt off: bare hub
    }
    for (let i = 0; i < 6; i++) p.push(B(0.05, 0.6 + R() * 0.5, 0.05, 0.01, -0.7 + R() * 1.4, 1.7, 0.6 + (R() - 0.5) * 1.4, 0x181716)); // exposed pillars
    p.push(B(0.7, 0.1, 0.5, 0.04, 0.3, 0.98, 1.1, 0x15130f));                                              // seat remains
    if (snow) p.push(B(2.05, 0.12, 4.3, 0.06, 0, 1.0, 0, 0xf4f8fb));
    return merge(p);
  }

  // ======================================================================= BROKEN WALL (keeps box UVs for the brick texture)
  // opt: { seed, dmg (0..1 how ragged the top is), soot (0..1) }. Has vertex colours (soot / grime) and
  // brick-scale UVs, so use it with a textured material that has vertexColors:true.
  const hash3 = (x, y, z) => { const v = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return v - Math.floor(v); };
  function brokenWall(w, h, d, opt) {
    opt = opt || {};
    const R = rng(opt.seed || 1), dmg = opt.dmg === undefined ? 0.6 : opt.dmg, soot = opt.soot === undefined ? 0.3 : opt.soot;
    const g = new THREE.BoxGeometry(w, h, d, Math.max(3, Math.round(w / 0.3)), Math.max(3, Math.round(h / 0.4)), Math.max(1, Math.round(d / 0.25)));
    const P = g.attributes.position, N = g.attributes.normal, UV = g.attributes.uv, col = new Float32Array(P.count * 3);
    const ph = [R() * 9, R() * 9, R() * 9, R() * 9], notch = [R() * w - w / 2, R() * w - w / 2];
    for (let i = 0; i < P.count; i++) {
      let x = P.getX(i), y = P.getY(i), z = P.getZ(i);
      const fy = (y + h / 2) / h;               // 0 bottom .. 1 top
      const up = Math.max(0, (fy - 0.25) / 0.75);
      // ragged, stepped top profile + a bite out of the wall near one or two spots
      const prof = Math.sin(x * 2.3 + ph[0]) * 0.5 + 0.5, prof2 = Math.sin(x * 6.1 + ph[1]) * 0.5 + 0.5;
      let drop = (prof * 0.6 + prof2 * 0.25) * h * 0.45 * dmg;
      for (const nx of notch) { const t = Math.abs(x - nx); if (t < 0.7 * (0.5 + dmg)) drop += (1 - t / (0.7 * (0.5 + dmg))) * h * 0.4 * dmg; }
      y -= drop * up * up;
      // chipped vertical edges and surface roughness (hash on position so shared faces stay joined)
      if (Math.abs(x) > w / 2 - 0.01) x -= Math.sign(x) * hash3(0, Math.round(y * 5), Math.round(z * 5)) * 0.18 * up * dmg;
      const jx = (hash3(Math.round(x * 12), Math.round(y * 12), 1) - 0.5) * 0.03, jy = (hash3(Math.round(x * 12), Math.round(y * 12), 2) - 0.5) * 0.03;
      x += jx; y += jy;
      P.setXYZ(i, x, Math.max(-h / 2, y), z);
      // uv at brick scale (about 2.2 m per texture tile)
      const nx_ = Math.abs(N.getX(i)), ny_ = Math.abs(N.getY(i));
      let u = UV.getX(i), v = UV.getY(i);
      if (nx_ > 0.5) { u = (z + d / 2) / 2.2; v = (y + h / 2) / 2.2; }
      else if (ny_ > 0.5) { u = (x + w / 2) / 2.2; v = (z + d / 2) / 2.2; }
      else { u = (x + w / 2 + (opt.seed || 0) * 0.37) / 2.2; v = (y + h / 2) / 2.2; }
      UV.setXY(i, u, v);
      // grime: dark soot streaks rising from the top, patchy damp at the foot
      const n = Math.sin(x * 1.7 + ph[2]) * Math.sin(y * 2.1 + ph[3]) * 0.5 + 0.5;
      let c = 1 - soot * (0.25 + 0.75 * n) * (0.35 + 0.65 * fy) - 0.1 * (1 - fy) * n;
      c *= 0.94 + hash3(Math.round(x * 6), Math.round(y * 6), Math.round(z * 6)) * 0.12;
      col[i * 3] = c; col[i * 3 + 1] = c * 0.97; col[i * 3 + 2] = c * 0.95;
    }
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals();
    return g;
  }
  function rubbleGeo(seed) {
    const R = rng(seed || 2);
    const g = new THREE.IcosahedronGeometry(0.5, 0), P = g.attributes.position;
    for (let i = 0; i < P.count; i++) P.setXYZ(i, P.getX(i) * (0.8 + R() * 0.5), P.getY(i) * (0.6 + R() * 0.5), P.getZ(i) * (0.8 + R() * 0.5));
    g.computeVertexNormals();
    return g;
  }

  // ======================================================================= RUIN PARTS
  const GLASS = new THREE.MeshStandardMaterial({ color: 0xcfe9f2, roughness: 0.06, metalness: 0.35, transparent: true, opacity: 0.42, side: THREE.DoubleSide, depthWrite: false });
  // window frame (centred on the opening, depth 0.14): boards, some missing, optional hanging shutter
  function windowFrame(w, h, seed, paint) {
    const R = rng(seed || 1), t = 0.07, d = 0.14, wood = paint || 0x5a4632, p = [];
    const board = (bw, bh, x, y, rot) => p.push(B(bw, bh, d, 0.012, x, y, 0, wood, { rot: rot || [0, 0, 0], camo: 0.3 }));
    if (R() > 0.12) board(w, t, 0, -h / 2 + t / 2); // sill
    if (R() > 0.35) board(w, t, 0, h / 2 - t / 2);  // head
    if (R() > 0.15) board(t, h, -w / 2 + t / 2, 0); // jambs
    if (R() > 0.3) board(t, h, w / 2 - t / 2, 0);
    if (R() > 0.4) board(t, h - 2 * t, 0, 0);       // mullion
    if (R() > 0.5) board(w * 0.5, t * 0.8, -w * 0.2, 0.1, [0, 0, 0.03]); // transom
    if (R() > 0.45) { // shutter hanging off one hinge
      const s = R() > 0.5 ? 1 : -1;
      p.push(B(w * 0.48, h * 0.96, 0.05, 0.01, s * (w / 2 + w * 0.2), 0, 0.2, 0x4d5a3a, { rot: [0, s * 0.9, s * 0.05], camo: 0.35 }));
      for (let i = 0; i < 4; i++) p.push(B(w * 0.46, 0.03, 0.01, 0.003, s * (w / 2 + w * 0.2), -h * 0.36 + i * h * 0.24, 0.225, 0x3a4430, { rot: [0, s * 0.9, s * 0.05] }));
    }
    return merge(p);
  }
  // jagged glass left in the frame: shards grow in from the edges; z-flat triangles
  function glassShards(w, h, seed) {
    const R = rng(seed || 1), pos = [], nor = [];
    const tri = (a, b, c) => { pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]); for (let i = 0; i < 3; i++) nor.push(0, 0, 1); };
    const panes = R() > 0.5 ? 2 : 1, pw = w / panes;
    for (let k = 0; k < panes; k++) {
      const x0 = -w / 2 + k * pw + 0.04, x1 = x0 + pw - 0.08, y0 = -h / 2 + 0.04, y1 = h / 2 - 0.04;
      const keep = R(); // how much of this pane survives
      const edge = (ax, ay, bx, by, depth, n) => { // teeth along an edge pointing inward
        const dx = bx - ax, dy = by - ay, nx = -dy, ny = dx, nl = Math.hypot(nx, ny) || 1;
        for (let i = 0; i < n; i++) {
          if (R() > 0.35 + keep * 0.6) continue;
          const t0 = i / n, t1 = (i + 1) / n, tm = (t0 + t1) / 2 + (R() - 0.5) * 0.05, dp = depth * (0.15 + R() * 0.85);
          tri([ax + dx * t0, ay + dy * t0, 0], [ax + dx * t1, ay + dy * t1, 0], [ax + dx * tm + (nx / nl) * dp, ay + dy * tm + (ny / nl) * dp, (R() - 0.5) * 0.01]);
        }
      };
      edge(x0, y0, x1, y0, h * 0.5 * (0.4 + keep), 7);   // bottom teeth point up
      edge(x1, y1, x0, y1, h * 0.5 * keep * 0.8, 6);     // top teeth point down
      edge(x0, y1, x0, y0, pw * 0.5 * keep, 6);
      edge(x1, y0, x1, y1, pw * 0.5 * keep, 6);
      if (keep > 0.8) tri([x0, y0, 0], [x1, y0, 0], [(x0 + x1) / 2, y0 + (y1 - y0) * 0.7, 0]); // a mostly intact pane
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
    return g;
  }
  // glass fragments on the ground (y ~ 0): a spray of small triangles around the origin along x
  function groundShards(n, rx, rz, seed) {
    const R = rng(seed || 1), pos = [], nor = [];
    for (let i = 0; i < n; i++) {
      const cx = (R() - 0.5) * rx * 2, cz = (R() - 0.5) * rz * 2, s = 0.03 + R() * 0.1, a = R() * 6.28;
      for (let k = 0; k < 3; k++) { const aa = a + k * 2.1 + R() * 0.8, rr = s * (0.5 + R()); pos.push(cx + Math.cos(aa) * rr, 0.02 + R() * 0.01, cz + Math.sin(aa) * rr); nor.push(0, 1, 0); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
    return g;
  }
  function jambDoor(h, seed) { // doorway: frame posts + a door lying/hanging
    const R = rng(seed || 1), p = [B(0.1, h, 0.16, 0.02, -0.55, h / 2, 0, 0x4a3a2a, { camo: 0.3 }), B(0.1, h, 0.16, 0.02, 0.55, h / 2, 0, 0x4a3a2a, { camo: 0.3 })];
    if (R() > 0.3) p.push(B(1.1, 0.1, 0.16, 0.02, 0, h - 0.05, 0, 0x4a3a2a));
    p.push(B(0.95, 2.0, 0.06, 0.015, R() > 0.5 ? 0.9 : -0.9, 0.05, 0.9, 0x6b5238, { rot: [-1.45, (R() - 0.5), 0], camo: 0.3 })); // door on the floor
    return merge(p);
  }
  // ---- furniture (all about floor level, origin at floor centre)
  function furniture(kind, seed) {
    const R = rng(seed || 1), p = [];
    if (kind === "bed") {
      p.push(B(0.9, 0.06, 2.0, 0.02, 0, 0.35, 0, 0x4a4a4c), B(0.9, 0.18, 1.9, 0.07, 0, 0.45, 0, 0x7a6a50, { camo: 0.4 }));
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.push(CY(0.025, 0.025, 0.35, sx * 0.42, 0.17, sz * 0.95, 0x3a3a3c, { seg: 5 }));
      p.push(B(0.9, 0.5, 0.05, 0.02, 0, 0.6, -0.98, 0x4a4a4c));
    } else if (kind === "table") {
      p.push(B(1.4, 0.06, 0.8, 0.02, 0, 0.75, 0, 0x6b5238, { camo: 0.3 }));
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.push(B(0.06, 0.74, 0.06, 0.01, sx * 0.62, 0.37, sz * 0.32, 0x5a4632, { rot: R() > 0.8 ? [0, 0, sx * 0.3] : [0, 0, 0] }));
      p.push(B(0.4, 0.04, 0.4, 0.01, 0.3, 0.8, 0.1, 0xb8b0a0, { rot: [0, 0.4, 0] })); // a plate / book
    } else if (kind === "cabinet") {
      p.push(B(1.0, 1.8, 0.45, 0.03, 0, 0.9, 0, 0x5a4a38, { camo: 0.3 }));
      p.push(B(0.46, 1.7, 0.04, 0.01, 0.55, 0.9, 0.3, 0x6b5a46, { rot: [0, -1.1, 0] })); // open door
      for (const y of [0.4, 0.9, 1.4]) p.push(B(0.94, 0.03, 0.4, 0.01, 0, y, 0.02, 0x3a2e22));
    } else if (kind === "stove") {
      p.push(B(0.6, 0.85, 0.6, 0.04, 0, 0.43, 0, 0x2a2a2c, { camo: 0.3 }), B(0.55, 0.04, 0.55, 0.01, 0, 0.87, 0, 0x151515), CY(0.05, 0.05, 1.1, 0, 1.4, -0.2, 0x3a3a3c, { seg: 6 }));
    } else if (kind === "sofa") {
      p.push(B(1.9, 0.4, 0.85, 0.12, 0, 0.3, 0, 0x4a3a34, { camo: 0.5 }), B(1.9, 0.55, 0.22, 0.09, 0, 0.62, -0.36, 0x433430, { camo: 0.5 }), B(0.22, 0.5, 0.85, 0.08, -0.84, 0.5, 0, 0x433430), B(0.22, 0.5, 0.85, 0.08, 0.84, 0.5, 0, 0x433430));
    } else if (kind === "shelf") {
      p.push(B(1.2, 2.0, 0.3, 0.02, 0, 1.0, 0, 0x5a4632, { rot: [0, 0, (R() - 0.5) * 0.25] }));
      for (let i = 0; i < 4; i++) p.push(B(1.14, 0.03, 0.28, 0.01, 0, 0.35 + i * 0.5, 0.01, 0x3a2e22));
      for (let i = 0; i < 6; i++) p.push(B(0.06 + R() * 0.05, 0.22, 0.2, 0.01, -0.45 + i * 0.16, 0.5 + (i % 3) * 0.5, 0.02, [0x7a2a2a, 0x2a3a5a, 0x5a5a2a][i % 3]));
    } else if (kind === "crate") {
      p.push(B(0.9, 0.55, 0.6, 0.03, 0, 0.28, 0, 0x6a5a3a, { camo: 0.3 }), B(0.9, 0.04, 0.6, 0.01, 0, 0.57, 0, 0x4a3e28));
    } else if (kind === "barrel") {
      p.push(CY(0.3, 0.3, 0.9, 0, 0.45, 0, 0x3a4a5a, { seg: 12 }), CY(0.31, 0.31, 0.05, 0, 0.2, 0, 0x2a2a2a, { seg: 12 }), CY(0.31, 0.31, 0.05, 0, 0.7, 0, 0x2a2a2a, { seg: 12 }));
    }
    return merge(p);
  }
  function chimneyTop(h) { // flue cap + broken bricks on top of a chimney stack
    return merge([B(1.2, 0.12, 1.2, 0.03, 0, h, 0, 0x6a4a3a), B(0.5, 0.3, 0.5, 0.04, 0.1, h + 0.2, 0, 0x7a5a48, { rot: [0.2, 0.4, 0.1] })]);
  }
  // broken roof beams standing off the walls (A-frame truss remains)
  function rafters(w, d, seed) {
    const R = rng(seed || 1), p = [], c0 = 0x3a2c22, c1 = 0x6b5238, n = Math.max(2, Math.round(w / 1.6));
    p.push(B(w * (0.4 + R() * 0.5), 0.16, 0.12, 0.02, (R() - 0.5) * w * 0.3, 0.9, 0, c0, { camo: 0.4 })); // ridge fragment
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + (i + 0.5) * (w / n) + (R() - 0.5) * 0.3;
      for (const s of [-1, 1]) {
        if (R() < 0.35) continue;
        const L = 1.0 + R() * (d / 2), a = 0.55 + R() * 0.15;
        p.push(B(0.12, 0.1, L, 0.015, x, 0.9 - Math.sin(a) * L * 0.5 * (R() > 0.7 ? 1.8 : 1), s * Math.cos(a) * L * 0.5, R() > 0.5 ? c0 : c1, { rot: [-s * a, 0, (R() - 0.5) * 0.1], camo: 0.4 }));
      }
      if (R() > 0.5) p.push(B(0.1, 0.1, d * 0.4, 0.015, x, 0.9, 0, c0, { rot: [0, 0, 0] })); // tie beam
    }
    return merge(p);
  }
  function awning(w, seed) {
    const R = rng(seed || 1), seg = Math.round(w / 0.4), pos = [], col = [], idx = [];
    for (let i = 0; i <= seg; i++) for (let j = 0; j <= 3; j++) {
      const x = -w / 2 + (i / seg) * w, t = j / 3, sag = Math.sin(i * 1.3 + R()) * 0.05;
      pos.push(x, 2.6 - t * 0.6 + sag, t * 1.5 + Math.sin(i * 0.8) * 0.03);
      const c = (i >> 0) % 2 ? [0.62, 0.16, 0.14] : [0.85, 0.8, 0.7];
      const dk = 1 - 0.25 * t; col.push(c[0] * dk, c[1] * dk, c[2] * dk);
    }
    for (let i = 0; i < seg; i++) for (let j = 0; j < 3; j++) {
      if (j === 2 && R() > 0.55) continue; // torn away
      const a = i * 4 + j, b = (i + 1) * 4 + j;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const poles = merge([CY(0.04, 0.04, 2.6, -w / 2, 1.3, 1.5, 0x4a4a4c, { seg: 6 }), CY(0.04, 0.04, 2.6, w / 2, 1.3, 1.5, 0x4a4a4c, { seg: 6, rot: [0, 0, 0.1] })]);
    return { cloth: g, poles };
  }
  function waterTank() {
    const p = [CY(0.9, 0.9, 1.5, 0, 1.6, 0, 0x6a4a34, { seg: 14, camo: 0.4 }), CY(0.95, 0.95, 0.06, 0, 0.85, 0, 0x4a3a2a, { seg: 14 }), CY(0.95, 0.95, 0.06, 0, 2.35, 0, 0x4a3a2a, { seg: 14 })];
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.push(B(0.08, 1.0, 0.08, 0.01, sx * 0.7, 0.4, sz * 0.7, 0x3a3a3c));
    return merge(p);
  }
  function rubblePile(r, seed) {
    const R = rng(seed || 1), p = [], cols = [0x9b6b52, 0x7d7d78, 0x8a5a44, 0x6a6a64, 0xa07a5a];
    const n = Math.round(10 + r * 8);
    for (let i = 0; i < n; i++) {
      const a = R() * 6.28, rr = r * Math.sqrt(R()), s = 0.15 + R() * 0.4 * (1.3 - rr / r), y = s * 0.3 + Math.max(0, (1 - rr / r)) * r * 0.35 * R();
      const g = rubbleGeo(i + (seed | 0));
      p.push({ g: xf(g, Math.cos(a) * rr, y, Math.sin(a) * rr, R() * 3, R() * 3, R() * 3, s * 2, s * 1.4, s * 2), c: cols[(R() * cols.length) | 0], camo: 0.2 });
    }
    for (let i = 0; i < 3; i++) p.push(B(0.7 + R() * 0.8, 0.06, 0.1, 0.01, (R() - 0.5) * r, 0.4 + R() * 0.3, (R() - 0.5) * r, 0x4a3a2a, { rot: [R(), R() * 3, R()], camo: 0.4 }));       // beams
    for (let i = 0; i < 2; i++) p.push(CY(0.012, 0.012, 0.9 + R() * 0.6, (R() - 0.5) * r * 0.8, 0.7, (R() - 0.5) * r * 0.8, 0x6a3a22, { seg: 4, rot: [R() * 0.7 - 0.35, 0, R() * 0.7 - 0.35] })); // rebar
    return merge(p);
  }
  // single small debris shapes for the runtime destruction effects
  function debrisSet() {
    const bag = merge([EL(0.3, 0.14, 0.2, 0, 0, 0, 0xb8a074, { ws: 8, hs: 6, camo: 0.2 })]);
    const plank = merge([B(0.8, 0.05, 0.12, 0.01, 0, 0, 0, 0x6b5238, { camo: 0.4 })]);
    const brick = merge([B(0.22, 0.1, 0.11, 0.015, 0, 0, 0, 0x9b6b52, { camo: 0.3 })]);
    const chunk = merge([{ g: rubbleGeo(4), c: 0x8a7a6a, camo: 0.3 }]);
    const slab = merge([B(0.6, 0.12, 0.45, 0.02, 0, 0, 0, 0x7d7d78, { camo: 0.3 })]);
    const leaf = merge([EL(0.25, 0.1, 0.2, 0, 0, 0, 0x3a5a30, { ws: 6, hs: 4 })]);
    return { bag, plank, brick, chunk, slab, leaf };
  }

  global.PropRig = { rng, GLASS, windowFrame, glassShards, groundShards, jambDoor, furniture, chimneyTop, rafters, awning, waterTank, rubblePile, debrisSet, drone, treeGeos, pineGeos, deadTreeGeo, rockGeo, sandbagGeo, crateGeo, tentGeo, flagGeo, flagCloth, mastGeo, mastLamps, wreckGeo, brokenWall, rubbleGeo, mat: PM, metal: PM_METAL, version: 1 };
})(window);
