// Promo video capture for "Defender: Hold the Line" (60 s, 30 fps). Two formats:
//   window.PROMO_FORMAT = "short"     -> 1080x1920 vertical (YouTube Shorts)  [default]
//   window.PROMO_FORMAT = "landscape" -> 1920x1080 16:9 (LinkedIn, YouTube)
// Load the game with ?level=0&auto, set PROMO_FORMAT, inject this file, then call PROMO.run(). Frames are posted to a local
// encoder (promo/encoder.py on 127.0.0.1:8765); every sound the game makes is logged against video time
// and re-rendered offline into the soundtrack, so picture and sound line up exactly.
(() => {
  const L = window.PROMO_FORMAT === "landscape";
  const W = L ? 1920 : 1080, H = L ? 1080 : 1920, FPS = 30, DT = 1 / FPS;
  const URL_TEXT = "sapporoalex.github.io/Game-Defender-3D";
  const FOVK = L ? 0.8 : 1; // scripted cameras use vertical FOV; tighten it a little for the wide frame
  const ENC = "http://127.0.0.1:8765";
  const g = window.__g, G = g.G, player = g.player, mouse = g.mouse, keys = g.keys;
  const realSFX = window.SFX;

  // ---------------------------------------------------------------- sound recording
  const ev = [];
  let VT = 0, muted = true, eid = 0;
  const push = (e) => { if (!muted) ev.push(Object.assign({ t: VT }, e)); };
  const voice = (kind) => {
    const id = eid++;
    push({ k: "voice", id, kind });
    return { set: (o) => push({ k: "set", id, o: Object.assign({}, o) }), stop: () => push({ k: "stop", id }) };
  };
  window.SFX = {
    init() { return Promise.resolve(); }, level: () => 0, names: realSFX.names, cues: realSFX.cues,
    play: (n, o) => push({ k: "play", n, o: Object.assign({}, o) }),
    music: (n) => push({ k: "music", n }),
    loop: () => {},
    engine: (kind) => voice(kind),
    turret: () => voice("turret")
  };

  // ---------------------------------------------------------------- compositing
  const out = document.createElement("canvas");
  out.width = W; out.height = H;
  const cx = out.getContext("2d");
  const gl = g.renderer.domElement;
  const icon = new Image();
  icon.src = "assets/icon.svg";
  const FONT = 'Bahnschrift, "Arial Narrow", Impact, sans-serif';

  function caption(text, sub, t, dur) {
    const a = Math.min(1, t / 0.25, (dur - t) / 0.25);
    if (a <= 0) return;
    const slide = (1 - Math.min(1, t / 0.3)) * 60;
    cx.save();
    cx.globalAlpha = a;
    cx.textAlign = "center";
    const y = L ? H - 168 : 360;
    cx.font = `bold ${L ? 84 : 96}px ${FONT}`;
    let tw = cx.measureText(text).width;
    if (sub) { cx.font = `600 ${L ? 40 : 44}px ${FONT}`; tw = Math.max(tw, cx.measureText(sub).width); cx.font = `bold ${L ? 84 : 96}px ${FONT}`; }
    const w = Math.min(W - 60, tw + 90);
    cx.fillStyle = "rgba(5,8,12,0.72)";
    cx.fillRect((W - w) / 2 - slide, y - 92, w, sub ? 190 : 128);
    cx.fillStyle = "#c9a227";
    cx.fillRect((W - w) / 2 - slide, y - 92, 12, sub ? 190 : 128);
    cx.fillStyle = "#ffffff";
    cx.fillText(text, W / 2 - slide, y + 4, W - 140);
    if (sub) {
      cx.font = `600 ${L ? 40 : 44}px ${FONT}`;
      cx.fillStyle = "#ffd75e";
      cx.fillText(sub, W / 2 - slide, y + 72, W - 120);
    }
    cx.restore();
  }
  function watermark() { // play link, shown through the gameplay shots
    cx.save();
    cx.font = `600 ${L ? 34 : 36}px ${FONT}`;
    cx.textAlign = L ? "right" : "center";
    const x = L ? W - 48 : W / 2, y = L ? 70 : 222, tw = cx.measureText(URL_TEXT).width;
    cx.fillStyle = "rgba(5,8,12,0.6)";
    cx.fillRect((L ? x - tw : x - tw / 2) - 20, y - 38, tw + 40, 54);
    cx.fillStyle = "#ffd75e";
    cx.fillText(URL_TEXT, x, y);
    cx.restore();
  }
  function vignette(strength) {
    const big = Math.max(W, H);
    const r = cx.createRadialGradient(W / 2, H / 2, big * 0.25, W / 2, H / 2, big * 0.75);
    r.addColorStop(0, "rgba(0,0,0,0)");
    r.addColorStop(1, `rgba(0,0,0,${strength})`);
    cx.fillStyle = r;
    cx.fillRect(0, 0, W, H);
  }
  function javSight() {
    const j = g.jav, s = 380;
    cx.save();
    cx.fillStyle = "rgba(0,0,0,0.55)";
    cx.beginPath(); cx.rect(0, 0, W, H); cx.arc(W / 2, H / 2, L ? 440 : 470, 0, Math.PI * 2, true); cx.fill();
    cx.strokeStyle = j.locked ? "#ff3b2f" : "#7dff6a"; cx.lineWidth = 6;
    const gate = j.locked ? 70 : 150 - 80 * Math.min(1, (j.lockT || 0) / 1.5);
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      cx.beginPath();
      cx.moveTo(W / 2 + sx * gate, H / 2 + sy * (gate - 34));
      cx.lineTo(W / 2 + sx * gate, H / 2 + sy * gate);
      cx.lineTo(W / 2 + sx * (gate - 34), H / 2 + sy * gate);
      cx.stroke();
    }
    cx.lineWidth = 3;
    cx.beginPath(); cx.moveTo(W / 2 - s, H / 2); cx.lineTo(W / 2 - 40, H / 2); cx.moveTo(W / 2 + 40, H / 2); cx.lineTo(W / 2 + s, H / 2);
    cx.moveTo(W / 2, H / 2 - s); cx.lineTo(W / 2, H / 2 - 40); cx.moveTo(W / 2, H / 2 + 40); cx.lineTo(W / 2, H / 2 + s); cx.stroke();
    cx.font = `bold 46px ${FONT}`; cx.textAlign = "center"; cx.fillStyle = cx.strokeStyle;
    const msg = j.locked ? "LOCK — FIRE" : j.target ? `TRACK ${Math.round(((j.lockT || 0) / 1.5) * 100)}%` : "SEEK";
    if (L) cx.fillText(msg, W / 2 + 660, H / 2 + 16); else cx.fillText(msg, W / 2, H / 2 + 560);
    cx.font = `600 34px ${FONT}`;
    if (L) cx.fillText("TOP ATTACK", W / 2 - 660, H / 2 + 12); else cx.fillText("TOP ATTACK", W / 2, H / 2 - 520);
    cx.restore();
  }
  function droneFrame() {
    cx.save();
    cx.strokeStyle = "rgba(255,255,255,0.85)"; cx.lineWidth = 4;
    cx.beginPath(); cx.arc(W / 2, H / 2, 46, 0, Math.PI * 2); cx.stroke();
    cx.font = `bold 40px ${FONT}`; cx.fillStyle = "#ff4136"; cx.textAlign = "left";
    const ry = L ? H - 70 : 654;
    if ((VT * 2) % 2 < 1.3) { cx.beginPath(); cx.arc(92, ry - 14, 16, 0, Math.PI * 2); cx.fill(); }
    cx.fillText("REC", 122, ry);
    cx.fillStyle = "#fff"; cx.textAlign = "right";
    cx.fillText(`ALT ${Math.round(g.pilot ? g.pilot.y : 0)}M`, W - 80, ry);
    cx.restore();
  }

  // ---------------------------------------------------------------- helpers
  const lerp = (a, b, k) => a + (b - a) * k;
  const ease = (k) => k * k * (3 - 2 * k);
  function nearest(pred = () => true, from = player) {
    let best = null, bd = 1e9;
    for (const e of G.enemies) if (e.alive && pred(e)) { const d = Math.hypot(e.x - from.x, e.z - from.z); if (d < bd) { bd = d; best = e; } }
    return best;
  }
  function aimAt(u, smooth = 0.25, yOff = 1.1) {
    if (!u) return;
    const dx = u.x - player.x, dz = u.z - player.z, d = Math.hypot(dx, dz) || 1;
    const yaw = Math.atan2(-dx, -dz);
    let dy = yaw - player.yaw;
    while (dy > Math.PI) dy -= Math.PI * 2;
    while (dy < -Math.PI) dy += Math.PI * 2;
    player.yaw += dy * smooth;
    const ty = g.terrainY(u.x, u.z) + yOff - (g.terrainY(player.x, player.z) + 1.6);
    player.pitch = lerp(player.pitch, Math.atan2(ty, d), smooth);
  }
  function godMode() {
    player.hp = player.maxHp;
    player.alive = true;
    for (const k of ["lineHp", "line"]) if (typeof G[k] === "number") G[k] = Math.max(G[k], 10);
    if (g.apc) g.apc.hp = Math.max(g.apc.hp || 0, (g.apc.maxHp || 500) * 0.8);
  }
  function warm(sec, each) {
    muted = true;
    for (let t = 0; t < sec; t += 0.05) { godMode(); if (each) each(); g.step(1, 0.05); }
  }
  function clearJav() { mouse.ads = false; mouse.fire = false; g.step(1, 0.05); }
  function clearInput() {
    mouse.fire = false; mouse.ads = false;
    for (const k in keys) keys[k] = false;
  }
  function level(i) {
    clearInput();
    muted = true;
    g.begin(i);
    g.killAll();
    G.spawnQueue.length = 0;
    godMode();
  }
  function troops(spec, zMin, zMax, xSpan = 40, xc = 0) {
    for (const [type, n] of Object.entries(spec)) for (let i = 0; i < n; i++) g.spawnEnemy(type, xc + (Math.random() - 0.5) * xSpan, zMin + Math.random() * (zMax - zMin));
  }
  function apcReticle() {
    cx.save(); cx.strokeStyle = "rgba(255,255,255,0.9)"; cx.lineWidth = 4;
    cx.beginPath(); cx.moveTo(W / 2 - 160, H / 2); cx.lineTo(W / 2 - 30, H / 2); cx.moveTo(W / 2 + 30, H / 2); cx.lineTo(W / 2 + 160, H / 2);
    cx.moveTo(W / 2, H / 2 + 30); cx.lineTo(W / 2, H / 2 + 160); cx.stroke();
    cx.strokeRect(W / 2 - 300, H / 2 - 220, 600, 440);
    cx.font = `bold 40px ${FONT}`; cx.fillStyle = "#fff"; cx.textAlign = "left"; cx.fillText("25MM  HE  ·  4X", W / 2 - 300, H / 2 + 290);
    cx.restore();
  }
  // telephoto from just behind and beside a vehicle, looking down its gun at the target
  function overShoulder(cam, v, tgt, fov = 34, side = 2.6, h = 3.6, back = 8) {
    if (!tgt) return;
    const dx = tgt.x - v.x, dz = tgt.z - v.z, d = Math.hypot(dx, dz) || 1, fx = dx / d, fz = dz / d;
    const px = v.x - fx * back - fz * side, pz = v.z - fz * back + fx * side;
    lookCam(cam, px, g.terrainY(v.x, v.z) + h, pz, tgt.x, g.terrainY(tgt.x, tgt.z) + 1.4, tgt.z, fov);
  }
  function centroid() {
    let x = 0, z = 0, n = 0;
    for (const e of G.enemies) if (e.alive) { x += e.x; z += e.z; n++; }
    return n ? { x: x / n, z: z / n } : null;
  }
  function lookCam(cam, px, py, pz, tx, ty, tz, fov = 60) {
    cam.up.set(0, 1, 0);
    cam.position.set(px, py, pz);
    cam.lookAt(tx, ty, tz);
    cam.fov = fov * FOVK;
    cam.updateProjectionMatrix();
  }

  // ---------------------------------------------------------------- the shots
  const S = {};
    // ---- montage: every enemy and boss in rapid succession (one caption across all of it)
  const MONTAGE = [{"type": "rifle", "lvl": 0, "label": "RIFLEMEN", "dur": 0.9, "dist": 10, "side": 2.5, "h": 1.5, "fov": 38, "n": 6}, {"type": "runner", "lvl": 0, "label": "KNIFE RUNNERS", "dur": 0.8, "dist": 9, "side": -2.5, "h": 1.3, "fov": 38, "n": 6}, {"type": "heavy", "lvl": 0, "label": "HEAVY GUNNERS", "dur": 0.8, "dist": 10, "side": 2.5, "h": 1.7, "fov": 38, "n": 3}, {"type": "rpg", "lvl": 1, "label": "RPG TEAMS", "dur": 0.8, "dist": 10, "side": -2.5, "h": 1.5, "fov": 38, "n": 4}, {"type": "sniper", "lvl": 2, "label": "SNIPERS", "dur": 0.9, "dist": 10, "side": 2.5, "h": 1.4, "fov": 38, "n": 3, "thermal": true}, {"type": "tankE", "lvl": 3, "label": "TANKS", "dur": 0.9, "dist": 14, "side": 5, "h": 2.6, "fov": 40, "n": 2}, {"type": "commander", "lvl": 0, "label": "BOSS \u00b7 THE WASHING MACHINE TANK", "dur": 1.0, "dist": 16, "side": 6, "h": 3.0, "fov": 42, "n": 1, "boss": true}, {"type": "warlord", "lvl": 1, "label": "BOSS \u00b7 THE WARLORD", "dur": 1.0, "dist": 16, "side": -6, "h": 3.2, "fov": 42, "n": 1, "boss": true}, {"type": "overlord", "lvl": 3, "label": "BOSS \u00b7 THE TERMINATOR", "dur": 2.1, "dist": 17, "side": 6, "h": 3.0, "fov": 44, "n": 1, "boss": true, "kill": true}];
  const MONT_CAP = ["HOLD THE LINE", "against everything the enemy throws at you"];
  function tag(text, t, boss) { // enemy name plate for the montage
    const a = Math.min(1, t / 0.12);
    cx.save(); cx.globalAlpha = a; cx.textAlign = "center";
    cx.font = `bold ${L ? 72 : 80}px ${FONT}`;
    const y = L ? 200 : 1400, w = Math.min(W - 40, cx.measureText(text).width + 80), slide = (1 - a) * 40;
    cx.fillStyle = "rgba(5,8,12,0.75)"; cx.fillRect((W - w) / 2 + slide, y - 76, w, 106);
    cx.fillStyle = boss ? "#ff3b2f" : "#c9a227"; cx.fillRect((W - w) / 2 + slide, y + 24, w, 7);
    cx.fillStyle = "#fff"; cx.fillText(text, W / 2 + slide, y, W - 80);
    cx.restore();
  }
  function montageShot(m, k) {
    const off = MONTAGE.slice(0, k).reduce((a, x) => a + x.dur, 0), total = MONTAGE.reduce((a, x) => a + x.dur, 0);
    return {
      dur: m.dur, sub: k > 0, boss: m.boss, capGroup: { cap: MONT_CAP, off, total },
      setup() {
        if (G.piloting) g.togglePilot();
        if (G.inVeh) g.toggleVehicle();
        g.setVision(0);
        level(m.lvl);
        g.setWeapon("rifle");
        player.x = 0; player.z = 8; player.yaw = 0;
        S.struck = false; S.camAt = null;
        S.hero = g.spawnEnemy(m.type, 3, m.boss ? -40 : -24);
        for (let n = 1; n < m.n; n++) g.spawnEnemy(m.type, 3 + (Math.random() - 0.5) * 18, (m.boss ? -40 : -24) - 2 - Math.random() * 12);
        if (m.type === "tankE") troops({ rifle: 4 }, -30, -18, 20, 3);
        warm(m.boss ? 1.2 : 0.8);
        if (m.thermal) { g.setVision(2); warm(0.2); }
      },
      tick(t) {
        godMode();
        const e = S.hero && S.hero.alive ? S.hero : nearest();
        aimAt(e, 0.4, m.boss ? 2 : 1.1);
        mouse.fire = (t % 0.5) < 0.35;
        if (player.ammo < 3) player.ammo = 30;
        if (m.kill && S.hero.alive) S.hero.hp = t < 1.2 ? Math.max(S.hero.hp, S.hero.maxHp * 0.5) : 1;
        if (m.kill && t > 0.3 && !S.struck) { G.droneCharges = 3; g.launchStrike(); S.struck = true; }
      },
      cam(cam, t) {
        const e = S.hero;
        if (!e) return;
        if (!S.camAt || S.camFor !== e) { S.camFor = e; S.camAt = { x: e.x, z: e.z }; } // keep aiming at the wreck once it dies
        if (e.alive) S.camAt = { x: e.x, z: e.z };
        const c = S.camAt, d = m.dist - t * 1.2, px = c.x + m.side, pz = c.z + d;
        const gy = Math.max(g.terrainY(px, pz), g.terrainY(c.x, c.z));
        lookCam(cam, px, gy + m.h, pz, c.x, g.terrainY(c.x, c.z) + (e.h || 1.8) * 0.55, c.z, m.fov);
      },
      over(t) { tag(m.label, t, m.boss); }
    };
  }
  const shots = [
    { // title: high orbit over the field as the first wave advances
      dur: 3.5,
      setup() { level(0); troops({ rifle: 14, runner: 5, heavy: 2 }, -95, -55); troops({ tankE: 2 }, -100, -80, 30); warm(3); },
      tick() { godMode(); },
      cam(cam, t) {
        const a = 0.7 + t * 0.1, r = 62 - t * 5;
        lookCam(cam, Math.sin(a) * r, g.terrainY(0, -50) + 30 - t * 3, -45 + Math.cos(a) * r, 0, 2, -70, 56);
      },
      over(t, dur) {
        cx.fillStyle = "rgba(5,8,12,0.35)"; cx.fillRect(0, 0, W, H);
        const a = Math.min(1, t / 0.4, (dur - t) / 0.2), sc = 1.12 - 0.12 * ease(Math.min(1, t / 0.8));
        cx.save(); cx.globalAlpha = a; cx.translate(W / 2, L ? 640 : 760); cx.scale(sc * (L ? 0.82 : 1), sc * (L ? 0.82 : 1)); cx.textAlign = "center";
        if (icon.complete) cx.drawImage(icon, -150, -420, 300, 300);
        cx.font = `bold 190px ${FONT}`; cx.fillStyle = "#fff"; cx.fillText("DEFENDER", 0, 40, W - 60);
        cx.fillStyle = "#c9a227"; cx.fillRect(-300, 80, 600, 8);
        cx.font = `600 70px ${FONT}`; cx.fillStyle = "#ffd75e"; cx.fillText("HOLD THE LINE", 0, 175);
        cx.restore();
      }
    },
    { // squad firefight, over the shoulder
      dur: 7, cap: ["LEAD YOUR SQUAD", "Fight alongside your squadmates"],
      setup() { g.killAll(); g.setWeapon("rifle"); player.x = -4; player.z = 4; player.yaw = 0; troops({ rifle: 10, runner: 3 }, -60, -32, 36); warm(1.5); },
      tick(t) {
        godMode();
        const u = nearest((e) => !e.def.vehicle);
        aimAt(u, 0.3);
        mouse.fire = (t % 1.1) < 0.75 && !!u;
        if (player.ammo < 3) player.ammo = 30;
      }
    },
    { // javelin: lock, launch, ride the missile into the tank's roof
      dur: 6.5, cap: ["JAVELIN TOP-ATTACK", "Laser-mark it. Fire. Watch it fall."],
      setup() {
        g.killAll(); clearInput();
        player.x = 0; player.z = 8; player.yaw = 0;
        player.wp.javelin.ammo = 1;
        g.setWeapon("javelin");
        // terrain and cover vary between runs: try spots until the laser actually marks the tank
        g.startWave(0);
        warm(1.2); S.tries = [];
        const spots = [[10, -62], [4, -56], [16, -60], [-4, -60], [22, -66], [-10, -56], [8, -48], [-14, -66], [14, -74], [0, -44]];
        for (const spot of spots) {
          g.killAll(); clearJav();
          S.spot = spot;
          S.tank = g.spawnEnemy("tankE", spot[0], spot[1]);
          mouse.ads = true;
          muted = true;
          for (let f = 0; f < 27; f++) { godMode(); aimAt(S.tank, 1, 1.2); g.renderFrame(DT); } // laser ray starts at the camera, so render
          (S.tries = S.tries || []).push([spot.join(","), g.jav.target ? (g.jav.target === S.tank ? "tank" : g.jav.target.type) : null, +g.jav.lockT.toFixed(2)]);
          if (g.jav.target === S.tank) break;
        }
        mouse.ads = true; S.fired = false; S.m = null; S.boomT = null; S.boom = null;
      },
      tick(t) {
        godMode();
        if (!S.fired) {
          aimAt(S.tank, 0.5, 1.2);
          if (g.jav.locked && t > 2.2) {
            mouse.fire = true; S.fired = true; S.fireT = t;
            S.tank.hp = Math.min(S.tank.hp, 350); // in the game a tank takes one or two hits; make sure this one is the kill
          }
        } else {
          mouse.fire = false;
          if (g.missiles.length) S.m = g.missiles[0];
          else if (S.m && S.boomT === null) { S.boomT = t; S.boom = { x: S.m.x, y: S.m.y, z: S.m.z }; }
          if (t - S.fireT > 0.5) mouse.ads = false;
        }
      },
      cam(cam, t) {
        if (!S.fired || t - S.fireT < 0.45) return;
        if (S.boomT === null && S.m) {
          const v = Math.hypot(S.m.vx, S.m.vz) || 1, bx = -S.m.vx / v, bz = -S.m.vz / v;
          lookCam(cam, S.m.x + bx * 7 + 2.5, S.m.y + 3.2, S.m.z + bz * 7, S.m.x + S.m.vx * 0.2, S.m.y + S.m.vy * 0.2, S.m.z + S.m.vz * 0.2, 62);
        } else if (S.boom) {
          const k = t - S.boomT;
          lookCam(cam, S.boom.x + 14 + k * 2, g.terrainY(S.boom.x, S.boom.z) + 7 + k, S.boom.z + 20, S.boom.x, S.boom.y + 1.5, S.boom.z, 58);
        }
      },
      over(t) { if (mouse.ads && !S.fired || (S.fired && t - S.fireT < 0.45)) javSight(); }
    },
    { // Bradley APC in the rain
      dur: 7.5, cap: ["ROLL OUT IN ARMOUR", "Bradley APC · 25mm chain gun"],
      setup() {
        level(1);
        player.x = g.apc.x; player.z = g.apc.z - 1; g.toggleVehicle();
        troops({ rifle: 10, runner: 3, rpg: 2 }, -25, 5, 40);
        S.t2 = g.spawnEnemy("tankE", g.apc.x - 10, -30);
        warm(0.5);
      },
      tick(t) {
        godMode();
        keys.KeyW = t < 3.6;
        S.aim = t > 3.6 && S.t2.alive ? S.t2 : nearest((e) => !e.def.vehicle) || S.t2;
        aimAt(S.aim, 0.2, 1.2);
        mouse.fire = t > 0.5;
      },
      cam(cam, t) {
        const a = g.apc;
        if (t >= 3.6) return overShoulder(cam, a, S.aim, 36, -3.6, 5.4, 6);
        const k = t / 3.6;
        lookCam(cam, a.x - 3.5 + k * 1.5, g.terrainY(a.x, a.z) + 2.6, a.z - 13 + k * 3, a.x, g.terrainY(a.x, a.z) + 1.8, a.z + 1, 58);
      }
    },
    { // bomber drone over the night raid
      dur: 7, cap: ["BOMBER DRONE", "Fly it. Drop it. Night vision on."],
      setup() {
        level(2); g.startWave(2); warm(26);
        player.yaw = 0; g.togglePilot();
        const e = nearest();
        if (e) { g.pilot.x = e.x + 6; g.pilot.z = e.z + 26; }
        g.pilot.y = 17;
        warm(0.2);
      },
      tick(t) {
        godMode();
        if (g.pilot) {
          g.pilot.bombs = 8; g.pilot.battery = 30;
          const c = centroid();
          if (c) { g.pilot.x = lerp(g.pilot.x, c.x, 0.03); g.pilot.z = lerp(g.pilot.z, c.z + 4, 0.03); }
        }
        mouse.fire = t > 1.2 && (t % 0.7) < 0.1;
      },
      over() { if (g.pilot) droneFrame(); }
    },
    { // thermal sights
      dur: 6, cap: ["NIGHT & THERMAL VISION", "They can't hide in the dark"],
      setup() {
        if (G.piloting) g.togglePilot();
        clearInput(); g.killAll();
        player.x = 2; player.z = 3; player.yaw = 0; g.setWeapon("rifle");
        troops({ rifle: 8, runner: 5, heavy: 1 }, -45, -18, 34, 2);
        g.firstPerson(); warm(0.5); g.setVision(2); warm(0.3);
      },
      tick(t) {
        godMode();
        const u = nearest();
        aimAt(u, 0.3);
        mouse.fire = (t % 0.9) < 0.55 && !!u;
        if (player.ammo < 3) player.ammo = 30;
      }
    },
    { // main battle tank in the snow
      dur: 6, cap: ["MAIN BATTLE TANK", "Armed with main cannon & machine gun"],
      setup() {
        level(3);
        player.x = g.apc.x; player.z = g.apc.z - 1; g.toggleVehicle();
        if (g.firstPerson()) g.firstPerson(); // back to third person after the thermal shot
        S.col = [g.spawnEnemy("tankE", g.apc.x - 14, -22), g.spawnEnemy("tankE", g.apc.x + 4, -34), g.spawnEnemy("tankE", g.apc.x + 18, -26)];
        troops({ rifle: 6 }, -30, -10, 40);
        warm(0.5);
      },
      tick(t) {
        godMode();
        const u = S.col.find((e) => e.alive) || nearest();
        S.aim = u;
        aimAt(u, 0.16, 1.3);
        mouse.fire = t > 1.0 && (t % 1.6) < 0.1;    // main cannon
        mouse.ads = t > 0.9 && (t % 1.6) > 0.35;     // coax machine gun (right-click in the tank)
      },
      cam(cam, t) { if (t > 0.8) overShoulder(cam, g.apc, S.aim, 30, 3); }
    },
    ...MONTAGE.map((m, k) => montageShot(m, k)),
    { // end card
      dur: 7.3,
      setup() { g.setVision(0); g.killAll(); clearInput(); g.startWave(1); warm(12); },
      tick() { godMode(); },
      cam(cam, t) {
        const a = 2.2 + t * 0.06, r = 95;
        lookCam(cam, Math.sin(a) * r, g.terrainY(0, -40) + 46, -40 + Math.cos(a) * r, 0, 0, -40, 58);
      },
      over(t) {
        cx.fillStyle = `rgba(5,8,12,${0.25 + 0.4 * Math.min(1, t / 0.8)})`; cx.fillRect(0, 0, W, H);
        const k = L ? 0.86 : 1;
        cx.save(); cx.globalAlpha = Math.min(1, t / 0.5); cx.textAlign = "center";
        cx.translate(W / 2, L ? H / 2 - 848 * k : 60); cx.scale(k, k);
        if (icon.complete) cx.drawImage(icon, -170, 310, 340, 340);
        cx.font = `bold 170px ${FONT}`; cx.fillStyle = "#fff"; cx.fillText("DEFENDER", 0, 830, 1020);
        cx.font = `600 64px ${FONT}`; cx.fillStyle = "#ffd75e"; cx.fillText("HOLD THE LINE", 0, 915);
        cx.globalAlpha = Math.max(0, Math.min(1, (t - 0.8) / 0.5));
        cx.fillStyle = "#c9a227"; cx.fillRect(-330, 990, 660, 100);
        cx.fillStyle = "#05080c"; cx.font = `bold 56px ${FONT}`; cx.fillText("PLAY FREE IN YOUR BROWSER", 0, 1060, 620);
        cx.fillStyle = "#ffffff"; cx.font = `bold 58px ${FONT}`; cx.fillText(URL_TEXT, 0, 1185, 1000);
        cx.globalAlpha = Math.max(0, Math.min(1, (t - 1.4) / 0.5));
        cx.fillStyle = "#e9ecef"; cx.font = `500 44px ${FONT}`; cx.fillText("Install it as an app · Works offline", 0, 1285);
        cx.fillStyle = "#c9a227"; cx.font = `600 40px ${FONT}`; cx.fillText("GAME BY ALEXANDER MCKINLEY", 0, 1385);
        cx.restore();
      }
    }
  ];

  // ---------------------------------------------------------------- render loop
  const post = (path, body) => fetch(ENC + path, { method: "POST", body }).then((r) => r.json());
  const status = { shot: -1, frame: 0, total: 0, done: false, error: null, cuts: [] };

  async function frameOut(shot, t, flash) {
    const filt = g.renderFrame(DT, shot.cam ? (cam) => shot.cam(cam, t) : null);
    cx.filter = filt || "none";
    cx.drawImage(gl, 0, 0, W, H);
    cx.filter = "none";
    vignette(0.45);
    if (shot.over) shot.over(t, shot.dur);
    if (shot.cap) { caption(shot.cap[0], shot.cap[1], t, shot.dur); watermark(); }
    else if (shot.capGroup) { const c = shot.capGroup; caption(c.cap[0], c.cap[1], t + c.off, c.total); watermark(); }
    if (flash > 0) { cx.fillStyle = `rgba(255,255,255,${flash})`; cx.fillRect(0, 0, W, H); }
    const blob = await new Promise((r) => out.toBlob(r, "image/jpeg", 0.92));
    return blob;
  }

  async function run(opts = {}) {
    const only = opts.only, stills = !!opts.stills;
    try {
      g.setCapture(true, W, H);
      await new Promise((r) => (icon.complete ? r() : (icon.onload = r)));
      if (!stills) await post("/start?fps=" + FPS, "");
      VT = 0; ev.length = 0;
      status.total = Math.round(shots.reduce((s, x) => s + x.dur, 0) * FPS);
      for (let i = 0; i < shots.length; i++) {
        const shot = shots[i];
        status.shot = i;
        shot.setup();
        if (only !== undefined && ![].concat(only).includes(i)) { continue; }
        status.cuts.push(VT);
        (status.cutInfo = status.cutInfo || []).push({ t: VT, sub: !!shot.sub, boss: !!shot.boss, group: !!shot.capGroup });
        muted = false;
        const n = Math.round(shot.dur * FPS);
        for (let f = 0; f < n; f++) {
          const t = f / FPS;
          shot.tick(t);
          if (stills && !(opts.every ? f % opts.every === 0 : [0, Math.floor(n / 3), Math.floor((2 * n) / 3), n - 1].includes(f))) { g.renderFrame(DT, shot.cam ? (cam) => shot.cam(cam, t) : null); VT += DT; continue; }
          const blob = await frameOut(shot, t, i > 0 && f < 3 ? (shot.sub ? 0.18 : 0.35) - f * (shot.sub ? 0.06 : 0.12) : 0);
          if (stills) await post(`/snap?name=s${i}_${f}.jpg`, blob);
          else await post("/frame", blob);
          VT += DT;
          status.frame++;
        }
        muted = true;
      }
      clearInput();
      if (!stills) status.encode = await post("/end", "");
      status.events = ev.length;
      status.done = true;
    } catch (e) {
      status.error = String(e && e.stack || e);
    }
  }

  // ---------------------------------------------------------------- soundtrack (offline render of the logged events)
  async function soundtrack(opts = {}) {
    const MUSIC = opts.sfxOnly ? 0 : 1, SFXV = opts.musicOnly ? 0 : 0.3; // effects sit ~2 dB under the music
    const len = shots.reduce((s, x) => s + x.dur, 0);
    const oc = new OfflineAudioContext(2, Math.ceil(48000 * (len + 0.5)), 48000);
    await realSFX.init(oc);
    if (MUSIC) {
      realSFX.scheduleLoop(0, len, 1.0, true); // music bed: the anthem in its bigger trailer arrangement
      realSFX.music("waveStart", 0);
      const ci = status.cutInfo, last = ci[ci.length - 1].t;
      let firstBoss = true;
      for (const c of ci.slice(1, -1)) {
        if (c.boss && firstBoss) { realSFX.music("bossIntro", c.t); firstBoss = false; }
        else if (!c.sub) realSFX.music("waveStart", c.t); // drum hit + braam on each main cut
      }
      realSFX.music("victory", last);
    }
    const vol = (o) => Object.assign({}, o, { vol: (o.vol === undefined ? 1 : o.vol) * SFXV });
    const voices = new Map();
    for (const e of ev) {
      const t = e.t + 0.02;
      if (!SFXV && e.k !== "music") continue;
      if (e.k === "play") realSFX.play(e.n, Object.assign(vol(e.o), { at: t }));
      else if (e.k === "music") { if (MUSIC) realSFX.music(e.n, t); }
      else if (e.k === "voice") voices.set(e.id, e.kind === "turret" ? realSFX.turret() : realSFX.engine(e.kind));
      else if (e.k === "set") { const v = voices.get(e.id); if (v) v.set(Object.assign(vol(e.o), { at: t })); }
      else if (e.k === "stop") { const v = voices.get(e.id); if (v) v.stop(t); }
    }
    if (SFXV) for (const c of status.cutInfo.slice(1)) realSFX.play("whoosh", { at: c.t, vol: c.sub ? 0.3 : 0.5, important: true, gap: 0 });
    for (const v of voices.values()) v.stop(len);
    const buf = await oc.startRendering();
    if (opts.musicOnly || opts.sfxOnly) { // stem level check only
      const d = buf.getChannelData(0); let sq = 0, pk = 0;
      for (let i = 0; i < d.length; i++) { sq += d[i] * d[i]; pk = Math.max(pk, Math.abs(d[i])); }
      return { rmsDb: 10 * Math.log10(sq / d.length), peak: pk };
    }
    // 16-bit WAV
    const ch = [buf.getChannelData(0), buf.getChannelData(1)], n = buf.length;
    const ab = new ArrayBuffer(44 + n * 4), dv = new DataView(ab);
    const wr = (o, s) => { for (let i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i)); };
    wr(0, "RIFF"); dv.setUint32(4, 36 + n * 4, true); wr(8, "WAVE"); wr(12, "fmt "); dv.setUint32(16, 16, true);
    dv.setUint16(20, 1, true); dv.setUint16(22, 2, true); dv.setUint32(24, 48000, true); dv.setUint32(28, 48000 * 4, true);
    dv.setUint16(32, 4, true); dv.setUint16(34, 16, true); wr(36, "data"); dv.setUint32(40, n * 4, true);
    let peak = 0;
    for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(ch[0][i]), Math.abs(ch[1][i]));
    const norm = peak > 0 ? 0.89 / peak : 1;
    for (let i = 0, o = 44; i < n; i++) for (let c = 0; c < 2; c++, o += 2) dv.setInt16(o, Math.max(-1, Math.min(1, ch[c][i] * norm)) * 32767, true);
    const r = await post("/audio", new Blob([ab]));
    return { peak, bytes: r.bytes, mux: await post("/mux", "") };
  }

  window.PROMO = { run, soundtrack, status, shots, ev, S };
})();
