// Thumbnails for the promo videos. Stages a boss fight in the snow, renders it at full size, adds the
// title art and posts candidate frames to the local encoder (/snap) for picking.
// Load the game with ?level=0&auto, inject this file, then: await THUMBS.shoot("landscape") / ("short").
(() => {
  const ENC = "http://127.0.0.1:8765";
  const g = window.__g, G = g.G, player = g.player, mouse = g.mouse;
  const FONT = 'Bahnschrift, "Arial Narrow", Impact, sans-serif';
  const icon = new Image();
  icon.src = "assets/icon.svg";
  const post = (path, body) => fetch(ENC + path, { method: "POST", body }).then((r) => r.json());

  function lookCam(cam, px, py, pz, tx, ty, tz, fov) {
    cam.up.set(0, 1, 0);
    cam.position.set(px, py, pz);
    cam.lookAt(tx, ty, tz);
    cam.fov = fov;
    cam.updateProjectionMatrix();
  }
  function god() {
    player.hp = player.maxHp; player.alive = true;
    if (typeof G.line === "number") G.line = Math.max(G.line, 10);
  }
  function aimAt(u) {
    const dx = u.x - player.x, dz = u.z - player.z;
    player.yaw = Math.atan2(-dx, -dz);
    player.pitch = 0.04;
  }

  function stage() {
    g.begin(3);
    g.killAll();
    G.spawnQueue.length = 0;
    g.setWeapon("javelin");
    player.x = 0; player.z = 8;
    const S = {};
    const bp = window.THUMB_BOSS || [-8, -22];
    S.boss = g.spawnEnemy("overlord", bp[0], bp[1]);
    S.tanks = [g.spawnEnemy("tankE", bp[0] - 12, bp[1] - 10), g.spawnEnemy("tankE", bp[0] + 14, bp[1] - 16)];
    for (let i = 0; i < 6; i++) g.spawnEnemy("rifle", -18 + Math.random() * 36, -22 - Math.random() * 14);
    for (let t = 0; t < 1.2; t += 0.05) { god(); aimAt(S.boss); g.step(1, 0.05); }
    return S;
  }

  function title(cx, W, H, L) {
    // darken the text side so the title reads at phone size
    if (L) {
      const gr = cx.createLinearGradient(0, 0, W * 0.62, 0);
      gr.addColorStop(0, "rgba(4,8,16,0.88)"); gr.addColorStop(0.7, "rgba(4,8,16,0.45)"); gr.addColorStop(1, "rgba(4,8,16,0)");
      cx.fillStyle = gr; cx.fillRect(0, 0, W, H);
    } else {
      let gr = cx.createLinearGradient(0, 0, 0, H * 0.42);
      gr.addColorStop(0, "rgba(4,8,16,0.9)"); gr.addColorStop(1, "rgba(4,8,16,0)");
      cx.fillStyle = gr; cx.fillRect(0, 0, W, H * 0.42);
      gr = cx.createLinearGradient(0, H, 0, H * 0.62);
      gr.addColorStop(0, "rgba(4,8,16,0.92)"); gr.addColorStop(1, "rgba(4,8,16,0)");
      cx.fillStyle = gr; cx.fillRect(0, H * 0.62, W, H * 0.38);
    }
    const big = (txt, x, y, size, fill, align = "left", maxW) => {
      cx.save();
      cx.font = `bold ${size}px ${FONT}`; cx.textAlign = align;
      cx.lineJoin = "round"; cx.lineWidth = size * 0.09; cx.strokeStyle = "rgba(0,0,0,0.85)";
      cx.shadowColor = "rgba(0,0,0,0.6)"; cx.shadowBlur = size * 0.18; cx.shadowOffsetY = size * 0.04;
      cx.strokeText(txt, x, y, maxW);
      cx.shadowColor = "transparent";
      cx.fillStyle = fill; cx.fillText(txt, x, y, maxW);
      cx.restore();
    };
    const badge = (txt, x, y, size, align = "left") => {
      cx.save();
      cx.font = `bold ${size}px ${FONT}`;
      const w = cx.measureText(txt).width + size * 1.1, h = size * 1.45;
      const x0 = align === "center" ? x - w / 2 : x;
      cx.fillStyle = "#ffd500"; cx.fillRect(x0, y - h * 0.74, w, h);
      cx.fillStyle = "#0b1a33"; cx.textAlign = "center"; cx.fillText(txt, x0 + w / 2, y);
      cx.restore();
    };
    if (L) {
      if (icon.complete) cx.drawImage(icon, 92, 120, 230, 230);
      big("DEFENDER", 80, 560, 250, "#ffffff", "left", 1000);
      cx.fillStyle = "#ffd500"; cx.fillRect(88, 600, 640, 12);
      big("HOLD THE LINE", 84, 720, 108, "#ffd500", "left", 900);
      badge("FREE · PLAY IN YOUR BROWSER", 88, 900, 54);
    } else {
      if (icon.complete) cx.drawImage(icon, W / 2 - 150, 110, 300, 300);
      big("DEFENDER", W / 2, 620, 220, "#ffffff", "center", W - 60);
      big("HOLD THE LINE", W / 2, 750, 100, "#ffd500", "center", W - 80);
      big("BOSS FIGHTS · TANKS · DRONES", W / 2, 1560, 64, "#ffffff", "center", W - 80);
      badge("FREE · PLAY IN YOUR BROWSER", W / 2, 1720, 58, "center");
    }
  }

  // frames: how many candidates; each is 0.25 s of game time apart, after the strike drones are launched
  async function shoot(fmt, opts = {}) {
    const L = fmt === "landscape", W = L ? 1920 : 1080, H = L ? 1080 : 1920;
    const out = document.createElement("canvas"); out.width = W; out.height = H;
    const cx = out.getContext("2d");
    await new Promise((r) => (icon.complete ? r() : (icon.onload = r)));
    g.setCapture(true, W, H);
    const S = stage();
    G.droneCharges = 3;
    const shots = opts.frames || 16, saved = [];
    for (let f = 0, k = 0; k < shots; f++) {
      god(); aimAt(S.boss); mouse.ads = true;
      if (f === 4 || f === 14 || f === 24) { G.droneCharges = 3; g.launchStrike(); }
      if (S.boss.alive) S.boss.hp = Math.max(S.boss.hp, S.boss.maxHp * 0.5);
      const b = S.boss, by = g.terrainY(b.x, b.z);
      let camRef = null;
      const camHook = (cam) => { // low hero angle, the boss towering over the frame
        camRef = cam;
        const c = window.THUMB_CAM || {};
        const d = c.d || (L ? 13 : 12), side = c.side !== undefined ? c.side : (L ? 5 : 2.5);
        const px = b.x + side, pz = b.z + d, py = Math.max(g.terrainY(px, pz), by) + (c.h || 0.9);
        if (L) lookCam(cam, px, py, pz, b.x - (c.lead || 5.5), by + 3.2, b.z, c.fov || 40);
        else lookCam(cam, px, py, pz, b.x, by + 3.6, b.z, c.fov || 52);
      };
      const filt = g.renderFrame(1 / 30, camHook);
      const every = opts.every || 8, from = opts.from || 30;
      if (f < from || (f - from) % every) continue; // let the drones fly in, then keep one frame in every few
      cx.filter = (filt && filt !== "none" ? filt + " " : "") + "contrast(1.18) saturate(1.25)";
      cx.drawImage(g.renderer.domElement, 0, 0, W, H);
      cx.filter = "none";
      const v = cx.createRadialGradient(W / 2, H / 2, Math.max(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.75);
      v.addColorStop(0, "rgba(0,0,0,0)"); v.addColorStop(1, "rgba(0,0,0,0.55)");
      cx.fillStyle = v; cx.fillRect(0, 0, W, H);
      if (camRef && window.THREE) { // warm fire light behind the boss
        const p = new THREE.Vector3(b.x, by + 1.5, b.z).project(camRef);
        const sx = (p.x * 0.5 + 0.5) * W, sy = (-p.y * 0.5 + 0.5) * H, r = Math.max(W, H) * 0.42;
        const gl = cx.createRadialGradient(sx, sy, 0, sx, sy, r);
        gl.addColorStop(0, "rgba(255,120,30,0.38)"); gl.addColorStop(0.5, "rgba(255,80,20,0.14)"); gl.addColorStop(1, "rgba(255,60,0,0)");
        cx.save(); cx.globalCompositeOperation = "lighter"; cx.fillStyle = gl; cx.fillRect(0, 0, W, H); cx.restore();
        const sky = cx.createLinearGradient(0, 0, 0, H * 0.5); // heavier, stormier sky
        sky.addColorStop(0, "rgba(10,16,30,0.55)"); sky.addColorStop(1, "rgba(10,16,30,0)");
        cx.fillStyle = sky; cx.fillRect(0, 0, W, H * 0.5);
      }
      title(cx, W, H, L);
      const blob = await new Promise((r) => out.toBlob(r, "image/jpeg", 0.93));
      const name = `${opts.tag || fmt}_${String(k).padStart(2, "0")}.jpg`;
      await post(`/snap?name=${name}`, blob);
      saved.push(name); k++;
    }
    mouse.ads = false;
    g.setCapture(false);
    return saved;
  }

  window.THUMBS = { shoot };
})();
