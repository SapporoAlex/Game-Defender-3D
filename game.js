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
    commander: { hp: 1500, speed: 1.7, range: 85, dmg: 16, rate: 0.2, spread: 0.035, scale: 1.7, r: 3.0, h: 3.7, vehicle: true, look: "washer", armor: 0.7, breach: 12, boss: true },
    sniper: { hp: 70, speed: 2.6, range: 175, dmg: 55, rate: 15, spread: 0.002, scale: 1, breach: 2, sniper: true, noMult: true },
    rpg: { hp: 90, speed: 3.1, range: 75, dmg: 8, vehMul: 7, rocket: true, rate: 2.4, spread: 0.03, scale: 1, breach: 1, burst: true, splash: 22 },
    warlord: { hp: 3000, speed: 1.6, range: 90, dmg: 18, vehMul: 3, rate: 0.18, spread: 0.035, scale: 1.8, r: 3.0, h: 3.9, vehicle: true, look: "desant", armor: 0.4, breach: 15, boss: true, splash: 30 },
    tankE: { hp: 900, speed: 2.4, range: 95, dmg: 30, splash: 45, vehMul: 2.5, rocket: true, rate: 2.2, spread: 0.02, scale: 1.2, r: 2.3, h: 2.4, vehicle: true, armor: 0.15, breach: 6 },
    overlord: { hp: 3200, speed: 1.4, range: 110, dmg: 36, splash: 60, vehMul: 2.2, rocket: true, rate: 1.5, spread: 0.02, scale: 1.6, r: 3.3, h: 3.6, vehicle: true, look: "terminator", armor: 0.12, modelScale: 1.1, boss: true, breach: 20 },
    // turtle-shell "hedgehog" tank: the cage soaks up bullets and blasts (shell = blast multiplier while fully
    // caged); mines go in under it. Protection drops as panels are knocked off.
    hedgehog: { hp: 3400, speed: 1.5, range: 100, dmg: 34, splash: 50, vehMul: 2.5, rocket: true, rate: 2.0, spread: 0.02, scale: 1.5, r: 3.1, h: 4.2, vehicle: true, look: "hedgehog", armor: 0.03, shell: 0.26, mineMul: 2.2, modelScale: 1.12, boss: true, breach: 20 }
  };

  const LEVELS = [
    {
      name: "Level 1 — Field", short: "Field", theme: "field", lineHp: 20, squadStart: 2, maxSquad: 2, reinforcements: 1, vehicle: null, drones: false, bossName: "THE WASHING MACHINE TANK",
      desc: "Daylight farmland with ruins, ridges and tall grass. Riflemen, knife runners, heavies and enemy tanks. Boss: the Washing Machine Tank.",
      waves: [
        { rifle: 8 },
        { rifle: 10, runner: 4, tankE: 1 },
        { rifle: 12, runner: 6, heavy: 1, tankE: 1 },
        { rifle: 12, runner: 8, heavy: 2, tankE: 2 },
        { rifle: 14, runner: 8, heavy: 3, tankE: 2 }
      ],
      boss: { commander: 1, rifle: 8, heavy: 1 }
    },
    {
      name: "Level 2 — Mud", short: "Mud", theme: "mud", lineHp: 25, squadStart: 2, maxSquad: 2, reinforcements: 1, vehicle: "apc", drones: false, bossName: "THE WARLORD — INFANTRY TANK",
      desc: "Rain-soaked, cratered mud. RPG teams and enemy tanks in most waves. Boss: the Warlord infantry tank.",
      waves: [
        { rifle: 10, runner: 4, tankE: 1 },
        { rifle: 12, runner: 6, rpg: 2, tankE: 1 },
        { rifle: 12, runner: 8, heavy: 2, tankE: 2 },
        { rifle: 14, runner: 6, heavy: 2, rpg: 4, tankE: 2 },
        { rifle: 16, runner: 10, heavy: 3, rpg: 4, tankE: 3 },
        { rifle: 16, runner: 10, heavy: 4, rpg: 6, tankE: 3 }
      ],
      boss: { warlord: 1, rifle: 10, heavy: 2, rpg: 4 }
    },
    {
      name: "Level 3 — Night Raid", short: "Night Raid", theme: "night", night: true, lineHp: 30, squadStart: 2, maxSquad: 2, reinforcements: 1, vehicle: null, drones: true, bossName: "SNIPERS",
      desc: "Pitch-black field with tall grass. Final wave: six snipers hunting for a clear shot while knife runners keep charging.",
      waves: [
        { rifle: 10, runner: 5 },
        { rifle: 12, runner: 6, heavy: 1 },
        { rifle: 12, runner: 8, heavy: 2, rpg: 2 },
        { rifle: 14, runner: 8, heavy: 3, rpg: 3 },
        { rifle: 16, runner: 10, heavy: 4, rpg: 3 }
      ],
      boss: { sniper: 6 } // the boss: six snipers, two at a time
    },
    {
      name: "Level 4 — Snow", short: "Snow", theme: "snow", lineHp: 30, squadStart: 6, reinforcements: 2, vehicle: "tank", drones: true, enemyDrones: true, bossName: "THE TERMINATOR",
      desc: "Frozen field in falling snow. Enemy tank columns and kamikaze drones. Boss: the Terminator.",
      // vehicle counts are not multiplied by ENEMY_MULT (these were doubled to keep the old totals)
      waves: [
        { rifle: 12, runner: 6, heavy: 1 },
        { rifle: 12, runner: 6, rpg: 4, heavy: 2 },
        { rifle: 10, rpg: 4, heavy: 2, tankE: 2 },
        { rifle: 14, runner: 8, rpg: 4, tankE: 4 },
        { rifle: 14, runner: 8, heavy: 4, rpg: 6, tankE: 4 },
        { rifle: 16, runner: 10, heavy: 4, rpg: 6, tankE: 6 }
      ],
      boss: { overlord: 1, tankE: 4, rifle: 10, heavy: 3, rpg: 4 }
    },
    {
      name: "Level 5 — Road", short: "Road", theme: "road", road: true, lineHp: 30, squadStart: 6, reinforcements: 2, vehicle: "tank", drones: true, enemyDrones: true, vehicles: ["tank", "apc"], bossName: "THE HEDGEHOG",
      desc: "Overcast grassland cut by a ruined road, a stream and a concrete bridge. Enemy tanks drive the road over the bridge; snipers, infantry and FPV drones everywhere. Boss: the Hedgehog, a tank under a welded, wire-bristling cage that shrugs off bullets and blasts — but not mines.",
      waves: [
        { rifle: 10, runner: 4, sniper: 1 },
        { rifle: 10, runner: 6, sniper: 1, tankE: 1 },
        { rifle: 12, runner: 6, heavy: 1, rpg: 3, sniper: 2, tankE: 2 },
        { rifle: 14, runner: 8, heavy: 2, rpg: 4, sniper: 2, tankE: 3 },
        { rifle: 14, runner: 8, heavy: 3, rpg: 5, sniper: 3, tankE: 4 },
        { rifle: 16, runner: 10, heavy: 4, rpg: 6, sniper: 3, tankE: 5 },
        { rifle: 18, runner: 10, heavy: 5, rpg: 7, sniper: 4, tankE: 5 },
        { rifle: 20, runner: 12, heavy: 6, rpg: 8, sniper: 5, tankE: 6 }
      ],
      boss: { hedgehog: 1, tankE: 2, rifle: 10, heavy: 3, rpg: 4, sniper: 2 }
    }
  ];
  let LEVEL = LEVELS[0];

  const THEMES = {
    field: {
      fog: 0xc9dcec, fogN: 45, fogF: 170, skyTop: 0x3f78c4, hemiSky: 0xdbeaff, hemiGround: 0x586b3a, hemiI: 0.9, sunC: 0xfff0d0, sunI: 2.0, exposure: 1.05,
      base: "#5d8b3b", speckle: ["#4f7d33", "#6b9a42", "#7aa84a", "#5a8537", "#6f8f3c", "#8aa84f", "#486f2e"], flowers: true,
      trees: 150, leaf1: 0x2f5f2a, leaf2: 0x3a7032, hill1: 0x587a45, hill2: 0x4c6e3d, rain: false, mud: false,
      tallGrass: ["#6f8f34", "#86a443", "#9bb252", "#5c7c2c"]
    },
    mud: {
      fog: 0x8d958f, fogN: 20, fogF: 120, skyTop: 0x59636c, hemiSky: 0x9aa3a8, hemiGround: 0x4a3f30, hemiI: 0.85, sunC: 0xd8d0c0, sunI: 1.15, exposure: 1.0,
      base: "#5a4733", speckle: ["#4a3a29", "#6b5640", "#3e3022", "#7a6446", "#52402c", "#5f5a3a", "#55623a"], flowers: false,
      trees: 60, leaf1: 0x3b4a2a, leaf2: 0x44532f, hill1: 0x4a5240, hill2: 0x3e4538, rain: true, mud: true,
      tallGrass: ["#5d6232", "#6f7238", "#4f5229", "#7a7a44"]
    },
    night: {
      fog: 0x04070c, fogN: 3, fogF: 55, skyTop: 0x02050c, hemiSky: 0x16213a, hemiGround: 0x070a06, hemiI: 0.13, sunC: 0x7a93d0, sunI: 0.16, exposure: 1.0,
      base: "#2f4d26", speckle: ["#27421f", "#35582b", "#1f361a", "#3b5e2e", "#2c4a22", "#44603a"], flowers: false,
      trees: 130, leaf1: 0x1b3a20, leaf2: 0x1f4025, hill1: 0x182818, hill2: 0x142214, rain: false, mud: false, night: true,
      tallGrass: ["#2c4a20", "#3a5a2a", "#254018", "#46663a"]
    },
    snow: {
      fog: 0xdde6ee, fogN: 18, fogF: 125, skyTop: 0x7e97b2, hemiSky: 0xe8f0ff, hemiGround: 0x9aa8b4, hemiI: 1.0, sunC: 0xe6efff, sunI: 1.5, exposure: 0.95,
      base: "#e4ecf1", speckle: ["#d6e2ea", "#f4f8fb", "#c9d8e2", "#ffffff", "#bfd0dc", "#dfe9f0"], flowers: false,
      trees: 110, leaf1: 0x27443a, leaf2: 0xe9f1f5, hill1: 0xcfd9e1, hill2: 0xb9c6d1, rain: false, snow: true, mud: false
    }
  };

  const ENEMY_MULT = 2; // enemy count multiplier (difficulty)
  const PREP = params_fast() ? 3 : 40; // seconds between waves
  const PREP_FIRST = params_fast() ? 3 : 20; // prep time before the very first wave
  function params_fast() {
    return new URLSearchParams(location.search).has("fast");
  }
  // ammo crates sit in widened bays along the front (hold) trench; the bay opens toward the back wall
  const CRATES = [{ x: -46, z: 11.7 }, { x: -18, z: 11.7 }, { x: 10, z: 11.7 }, { x: 50, z: 11.7 }];
  const CRATE_BAY = 1.5; // extra floor width at a crate bay (m)
  const REAR_DEPTH = 1.7, FRONT_DEPTH = 0.9; // the fallback trench is dug deeper so the squad can hunker down
  // sandbag walls on the trench lips (enemy side): [trench z, x centre, length, rows]
  const TRENCH_BAGS = [[10, -55, 7, 3], [10, -32, 8, 2], [10, -6, 6, 3], [10, 21, 7, 2], [10, 60, 7, 3], [31, -44, 8, 3], [31, -20, 9, 4], [31, 6, 8, 3], [31, 54, 8, 4]];
  const WEAPONS = {
    rifle: { zoom: 3.4, name: "ASSAULT RIFLE", mag: 30, resMax: 150, dmg: 34, rate: 0.1, spread: [0.007, 0.0025], reload: 1.7, kick: 0.006, vol: 0.3 },
    pistol: { zoom: 1.5, name: "PISTOL", mag: 12, resMax: 48, dmg: 50, rate: 0.24, spread: [0.004, 0.0015], reload: 1.2, kick: 0.012, vol: 0.22 },
    // top-attack missile: aim (RMB) to laser-mark a target, hold until locked, fire. One round; refill at a crate.
    javelin: { zoom: 4, name: "JAVELIN", mag: 1, resMax: 0, missile: true, dmg: 0, rate: 1, spread: [0, 0], reload: 0, kick: 0, vol: 0.5 }
  };
  const WEAPON_ORDER = ["rifle", "pistol", "shovel", "javelin"];
  const kit = { gren: 4, grenMax: 4, mines: 4, minesMax: 4 };

  const ORDERS = {
    advance: { label: "ADVANCING — FOLLOW ME", z: -8, follow: true },
    hold: { label: "HOLDING — TRENCH", z: 10, trench: true }, // defensive trench just ahead of the ammo crates
    fallback: { label: "FALLING BACK — REAR TRENCH", z: 31, trench: true } // rear trench behind the ammo crates
  };
  const DEF_TRENCHES = [10, 31]; // z of the squad's two trench lines (straight, so slots sit in them)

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

  // ---- lifetime stats + per-level progress (saved in localStorage)
  const STAT_KEY = "defender-hold-the-line.stats";
  const PROG_KEY = "defender-hold-the-line.progress";
  const newStats = () => ({ shots: 0, hits: 0, headshots: 0, kills: 0, soldiers: 0, tanks: 0, bosses: 0, squadKills: 0, weapon: {}, grenades: 0, minesPlaced: 0, dronesDown: 0, deaths: 0, squadLost: 0, wavesCleared: 0, breached: 0, levelsWon: 0, levelsPlayed: 0, time: 0 });
  function readJson(key) {
    try {
      return JSON.parse(localStorage.getItem(key) || "null");
    } catch (e) {
      return null;
    }
  }
  function writeJson(key, v) {
    try {
      localStorage.setItem(key, JSON.stringify(v));
    } catch (e) {}
  }
  const SET_KEY = "defender-hold-the-line.settings";
  const GFX_DEF = { ao: true, shadows: 2, clouds: true, detail: true, res: 1, veg: 1 };
  const SETTINGS = Object.assign({ sens: 1, padSens: 1, invertY: false }, readJson(SET_KEY) || {});
  SETTINGS.gfx = Object.assign({}, GFX_DEF, SETTINGS.gfx || {});
  const gfx = SETTINGS.gfx;
  const saveSettings = () => writeJson(SET_KEY, SETTINGS);
  let STATS = Object.assign(newStats(), readJson(STAT_KEY) || {});
  STATS.weapon = Object.assign({}, STATS.weapon);
  let statSaveT = 15;
  const saveStats = () => writeJson(STAT_KEY, STATS);
  window.addEventListener("pagehide", saveStats);
  // progress: which levels are beaten (any order) and the player's kills per level
  const PROG = Object.assign({ done: [], best: {}, total: {}, victory: false }, readJson(PROG_KEY) || {});
  if (!Array.isArray(PROG.done)) PROG.done = [];
  { const old = readJson(PROG_KEY); if (old && typeof old.cleared === "number") for (let i = 0; i < old.cleared; i++) if (!PROG.done.includes(i)) PROG.done.push(i); }
  const saveProg = () => writeJson(PROG_KEY, PROG);

  // ---------------------------------------------------------------- renderer
  const canvas = $("view");
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  const pixelRatio = () => Math.min(window.devicePixelRatio || 1, 2) * gfx.res;
  renderer.setPixelRatio(pixelRatio());
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  // ground-hugging fog: the normal linear fog stays, and mist is added that is thicker low down and with distance
  // (valleys, the stream, hollows hold haze). Its strength follows the theme's fog distance, so no per-level setup.
  {
    const C = THREE.ShaderChunk;
    C.fog_pars_vertex = C.fog_pars_vertex.replace("varying float vFogDepth;", "varying float vFogDepth; varying float vFogWY;");
    C.fog_vertex = C.fog_vertex.replace("vFogDepth = - mvPosition.z;", "vFogDepth = - mvPosition.z; vFogWY = (transpose(mat3(viewMatrix)) * mvPosition.xyz + cameraPosition).y;");
    C.fog_pars_fragment = C.fog_pars_fragment.replace("varying float vFogDepth;", "varying float vFogDepth; varying float vFogWY;");
    C.fog_fragment = C.fog_fragment.replace("gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );", `
		#ifndef FOG_EXP2
		float gfK = clamp((230.0 - fogFar) / 230.0, 0.0, 1.0) * 0.65;
		float gf = (1.0 - exp(-vFogDepth * 0.02)) * exp(-max(vFogWY - 0.6, 0.0) * 0.16) * gfK;
		fogFactor = clamp(fogFactor + (1.0 - fogFactor) * gf, 0.0, 1.0);
		#endif
		gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );`);
  }
  // surface detail: every standard material (props, soldiers, vehicles ...) gets blotchy, scuffed roughness that follows the
  // object, so surfaces stop looking uniformly plastic. DETU turns it on / off live (settings -> Surface detail).
  const DETU = { value: 1 };
  // grime and wear: splashed mud near the ground, rain streaks, soot, chipped paint on metal, and scorching around blasts.
  const GRIMEU = { value: 1 }, DIRTU = { value: new THREE.Color(0.24, 0.18, 0.11) };
  const BLASTU = { value: Array.from({ length: 12 }, () => new THREE.Vector4(0, 0, 0, 0)) };
  let blastI = 0;
  // terrain height lookup for the shaders (so 'near the ground' means above the real ground, not y = 0); filled in buildTerrainMesh
  const TERRU = { value: new THREE.DataTexture(new Float32Array(1), 1, 1, THREE.RedFormat, THREE.FloatType) }, TERRB = { value: new THREE.Vector4(0, 0, 1, 1) };
  TERRU.value.needsUpdate = true;
  const addBlastMark = (x, y, z, r) => { BLASTU.value[blastI++ % 12].set(x, y, z, r); };
  const BLAST_GLSL = `uniform vec4 uBlast[12];
float scorchAt(vec3 wp, float nz){ float s = 0.0;
  for (int i = 0; i < 12; i++) { vec4 b = uBlast[i]; if (b.w > 0.0) { float d = length(wp - b.xyz) + (nz - 0.5) * b.w * 0.7; s = max(s, 1.0 - smoothstep(b.w * 0.3, b.w * 1.15, d)); } }
  return s; }`;
  THREE.Material.prototype.onBeforeCompile = function (sh) {
    if (!this.isMeshStandardMaterial || this.transparent || this.roughness < 0.2) return;
    sh.uniforms.uDet = DETU; sh.uniforms.uGrime = GRIMEU; sh.uniforms.uDirt = DIRTU; sh.uniforms.uBlast = BLASTU; sh.uniforms.uTerr = TERRU; sh.uniforms.uTB = TERRB;
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vObjP; varying vec3 vGWP; varying vec3 vGWN;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>
vObjP = transformed;
{ vec4 gp = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
  gp = instanceMatrix * gp;
#endif
  vGWP = (modelMatrix * gp).xyz; vGWN = mat3(modelMatrix) * objectNormal; }`);
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>
varying vec3 vObjP; varying vec3 vGWP; varying vec3 vGWN; uniform float uDet, uGrime; uniform vec3 uDirt; float gChip = 0.0, gScorch = 0.0;
uniform sampler2D uTerr; uniform vec4 uTB;
float terrH(vec2 xz){ vec2 f = clamp(xz - uTB.xy, vec2(0.0), uTB.zw - 1.001); ivec2 i = ivec2(f); vec2 t = f - vec2(i);
  return mix(mix(texelFetch(uTerr, i, 0).r, texelFetch(uTerr, i + ivec2(1, 0), 0).r, t.x), mix(texelFetch(uTerr, i + ivec2(0, 1), 0).r, texelFetch(uTerr, i + ivec2(1, 1), 0).r, t.x), t.y); }
${BLAST_GLSL}
float sh3(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float sn3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(sh3(i), sh3(i + vec3(1, 0, 0)), f.x), mix(sh3(i + vec3(0, 1, 0)), sh3(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(sh3(i + vec3(0, 0, 1)), sh3(i + vec3(1, 0, 1)), f.x), mix(sh3(i + vec3(0, 1, 1)), sh3(i + vec3(1, 1, 1)), f.x), f.y), f.z); }`)
      .replace("#include <color_fragment>", `#include <color_fragment>
{
  float gk = uDet * uGrime;
  vec3 wp = vGWP, wn = normalize(vGWN);
  float vert = 1.0 - abs(wn.y);
  gScorch = scorchAt(wp, sn3(wp * 2.1)) * uDet;
#ifndef USE_INSTANCING
  float nz = sn3(vec3(wp.x * 3.1, wp.y * 5.0, wp.z * 3.1)), nz2 = sn3(wp * 11.0);
  float hg = wp.y - terrH(wp.xz);
  float sp = (1.0 - smoothstep(0.0, 1.3, hg + (nz - 0.5) * 0.6)) * (0.4 + 0.6 * vert); // splashed mud, ragged top edge
  diffuseColor.rgb = mix(diffuseColor.rgb, uDirt * (0.55 + 0.9 * nz2), sp * 0.85 * gk);
  float st = smoothstep(0.48, 0.82, sn3(vec3(wp.x * 5.0 + wp.z * 5.0, wp.y * 0.26, wp.x * 0.6 - wp.z * 0.6))); // rain streaks run down walls
  diffuseColor.rgb *= 1.0 - st * vert * 0.55 * gk * (1.0 - metalness * 0.6);
  float sb = smoothstep(0.56, 0.82, sn3(wp * 0.65 + 3.0)) * vert; // soot blotches
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.32, 0.3, 0.28), sb * 0.65 * gk);
  float ch = smoothstep(0.7, 0.76, sn3(vObjP * 11.0)) * smoothstep(0.3, 0.6, sn3(vObjP * 1.9)) * smoothstep(0.25, 0.55, metalness); // chipped paint on metal
  gChip = ch * gk;
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.5, 0.49, 0.47), gChip * 0.85);
#endif
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.035, 0.03, 0.026), gScorch * 0.85);
}`)
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
{
  float bl = sn3(vObjP * 2.3), gr = sn3(vObjP * 13.0), wr = smoothstep(0.6, 0.85, sn3(vObjP * 1.3 + 7.0));
  float m = 0.55 + metalness; // metal shows scuffs and burnished patches more
  roughnessFactor = clamp(roughnessFactor + uDet * (((bl - 0.5) * 0.42 + (gr - 0.5) * 0.22) * m - wr * 0.2 * m), 0.1, 1.0);
  roughnessFactor = mix(mix(roughnessFactor, 0.35, gChip), 0.95, gScorch);
}`);
  };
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
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.04;
  Object.assign(sun.shadow.camera, { left: -46, right: 46, top: 46, bottom: -46, near: 10, far: 300 }); // near cascade: crisp
  scene.add(sun, sun.target);
  // far cascade: a second light with a wide, coarser shadow box. Sunlight is split between the two, so close up both shadow
  // (full dark, sharp) and beyond the near box only the far one does (a softer, lighter shadow that fades the shadow range out).
  const sunFar = new THREE.DirectionalLight(0xfff0d0, 0);
  sunFar.castShadow = true;
  sunFar.shadow.mapSize.set(2048, 2048);
  Object.assign(sunFar.shadow.camera, { left: -190, right: 190, top: 190, bottom: -190, near: 10, far: 520 });
  sunFar.shadow.bias = -0.0009;
  sunFar.shadow.normalBias = 0.12;
  scene.add(sunFar, sunFar.target);
  const _sd = new THREE.Vector3();
  function sunDirVec() { // unit vector from the ground toward the sun; elevation / azimuth come from the theme
    const el = ((TH.sunEl === undefined ? 62 : TH.sunEl) * Math.PI) / 180, az = TH.sunAz === undefined ? -0.98 : TH.sunAz;
    return _sd.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
  }
  function placeSun() {
    const d = sunDirVec();
    for (const L of [sun, sunFar]) {
      L.position.set(player.x + d.x * 130, d.y * 130, player.z + d.z * 130);
      L.target.position.set(player.x, 0, player.z);
    }
  }
  function setSun(hex, k) {
    sun.color.setHex(hex); sunFar.color.setHex(hex);
    sun.intensity = k * 0.64; sunFar.intensity = k * 0.36;
  }

  // sky dome: vertical gradient, horizon haze, sun glow and a drifting cloud deck (all driven by the theme)
  const skyGeo = new THREE.SphereGeometry(1200, 32, 20);
  const SKYU = {
    uTop: { value: new THREE.Color(0x3f78c4) }, uHor: { value: new THREE.Color(0xc9dcec) }, uSun: { value: new THREE.Vector3(0, 1, 0) },
    uSunCol: { value: new THREE.Color(0xfff0d0) }, uGlow: { value: 1 }, uCloud: { value: 0.4 }, uCloudCol: { value: new THREE.Color(0xffffff) }, uTime: { value: 0 }
  };
  const skyMesh = new THREE.Mesh(skyGeo, new THREE.ShaderMaterial({
    uniforms: SKYU, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: "varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `varying vec3 vDir; uniform vec3 uTop, uHor, uSun, uSunCol, uCloudCol; uniform float uGlow, uCloud, uTime;
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * vn(p); p = p * 2.07 + 11.3; a *= 0.5; } return s; }
void main(){
  vec3 d = normalize(vDir);
  float h = clamp(d.y, 0.0, 1.0);
  vec3 col = mix(uHor, uTop, pow(h, 0.5));
  float sd = max(dot(d, uSun), 0.0);
  col += uSunCol * (pow(sd, 90.0) * 1.2 + pow(sd, 7.0) * 0.28) * uGlow;
  // cloud deck projected on a plane: fine detail near the zenith, compressed toward the horizon
  vec2 cp = d.xz / (d.y + 0.16) * 0.55 + vec2(uTime * 0.006, uTime * 0.002);
  float n = fbm(cp) * 0.7 + fbm(cp * 2.6 + 3.0) * 0.3;
  float cov = smoothstep(1.0 - uCloud, 1.0 - uCloud + 0.28, n) * smoothstep(0.0, 0.2, d.y);
  float lit = clamp(0.62 + (n - 0.5) * 1.0 + pow(sd, 3.0) * 0.4, 0.35, 1.15); // brighter tops, darker bellies
  vec3 cc = uCloudCol * lit * mix(vec3(1.0), uHor * 1.25, 0.25);
  col = mix(col, cc, cov * (0.55 + 0.4 * uCloud));
  col = mix(col, uHor, pow(1.0 - h, 5.0) * 0.55); // haze band at the horizon
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`
  }));
  skyMesh.name = "sky";
  skyMesh.onBeforeRender = () => { SKYU.uTime.value = performance.now() / 1000; };
  scene.add(skyMesh);
  function paintSky(topHex, horHex) {
    SKYU.uTop.value.set(topHex);
    SKYU.uHor.value.set(horHex);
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

  THEMES.road = Object.assign({}, THEMES.field, { // overcast grey day
    fog: 0xa9b0b5, fogN: 28, fogF: 150, skyTop: 0x717a82, hemiSky: 0xb9c1c8, hemiGround: 0x4a5a38, hemiI: 1.3, sunC: 0xe4e8ee, sunI: 0.95, exposure: 1.08,
    base: "#4f7a37", flowers: false, trees: 720, road: true, leaf1: 0x2b552a, leaf2: 0x34632f, hill1: 0x56704a, hill2: 0x4a6540
  });
  // sun elevation / azimuth, cloud cover and glow per level
  Object.assign(THEMES.field, { rough: 0.92, wet: 0.15, sunEl: 34, sunAz: -0.9, cloud: 0.5, glow: 1.0, cloudCol: 0xffffff, ibl: 0.7 });
  Object.assign(THEMES.mud, { rough: 0.7, wet: 0.7, sunEl: 58, sunAz: -0.9, cloud: 1.0, glow: 0.0, cloudCol: 0x9aa3a8, ibl: 0.7 });
  Object.assign(THEMES.night, { rough: 0.9, wet: 0.2, sunEl: 48, sunAz: -0.9, cloud: 0.0, glow: 0.0, cloudCol: 0x202a3a, ibl: 0 });
  Object.assign(THEMES.snow, { rough: 0.6, wet: 0.0, sunEl: 24, sunAz: -0.9, cloud: 0.85, glow: 0.35, cloudCol: 0xe6edf4, ibl: 0.7 });
  Object.assign(THEMES.road, { rough: 0.9, wet: 0.35, sunEl: 56, sunAz: -0.9, cloud: 1.0, glow: 0.0, cloudCol: 0xaeb5bb, ibl: 0.7 });
  let TH = THEMES.field;
  // night sky: stars + moon, and a pool of point lights so gunfire visibly lights the ground
  let nvOn = false; // night-vision goggles
  const starGeo = new THREE.BufferGeometry();
  {
    const sp = new Float32Array(900 * 3);
    for (let i = 0; i < 900; i++) {
      const a = rnd(0, Math.PI * 2), y = rnd(0.08, 1), r = Math.sqrt(1 - y * y) * 650;
      sp[i * 3] = Math.cos(a) * r; sp[i * 3 + 1] = y * 650; sp[i * 3 + 2] = Math.sin(a) * r;
    }
    starGeo.setAttribute("position", new THREE.BufferAttribute(sp, 3));
  }
  const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xdfe8ff, size: 2.2, sizeAttenuation: false, fog: false, depthWrite: false }));
  stars.frustumCulled = false;
  stars.visible = false;
  scene.add(stars);
  const moon = new THREE.Mesh(new THREE.SphereGeometry(16, 16, 12), new THREE.MeshBasicMaterial({ color: 0xe8eeff, fog: false }));
  moon.visible = false;
  scene.add(moon);
  const flashLights = [];
  for (let i = 0; i < 6; i++) {
    const l = new THREE.PointLight(0xffd9a0, 0, 32, 2);
    flashLights.push(l);
  }
  let flashLi = 0;

  function applyTheme(th) {
    TH = th;
    GRIMEU.value = th.mud ? 1.5 : th.snow ? 0.8 : 1;
    DIRTU.value.setRGB(...(th.mud ? [0.2, 0.13, 0.08] : th.snow ? [0.3, 0.28, 0.25] : [0.24, 0.18, 0.11]));
    const nv = nvOn && th.night, heat = heatOn && th.night;
    scene.fog.color.setHex(heat ? 0x0b0b0b : nv ? 0x071a0a : th.fog);
    const FOGK = th.night ? 1 : 1.28; // daytime levels: slightly clearer air (night keeps its close, dark fog)
    scene.fog.near = heat ? 25 : nv ? 12 : th.fogN * FOGK;
    scene.fog.far = heat ? 210 : nv ? 165 : th.fogF * FOGK;
    paintSky(heat ? 0x060606 : nv ? 0x0b2a10 : th.skyTop, heat ? 0x0e0e0e : nv ? 0x0d3314 : th.fog);
    hemi.color.setHex(nv ? 0xffffff : th.hemiSky);
    hemi.groundColor.setHex(nv ? 0x9a9a9a : th.hemiGround);
    hemi.intensity = nv ? 2.3 : th.hemiI * (1 - 0.4 * (th.ibl || 0)); // the sky environment now supplies part of the ambient light
    scene.environment = th.ibl && !nv && !heat ? skyEnv() : null;
    SKYU.uSun.value.copy(sunDirVec());
    SKYU.uSunCol.value.set(th.sunC);
    SKYU.uGlow.value = nv || heat ? 0 : th.glow || 0;
    SKYU.uCloud.value = nv || heat || !gfx.clouds ? 0 : th.cloud || 0;
    SKYU.uCloudCol.value.set(th.cloudCol || 0xffffff);
    setSun(th.sunC, nv ? 0.5 : th.sunI);
    renderer.toneMappingExposure = nv ? 1.35 : th.exposure;
    rain.visible = !!th.rain;
    snow.visible = !!th.snow;
    stars.visible = !!th.night && !nv && !heat;
    moon.visible = !!th.night && !nv && !heat;
    for (const l of flashLights) {
      if (th.night && !l.parent) scene.add(l);
      else if (!th.night && l.parent) scene.remove(l);
    }
  }

  // ---- vision modes (night level): 0 normal · 1 night vision (light amplification, green) · 2 thermal
  let heatOn = false;
  // in night vision enemies get a faint flat tint so they read a little better, without glowing
  const NV_GLOW = new THREE.MeshBasicMaterial({ color: 0x4a4a4a, fog: false });
  // thermal palette: bodies hot (white / light grey), gear and vehicles warm, the world cold and dark
  const HEAT = {
    hot: new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false }),
    warm: new THREE.MeshBasicMaterial({ color: 0xb8b8b8, fog: false }),
    gear: new THREE.MeshBasicMaterial({ color: 0x5a5a5a, fog: false }),
    corpse: new THREE.MeshBasicMaterial({ color: 0x8e8e8e, fog: false }),
    veh: new THREE.MeshBasicMaterial({ color: 0x9a9a9a, fog: false }),
    wreck: new THREE.MeshBasicMaterial({ color: 0x585858, fog: false }),
    // night-level snipers wear thermal-masking cloaks: barely warmer than the ground, and they fade into the
    // thermal haze with distance instead of glowing at any range
    cloak: new THREE.MeshBasicMaterial({ color: 0x484848 }),
    cloakFace: new THREE.MeshBasicMaterial({ color: 0x777777 })
  };
  const SKIN_HEX = 0xd2a679;
  function heatUnitMat(u, m) {
    if (u.def && u.def.vehicle) return u.alive ? HEAT.veh : HEAT.wreck;
    if (!u.alive) return HEAT.corpse;
    if (u.def && u.def.sniper && LEVEL.night) return !m.map && m.color && m.color.getHex() === SKIN_HEX ? HEAT.cloakFace : HEAT.cloak;
    if (m.userData && m.userData.heat) return HEAT[m.userData.heat];
    const c = m.color;
    if (!m.map && c && c.getHex() === SKIN_HEX) return HEAT.hot; // faces
    if (m.map) return HEAT.warm; // uniforms, helmets, packs (textured)
    if (c && c.r + c.g + c.b < 0.45) return HEAT.gear; // rifles, boots, goggles
    return HEAT.warm;
  }
  function setUnitMats(u, fn) {
    u.model.root.traverse((o) => {
      if (!o.isMesh) return;
      if (o.userData.origMat) {
        o.material = o.userData.origMat;
        o.userData.origMat = null;
      }
      const m = fn && fn(o.material);
      if (m) {
        o.userData.origMat = o.material;
        o.material = m;
      }
    });
  }
  function applyVision(u) {
    if (!u.model) return;
    if (heatOn) {
      setUnitMats(u, (m) => heatUnitMat(u, m));
      if (u.eyes) u.eyes.visible = false;
    } else if (nvOn && u.team === "enemy" && u.alive) {
      if (u.def.sniper) { // snipers stay dark in night vision: only their eyes show
        setUnitMats(u, null);
        if (u.eyes) u.eyes.visible = true;
      } else setUnitMats(u, () => NV_GLOW);
    } else {
      setUnitMats(u, null);
      if (u.eyes) u.eyes.visible = false;
    }
  }
  // the static world goes cold in thermal (alpha-tested foliage keeps its cut-out shape)
  const heatWorldCache = new Map();
  function heatWorldMat(m) {
    if (!heatWorldCache.has(m.uuid)) {
      const c = m.color ? m.color : new THREE.Color(0.3, 0.3, 0.3);
      const v = 0.026 + (c.r + c.g + c.b) * 0.01;
      heatWorldCache.set(m.uuid, new THREE.MeshBasicMaterial({ color: new THREE.Color(v, v, v), map: m.alphaTest ? m.map : null, alphaTest: m.alphaTest || 0, side: m.side, transparent: !!m.transparent, opacity: m.opacity }));
    }
    return heatWorldCache.get(m.uuid);
  }
  function setWorldHeat(on) {
    worldGroup.traverse((o) => {
      if (!o.isMesh) return;
      if (on && !o.userData.coldMat) {
        o.userData.coldMat = o.material;
        o.material = Array.isArray(o.material) ? o.material.map(heatWorldMat) : heatWorldMat(o.material);
      } else if (!on && o.userData.coldMat) {
        o.material = o.userData.coldMat;
        o.userData.coldMat = null;
      }
    });
  }
  // fire, flashes and tracers burn white in thermal
  function hc(color) {
    if (!heatOn) return color;
    const r = (color >> 16) & 255, g = (color >> 8) & 255, b = color & 255;
    return r > 150 && r >= b ? 0xffffff : color;
  }
  const NV_FILTER = "grayscale(1) sepia(1) hue-rotate(78deg) saturate(4) brightness(1.2) contrast(1.15)";
  const HEAT_FILTER = "grayscale(1) contrast(1.35) brightness(1.05) blur(0.5px)";
  const VISION_NAMES = ["NORMAL", "NIGHT VISION", "THERMAL"];
  function visionMode() {
    return heatOn ? 2 : nvOn ? 1 : 0;
  }
  function setVision(mode) {
    mode = LEVEL.night ? mode : 0;
    const nv = mode === 1, heat = mode === 2;
    if (nv === nvOn && heat === heatOn) return;
    nvOn = nv;
    heatOn = heat;
    $("nv").classList.toggle("hidden", !nv && !heat);
    $("nv").classList.toggle("heat", heat);
    setWorldHeat(heat);
    applyTheme(TH);
    for (const u of [...G.enemies, ...G.friends, ...G.corpses]) applyVision(u);
    if (player.model) applyVision(player);
    syncFilter();
  }
  function toggleNV() {
    if (G.mode !== "playing" || !LEVEL.night || G.piloting) return;
    const m = (visionMode() + 1) % 3;
    setVision(m);
    msg(`VISION: ${VISION_NAMES[m]}`, 1.2);
    sfx(m ? "nvOn" : "nvOff", { vol: 1 });
  }

  // -------------------------------------------------------------- materials
  const matCache = new Map();
  // ---- procedural textures (canvas-generated, baked from the base colour; no image files)
  let _seed = 1337;
  const srnd = () => ((_seed = (_seed * 16807) % 2147483647) / 2147483647);
  const texCache = new Map();
  const derivedCache = new Map();
  const shade = (hex, f) => {
    const r = Math.min(255, ((hex >> 16) & 255) * f), g = Math.min(255, ((hex >> 8) & 255) * f), b = Math.min(255, (hex & 255) * f);
    return `rgb(${r | 0},${g | 0},${b | 0})`;
  };
  function grain(ctx, n, size, amt) {
    for (let i = 0; i < n; i++) {
      const v = srnd() > 0.5 ? 255 : 0;
      ctx.fillStyle = `rgba(${v},${v},${v},${srnd() * amt})`;
      ctx.fillRect(srnd() * size, srnd() * size, 1 + srnd() * 1.5, 1 + srnd() * 1.5);
    }
  }
  function makeTex(kind, color) {
    const S = 128, R = 2; // designed in 128 units, rendered at 256 px
    const c = document.createElement("canvas");
    c.width = c.height = S * R;
    const x = c.getContext("2d");
    x.scale(R, R);
    x.fillStyle = shade(color, 1);
    x.fillRect(0, 0, S, S);
    if (kind === "pixel") { // digital (pixel) camo: blocky clusters in four tones, tiles seamlessly
      const cell = 4, n = S / cell, TAU = Math.PI * 2;
      const pal = [shade(color, 0.55), shade(color, 1.0), shade(0x8c8a62, 1), shade(0x4c3d2b, 1)];
      const ph = [srnd() * 6, srnd() * 6, srnd() * 6, srnd() * 6];
      for (let gy = 0; gy < n; gy++) for (let gx = 0; gx < n; gx++) {
        const v = Math.sin((gx * TAU * 3) / n + ph[0]) * Math.cos((gy * TAU * 2) / n + ph[1]) + 0.8 * Math.sin(((gx + gy) * TAU * 2) / n + ph[2]) + 0.5 * Math.cos(((gx - gy) * TAU * 5) / n + ph[3]) + (srnd() - 0.5) * 1.3;
        x.fillStyle = pal[v < -0.8 ? 3 : v < 0.05 ? 1 : v < 0.85 ? 0 : 2];
        x.fillRect(gx * cell, gy * cell, cell, cell);
      }
      x.fillStyle = "rgba(0,0,0,0.12)"; // fabric weave
      for (let i = 0; i < S; i += 2) x.fillRect(0, i, S, 0.5);
    } else if (kind === "camo") {
      for (let i = 0; i < 26; i++) {
        x.fillStyle = shade(color, [0.55, 0.75, 1.25, 1.4][i % 4]);
        x.beginPath();
        const cx = srnd() * S, cy = srnd() * S;
        for (let a = 0; a < 7; a++) {
          const ang = (a / 7) * Math.PI * 2, r = 9 + srnd() * 16;
          x[a ? "lineTo" : "moveTo"](cx + Math.cos(ang) * r * 1.4, cy + Math.sin(ang) * r);
        }
        x.fill();
      }
      grain(x, 700, S, 0.18);
    } else if (kind === "fabric") {
      x.strokeStyle = "rgba(0,0,0,0.22)";
      for (let i = 0; i < S; i += 4) {
        x.beginPath(); x.moveTo(i, 0); x.lineTo(i, S); x.stroke();
        x.beginPath(); x.moveTo(0, i); x.lineTo(S, i); x.stroke();
      }
      grain(x, 900, S, 0.2);
    } else if (kind === "metal") {
      x.strokeStyle = "rgba(0,0,0,0.55)";
      x.lineWidth = 2;
      x.strokeRect(2, 2, S - 4, S - 4);
      x.beginPath(); x.moveTo(S / 2, 2); x.lineTo(S / 2, S - 2); x.stroke();
      x.fillStyle = "rgba(255,255,255,0.35)";
      for (const [px, py] of [[10, 10], [S - 10, 10], [10, S - 10], [S - 10, S - 10], [S / 2 - 8, 10], [S / 2 + 8, S - 10]]) x.fillRect(px - 1.5, py - 1.5, 3, 3);
      for (let i = 0; i < 14; i++) { // scratches / grime
        x.strokeStyle = srnd() > 0.5 ? "rgba(255,255,255,0.18)" : "rgba(0,0,0,0.25)";
        x.lineWidth = 1;
        x.beginPath(); const sx = srnd() * S, sy = srnd() * S; x.moveTo(sx, sy); x.lineTo(sx + (srnd() - 0.5) * 40, sy + (srnd() - 0.5) * 14); x.stroke();
      }
      grain(x, 800, S, 0.2);
    } else if (kind === "wood") {
      for (let i = 0; i < 4; i++) {
        x.fillStyle = shade(color, 0.85 + srnd() * 0.3);
        x.fillRect(0, (i * S) / 4, S, S / 4);
        x.strokeStyle = "rgba(0,0,0,0.5)";
        x.lineWidth = 2;
        x.beginPath(); x.moveTo(0, (i * S) / 4); x.lineTo(S, (i * S) / 4); x.stroke();
        for (let k = 0; k < 7; k++) {
          x.strokeStyle = `rgba(0,0,0,${0.08 + srnd() * 0.12})`;
          x.lineWidth = 1;
          const yy = (i * S) / 4 + srnd() * (S / 4);
          x.beginPath(); x.moveTo(0, yy); x.bezierCurveTo(S * 0.3, yy + 3, S * 0.6, yy - 3, S, yy); x.stroke();
        }
      }
    } else if (kind === "brick") {
      x.fillStyle = "rgba(20,16,12,0.8)";
      x.fillRect(0, 0, S, S);
      for (let r = 0; r < 8; r++) {
        for (let b = -1; b < 5; b++) {
          x.fillStyle = shade(color, 0.7 + srnd() * 0.5);
          const bx = b * 32 + (r % 2 ? 16 : 0);
          x.fillRect(bx + 1, r * 16 + 1, 30, 14);
        }
      }
      for (let i = 0; i < 6; i++) { // soot
        x.fillStyle = `rgba(0,0,0,${0.12 + srnd() * 0.2})`;
        x.beginPath(); x.ellipse(srnd() * S, srnd() * S, 8 + srnd() * 18, 6 + srnd() * 12, 0, 0, 7); x.fill();
      }
      grain(x, 500, S, 0.25);
    } else if (kind === "sand") { // sandbag / burlap
      for (let i = 0; i < 160; i++) {
        x.strokeStyle = `rgba(${srnd() > 0.5 ? "255,255,255" : "0,0,0"},${srnd() * 0.2})`;
        x.lineWidth = 1;
        const xx = srnd() * S, yy = srnd() * S;
        x.beginPath(); x.moveTo(xx, yy); x.lineTo(xx + (srnd() - 0.5) * 14, yy + (srnd() - 0.5) * 14); x.stroke();
      }
      x.strokeStyle = "rgba(0,0,0,0.25)";
      x.strokeRect(1, 1, S - 2, S - 2);
      grain(x, 600, S, 0.2);
    } else { // grit
      grain(x, 1800, S, 0.3);
      for (let i = 0; i < 40; i++) { // pebbles / pits
        x.fillStyle = `rgba(${srnd() > 0.5 ? "255,255,255" : "0,0,0"},${0.06 + srnd() * 0.12})`;
        x.beginPath(); x.ellipse(srnd() * S, srnd() * S, 1 + srnd() * 3, 0.8 + srnd() * 2, srnd() * 3, 0, 7); x.fill();
      }
    }
    x.setTransform(1, 0, 0, 1, 0, 0); // fine full-resolution detail on every texture
    for (let i = 0; i < 2600; i++) {
      const v = srnd() > 0.5 ? 255 : 0;
      x.fillStyle = `rgba(${v},${v},${v},${srnd() * 0.09})`;
      x.fillRect(srnd() * S * R, srnd() * S * R, 1, 1);
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }
  // roughness + bump maps derived from an albedo texture: darker = rougher / lower (mortar, grain, seams), per-kind base
  const ROUGH_BASE = { brick: 0.86, grit: 0.9, sand: 0.98, wood: 0.78, fabric: 0.96, camo: 0.95, pixel: 0.95, metal: 0.6 };
  function deriveMaps(tex, kind) {
    const src = tex.image;
    if (!src || !src.getContext) return null;
    const w = src.width, h = src.height, d = src.getContext("2d").getImageData(0, 0, w, h).data;
    const rc = document.createElement("canvas"), bc = document.createElement("canvas");
    rc.width = bc.width = w; rc.height = bc.height = h;
    const rx = rc.getContext("2d"), bx = bc.getContext("2d"), ri = rx.createImageData(w, h), bi = bx.createImageData(w, h);
    const base = ROUGH_BASE[kind] === undefined ? 0.88 : ROUGH_BASE[kind];
    const lum = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) {
      const l = (d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11) / 255;
      lum[i] = l;
      const r = clamp(base + (0.5 - l) * 0.5, 0.25, 1) * 255;
      ri.data[i * 4] = ri.data[i * 4 + 1] = ri.data[i * 4 + 2] = r; ri.data[i * 4 + 3] = 255;
    }
    // height = soft blur (broad relief: bricks, planks, plates) + a little raw grain; then a wrapped Sobel gives a tangent-space normal map
    const ht = new Float32Array(w * h), at = (x, y) => lum[((y + h) % h) * w + ((x + w) % w)];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let a = 0; for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) a += at(x + k, y + j);
      ht[y * w + x] = a / 9 * 0.7 + lum[y * w + x] * 0.3;
    }
    const hat = (x, y) => ht[((y + h) % h) * w + ((x + w) % w)];
    const NS = { brick: 3.2, grit: 2.6, sand: 1.6, wood: 2.4, fabric: 1.7, camo: 1.1, metal: 1.8 }[kind] || 2;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const dx = (hat(x + 1, y - 1) + 2 * hat(x + 1, y) + hat(x + 1, y + 1)) - (hat(x - 1, y - 1) + 2 * hat(x - 1, y) + hat(x - 1, y + 1));
      const dy = (hat(x - 1, y + 1) + 2 * hat(x, y + 1) + hat(x + 1, y + 1)) - (hat(x - 1, y - 1) + 2 * hat(x, y - 1) + hat(x + 1, y - 1));
      let nx = -dx * NS, ny = dy * NS, nz = 1; const il = 1 / Math.hypot(nx, ny, nz);
      const o = (y * w + x) * 4;
      bi.data[o] = (nx * il * 0.5 + 0.5) * 255; bi.data[o + 1] = (ny * il * 0.5 + 0.5) * 255; bi.data[o + 2] = (nz * il * 0.5 + 0.5) * 255; bi.data[o + 3] = 255;
    }
    rx.putImageData(ri, 0, 0); bx.putImageData(bi, 0, 0);
    const mk = (c) => { const t = new THREE.CanvasTexture(c); t.wrapS = tex.wrapS; t.wrapT = tex.wrapT; t.repeat.copy(tex.repeat); return t; };
    return { rough: mk(rc), normal: mk(bc) };
  }
  function mat(color, o) {
    const k = color + (o ? JSON.stringify(o) : "");
    if (!matCache.has(k)) {
      let opts = o, map = null;
      if (o && o.tex) {
        const tk = o.tex + color;
        if (!texCache.has(tk)) texCache.set(tk, makeTex(o.tex, color));
        map = texCache.get(tk);
        opts = Object.assign({}, o);
        delete opts.tex;
        opts.map = map;
        opts.color = 0xffffff;
        if (o.tex !== "pixel") {
          const dm = (derivedCache.has(tk) ? derivedCache : derivedCache.set(tk, deriveMaps(map, o.tex))).get(tk);
          if (dm) { opts.roughnessMap = dm.rough; opts.normalMap = dm.normal; opts.normalScale = new THREE.Vector2(1, 1); opts.userData = { det: dm }; }
        }
      }
      const ud = opts && opts.userData; if (ud) { opts = Object.assign({}, opts); delete opts.userData; }
      const nm = new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.85, metalness: 0.05, flatShading: true }, opts));
      if (ud) nm.userData.det = ud.det;
      if (!gfx.detail && nm.userData.det) { nm.roughnessMap = null; nm.normalMap = null; }
      matCache.set(k, nm);
    }
    return matCache.get(k);
  }
  const FLAG_MAT = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.8 });
  // the flag sways: a ripple runs from the pole out to the free edge (bigger toward the edge), plus a slower flutter
  const flagTime = { value: 0 };
  FLAG_MAT.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = flagTime;
    sh.vertexShader = "uniform float uTime;\n" + sh.vertexShader
      .replace("#include <beginnormal_vertex>", `#include <beginnormal_vertex>
        float fu = clamp((position.x - 0.1) / 4.2, 0.0, 1.0);
        float fph = fu * 6.5 - uTime * 3.0 + position.y * 0.35;
        float fdz = (cos(fph) * 6.5 * 0.15 * fu + sin(fph) * 0.15) / 4.2;
        objectNormal = normalize(objectNormal + vec3(-fdz, 0.0, 0.0));`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        float fw = sin(fph) * 0.15 * fu + sin(fu * 3.5 + position.y * 1.2 - uTime * 1.7) * 0.06 * fu;
        transformed.z += fw;
        transformed.x -= abs(fw) * 0.12 * fu;
        transformed.y += sin(fph * 0.5 + 1.0) * 0.025 * fu;`);
  };
  const LAMP_MAT = new THREE.MeshBasicMaterial({ vertexColors: true });
  const geoCache = new Map();
  // prop-rig helpers (fall back to the old boxes if prop-rig.js is missing)
  const propMeshCache = new Map();
  function propMesh(key, make, m, x = 0, y = 0, z = 0, shadow = true) {
    if (!propMeshCache.has(key)) propMeshCache.set(key, make());
    const o = new THREE.Mesh(propMeshCache.get(key), m || PropRig.mat);
    o.position.set(x, y, z);
    o.castShadow = shadow;
    o.receiveShadow = true;
    return o;
  }
  let rubbleN = 0;
  function rubbleBlock(sx, sy, sz, m, x, y, z) {
    if (!window.PropRig) return mesh(box(sx, sy, sz), m, x, y, z);
    const o = propMesh("rub" + (rubbleN++ % 6), () => PropRig.rubbleGeo(rubbleN), m, x, y, z);
    o.scale.set(sx * 1.6, sy * 1.7, sz * 1.6);
    return o;
  }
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
    const N = 512, k = N / 256;
    c.width = c.height = N;
    const x = c.getContext("2d");
    x.fillStyle = th.base;
    x.fillRect(0, 0, N, N);
    for (let i = 0; i < 2600 * k * k; i++) {
      x.fillStyle = th.speckle[(Math.random() * th.speckle.length) | 0];
      const s = (1 + Math.random() * 3) * (k * 0.75);
      x.globalAlpha = 0.35 + Math.random() * 0.45;
      x.beginPath();
      x.ellipse(Math.random() * N, Math.random() * N, s * 0.7, s * (0.5 + Math.random() * 1.2), Math.random() * 3, 0, 7);
      x.fill();
      x.globalAlpha = 1;
    }
    if (th.tallGrass || th.mud) { // short grass blades
      x.lineWidth = 1;
      for (let i = 0; i < 9000; i++) {
        const bx = Math.random() * N, by = Math.random() * N, h = 3 + Math.random() * 6;
        x.strokeStyle = th.speckle[(Math.random() * th.speckle.length) | 0];
        x.beginPath(); x.moveTo(bx, by); x.lineTo(bx + (Math.random() - 0.5) * 3, by - h); x.stroke();
      }
    }
    for (let i = 0; i < 1400; i++) { // fine light / shadow grain
      x.fillStyle = Math.random() < 0.5 ? "rgba(0,0,0,.18)" : "rgba(255,255,255,.1)";
      x.fillRect(Math.random() * N, Math.random() * N, 1, 1);
    }
    if (th.flowers) {
      for (let i = 0; i < 240; i++) {
        x.fillStyle = Math.random() < 0.5 ? "#d9d36a" : "#e8e8e0";
        x.fillRect(Math.random() * N, Math.random() * N, 2.5, 2.5);
      }
    } else if (th.mud) {
      for (let i = 0; i < 160; i++) {
        x.fillStyle = "rgba(25,18,10,.35)";
        x.beginPath();
        x.ellipse(Math.random() * N, Math.random() * N, (2 + Math.random() * 7) * k, (1 + Math.random() * 3) * k, 0, 0, 7);
        x.fill();
      }
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(70, 100);
    t.userData.groundTex = true;
    t.anisotropy = renderer.capabilities.getMaxAnisotropy();
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  // seamless fractal bump texture (fine relief on the ground) and a shader patch that adds world-space colour
  // breakup (no visible tiling), rocky slopes and fine grain to the ground materials
  let _bumpTex = null;
  function groundBump() {
    if (_bumpTex) return _bumpTex;
    const N = 256, c = document.createElement("canvas");
    c.width = c.height = N;
    const x = c.getContext("2d"), img = x.createImageData(N, N);
    const tab = [];
    for (let o = 0; o < 5; o++) { const n = 4 << o, a = new Float32Array(n * n); for (let i = 0; i < a.length; i++) a[i] = Math.random(); tab.push([n, a]); }
    for (let py = 0; py < N; py++) for (let px = 0; px < N; px++) {
      let v = 0, amp = 0.5;
      for (const [n, a] of tab) {
        const fx = (px / N) * n, fy = (py / N) * n, ix = fx | 0, iy = fy | 0, tx = fx - ix, ty = fy - iy;
        const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
        const g = (i, j) => a[(j % n) * n + (i % n)];
        v += amp * ((g(ix, iy) * (1 - sx) + g(ix + 1, iy) * sx) * (1 - sy) + (g(ix, iy + 1) * (1 - sx) + g(ix + 1, iy + 1) * sx) * sy);
        amp *= 0.55;
      }
      const b = clamp(v * 1.35, 0, 1) * 255, o = (py * N + px) * 4;
      img.data[o] = img.data[o + 1] = img.data[o + 2] = b;
      img.data[o + 3] = 255;
    }
    x.putImageData(img, 0, 0);
    _bumpTex = new THREE.CanvasTexture(c);
    _bumpTex.wrapS = _bumpTex.wrapT = THREE.RepeatWrapping;
    _bumpTex.repeat.set(200, 310); // ~3.5 m tiles over the 700 x 1100 m map
    _bumpTex.anisotropy = 4;
    return _bumpTex;
  }
  function patchGround(m, rockAmt, grass) {
    m.bumpMap = groundBump();
    m.bumpScale = grass ? 6.5 : 3.2;
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uRock = { value: rockAmt };
      sh.uniforms.uGrass = { value: grass ? 1 : 0 };
      sh.uniforms.uDet = DETU;
      sh.uniforms.uRough = { value: TH.rough === undefined ? 0.92 : TH.rough };
      sh.uniforms.uBlast = BLASTU;
      sh.uniforms.uWet = { value: TH.wet || 0 };
      sh.uniforms.uLow = { value: TH.snow ? 0 : 1 };
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vWP; varying vec3 vWN; attribute float dig; varying float vDig;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz; vWN = normalize(mat3(modelMatrix) * objectNormal); vDig = dig;");
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", `#include <common>
varying vec3 vWP; varying vec3 vWN; varying float vDig; uniform float uRock; uniform float uGrass; uniform float uDet, uRough, uWet, uLow;
${BLAST_GLSL}
float gh21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float gvn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(gh21(i), gh21(i + vec2(1.0, 0.0)), f.x), mix(gh21(i + vec2(0.0, 1.0)), gh21(i + vec2(1.0, 1.0)), f.x), f.y); }
float gfbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * gvn(p); p *= 2.03; a *= 0.5; } return s; }`)
        .replace("#include <map_fragment>", `
#ifdef USE_MAP
{ // anti-tiling: two differently scaled / rotated samples of the ground texture, blended by a big world-space noise
  vec2 mu = vMapUv, mu2 = vec2(mu.x * 0.76 - mu.y * 0.44, mu.y * 0.76 + mu.x * 0.44) * 1.07 + vec2(0.37, 0.61);
  float bl = smoothstep(0.25, 0.75, gfbm(vWP.xz * 0.024 + 11.0));
  vec4 s1 = texture2D(map, mu), s2 = texture2D(map, mu2);
  diffuseColor *= mix(s1, s2, bl * 0.65);
  // close-range micro grain (centimetre scale) so the texture never magnifies into soft blocks; fades out before it could shimmer
  float nk = (1.0 - smoothstep(3.0, 26.0, length(vViewPosition))) * uDet;
  if (nk > 0.003) {
    float mg = gvn(vWP.xz * 53.0) * 0.5 + gvn(vWP.xz * 137.0) * 0.32 + gvn(vWP.xz * 311.0) * 0.18;
    float ms = uGrass > 0.5 ? gvn(vec2(vWP.x * 120.0, vWP.z * 28.0)) : gvn(vWP.xz * 79.0);
    diffuseColor.rgb *= 1.0 + ((mg - 0.5) * 0.7 + (ms - 0.5) * 0.45) * nk;
  }
}
#endif
{
  float n1 = gfbm(vWP.xz * 0.045), n2 = gfbm(vWP.xz * 0.33 + 7.0), n3 = gvn(vWP.xz * 2.3);
  diffuseColor.rgb *= (0.7 + 0.62 * n1) * (0.86 + 0.28 * n2) * (0.92 + 0.16 * n3);
  float sl = 1.0 - clamp(vWN.y, 0.0, 1.0);
  float rk = smoothstep(0.2, 0.42, sl + (n2 - 0.5) * 0.14) * uRock;
  vec3 rock = vec3(0.40, 0.37, 0.33) * (0.65 + 0.7 * n2);
  float stra = gvn(vec2(vWP.x * 0.5 + vWP.z * 0.4, vWP.y * 9.0)); // faint strata on steep faces
  rock *= 0.82 + 0.36 * stra;
  diffuseColor.rgb = mix(diffuseColor.rgb, rock, rk);
  float low = (1.0 - smoothstep(-0.9, 0.35, vWP.y)) * uLow; // hollows and stream banks hold moisture: darker, browner
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.6, 0.5, 0.4) + vec3(0.02, 0.012, 0.0), low * (0.45 + 0.4 * n2));
  if (uGrass > 0.5) { // grassland: blade streaks, clumps, dry patches and bare earth flecks
    float blades = gvn(vec2(vWP.x * 14.0, vWP.z * 3.0)) * 0.6 + gvn(vec2(vWP.x * 3.5 + 9.0, vWP.z * 15.0)) * 0.4;
    float fine = gvn(vWP.xz * 9.0 + 3.0), clump = gfbm(vWP.xz * 0.9 + 21.0), dry = smoothstep(0.55, 0.8, gfbm(vWP.xz * 0.07 + 40.0));
    vec3 g = diffuseColor.rgb;
    g *= 0.62 + 0.75 * blades;
    g *= 0.78 + 0.5 * clump;
    g *= 0.9 + 0.2 * fine;
    g = mix(g, g * vec3(1.35, 1.15, 0.55), dry * 0.75);
    float bare = smoothstep(0.78, 0.9, gfbm(vWP.xz * 0.5 + 77.0)) * (1.0 - rk);
    g = mix(g, vec3(0.30, 0.23, 0.15) * (0.7 + 0.6 * fine), bare * 0.7);
    diffuseColor.rgb = g;
  }
  { // trenches and crater floors: bare earth that fades in smoothly (per pixel, with a ragged organic edge)
    float dn = gvn(vWP.xz * 1.7) * 0.6 + gvn(vWP.xz * 5.3) * 0.4;
    float dm = smoothstep(0.1, 0.55, vDig + (dn - 0.5) * 0.28);
    vec3 dirt = vec3(0.30, 0.21, 0.13) * (0.62 + 0.75 * gvn(vWP.xz * 7.0)) * (0.8 + 0.4 * gvn(vWP.xz * 23.0));
    diffuseColor.rgb = mix(diffuseColor.rgb, dirt, dm);
  }
  float scg = scorchAt(vWP, gvn(vWP.xz * 1.3) * 0.6 + gvn(vWP.xz * 4.1) * 0.4) * uDet; // blast scorching
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05, 0.043, 0.036) * (0.7 + 0.6 * gvn(vWP.xz * 9.0)), scg * 0.88);
}`)
        .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
{ // world-space micro relief (pebbles, clods, ridged rock) perturbs the normal; fades out with distance so it never shimmers
  float fadeN = (1.0 - smoothstep(22.0, 85.0, length(vViewPosition))) * uDet;
  if (fadeN > 0.002) {
    vec2 p = vWP.xz;
    float slN = 1.0 - clamp(vWN.y, 0.0, 1.0), rkN = smoothstep(0.2, 0.42, slN) * uRock;
    float cl = gvn(p * 5.0) * 0.5 + gvn(p * 13.0) * 0.32 + gvn(p * 33.0) * 0.18;
    float rg = 1.0 - abs(2.0 * gvn(p * 1.7 + vWP.y) - 1.0);
    float hN = cl * (uGrass > 0.5 ? 0.45 : 0.8) + rg * rg * 1.1 * rkN + clamp(vDig, 0.0, 1.0) * gvn(p * 9.0) * 0.5;
    hN += gvn(p * 97.0) * 0.18 * (1.0 - smoothstep(2.0, 14.0, length(vViewPosition)));
    hN *= 0.11 * fadeN;
    vec3 sX = dFdx(-vViewPosition), sY = dFdy(-vViewPosition), R1 = cross(sY, normal), R2 = cross(normal, sX);
    float fD = dot(sX, R1);
    vec3 gr = sign(fD) * (dFdx(hN) * R1 + dFdy(hN) * R2);
    normal = normalize(abs(fD) * normal - gr);
  }
}`)
        .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
{ // roughness varies across the ground: damp patches and trench floors are darker and glossier, rock stays dry
  float rw = gfbm(vWP.xz * 0.11 + 3.0), rg = gvn(vWP.xz * 5.5);
  float damp = smoothstep(0.52, 0.74, rw) * uWet + clamp(vDig, 0.0, 1.0) * 0.35 * uWet;
  float sl2 = 1.0 - clamp(vWN.y, 0.0, 1.0);
  float rr = uRough + (rg - 0.5) * 0.2 - damp * 0.42 + smoothstep(0.2, 0.42, sl2) * 0.12;
  roughnessFactor = mix(roughnessFactor, clamp(rr, 0.18, 1.0), uDet);
  diffuseColor.rgb *= 1.0 - damp * 0.22 * uDet;
}`);
    };
    return m;
  }

  // ---------------------------------------------------------------- terrain
  const COVERS_FIELD = [
    [-20, -5, 6], [18, -12, 6], [-42, -22, 8], [38, -28, 8], [0, -34, 7], [-14, -52, 7],
    [24, -58, 7], [-52, -68, 6], [52, -72, 6], [4, -80, 8]
  ];
  const RUINS_FIELD = [
    { x: -58, z: -24, w: 10, d: 8, floors: 2 }, { x: -36, z: -42, w: 11, d: 8, floors: 1 }, { x: 44, z: -46, w: 10, d: 8, floors: 2 },
    { x: -10, z: -92, w: 11, d: 9, floors: 2 }, { x: 36, z: -118, w: 10, d: 8, floors: 1 }, { x: -46, z: -134, w: 11, d: 8, floors: 2 }
  ];
  const COVERS_ROAD = [[-24, -12, 6], [-36, -56, 7], [40, -50, 7], [-16, -96, 7], [38, -100, 7], [-64, -122, 6], [62, -128, 6]];
  const RUINS_ROAD = [
    { x: -54, z: -10, w: 10, d: 8, floors: 2 }, { x: 50, z: -34, w: 11, d: 8, floors: 1 }, { x: -42, z: -78, w: 10, d: 8, floors: 2 },
    { x: 48, z: -108, w: 11, d: 8, floors: 2 }, { x: -26, z: -108, w: 10, d: 8, floors: 1 }
  ];
  let COVER_SPOTS = COVERS_FIELD, RUINS = RUINS_FIELD;
  const GX0 = -100, GX1 = 100, GZ0 = -330, GZ1 = 70, GS = 1;
  const GW = (GX1 - GX0) / GS + 1, GH = (GZ1 - GZ0) / GS + 1;
  const HM = new Float32Array(GW * GH);
  const CV = new Float32Array(GW * GH); // how deeply each grid point was dug out (trenches / craters) — drawn as dirt
  const TERR = { craters: [] };
  // walkable raised surfaces (building floors, stair ramps): {minx,maxx,minz,maxz,y} or ramp {.., z0,z1,y0,y1}
  const surfaces = [];
  function surfaceY(s, z) {
    if (s.ramp) return s.y0 + (s.y1 - s.y0) * clamp((z - s.z0) / (s.z1 - s.z0), 0, 1);
    return s.y;
  }
  // highest walkable height at (x,z) that a unit whose feet are at `cur` can step onto
  function groundY(x, z, cur = -99) {
    let g = terrainY(x, z);
    for (const s of surfaces) {
      if (x < s.minx || x > s.maxx || z < s.minz || z > s.maxz) continue;
      const y = surfaceY(s, z);
      if (y > g && y <= cur + (s.ramp ? 1.0 : 0.6)) g = y; // stairs can be stepped onto from the side too
    }
    return g;
  }
  const sstep = (a, b, v) => {
    const t = clamp((v - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };
  function terrainY(x, z) {
    if (x <= GX0 || x >= GX1 - 1e-3 || z <= GZ0 || z >= GZ1 - 1e-3) return 0;
    const fx = (x - GX0) / GS, fz = (z - GZ0) / GS;
    const ix = fx | 0, iz = fz | 0, tx = fx - ix, tz = fz - iz, i = iz * GW + ix;
    return HM[i] * (1 - tx) * (1 - tz) + HM[i + 1] * tx * (1 - tz) + HM[i + GW] * (1 - tx) * tz + HM[i + GW + 1] * tx * tz;
  }
  // ---------------------------------------------------------------- Level 5: the road
  // a curved asphalt road, a shallow stream 3 m below it, an indestructible concrete bridge, woods across the far end
  const chaikin = (pts, n) => {
    for (let k = 0; k < n; k++) {
      const o = [pts[0]];
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], b = pts[i + 1];
        o.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]);
      }
      o.push(pts[pts.length - 1]);
      pts = o;
    }
    return pts;
  };
  const densify = (pts, step) => {
    const o = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
      for (let k = 0; k < n; k++) o.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
    }
    o.push(pts[pts.length - 1]);
    return o;
  };
  function polyDist(P, x, z) {
    let best = 1e18;
    for (let i = 0; i < P.length - 1; i++) {
      const ax = P[i][0], az = P[i][1], bx = P[i + 1][0], bz = P[i + 1][1], dx = bx - ax, dz = bz - az;
      const l2 = dx * dx + dz * dz, t = l2 > 0 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)) : 0;
      const ex = ax + dx * t - x, ez = az + dz * t - z, d2 = ex * ex + ez * ez;
      if (d2 < best) best = d2;
    }
    return Math.sqrt(best);
  }
  const ROAD_D = densify(chaikin([[-70, -218], [-58, -198], [-34, -172], [-12, -146], [2, -118], [9, -92], [9, -62], [9, -34], [18, -16], [30, 0], [36, 22], [37, 46]], 3), 1.5);
  const STREAM_D = densify(chaikin([[-115, -22], [-80, -26], [-45, -34], [-20, -40], [-2, -52], [9, -62], [28, -74], [52, -78], [80, -86], [115, -90]], 3), 2);
  // the same stream carried on out across the far ground until the fog swallows it (outer frame + water only;
  // the terrain grid uses STREAM_D, which already runs past both edges of the grid)
  const STREAM_FAR = densify(chaikin([[-360, -8], [-300, -20], [-240, -12], [-170, -26], [-130, -20], [-115, -22]], 3), 4).slice(0, -1)
    .concat(STREAM_D, densify(chaikin([[115, -90], [140, -96], [190, -88], [250, -104], [310, -96], [360, -110]], 3), 4).slice(1));
  const streamCarve = (d) => -STREAM_DEPTH * (1 - sstep(4.5, 15, d));
  const ROAD_WP = ROAD_D.filter((p, i) => i % 5 === 0).concat([ROAD_D[ROAD_D.length - 1]]); // waypoints enemy tanks follow (~7 m apart)
  const ROAD_LEAVE_Z = -30; // once past the bridge tanks leave the road and move as usual
  function roadXAt(z) { // x of the road centreline at depth z (the road runs roughly along z)
    let best = ROAD_D[0], bd = 1e9;
    for (const p of ROAD_D) { const d = Math.abs(p[1] - z); if (d < bd) { bd = d; best = p; } }
    return best[0];
  }
  const ROAD_B = 0.6, STREAM_DEPTH = 3, WATER_Y = -1.7, ROAD_HW = 4.6;
  const WOOD_PATHS = [[[-98, -250], [-72, -190], [-60, -150], [-62, -110]], [[100, -250], [62, -190], [40, -150], [34, -106]], [[-110, -172], [-60, -168], [-30, -150]], [[110, -190], [70, -176], [40, -150]]];
  let BR = null; // bridge: { minx, maxx, minz, maxz, y }
  const BRG = { x: 9, hw: 4.6, z0: -82, z1: -42, y: 0 }; // bridge footprint; y (deck top) is set by genTerrain
  const roadOn = () => !!TH.road;
  function roadBlocked(x, z, m = 0) {
    if (!TH.road) return false;
    if (polyDist(ROAD_D, x, z) < ROAD_HW + 2 + m) return true;
    if (polyDist(STREAM_D, x, z) < 16 + m) return true;
    return false;
  }
  function vgy(x, z) { // ground under a vehicle: the bridge deck where there is one
    let g = terrainY(x, z);
    if (BR && x > BR.minx && x < BR.maxx && z > BR.minz && z < BR.maxz && BR.y > g) g = BR.y;
    return g;
  }
  function roadTreeSpot() {
    for (let k = 0; k < 80; k++) {
      const wood = Math.random() < 0.93;
      const x = wood ? rnd(-125, 125) : rnd(-110, 110), z = wood ? rnd(-270, -108) : rnd(-108, -6);
      if (wood && z > -112 + 12 * Math.sin(x * 0.045 + 1) + rnd(-4, 4)) continue; // ragged southern edge of the woods
      if (wood && Math.random() > 0.55 + 0.45 * Math.sin(x * 0.11) * Math.sin(z * 0.13)) continue; // clumps
      if (!wood && Math.random() > 0.35) continue;
      if (roadBlocked(x, z, 2)) continue;
      let inPath = false;
      for (const P of WOOD_PATHS) if (polyDist(P, x, z) < 6.5) { inPath = true; break; }
      if (inPath) continue;
      let nearB = false;
      for (const r of RUINS) if (Math.abs(x - r.x) < r.w / 2 + 6 && Math.abs(z - r.z) < r.d / 2 + 6) { nearB = true; break; }
      if (nearB) continue;
      return [x, z];
    }
    return [rnd(-120, 120), rnd(-270, -200)];
  }
  function asphaltTexture() {
    const c = document.createElement("canvas");
    c.width = 128; c.height = 256;
    const x = c.getContext("2d");
    x.fillStyle = "#3b3c3f";
    x.fillRect(0, 0, 128, 256);
    for (let i = 0; i < 2600; i++) { const g = 40 + Math.random() * 40 | 0; x.fillStyle = `rgba(${g},${g},${g + 2},${0.25 + Math.random() * 0.3})`; x.fillRect(Math.random() * 128, Math.random() * 256, 1 + Math.random() * 2, 1 + Math.random() * 2); }
    for (let i = 0; i < 7; i++) { x.strokeStyle = "rgba(15,15,16,0.55)"; x.lineWidth = 0.8; x.beginPath(); let px = Math.random() * 128, py = Math.random() * 256; x.moveTo(px, py); for (let k = 0; k < 6; k++) { px += (Math.random() - 0.5) * 18; py += Math.random() * 14; x.lineTo(px, py); } x.stroke(); }
    x.fillStyle = "rgba(190,175,110,0.32)"; // worn centre line
    for (let y = 8; y < 256; y += 64) x.fillRect(62, y, 4, 30);
    x.fillStyle = "rgba(200,200,200,0.14)";
    x.fillRect(10, 0, 3, 256); x.fillRect(115, 0, 3, 256);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 4;
    return t;
  }
  function asphaltRough() {
    const c = document.createElement("canvas");
    c.width = 128; c.height = 256;
    const x = c.getContext("2d");
    x.fillStyle = "#e0e0e0"; x.fillRect(0, 0, 128, 256); // rough aggregate
    for (const u of [42, 86]) { const g = x.createLinearGradient(u - 14, 0, u + 14, 0); g.addColorStop(0, "rgba(120,120,120,0)"); g.addColorStop(0.5, "rgba(120,120,120,0.85)"); g.addColorStop(1, "rgba(120,120,120,0)"); x.fillStyle = g; x.fillRect(u - 14, 0, 28, 256); } // polished wheel tracks
    for (let i = 0; i < 1400; i++) { const v = 150 + Math.random() * 100 | 0; x.fillStyle = `rgba(${v},${v},${v},0.35)`; x.fillRect(Math.random() * 128, Math.random() * 256, 1 + Math.random() * 2, 1 + Math.random() * 2); }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  }
  function waterTexture() {
    const c = document.createElement("canvas");
    c.width = 128; c.height = 128;
    const x = c.getContext("2d");
    x.fillStyle = "#6e7a78"; x.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 90; i++) { x.strokeStyle = Math.random() < 0.5 ? "rgba(210,225,225,0.16)" : "rgba(30,45,45,0.2)"; x.lineWidth = 1 + Math.random() * 2; const px = Math.random() * 128, py = Math.random() * 128; x.beginPath(); x.moveTo(px, py); x.quadraticCurveTo(px + 10, py + (Math.random() - 0.5) * 6, px + 24, py); x.stroke(); }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  }
  // ribbon draped on the terrain along a polyline (road runs; the water ribbon is flat)
  function ribbon(P, half, y0, fn, skip) {
    const pos = [], uv = [], col = [], idx = [];
    const offs = [-1, -0.82, 0, 0.82, 1], al = [0, 1, 1, 1, 0];
    let s = 0, runStart = -1, prevRow = -1;
    for (let i = 0; i < P.length; i++) {
      if (i > 0) s += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]);
      if (skip && skip(P[i][0], P[i][1])) { prevRow = -1; continue; }
      const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)];
      let tx = b[0] - a[0], tz = b[1] - a[1];
      const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
      const row = pos.length / 3, hw = typeof half === "function" ? half(P[i][0], P[i][1]) : half;
      for (let k = 0; k < 5; k++) {
        const x = P[i][0] - tz * hw * offs[k], z = P[i][1] + tx * hw * offs[k];
        pos.push(x, fn(x, z) + y0, z);
        uv.push((offs[k] + 1) / 2, s / 12);
        col.push(1, 1, 1, al[k]);
      }
      if (prevRow >= 0) for (let k = 0; k < 4; k++) { const a0 = prevRow + k, b0 = prevRow + k + 1, c0 = row + k, d0 = row + k + 1; idx.push(a0, c0, b0, b0, c0, d0); }
      prevRow = row;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute("color", new THREE.Float32BufferAttribute(col, 4));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }
  // propaganda poster: the face photo is reduced to a three-tone stencil (black / red / cream) under a slogan.
  // Drawn once into a canvas; the photo half fills in when assets/poster-face.jpg has loaded.
  let posterTex = null;
  function propagandaTexture() {
    if (posterTex) return posterTex;
    const W = 512, H = 768, cv = document.createElement("canvas");
    cv.width = W; cv.height = H;
    const c = cv.getContext("2d");
    posterTex = new THREE.CanvasTexture(cv);
    posterTex.colorSpace = THREE.SRGBColorSpace;
    posterTex.anisotropy = 4;
    const RED = [168, 28, 22], CREAM = [238, 226, 196], INK = [20, 16, 14];
    const rgb = (a) => `rgb(${a[0]},${a[1]},${a[2]})`;
    const fit = (txt, y, maxW, size, col) => { // one line, shrunk to fit
      let s = size;
      do { c.font = `900 ${s}px Impact, "Arial Black", sans-serif`; s -= 2; } while (c.measureText(txt).width > maxW && s > 10);
      c.fillStyle = col; c.textAlign = "center"; c.textBaseline = "middle";
      c.fillText(txt, W / 2, y);
    };
    const PY = 132, PH = 470; // portrait band
    const paint = (img) => {
      // background: red with a dark sunburst behind the head
      c.fillStyle = rgb(RED); c.fillRect(0, 0, W, H);
      c.save(); c.translate(W / 2, PY + PH * 0.42); c.fillStyle = "rgba(90,10,8,0.55)";
      for (let i = 0; i < 18; i++) { c.rotate(Math.PI / 9); c.beginPath(); c.moveTo(0, 0); c.lineTo(700, -60); c.lineTo(700, 60); c.closePath(); c.fill(); }
      c.restore();
      if (img) { // stencil portrait
        const tmp = document.createElement("canvas"); tmp.width = W; tmp.height = PH;
        const t = tmp.getContext("2d");
        t.filter = "blur(1.2px) contrast(1.35)";
        const sc = PH / img.height * 1.18, iw = img.width * sc, ih = img.height * sc;
        t.drawImage(img, (W - iw) / 2, (PH - ih) / 2, iw, ih);
        const d = t.getImageData(0, 0, W, PH), px = d.data;
        // the photo is lit from one side: divide by a heavily blurred copy (local average) so the shaded half
        // of the face keeps its features, then cut the result into three bands at fixed percentiles
        const bl = document.createElement("canvas"); bl.width = W; bl.height = PH;
        const bc = bl.getContext("2d");
        bc.filter = "blur(34px)";
        bc.drawImage(img, (W - iw) / 2, (PH - ih) / 2, iw, ih);
        const bd = bc.getImageData(0, 0, W, PH).data;
        const N = W * PH, L = new Float32Array(N), A = new Float32Array(N), inside = [];
        for (let k = 0, i = 0; k < N; k++, i += 4) {
          const x = k % W, y = (k / W) | 0;
          const lift = 1 + 1.3 * (1 - sstep(0.3, 0.56, x / W)); // the photo's shaded (left) side, lifted
          const l = Math.min(1, Math.pow((px[i] * 0.3 + px[i + 1] * 0.59 + px[i + 2] * 0.11) / 255, 1 / lift) * (0.7 + 0.3 * lift));
          const m = (bd[i] * 0.3 + bd[i + 1] * 0.59 + bd[i + 2] * 0.11) / 255;
          L[k] = 0.4 * l + 0.6 * Math.min(2, l / (m + 0.05)) * 0.5;
          const edge = Math.hypot((x - W / 2) / (iw * 0.43), (y - PH * 0.5) / (PH * 0.58)); // fade the curtain behind into the red
          A[k] = edge < 0.78 ? 1 : edge < 0.95 ? 1 - (edge - 0.78) / 0.17 : 0;
          if (edge < 0.7 && (k & 7) === 0) inside.push(L[k]);
        }
        inside.sort((p, q) => p - q);
        const t1 = inside[(inside.length * 0.34) | 0], t2 = inside[(inside.length * 0.66) | 0];
        for (let k = 0, i = 0; k < N; k++, i += 4) {
          const col = L[k] < t1 ? INK : L[k] < t2 ? RED : CREAM;
          px[i] = col[0]; px[i + 1] = col[1]; px[i + 2] = col[2]; px[i + 3] = col === RED ? 0 : 255 * A[k]; // mid-tones let the red sunburst through
        }
        t.filter = "none";
        t.putImageData(d, 0, 0);
        c.drawImage(tmp, 0, PY);
      }
      // slogan bands
      c.fillStyle = rgb(INK); c.fillRect(0, 0, W, PY); c.fillRect(0, PY + PH - 6, W, H - PY - PH + 6);
      c.fillStyle = rgb(CREAM); c.fillRect(0, PY - 8, W, 5); c.fillRect(0, PY + PH - 6, W, 5);
      fit("DRUNK? CRIPPLED?", PY / 2 + 2, W - 36, 96, rgb(CREAM));
      fit("SIGN A CONTRACT", PY + PH + 58, W - 40, 80, "#f2c230");
      fit("AND JOIN THE FIGHT!", PY + PH + 128, W - 40, 64, rgb(CREAM));
      // weathering: speckle, a few scratches, darker edges
      for (let i = 0; i < 1400; i++) { c.fillStyle = `rgba(${Math.random() < 0.5 ? "255,250,235" : "0,0,0"},${Math.random() * 0.18})`; c.fillRect(Math.random() * W, Math.random() * H, 1 + Math.random() * 2, 1 + Math.random() * 2); }
      c.strokeStyle = "rgba(255,245,225,0.18)"; c.lineWidth = 1;
      for (let i = 0; i < 14; i++) { const x = Math.random() * W, y = Math.random() * H; c.beginPath(); c.moveTo(x, y); c.lineTo(x + (Math.random() - 0.5) * 60, y + Math.random() * 120); c.stroke(); }
      const v = c.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H * 0.72);
      v.addColorStop(0, "rgba(0,0,0,0)"); v.addColorStop(1, "rgba(30,20,10,0.45)");
      c.fillStyle = v; c.fillRect(0, 0, W, H);
      posterTex.needsUpdate = true;
    };
    paint(null);
    const img = new Image();
    img.onload = () => paint(img);
    img.src = "assets/poster-face.jpg";
    return posterTex;
  }
  // small roadside billboard, turned to face the enemy coming up the road
  function buildPropagandaBoard(x, z, yaw) {
    const g = new THREE.Group(), gy = terrainY(x, z);
    const wood = mat(0x5a4632, { tex: "wood" }), dark = mat(0x3a2e22);
    const PW = 1.9, PH = 2.85, B = 1.0; // panel size, bottom edge height
    for (const sx of [-0.72, 0.72]) g.add(mesh(box(0.14, B + PH + 0.25, 0.14), wood, sx, (B + PH + 0.25) / 2 - 0.25, 0.08));
    g.add(mesh(box(PW + 0.16, PH + 0.16, 0.06), dark, 0, B + PH / 2, 0.02)); // backing board + frame
    const face = new THREE.Mesh(new THREE.PlaneGeometry(PW, PH), new THREE.MeshStandardMaterial({ map: propagandaTexture(), roughness: 0.92 }));
    face.position.set(0, B + PH / 2, -0.012);
    face.rotation.y = Math.PI; // the plane faces -z (toward the enemy side) before the group turns
    g.add(face);
    g.add(mesh(box(0.08, 0.6, 0.08), wood, 0.72, 0.55, 0.32)); // a brace each side
    g.children[g.children.length - 1].rotation.x = 0.6;
    g.add(mesh(box(0.08, 0.6, 0.08), wood, -0.72, 0.55, 0.32));
    g.children[g.children.length - 1].rotation.x = 0.6;
    g.position.set(x, gy, z);
    g.rotation.y = yaw;
    g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    worldGroup.add(g);
    const r = 1.05; // posts and panel stop bullets; enough fire, a blast or a tank brings it down in splinters
    covers.push({ minx: x - r, maxx: x + r, minz: z - r * 0.35, maxz: z + r * 0.35, y0: gy, h: gy + B + PH,
      d: { hp: 150, max: 150, kind: "crate", bullet: 0.35, blast: 1.4, crush: true, obj: g, deb: ["plank"], dust: 0x7a6248 } });
  }

  function buildRoadFeatures() {
    // asphalt (two runs: the bridge carries its own deck)
    const BX = BRG.x, BHW = BRG.hw, Z0 = BRG.z0, Z1 = BRG.z1;
    const deckY = BRG.y, onDeck = (x, z) => z > Z0 && z < Z1 && Math.abs(x - BX) < BHW + 1;
    const aMat = new THREE.MeshStandardMaterial({ map: asphaltTexture(), roughnessMap: asphaltRough(), vertexColors: true, transparent: true, roughness: 0.92, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    // one continuous run: draped on the ground, then laid flat across the deck (narrowed to fit between the parapets)
    const roadPts = ROAD_D.filter((p) => !(Math.abs(p[0] - BX) < 3 && (Math.abs(p[1] - Z0) < 0.6 || Math.abs(p[1] - Z1) < 0.6)));
    for (const zj of [Z0, Z1]) { // exact points at the joints so the ribbon bends right on the deck edge
      const k = roadPts.findIndex((p) => p[1] > zj);
      roadPts.splice(k, 0, [BX, zj]);
    }
    const rg = ribbon(roadPts, (x, z) => (onDeck(x, z) ? BHW - 0.45 : ROAD_HW + 0.6), 0.05, (x, z) => (z >= Z0 - 0.01 && z <= Z1 + 0.01 && Math.abs(x - BX) < BHW + 1 ? deckY - 0.03 : terrainY(x, z)));
    const rm = new THREE.Mesh(rg, aMat);
    rm.receiveShadow = true; rm.renderOrder = 1;
    worldGroup.add(rm);
    // bridge
    BR = { minx: BX - BHW, maxx: BX + BHW, minz: Z0, maxz: Z1, y: deckY };
    const concrete = mat(0xd2d2cd, { tex: "grit", roughness: 0.9 }), concreteD = mat(0xb4b4b0, { tex: "grit" });
    const L = Z1 - Z0, cz = (Z0 + Z1) / 2;
    worldGroup.add(mesh(box(BHW * 2, 0.6, L), concrete, BX, deckY - 0.3, cz));
    covers.push({ minx: BX - BHW, maxx: BX + BHW, minz: Z0, maxz: Z1, y0: deckY - 0.7, h: deckY, floor: true });
    surfaces.push({ minx: BX - BHW, maxx: BX + BHW, minz: Z0, maxz: Z1, y: deckY });
    for (const sx of [-1, 1]) { // parapets
      const px = BX + sx * (BHW - 0.25);
      worldGroup.add(mesh(box(0.5, 1.0, L), concrete, px, deckY + 0.5, cz));
      worldGroup.add(mesh(box(0.66, 0.14, L), concreteD, px, deckY + 1.07, cz));
      covers.push({ minx: px - 0.25, maxx: px + 0.25, minz: Z0, maxz: Z1, y0: deckY - 0.4, h: deckY + 1.0 });
    }
    for (const pz of [-74, -62, -50]) { // piers standing in the stream
      const bed = terrainY(BX, pz);
      const pier = mesh(box(1.5, deckY - 0.5 - bed + 0.6, 2.4), concreteD, BX, bed + (deckY - 0.5 - bed) / 2 - 0.3, pz);
      worldGroup.add(pier);
      covers.push({ minx: BX - 0.75, maxx: BX + 0.75, minz: pz - 1.2, maxz: pz + 1.2, y0: -9, h: deckY - 0.5 });
    }
    // stream surface
    const wTex = waterTexture();
    wTex.repeat.set(1, 1);
    const wMat = new THREE.MeshStandardMaterial({ map: wTex, color: 0x9fb0a8, transparent: true, opacity: 0.82, roughness: 0.06, metalness: 0, envMap: skyEnv(), envMapIntensity: 0.9, side: THREE.DoubleSide, depthWrite: false });
    const wg = ribbon(STREAM_FAR, 26, 0, () => WATER_Y, null);
    const wp = wg.attributes.uv; for (let i = 0; i < wp.count; i++) wp.setXY(i, wp.getX(i) * 6, wp.getY(i) * 2.5);
    const wc = wg.attributes.color; for (let i = 0; i < wc.count; i++) wc.setW(i, 1);
    const wm = new THREE.Mesh(wg, wMat);
    wm.renderOrder = 2;
    wm.onBeforeRender = () => { wTex.offset.y = -performance.now() / 9000; };
    worldGroup.add(wm);
    { // propaganda billboard on the enemy side of the river, on the verge facing the oncoming enemy
      const z = -104, x = roadXAt(z) + 8;
      buildPropagandaBoard(x, z, 0.2);
    }
    // four burnt-out cars along the road
    const cars = [[0.17, -1.3, 0.25], [0.33, 1.8, -0.5], [0.8, -1.6, 0.35], [0.92, 1.2, -0.2]];
    const idxFor = (f) => { let i = Math.floor(f * (ROAD_D.length - 1)); return i; };
    cars.forEach(([f, off, rot], k) => {
      let i = idxFor(f);
      const p = ROAD_D[i], q = ROAD_D[Math.min(ROAD_D.length - 1, i + 2)];
      if (p[1] > Z0 - 6 && p[1] < Z1 + 6) i = idxFor(f < 0.5 ? 0.25 : 0.86);
      const a = ROAD_D[i], b = ROAD_D[Math.min(ROAD_D.length - 1, i + 2)];
      let tx = b[0] - a[0], tz = b[1] - a[1]; const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
      const x = a[0] - tz * off, z = a[1] + tx * off, yaw = Math.atan2(-tx, -tz) + rot;
      const g = new THREE.Group();
      if (window.PropRig) g.add(propMesh("wreck" + (k % 3), () => PropRig.wreckGeo(false, (k % 3) + 1)));
      else { g.add(mesh(box(2, 1, 4.2), mat(0x2b2b2b), 0, 0.7, 0)); g.add(mesh(box(1.8, 0.8, 1.8), mat(0x1f1f1f), 0, 1.5, 0.3)); }
      g.position.set(x, terrainY(x, z), z);
      g.rotation.y = yaw;
      worldGroup.add(g);
      const cv = { minx: x - 1.7, maxx: x + 1.7, minz: z - 1.7, maxz: z + 1.7, h: terrainY(x, z) + 1.5 };
      cv.d = { hp: 420, max: 420, kind: "wall", bullet: 0.04, blast: 1, crush: true, obj: g, deb: ["chunk"], dust: 0x3a3a3a, link: [] };
      covers.push(cv);
    });
  }

  function genTerrain() {
    const hills = [], craters = [], trenches = [], ridges = [];
    for (let i = 0; i < 16; i++) hills.push({ x: rnd(-90, 90), z: rnd(-300, -10), r: rnd(8, 18), h: rnd(0.8, 2.2) });
    for (let i = 0; i < 18; i++) hills.push({ x: rnd(-90, 90), z: rnd(-300, -20), r: rnd(14, 28), h: rnd(2.0, 4.2) }); // big rolling hills
    // low ridges running across the field: they break the long sight lines so enemies appear over the crest
    for (const z0 of [-38, -84, -132, -190]) ridges.push({ z0, h: rnd(1.6, 2.4), w: rnd(4.5, 7), f: rnd(0.03, 0.06), ph: rnd(0, 6.28), a: rnd(3, 7) });
    for (let i = 0; i < 38; i++) craters.push({ x: rnd(-88, 88), z: rnd(-300, -6), r: rnd(2, 4.6), d: rnd(0.5, 1.3) });
    for (const z0 of [-16, -66, -118, -176]) trenches.push({ z0, a: rnd(2, 4.5), f: rnd(0.04, 0.08), ph: rnd(0, 6.28), x0: -rnd(55, 75), x1: rnd(55, 75) });
    TERR.craters = craters;
    const zones = [];
    for (const [x, z, w] of COVER_SPOTS) zones.push({ x, z, hx: w / 2 + 1.5, hz: 2.5 });
    for (const r of RUINS) zones.push({ x: r.x, z: r.z, hx: r.w / 2 + 3, hz: r.d / 2 + 3 });
    for (let gz = 0; gz < GH; gz++) {
      for (let gx = 0; gx < GW; gx++) {
        const x = GX0 + gx * GS, z = GZ0 + gz * GS;
        let h = 0.22 * (Math.sin(x * 0.05 + z * 0.031) + Math.sin(x * 0.021 - z * 0.047) * 0.8 + Math.sin(x * 0.11 + z * 0.09) * 0.35);
        h += 0.9 * (Math.sin(x * 0.018 + z * 0.013 + 1.3) * Math.sin(z * 0.022 - 0.7) + 0.6); // broad undulation
        for (const k of hills) {
          const d2 = ((x - k.x) ** 2 + (z - k.z) ** 2) / (k.r * k.r);
          if (d2 < 1) h += k.h * (1 - d2) * (1 - d2);
        }
        for (const rg of ridges) {
          const cz = rg.z0 + rg.a * Math.sin(x * rg.f + rg.ph);
          const t = (z - cz) / rg.w;
          h += rg.h * Math.exp(-t * t) * (0.7 + 0.3 * Math.sin(x * 0.09 + rg.ph));
        }
        let cv = 0; // dug-out depth
        for (const c of craters) {
          const t = Math.hypot(x - c.x, z - c.z) / c.r;
          if (t < 1) { h -= c.d * (1 - t * t); cv += c.d * (1 - t * t); }
          else if (t < 1.4) h += c.d * 0.28 * Math.sin(((t - 1) / 0.4) * Math.PI);
        }
        for (const tr of trenches) {
          const cz = tr.z0 + tr.a * Math.sin(x * tr.f + tr.ph);
          const a = Math.abs(z - cz);
          const ef = sstep(tr.x0, tr.x0 + 10, x) * (1 - sstep(tr.x1 - 10, tr.x1, x));
          let dd = 0;
          if (a < 1.2) dd = 0.9 * ef;
          else if (a < 2.3) dd = 0.9 * ef * (1 - sstep(1.2, 2.3, a));
          else if (a < 3.5) h += 0.32 * ef * Math.sin(((a - 2.3) / 1.2) * Math.PI);
          h -= dd;
          cv += dd;
        }
        // the first ~100 m in front of the line is gentler (hills, ridges, craters and enemy trenches at 55% height),
        // blending back to full relief by 110 m out
        const soft = 1 - 0.45 * sstep(-110, -70, z);
        h *= soft; cv *= soft;
        let dS = 99, dR = 99, carve = 0, flatR = 0;
        if (TH.road) { // flat meadow around the road and stream, stream channel with gentle (walkable) banks
          dS = polyDist(STREAM_D, x, z);
          dR = polyDist(ROAD_D, x, z);
          flatR = 1 - sstep(4.5, 13, dR);
          const flatS = 1 - sstep(12, 40, dS);
          h += (ROAD_B + 0.14 * Math.sin(x * 0.05 + z * 0.04) - h) * Math.max(flatS * 0.92, flatR * 0.95);
          cv *= 1 - Math.max(flatS, flatR);
          carve = streamCarve(dS); // full depth right to the grid edge: the far ground carries the channel on
        }
        let f = 1 - sstep(-4, 8, z) * 1; // flat near the start / camp
        f = 1 - sstep(-2, 10, z);
        f *= sstep(0, 12, Math.min(x - GX0, GX1 - x, z - GZ0));
        for (const zn of zones) {
          const dr = Math.max(0, Math.abs(x - zn.x) - zn.hx, Math.abs(z - zn.z) - zn.hz);
          f *= sstep(0, 5, dr);
        }
        let tc = 0; // squad trench lines (carved even inside the flat start zone)
        for (const z0 of DEF_TRENCHES) {
          const ef = sstep(-68, -56, x) * (1 - sstep(56, 68, x)), rear = z0 !== DEF_TRENCHES[0];
          let a = Math.abs(z - z0);
          if (!rear && z > z0) { // crate bays: the floor opens out toward the back wall
            let bay = 0;
            for (const c of CRATES) bay = Math.max(bay, 1 - sstep(3.4, 5.6, Math.abs(x - c.x)));
            a = Math.max(0, a - CRATE_BAY * bay);
          }
          const D = rear ? REAR_DEPTH : FRONT_DEPTH, P = rear ? 0.45 : 0.3, w0 = rear ? 1.7 : 1.3, w1 = rear ? 2.6 : 2.4;
          if (a < w0) tc -= D * ef;
          else if (a < w1) tc -= D * ef * (1 - sstep(w0, w1, a));
          else if (a < w1 + 1.2) tc += P * ef * Math.sin(((a - w1) / 1.2) * Math.PI);
        }
        if (TH.road) tc *= 1 - flatR; // the road crosses the squad trenches on a causeway
        let lump = 0; // fine tussocky relief on grassland (not on mud / snow, which should stay smooth)
        if (!TH.mud && !TH.snow) lump = 0.11 * Math.sin(x * 0.52 + Math.sin(z * 0.37) * 1.7) * Math.sin(z * 0.61 + Math.sin(x * 0.29) * 1.9) + 0.07 * Math.sin(x * 1.37 + z * 0.83) * Math.sin(z * 1.21 - x * 0.57) + 0.035 * Math.sin(x * 2.9 + z * 2.3);
        if (TH.road) lump *= 1 - flatR;
        HM[gz * GW + gx] = h * f + tc + lump * (0.45 + 0.55 * f) + carve;
        CV[gz * GW + gx] = cv * f + Math.max(0, -tc) + Math.max(0, (-carve - 0.9) * 0.5);
      }
    }
    if (TH.road) bridgeApproaches();
  }
  // embank the ground at both ends of the bridge so the road runs level onto the deck (no step or gap)
  function bridgeApproaches() {
    const { x: BX, hw, z0, z1 } = BRG;
    const endY = Math.max(terrainY(BX - hw, z0 - 2), terrainY(BX + hw, z0 - 2), terrainY(BX, z0 - 2), terrainY(BX - hw, z1 + 2), terrainY(BX + hw, z1 + 2), terrainY(BX, z1 + 2));
    BRG.y = endY + 0.05; // deck top = road surface (the road ribbon floats 5 cm over the ground)
    const RAMP = 14;
    for (let gz = 0; gz < GH; gz++) {
      const z = GZ0 + gz * GS;
      const dz = z < z0 ? z0 - z : z > z1 ? z - z1 : -1; // distance out from the nearer abutment
      if (dz < 0 && z > z0 + 1.5 && z < z1 - 1.5) continue; // the stream valley under the deck stays as it is
      if (dz > RAMP) continue;
      for (let gx = 0; gx < GW; gx++) {
        const x = GX0 + gx * GS, ax = Math.abs(x - BX);
        if (ax > hw + 9) continue;
        const wz = dz < 0 ? 1 : 1 - sstep(2, RAMP, dz), wx = 1 - sstep(hw + 1.5, hw + 9, ax);
        const w = wz * wx, i = gz * GW + gx;
        if (w > 0) HM[i] += (endY - HM[i]) * w;
      }
    }
  }
  function buildTerrainMesh() {
    { const t = new THREE.DataTexture(HM, GW, GH, THREE.RedFormat, THREE.FloatType); t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true; if (TERRU.value.dispose) TERRU.value.dispose(); TERRU.value = t; TERRB.value.set(GX0, GZ0, GW, GH); }
    const pos = new Float32Array(GW * GH * 3), uv = new Float32Array(GW * GH * 2), col = new Float32Array(GW * GH * 3);
    for (let gz = 0; gz < GH; gz++) {
      for (let gx = 0; gx < GW; gx++) {
        const i = gz * GW + gx, x = GX0 + gx * GS, z = GZ0 + gz * GS, h = HM[i];
        pos[i * 3] = x; pos[i * 3 + 1] = h; pos[i * 3 + 2] = z;
        uv[i * 2] = (x + 350) / 700; uv[i * 2 + 1] = (150 - z) / 1100;
        const k = clamp(1 + h * 0.06, 0.85, 1.12), t = clamp(CV[i] / 0.7, 0, 1); // darker down inside trenches / craters
        col[i * 3] = k * (1 - t * 0.3); col[i * 3 + 1] = k * (1 - t * 0.34); col[i * 3 + 2] = k * (1 - t * 0.38);
        if (TH.road && h < 0.1) { const w = clamp(-h / 2.4, 0, 1); col[i * 3] *= 1 - 0.3 * w; col[i * 3 + 1] *= 1 - 0.38 * w; col[i * 3 + 2] *= 1 - 0.42 * w; } // wet stream banks
      }
    }
    // dug-out areas (trenches / craters) are blended to bare earth in the ground shader, so the edge is smooth
    const dig = new Float32Array(GW * GH);
    for (let i = 0; i < dig.length; i++) dig[i] = CV[i];
    const idx = [];
    for (let gz = 0; gz < GH - 1; gz++) for (let gx = 0; gx < GW - 1; gx++) {
      const a = gz * GW + gx, b = a + 1, c = a + GW, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    g.setAttribute("dig", new THREE.BufferAttribute(dig, 1));
    g.setIndex(idx);
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, patchGround(new THREE.MeshStandardMaterial({ map: groundTexture(TH), roughness: 1, vertexColors: true, flatShading: false }), 0.85, !TH.mud && !TH.snow));
    m.receiveShadow = true;
    m.castShadow = false;
    return m;
  }

  // two-storey ruin: solid ground-floor walls carry a real floor slab; a staircase inside the front-left corner
  // leads up to it, and the broken upper walls stand on the slab (all of it collides / is walkable)
  function addRuin2(r) {
    const g = new THREE.Group();
    const brick = mat(0x9b6b52, { tex: "brick" }), brick2 = mat(0x8a7f74, { tex: "brick" }), slab = mat(0x7d7d78, { tex: "grit" });
    const T = 0.5, FL = 3.4, ST = 0.3, FY = FL + ST; // ground storey height, slab thickness, upper floor level
    const addBox = (sx, sy, sz, m, cx, cy, cz, floor = false) => {
      g.add(mesh(box(sx, sy, sz), m, cx, cy, cz));
      covers.push({ minx: cx - sx / 2, maxx: cx + sx / 2, minz: cz - sz / 2, maxz: cz + sz / 2, y0: cy - sy / 2, h: cy + sy / 2, floor });
    };
    const walls = [
      { x0: r.x - r.w / 2, z0: r.z + r.d / 2, len: r.w, ax: "x", door: true },  // front (faces player)
      { x0: r.x - r.w / 2, z0: r.z - r.d / 2, len: r.w, ax: "x" },
      { x0: r.x - r.w / 2, z0: r.z - r.d / 2, len: r.d, ax: "z" },
      { x0: r.x + r.w / 2, z0: r.z - r.d / 2, len: r.d, ax: "z" }
    ];
    for (const w of walls) {
      const n = Math.round(w.len / 1.7), cw = w.len / n;
      for (let i = 0; i < n; i++) {
        const mid = i + 0.5, doorGap = w.door && Math.abs(mid - n / 2) < 1.1;
        const cx = w.ax === "x" ? w.x0 + mid * cw : w.x0, cz = w.ax === "x" ? w.z0 : w.z0 + mid * cw;
        const sx = w.ax === "x" ? cw + 0.02 : T, sz = w.ax === "x" ? T : cw + 0.02;
        const m = (i + r.x) % 2 ? brick : brick2;
        if (doorGap) addBox(sx, FY - 2.4, sz, m, cx, (FY + 2.4) / 2, cz); // lintel over the doorway
        else if (Math.random() < 0.28) { // window: sill + lintel
          addBox(sx, 1.0, sz, m, cx, 0.5, cz);
          addBox(sx, FY - 2.2, sz, m, cx, (FY + 2.2) / 2, cz);
        } else addBox(sx, FY, sz, m, cx, FY / 2, cz); // full-height wall, flush with the top of the slab
        // broken upper storey sitting directly on the ground-floor wall
        if (Math.random() < 0.82) {
          const h2 = Math.random() < 0.25 ? rnd(0.5, 1.0) : rnd(1.0, 2.6);
          addBox(sx, h2, sz, brick, cx, FY + h2 / 2, cz);
        }
      }
    }
    // interior footprint (inner faces of the walls)
    const ix0 = r.x - r.w / 2 + T / 2, ix1 = r.x + r.w / 2 - T / 2, izb = r.z - r.d / 2 + T / 2, izf = r.z + r.d / 2 - T / 2;
    // staircase along the left wall, low end at the front, rising toward the back
    const SW = 1.4, run = 4.6, sz0 = izf - 0.15, sz1 = sz0 - run, sx0 = ix0, sx1 = ix0 + SW;
    const steps = Math.round(FY / 0.26);
    for (let i = 0; i < steps; i++) {
      const top = ((i + 1) * FY) / steps, dz = run / steps;
      g.add(mesh(box(SW, top, dz + 0.01), slab, (sx0 + sx1) / 2, top / 2, sz0 - (i + 0.5) * dz));
    }
    // walking ramp starts at ground level where a soldier can actually stand (wall collision keeps you ~0.5m off it)
    surfaces.push({ minx: sx0, maxx: sx1, minz: sz1, maxz: izf, ramp: true, z0: izf - 0.6, z1: sz1, y0: 0, y1: FY });
    // floor slab with a stairwell opening above the stairs
    const slabs = [
      [sx1, ix1, izb, izf], // everything right of the stairwell
      [sx0, sx1, izb, sz1] // behind the top of the stairs
    ];
    for (const [a, b, c, d] of slabs) {
      addBox(b - a, ST, d - c, slab, (a + b) / 2, FY - ST / 2, (c + d) / 2, true); // stops bullets, not walking
      surfaces.push({ minx: a, maxx: b, minz: c, maxz: d, y: FY });
    }
    // the wall tops are walkable too (so you can step to the edge and look out)
    surfaces.push({ minx: r.x - r.w / 2 - T / 2, maxx: r.x + r.w / 2 + T / 2, minz: r.z - r.d / 2 - T / 2, maxz: izb, y: FY });
    surfaces.push({ minx: r.x - r.w / 2 - T / 2, maxx: r.x + r.w / 2 + T / 2, minz: izf, maxz: r.z + r.d / 2 + T / 2, y: FY });
    surfaces.push({ minx: r.x - r.w / 2 - T / 2, maxx: ix0, minz: izb, maxz: izf, y: FY });
    surfaces.push({ minx: ix1, maxx: r.x + r.w / 2 + T / 2, minz: izb, maxz: izf, y: FY });
    g.add(mesh(box(r.w - 0.6, 0.06, r.d - 0.6), mat(0x2d2a26), r.x, 0.03, r.z, false)); // scorched floor
    for (let i = 0; i < 14; i++) { // rubble outside the walls and on the upper floor
      const s = rnd(0.25, 0.8), a = rnd(0, 6.28), up = i % 3 === 0;
      const px = up ? rnd(sx1 + 0.5, ix1 - 0.5) : r.x + Math.cos(a) * (r.w / 2 + rnd(0.8, 2)), pz = up ? rnd(izb + 0.5, izf - 0.5) : r.z + Math.sin(a) * (r.d / 2 + rnd(0.8, 2));
      const rb = rubbleBlock(s, s * rnd(0.4, 0.8), s, i % 2 ? brick : slab, px, (up ? FY : 0) + s * 0.25, pz);
      rb.rotation.set(rnd(-0.3, 0.3), rnd(0, 3), rnd(-0.3, 0.3));
      g.add(rb);
    }
    worldGroup.add(g);
  }

  // patches of waist-high grass (crossed alpha-tested quads, instanced)
  function grassTexture(cols) {
    const c = document.createElement("canvas");
    c.width = 128; c.height = 128;
    const x = c.getContext("2d");
    x.fillStyle = cols[0]; // near-invisible base so transparent texels carry blade colour (no dark fringes at distance)
    x.globalAlpha = 0.02;
    x.fillRect(0, 0, 128, 128);
    x.globalAlpha = 1;
    for (let i = 0; i < 90; i++) {
      const bx = Math.random() * 128, h = 70 + Math.random() * 58, lean = (Math.random() - 0.5) * 30, w = 2 + Math.random() * 3;
      x.fillStyle = cols[(Math.random() * cols.length) | 0];
      x.beginPath();
      x.moveTo(bx - w, 128);
      x.quadraticCurveTo(bx + lean * 0.3, 128 - h * 0.5, bx + lean, 128 - h);
      x.quadraticCurveTo(bx + lean * 0.3 + w * 0.5, 128 - h * 0.5, bx + w, 128);
      x.fill();
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }
  function addTallGrass() {
    const pos = [], uv = [], nrm = [], idx = [];
    for (let k = 0; k < 3; k++) {
      const a = (k * Math.PI) / 3, cx = Math.cos(a) * 0.6, cz = Math.sin(a) * 0.6, o = pos.length / 3;
      pos.push(-cx, 0, -cz, cx, 0, cz, cx, 1, cz, -cx, 1, -cz);
      uv.push(0, 0, 1, 0, 1, 1, 0, 1);
      for (let i = 0; i < 4; i++) nrm.push(0, 1, 0);
      idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    geo.setAttribute("normal", new THREE.Float32BufferAttribute(nrm, 3));
    geo.setIndex(idx);
    const m = new THREE.MeshLambertMaterial({ map: grassTexture(TH.tallGrass), alphaTest: 0.5, side: THREE.DoubleSide });
    m.onBeforeCompile = (sh) => { // both faces of a blade quad are lit the same (no flipped, unlit back faces)
      sh.fragmentShader = sh.fragmentShader.replace("#include <normal_fragment_begin>", THREE.ShaderChunk.normal_fragment_begin.replace("gl_FrontFacing ? 1.0 : - 1.0", "1.0"));
    };
    const blocked = (x, z) => {
      if (z > -4) return true; // keep the camp and squad trenches clear
      if (TH.road && roadBlocked(x, z, 1)) return true;
      for (const r of RUINS) if (Math.abs(x - r.x) < r.w / 2 + 2 && Math.abs(z - r.z) < r.d / 2 + 2) return true;
      for (const [cx, cz, w] of COVER_SPOTS) if (Math.abs(x - cx) < w / 2 + 1 && Math.abs(z - cz) < 1.5) return true;
      return false;
    };
    const spots = [];
    for (let p = 0; p < 54; p++) { // waist-high patches
      const px = rnd(-FIELD_X + 4, FIELD_X - 4), pz = rnd(-230, -8), pr = rnd(4, 11);
      const n = Math.round(pr * pr * 2.0 * gfx.veg);
      for (let i = 0; i < n; i++) {
        const a = rnd(0, 6.28), d = pr * Math.sqrt(Math.random());
        const x = px + Math.cos(a) * d * 1.3, z = pz + Math.sin(a) * d;
        if (!blocked(x, z)) spots.push([x, z, 1]);
      }
    }
    for (let i = 0; i < (TH.mud ? 5000 : 11000) * gfx.veg; i++) { // short tufts scattered over the whole field
      const x = rnd(-FIELD_X - 8, FIELD_X + 8), z = rnd(-250, 40);
      if (TH.road && roadBlocked(x, z, 0.5)) continue;
      if (!blocked(x, z) || (z > -4 && Math.abs(z - 10) > 4 && Math.abs(z - 31) > 4 && Math.abs(z - LINE_Z) > 3)) spots.push([x, z, 0.38]);
    }
    const inst = new THREE.InstancedMesh(geo, m, spots.length);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), ps = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
    spots.forEach(([x, z, hgt], i) => {
      const s = rnd(0.85, 1.15) * hgt;
      q.setFromAxisAngle(up, rnd(0, 6.28));
      sc.set(rnd(0.9, 1.3) * (hgt < 1 ? 0.7 : 1), s, rnd(0.9, 1.3) * (hgt < 1 ? 0.7 : 1));
      ps.set(x, terrainY(x, z) - 0.05, z);
      inst.setMatrixAt(i, m4.compose(ps, q, sc));
      inst.setColorAt(i, col.setScalar(rnd(0.8, 1.1)));
    });
    inst.receiveShadow = true;
    worldGroup.add(inst);
  }

  // ruined buildings (ground-floor walls collide; upper storeys are visual)
  function addRuinOld(r) {
    if (r.floors === 2) return addRuin2(r);
    const g = new THREE.Group();
    const brick = mat(0x9b6b52, { tex: "brick" }), brick2 = mat(0x8a7f74, { tex: "brick" }), slab = mat(0x7d7d78, { tex: "grit" });
    const T = 0.5, tall = r.floors === 2 ? 3.4 : 3.0;
    const walls = [
      { x0: r.x - r.w / 2, z0: r.z + r.d / 2, len: r.w, ax: "x", door: true },  // front (faces player)
      { x0: r.x - r.w / 2, z0: r.z - r.d / 2, len: r.w, ax: "x" },
      { x0: r.x - r.w / 2, z0: r.z - r.d / 2, len: r.d, ax: "z" },
      { x0: r.x + r.w / 2, z0: r.z - r.d / 2, len: r.d, ax: "z" }
    ];
    for (const w of walls) {
      const n = Math.round(w.len / 1.7), cw = w.len / n;
      for (let i = 0; i < n; i++) {
        const mid = i + 0.5, doorGap = w.door && Math.abs(mid - n / 2) < 1.1;
        if (doorGap) continue;
        const window = Math.random() < 0.3;
        let h = window ? 1.0 : rnd(r.floors === 2 ? tall * 0.85 : 1.4, tall);
        if (Math.random() < 0.18) h = rnd(0.5, 1.1);
        const cx = w.ax === "x" ? w.x0 + mid * cw : w.x0, cz = w.ax === "x" ? w.z0 : w.z0 + mid * cw;
        const sx = w.ax === "x" ? cw : T, sz = w.ax === "x" ? T : cw;
        g.add(window.PropRig ? mesh(PropRig.brokenWall(sx, h, sz), (i + r.x) % 2 ? brick : brick2, cx, h / 2, cz) : mesh(box(sx, h, sz), (i + r.x) % 2 ? brick : brick2, cx, h / 2, cz));
        covers.push({ minx: cx - sx / 2, maxx: cx + sx / 2, minz: cz - sz / 2, maxz: cz + sz / 2, h });
        if (r.floors === 2 && h > tall * 0.8 && Math.random() < 0.8) {
          const h2 = rnd(0.7, 2.6);
          g.add(mesh(box(sx, h2, sz), brick, cx, h + h2 / 2 + 0.3, cz));
        }
      }
    }
    if (r.floors === 2) { // broken first-floor slab pieces
      for (let i = 0; i < 3; i++) {
        const sw = rnd(2.5, r.w * 0.5), sd = rnd(2.5, r.d * 0.6);
        const sx = r.x + rnd(-r.w / 2 + sw / 2 + 0.3, r.w / 2 - sw / 2 - 0.3), sz = r.z + rnd(-r.d / 2 + sd / 2 + 0.3, r.d / 2 - sd / 2 - 0.3);
        const sl = mesh(box(sw, 0.3, sd), slab, sx, tall + 0.15, sz);
        sl.rotation.z = rnd(-0.06, 0.06);
        g.add(sl);
      }
      for (const sx of [-1, 1]) g.add(mesh(box(0.4, 0.5, r.d * 0.9), slab, r.x + sx * (r.w / 2 - 0.3), tall + 0.05, r.z)); // beams
    }
    g.add(mesh(box(r.w - 0.6, 0.06, r.d - 0.6), mat(0x2d2a26), r.x, 0.03, r.z, false)); // scorched floor
    for (let i = 0; i < 16; i++) { // rubble
      const s = rnd(0.25, 0.9), a = rnd(0, 6.28), rr = rnd(0.2, 0.9);
      const rb = rubbleBlock(s, s * rnd(0.5, 1), s, i % 3 ? brick : slab, r.x + Math.cos(a) * (r.w / 2 + 0.4) * rr + rnd(-1, 1), s * 0.3, r.z + Math.sin(a) * (r.d / 2 + 0.4) * rr);
      rb.rotation.set(rnd(-0.4, 0.4), rnd(0, 3), rnd(-0.4, 0.4));
      g.add(rb);
    }
    worldGroup.add(g);
  }

  // ---------------------------------------------------------------- puddles
  // A puddle is a patch of water laid at a fixed level over a crater / hollow. Each vertex is faded by how deep the water is
  // there (terrain below the level), so the shoreline follows the real ground contour instead of being a perfect circle; a darker
  // wet-ground ring is draped on the terrain around it. The surface reflects a small sky environment and ripples in the rain.
  let _env = null, _envTH = null;
  function skyEnv() {
    if (_env && _envTH === TH) return _env;
    const sc = new THREE.Scene();
    const geo = new THREE.SphereGeometry(50, 24, 12), pos = geo.attributes.position, col = [];
    const top = new THREE.Color(TH.skyTop), hor = new THREE.Color(TH.fog), gnd = new THREE.Color(TH.hemiGround), c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i) / 50;
      if (y >= 0) c.copy(hor).lerp(top, Math.pow(y, 0.6)); else c.copy(hor).lerp(gnd, Math.min(1, -y * 2));
      col.push(c.r, c.g, c.b);
    }
    geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    sc.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false })));
    const pm = new THREE.PMREMGenerator(renderer);
    _env = pm.fromScene(sc, 0.03).texture;
    _envTH = TH;
    pm.dispose();
    return _env;
  }
  function puddleMesh(cx, cz, R, wl, opt) {
    const rings = 12, segs = 44, pos = [], col = [], idx = [], alpha = [];
    const lim = opt.wet ? 0.4 : 0.0;
    const sm = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
    const wob = [rnd(0, 6), rnd(0, 6), rnd(0, 6)]; // irregular outline
    pos.push(cx, 0, cz); // centre
    for (let r = 0; r <= rings; r++) for (let sI = 0; sI < segs; sI++) {
      if (r === 0 && sI > 0) continue;
      const rr = (r / rings) * R, a = (sI / segs) * 6.2832;
      const x = cx + Math.cos(a) * rr * (1 + 0.12 * Math.sin(a * 3 + wob[0]) + 0.07 * Math.sin(a * 5 + wob[1])), z = cz + Math.sin(a) * rr * (1 + 0.1 * Math.sin(a * 2 + wob[2]));
      if (r > 0) pos.push(x, 0, z);
    }
    const vcount = pos.length / 3;
    const out = new Float32Array(vcount * 3), cc = new Float32Array(vcount * 4);
    const cs = new THREE.Color(), shallow = new THREE.Color(opt.shallow), deep = new THREE.Color(opt.deep);
    const A = new Float32Array(vcount);
    for (let i = 0; i < vcount; i++) {
      const x = pos[i * 3], z = pos[i * 3 + 2], ty = terrainY(x, z), depth = wl - ty;
      let al;
      if (opt.wet) { out[i * 3 + 1] = ty + 0.035; al = sm(-0.45, 0.02, depth) * (1 - sm(0.02, 0.2, depth)) * 0.0 + sm(-0.45, 0.0, depth) * 0.55; }
      else { out[i * 3 + 1] = wl; al = sm(0.0, 0.1, depth) * opt.alpha; }
      out[i * 3] = x; out[i * 3 + 2] = z;
      cs.copy(shallow).lerp(deep, sm(0.02, opt.deepAt, depth));
      cc[i * 4] = cs.r; cc[i * 4 + 1] = cs.g; cc[i * 4 + 2] = cs.b; cc[i * 4 + 3] = al;
      A[i] = al;
    }
    // triangles: centre fan + ring strips; skip any triangle that is entirely dry
    const ringStart = (r) => (r === 0 ? 0 : 1 + (r - 1) * segs);
    const idxAt = (r, sI) => (r === 0 ? 0 : ringStart(r) + (sI % segs));
    const push = (a, b, c) => { if (A[a] > 0.01 || A[b] > 0.01 || A[c] > 0.01) idx.push(a, b, c); };
    for (let sI = 0; sI < segs; sI++) push(0, idxAt(1, sI + 1), idxAt(1, sI));
    for (let r = 1; r < rings; r++) for (let sI = 0; sI < segs; sI++) {
      const a = idxAt(r, sI), b = idxAt(r, sI + 1), c = idxAt(r + 1, sI), d = idxAt(r + 1, sI + 1);
      push(a, b, c); push(b, d, c);
    }
    void lim;
    if (!idx.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(out, 3));
    g.setAttribute("color", new THREE.BufferAttribute(cc, 4));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }
  function addPuddles(ice) {
    const env = skyEnv();
    const spec = ice
      ? { shallow: 0xd9ecf5, deep: 0x7fa8c0, deepAt: 0.5, alpha: 0.88 }
      : { shallow: 0x4a4333, deep: 0x151c1e, deepAt: 0.35, alpha: 0.9 };
    const wm = new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, roughness: ice ? 0.14 : 0.04, metalness: 0.0, envMap: env, envMapIntensity: ice ? 0.8 : 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const wetM = new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, roughness: 0.55, metalness: 0.0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
    const uTime = { value: 0 };
    if (!ice && TH.rain) {
      wm.onBeforeCompile = (sh) => {
        sh.uniforms.uTime = uTime;
        sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec2 vWxz;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvWxz = (modelMatrix * vec4(transformed, 1.0)).xz;");
        sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec2 vWxz; uniform float uTime;").replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
{
  vec2 rp = vWxz * 2.2; vec2 cell = floor(rp); vec2 f = fract(rp) - 0.5;
  float rn = fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453);
  float t = fract(uTime * 0.9 + rn); float rr = length(f);
  float ring = sin((rr - t * 0.55) * 42.0) * smoothstep(0.16, 0.0, abs(rr - t * 0.55)) * (1.0 - t);
  normal = normalize(normal + vec3(ring * 0.5, 0.0, ring * 0.5));
}`);
      };
    }
    const list = [];
    for (const c of TERR.craters) if (c.d >= (ice ? 0.7 : 0.55)) list.push({ x: c.x, z: c.z, r: c.r * 1.15, wl: terrainY(c.x, c.z) + c.d * 0.4 });
    // plus rain-filled hollows and rutted low spots (mud level): find local minima of the heightmap
    if (!ice) {
      for (let tries = 0, got = 0; tries < 400 && got < 14; tries++) {
        const x = rnd(-80, 80), z = rnd(-250, 0);
        const h0 = terrainY(x, z);
        let lowest = true;
        for (let k = 0; k < 8; k++) { const a = k * 0.785; if (terrainY(x + Math.cos(a) * 3, z + Math.sin(a) * 3) < h0 + 0.02) { lowest = false; break; } }
        if (!lowest) continue;
        list.push({ x, z, r: rnd(2.2, 4.2), wl: h0 + rnd(0.1, 0.22) });
        got++;
      }
    }
    for (const p of list) {
      const water = puddleMesh(p.x, p.z, p.r * 1.5, p.wl, { ...spec });
      if (!water) continue;
      const wet = puddleMesh(p.x, p.z, p.r * 1.6, p.wl, { shallow: ice ? 0x9aaab4 : 0x2a2016, deep: ice ? 0x9aaab4 : 0x2a2016, deepAt: 1, alpha: 1, wet: true });
      if (wet) { const wmesh = new THREE.Mesh(wet, wetM); wmesh.receiveShadow = true; wmesh.renderOrder = 1; worldGroup.add(wmesh); }
      const m = new THREE.Mesh(water, wm);
      m.renderOrder = 2;
      if (!ice && TH.rain) m.onBeforeRender = () => { uTime.value = performance.now() / 1000; };
      worldGroup.add(m);
    }
  }

  // ---------------------------------------------------------------- destructible world
  // covers can carry .d = { hp, max, kind, bullet (damage multiplier from bullets), blast, crush, obj, deb, link }
  const debris = [];
  const DEBRIS_MAX = 360;
  let _dgeo = null;
  function resetDestruct() {
    for (const b of BLASTU.value) b.w = 0;
    for (const o of debris) scene.remove(o.mesh);
    debris.length = 0;
    for (const f of treeFall) scene.remove(f.g);
    treeFall.length = 0;
    treeData.length = 0;
    clearTurrets();
  }
  function spawnDebris(kind, x, y, z, n, spd, ax = 0, az = 0, sc = 1) {
    if (!window.PropRig) return;
    if (!_dgeo) _dgeo = PropRig.debrisSet();
    for (let i = 0; i < n; i++) {
      let o;
      if (debris.length >= DEBRIS_MAX) o = debris.shift();
      else {
        o = { mesh: new THREE.Mesh(_dgeo[kind], PropRig.mat) };
        o.mesh.castShadow = true;
        scene.add(o.mesh);
      }
      o.mesh.geometry = _dgeo[kind];
      o.mesh.position.set(x, y, z);
      o.mesh.rotation.set(rnd(0, 6), rnd(0, 6), rnd(0, 6));
      o.mesh.scale.setScalar(sc * rnd(0.7, 1.3));
      o.vx = ax * spd * 0.5 + rnd(-1, 1) * spd * 0.5;
      o.vz = az * spd * 0.5 + rnd(-1, 1) * spd * 0.5;
      o.vy = rnd(0.4, 1) * spd;
      o.sx = rnd(-8, 8);
      o.sz = rnd(-8, 8);
      o.rest = false;
      debris.push(o);
    }
  }
  function updateDebris(dt) {
    for (const o of debris) {
      if (o.rest) continue;
      o.vy -= 17 * dt;
      const m = o.mesh;
      m.position.x += o.vx * dt;
      m.position.y += o.vy * dt;
      m.position.z += o.vz * dt;
      m.rotation.x += o.sx * dt;
      m.rotation.z += o.sz * dt;
      const gy = terrainY(m.position.x, m.position.z) + 0.07;
      if (m.position.y < gy) {
        m.position.y = gy;
        if (Math.abs(o.vy) < 1.2) { o.rest = true; m.rotation.x = Math.round(m.rotation.x / 1.57) * 1.57; m.rotation.z = Math.round(m.rotation.z / 1.57) * 1.57; }
        o.vy = -o.vy * 0.3; o.vx *= 0.55; o.vz *= 0.55; o.sx *= 0.5; o.sz *= 0.5;
      }
    }
    for (let i = treeFall.length - 1; i >= 0; i--) {
      const f = treeFall[i];
      f.t += dt;
      const k = Math.min(1, f.t / 1.4), e = k * k;
      f.tilt.rotation.x = e * 1.45 + (k >= 1 ? 0 : 0) + (k > 0.85 ? Math.sin((k - 0.85) * 40) * 0.03 * (1 - k) * 6 : 0);
      if (!f.landed && k >= 0.9) { f.landed = true; spawnDebris("leaf", f.x + f.dx * 3, 0.6, f.z + f.dz * 3, 8, 3); puff(f.x + f.dx * 4, 0.4, f.z + f.dz * 4, 0x6b5a3a, 0.9, 5); }
      if (k >= 1) treeFall.splice(i, 1);
    }
  }
  function coverCenter(c) { return [(c.minx + c.maxx) / 2, ((c.y0 || 0) + c.h) / 2, (c.minz + c.maxz) / 2]; }
  function damageCover(c, dmg, x, y, z) {
    const d = c.d;
    if (!d || d.dead || dmg <= 0) return;
    d.hp -= dmg;
    if (d.kind === "bags" && !d.half && d.hp < d.max * 0.55) { // shot to pieces: slumps and spills
      d.half = true;
      d.obj.scale.y = 0.78;
      spawnDebris("bag", x, Math.max(y, 0.4), z, 4, 3);
    }
    if (d.hp <= 0) breakCover(c, x, z);
  }
  function breakCover(c, fx, fz) {
    const d = c.d;
    if (!d || d.dead) return;
    d.dead = true;
    const i = covers.indexOf(c);
    if (i >= 0) covers.splice(i, 1);
    if (d.obj && d.obj.parent) d.obj.parent.remove(d.obj);
    const [cx, cy, cz] = coverCenter(c);
    const sizeX = c.maxx - c.minx, sizeZ = c.maxz - c.minz, vol = sizeX * sizeZ * Math.max(0.6, c.h - (c.y0 || 0));
    const n = Math.min(26, Math.round(4 + vol * 1.4));
    let ax = cx - fx, az = cz - fz;
    const al = Math.hypot(ax, az) || 1;
    ax /= al; az /= al;
    for (const kind of d.deb || ["chunk"]) {
      for (let k = 0; k < n / (d.deb || [1]).length; k++) spawnDebris(kind, rnd(c.minx, c.maxx), (c.y0 || 0) + rnd(0.2, Math.max(0.3, c.h - (c.y0 || 0))), rnd(c.minz, c.maxz), 1, 3 + vol * 0.3, ax, az, kind === "slab" ? 1 : 1);
    }
    puff(cx, cy, cz, d.dust || 0xb0a590, 1.2 + Math.min(2, vol * 0.1), 9);
    sfxAt("impact", cx, cz, { vol: 0.8, gap: 0.12 });
    for (const l of d.link || []) breakCover(l, fx, fz);
    if (d.onBreak) d.onBreak();
  }
  function coverBlast(x, y, z, radius, dmg) {
    for (const c of covers.slice()) {
      if (!c.d) continue;
      const dx = Math.max(c.minx - x, 0, x - c.maxx), dz = Math.max(c.minz - z, 0, z - c.maxz), dy = Math.max((c.y0 || 0) - y, 0, y - c.h);
      const d = Math.hypot(dx, dz, dy);
      if (d < radius) damageCover(c, dmg * (1 - d / radius) * (c.d.blast || 1), x, y, z);
    }
    if (dmg >= 60) for (const t of treeData) if (!t.down && Math.hypot(t.x - x, t.z - z) < radius * 0.9) fellTree(t, t.x - x, t.z - z);
  }
  // ---- trees (instanced) can be toppled by tanks and blasts
  const treeData = [], treeFall = [];
  let treeRefs = null;
  function fellTree(t, dx, dz) {
    if (t.down || !treeRefs) return;
    t.down = true;
    const l = Math.hypot(dx, dz) || 1;
    dx /= l; dz /= l;
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (const im of treeRefs.insts) { im.setMatrixAt(t.i, zero); im.instanceMatrix.needsUpdate = true; }
    const yaw = new THREE.Group(), tilt = new THREE.Group(), spin = new THREE.Group();
    yaw.position.set(t.x, t.ty - 0.1, t.z);
    yaw.rotation.y = Math.atan2(dx, dz);
    spin.rotation.y = t.ry;
    spin.scale.set(t.s, t.sy, t.s);
    for (let k = 0; k < treeRefs.insts.length; k++) {
      const m = new THREE.Mesh(treeRefs.insts[k].geometry, treeRefs.insts[k].material);
      m.castShadow = true;
      spin.add(m);
    }
    tilt.add(spin);
    yaw.add(tilt);
    scene.add(yaw);
    treeFall.push({ g: yaw, tilt, t: 0, x: t.x, z: t.z, dx, dz, landed: false });
    spawnDebris("leaf", t.x, 3, t.z, 5, 3);
  }
  function crushTrees(x, z, r) {
    for (const t of treeData) if (!t.down && (t.x - x) * (t.x - x) + (t.z - z) * (t.z - z) < (r + 0.5) * (r + 0.5)) fellTree(t, t.x - x, t.z - z);
  }

  // ---------------------------------------------------------------- ruined buildings
  // every ruin gets its own look (wall material, damage, windows, furnishing and set-dressing) from its index
  const RUIN_STYLES = [
    { cols: [0x9b6b52, 0x8c6048], soot: 0.35, dmg: 0.6, win: 0.34, paint: 0x5a4632 },
    { cols: [0xb89a62, 0xa8895a], soot: 0.3, dmg: 0.5, win: 0.42, paint: 0xcfc8b8 },
    { cols: [0x8a8a84, 0x777772], soot: 0.5, dmg: 0.7, win: 0.28, paint: 0x4a5a6a, grit: true },
    { cols: [0xc8bca0, 0xb9ad92], soot: 0.45, dmg: 0.55, win: 0.4, paint: 0x6a7a5a },
    { cols: [0x7a5a4c, 0x6a4c40], soot: 0.85, dmg: 0.8, win: 0.3, paint: 0x2a2420 },
    { cols: [0xd8d4c8, 0xc8c4b6], soot: 0.55, dmg: 0.5, win: 0.45, paint: 0x3a5a7a }
  ];
  const RUIN_ORDER = [2, 0, 4, 1, 5, 3];
  function addRuin(r, idx) {
    if (!window.PropRig) return addRuinOld(r);
    idx = idx || 0;
    const R = PropRig.rng(idx * 7919 + 31), rr = (a, b) => a + R() * (b - a);
    const st = RUIN_STYLES[RUIN_ORDER[idx % 6]];
    const two = r.floors === 2;
    const brickM = [0, 1].map((k) => mat(st.cols[k], { tex: st.grit ? "grit" : "brick", vertexColors: true }));
    const slab = mat(0x7d7d78, { tex: "grit" });
    const g = new THREE.Group();
    const T = 0.5, FL = 3.4, ST = 0.3, FY = FL + ST;
    const pool = ["chimney", "rafters", "shop", "car", "sand", "crates"];
    if (two) pool.push("tank");
    for (let i = pool.length - 1; i > 0; i--) { const j = (R() * (i + 1)) | 0; [pool[i], pool[j]] = [pool[j], pool[i]]; }
    const has = new Set(pool.slice(0, 3));
    const tY = (x, z) => terrainY(x, z);
    let pc = 0;
    const mkMesh = (geo, m, x, y, z, shadow = true, ry = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.y = ry; o.castShadow = shadow; o.receiveShadow = true; g.add(o); return o; };

    // one wall piece = group (so decor breaks with it) + collider
    const piece = (L, h, y0, cx, cz, ax, side, m, dmgMul = 1) => {
      const pg = new THREE.Group();
      pg.position.set(cx, y0, cz);
      pg.rotation.y = side === "f" ? 0 : side === "b" ? Math.PI : side === "l" ? -Math.PI / 2 : Math.PI / 2;
      const wm = new THREE.Mesh(PropRig.brokenWall(L, h, T, { seed: ++pc + idx * 100, dmg: st.dmg * dmgMul, soot: st.soot }), m);
      wm.position.y = h / 2;
      wm.castShadow = wm.receiveShadow = true;
      pg.add(wm);
      g.add(pg);
      const sx = ax === "x" ? L : T, sz = ax === "x" ? T : L;
      const c = { minx: cx - sx / 2, maxx: cx + sx / 2, minz: cz - sz / 2, maxz: cz + sz / 2, h: y0 + h };
      if (y0 > 0) c.y0 = y0;
      c.d = { hp: 170, max: 170, kind: "wall", bullet: 0.02, blast: 1, crush: true, obj: pg, deb: ["brick", "chunk"], link: [] };
      covers.push(c);
      return { c, pg };
    };
    const pile = (x, z, rad, seed) => { const o = mkMesh(PropRig.rubblePile(rad, seed), PropRig.mat, x, tY(x, z), z); o.castShadow = true; return o; };
    const sideRot = { f: 0, b: Math.PI, l: -Math.PI / 2, r: Math.PI / 2 };
    const windowSeg = (cx, cz, ax, side, L, h, upper) => {
      const OW = Math.min(1.1, L - 0.5), pier = (L - OW) / 2, along = (o) => (ax === "x" ? [cx + o, cz] : [cx, cz + o]);
      const made = [];
      for (const s of [-1, 1]) { const [px, pz] = along(s * (OW / 2 + pier / 2)); made.push(piece(pier + 0.02, h, 0, px, pz, ax, side, brickM[pc % 2])); }
      const sill = piece(OW, 0.95, 0, cx, cz, ax, side, brickM[pc % 2]);
      const lh = h - 2.25;
      let lintel = null;
      if (lh > 0.2) { lintel = piece(OW + 0.02, lh, 2.25, cx, cz, ax, side, brickM[pc % 2]); made.push(lintel); }
      const sd = idx * 50 + pc;
      const fm = new THREE.Mesh(PropRig.windowFrame(OW, 1.3, sd, st.paint), PropRig.mat);
      fm.position.set(0, 1.6, 0);
      fm.castShadow = true;
      sill.pg.add(fm);
      const gl = new THREE.Mesh(PropRig.glassShards(OW - 0.1, 1.2, sd), PropRig.GLASS);
      gl.position.set(0, 1.6, 0);
      sill.pg.add(gl);
      for (const zs of [-0.7, 0.7]) { // glass on the ground on both sides
        const gs = new THREE.Mesh(PropRig.groundShards(zs > 0 ? 26 : 14, 0.55, 0.45, sd + (zs > 0 ? 1 : 2)), PropRig.GLASS);
        gs.position.set(0, 0, zs);
        sill.pg.add(gs);
      }
      if (upper) for (const p of made) p.c.d.link.push(upper);
      return made;
    };

    const sides = [
      { side: "f", ax: "x", x0: r.x - r.w / 2, z0: r.z + r.d / 2, len: r.w, front: true },
      { side: "b", ax: "x", x0: r.x - r.w / 2, z0: r.z - r.d / 2, len: r.w },
      { side: "l", ax: "z", x0: r.x - r.w / 2, z0: r.z - r.d / 2, len: r.d },
      { side: "r", ax: "z", x0: r.x + r.w / 2, z0: r.z - r.d / 2, len: r.d }
    ];
    const gapHalf = has.has("shop") ? 1.6 : 1.1;
    for (const w of sides) {
      const n = Math.round(w.len / 1.7), cw = w.len / n;
      for (let i = 0; i < n; i++) {
        const mid = i + 0.5;
        const cx = w.ax === "x" ? w.x0 + mid * cw : w.x0, cz = w.ax === "x" ? w.z0 : w.z0 + mid * cw;
        const m = brickM[(i + idx) % 2];
        const doorGap = w.front && Math.abs(mid - n / 2) < gapHalf;
        if (doorGap) {
          if (two) piece(cw + 0.02, FY - 2.4, 2.4, cx, cz, w.ax, w.side, m); // lintel over the opening
          if (Math.abs(mid - n / 2) < 0.6 || (Math.abs(mid - n / 2) < 0.51 + 0.01)) {
            const dm = mkMesh(PropRig.jambDoor(2.4, idx), PropRig.mat, cx + (i % 2 ? -cw / 2 : cw / 2) * 0, tY(cx, cz), cz);
            dm.castShadow = true;
          }
          continue;
        }
        if (!w.front && i > 0 && i < n - 1 && R() < 0.1 * st.dmg) { pile(cx, cz, rr(1.1, 1.7), idx * 20 + i); continue; } // collapsed section
        const edge = i === 0 || i === n - 1;
        if (!edge && R() < st.win) {
          const h = two ? FY : rr(2.7, 3.2);
          let upperC = null;
          if (two && R() < 0.82) { // broken upper storey sits on top
            const h2 = R() < 0.25 ? rr(0.5, 1.0) : rr(1.0, 2.6);
            upperC = piece(cw + 0.02, h2, FY, cx, cz, w.ax, w.side, brickM[0], 1.3).c;
          }
          windowSeg(cx, cz, w.ax, w.side, cw, h, upperC);
          continue;
        }
        const h = two ? FY : R() < 0.18 ? rr(0.5, 1.1) : rr(1.4, 3.0);
        const lower = piece(cw + 0.02, h, 0, cx, cz, w.ax, w.side, m);
        if (two && R() < 0.82) {
          const h2 = R() < 0.25 ? rr(0.5, 1.0) : rr(1.0, 2.6);
          const up = piece(cw + 0.02, h2, FY, cx, cz, w.ax, w.side, brickM[0], 1.3);
          lower.c.d.link.push(up.c);
        }
      }
    }

    // interior footprint, floors and stairs (two-storey): same walkable geometry as before
    const ix0 = r.x - r.w / 2 + T / 2, ix1 = r.x + r.w / 2 - T / 2, izb = r.z - r.d / 2 + T / 2, izf = r.z + r.d / 2 - T / 2;
    let stairsX1 = ix0;
    if (two) {
      const SW = 1.4, run = 4.6, sz0 = izf - 0.15, sz1 = sz0 - run, sx0 = ix0, sx1 = ix0 + SW;
      stairsX1 = sx1;
      const steps = Math.round(FY / 0.26);
      for (let i = 0; i < steps; i++) {
        const top = ((i + 1) * FY) / steps, dz = run / steps;
        g.add(mesh(box(SW, top, dz + 0.01), slab, (sx0 + sx1) / 2, top / 2, sz0 - (i + 0.5) * dz));
      }
      surfaces.push({ minx: sx0, maxx: sx1, minz: sz1, maxz: izf, ramp: true, z0: izf - 0.6, z1: sz1, y0: 0, y1: FY });
      const slabs = [[sx1, ix1, izb, izf], [sx0, sx1, izb, sz1]];
      for (const [a, b, c, d] of slabs) {
        const sm = mesh(box(b - a, ST, d - c), slab, (a + b) / 2, FY - ST / 2, (c + d) / 2);
        g.add(sm);
        covers.push({ minx: a, maxx: b, minz: c, maxz: d, y0: FY - ST, h: FY, floor: true });
        surfaces.push({ minx: a, maxx: b, minz: c, maxz: d, y: FY });
        // chipped slab edge pieces hanging off
        if (R() < 0.7) { const e = mesh(box(rr(0.6, 1.4), 0.25, rr(0.5, 1)), slab, rr(a, b), FY - 0.2, rr(c, d)); e.rotation.z = rr(-0.5, 0.5); g.add(e); }
      }
      surfaces.push({ minx: r.x - r.w / 2 - T / 2, maxx: r.x + r.w / 2 + T / 2, minz: r.z - r.d / 2 - T / 2, maxz: izb, y: FY });
      surfaces.push({ minx: r.x - r.w / 2 - T / 2, maxx: r.x + r.w / 2 + T / 2, minz: izf, maxz: r.z + r.d / 2 + T / 2, y: FY });
      surfaces.push({ minx: r.x - r.w / 2 - T / 2, maxx: ix0, minz: izb, maxz: izf, y: FY });
      surfaces.push({ minx: ix1, maxx: r.x + r.w / 2 + T / 2, minz: izb, maxz: izf, y: FY });
    }

    // scorched floor patches, furniture, rubble, glass
    for (let i = 0; i < 4; i++) {
      const dc = new THREE.Mesh(new THREE.CircleGeometry(rr(0.8, 2.2), 14), new THREE.MeshBasicMaterial({ color: 0x120f0c, transparent: true, opacity: rr(0.35, 0.6), depthWrite: false }));
      dc.rotation.x = -Math.PI / 2;
      dc.scale.set(1, rr(0.6, 1.2), 1);
      const px = rr(ix0 + 1.5, ix1 - 1.5), pz = rr(izb + 1.2, izf - 1.2);
      dc.position.set(px, tY(px, pz) + 0.05, pz);
      g.add(dc);
    }
    const kinds = ["bed", "table", "cabinet", "stove", "sofa", "shelf", "crate", "barrel"];
    const nFurn = 3 + ((R() * 3) | 0);
    for (let i = 0; i < nFurn; i++) {
      const kind = kinds[(R() * kinds.length) | 0];
      const fx = rr(Math.max(ix0 + 0.9, stairsX1 + 0.9), ix1 - 0.9), fz = rr(izb + 0.9, izf - 0.9);
      const fm = mkMesh(PropRig.furniture(kind, idx * 31 + i), PropRig.mat, fx, tY(fx, fz), fz, true, rr(0, 6.28));
      if (kind === "bed" || kind === "sofa" || kind === "shelf") fm.rotation.z = (R() - 0.5) * 0.25;
    }
    if (two) for (let i = 0; i < 3; i++) { // wrecked upper floor
      const kind = ["bed", "table", "cabinet", "crate", "sofa"][(R() * 5) | 0];
      mkMesh(PropRig.furniture(kind, idx * 17 + i), PropRig.mat, rr(stairsX1 + 1.2, ix1 - 1), FY, rr(izb + 1, izf - 1.4), true, rr(0, 6.28));
    }
    for (let i = 0; i < 5; i++) { // rubble outside the walls
      const a = rr(0, 6.28), px = r.x + Math.cos(a) * (r.w / 2 + rr(1, 2.4)), pz = r.z + Math.sin(a) * (r.d / 2 + rr(1, 2.4));
      pile(px, pz, rr(0.8, 1.6), idx * 40 + i);
    }
    pile(rr(ix0 + 1, ix1 - 1), rr(izb + 1, izf - 1), rr(1.1, 1.8), idx * 90); // collapsed ceiling inside

    // set-dressing unique to this building
    if (has.has("chimney")) {
      const H = (two ? FY + 2.4 : 4.4) + rr(-0.4, 0.6), cx = r.x + rr(-r.w / 3, r.w / 3), cz = r.z - r.d / 2 - 0.85;
      const cg = new THREE.Group();
      cg.position.set(cx, tY(cx, cz), cz);
      const cm = new THREE.Mesh(PropRig.brokenWall(1.0, H, 1.0, { seed: idx * 13, dmg: 0.9, soot: st.soot + 0.2 }), brickM[0]);
      cm.position.y = H / 2; cm.castShadow = true;
      cg.add(cm);
      g.add(cg);
      const c = { minx: cx - 0.5, maxx: cx + 0.5, minz: cz - 0.5, maxz: cz + 0.5, h: H };
      c.d = { hp: 230, max: 230, kind: "wall", bullet: 0.02, blast: 1, crush: true, obj: cg, deb: ["brick", "chunk"], link: [] };
      covers.push(c);
    }
    if (has.has("rafters")) {
      const rm = mkMesh(PropRig.rafters(r.w - 1, r.d - 1, idx), PropRig.mat, r.x, (two ? FY + 1.6 : 2.2), r.z);
      rm.castShadow = true;
    }
    if (has.has("shop")) {
      const aw = PropRig.awning(3.6, idx);
      const ag = new THREE.Group();
      ag.position.set(r.x, 0, r.z + r.d / 2 + 0.2);
      ag.add(new THREE.Mesh(aw.cloth, new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.95 })), new THREE.Mesh(aw.poles, PropRig.mat));
      g.add(ag);
    }
    if (has.has("tank") && two) {
      const tm = mkMesh(PropRig.waterTank(), PropRig.mat, ix1 - 1.3, FY, izb + 1.3);
      tm.castShadow = true;
    }
    if (has.has("car")) {
      const cx = r.x + (R() < 0.5 ? -1 : 1) * (r.w / 2 + 4.5), cz = r.z + rr(-2, 3);
      const cm = mkMesh(PropRig.wreckGeo(false, idx + 4), PropRig.mat, cx, tY(cx, cz), cz, true, rr(0, 3));
      cm.castShadow = true;
    }
    if (has.has("sand")) {
      const sx = r.x + rr(-2, 2), sz = r.z + r.d / 2 + 2.2;
      const bag = new THREE.Mesh(PropRig.sandbagGeo(3.2, 0.7, 3, { seed: idx }), PropRig.mat);
      bag.position.set(sx, tY(sx, sz), sz);
      bag.castShadow = bag.receiveShadow = true;
      g.add(bag);
      const c = { minx: sx - 1.6, maxx: sx + 1.6, minz: sz - 0.35, maxz: sz + 0.35, h: 1.08 };
      c.d = { hp: 130, max: 130, kind: "bags", bullet: 0.25, blast: 1, crush: true, obj: bag, deb: ["bag"], dust: 0xc2ab7c };
      covers.push(c);
    }
    if (has.has("crates")) {
      for (let i = 0; i < 4; i++) {
        const cx = r.x + rr(-r.w / 2, r.w / 2), cz = r.z + r.d / 2 + rr(1.2, 3.5);
        const cm = new THREE.Mesh(PropRig.crateGeo("box"), PropRig.mat);
        cm.position.set(cx, tY(cx, cz), cz);
        cm.rotation.y = rr(0, 6);
        cm.castShadow = cm.receiveShadow = true;
        g.add(cm);
        const c = { minx: cx - 0.5, maxx: cx + 0.5, minz: cz - 0.5, maxz: cz + 0.5, h: 1 };
        c.d = { hp: 70, max: 70, kind: "crate", bullet: 0.3, blast: 1.5, crush: true, obj: cm, deb: ["plank"], dust: 0x8a7050 };
        covers.push(c);
      }
    }
    worldGroup.add(g);
  }

  function addCover(x, z, w, d = 1) {
    if (window.PropRig) {
      const sb = propMesh(`bags${w}|${d}`, () => PropRig.sandbagGeo(w, d, 3, { seed: x * 7 + z }), null, x, 0, z);
      worldGroup.add(sb);
      const cv = { minx: x - w / 2, maxx: x + w / 2, minz: z - d / 2, maxz: z + d / 2, h: 1.08 };
      cv.d = { hp: 130 + w * 8, max: 130 + w * 8, kind: "bags", bullet: 0.25, blast: 1, crush: true, obj: sb, deb: ["bag"], dust: 0xc2ab7c };
      covers.push(cv);
      return;
    }
    const g = new THREE.Group();
    const bag = mat(0xb8a074, { tex: "sand" });
    const bag2 = mat(0xa28c62, { tex: "sand" });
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
    surfaces.length = 0;
    resetDestruct();
    COVER_SPOTS = TH.road ? COVERS_ROAD : COVERS_FIELD;
    RUINS = TH.road ? RUINS_ROAD : RUINS_FIELD;
    BR = null;
    // far ground: a frame around the terrain mesh (it used to be one big plane lying over the trenches)
    const groundMat = patchGround(new THREE.MeshStandardMaterial({ map: groundTexture(TH), roughness: 1 }), 0.0, !TH.mud && !TH.snow);
    const gTex = groundMat.map;
    gTex.repeat.set(1, 1);
    const frame = [[-350, 350, -950, GZ0], [-350, 350, GZ1, 150]];
    if (!TH.road) frame.push([-350, GX0, GZ0, GZ1], [GX1, 350, GZ0, GZ1]);
    else { // side strips are split so a band around the stream can be carved (below)
      const lb = [-62, 8], rb = [-134, -64]; // z range of the far stream (plus banks) on each side
      frame.push([-350, GX0, GZ0, lb[0]], [-350, GX0, lb[1], GZ1], [GX1, 350, GZ0, rb[0]], [GX1, 350, rb[1], GZ1]);
      for (const [x0, x1, [z0, z1]] of [[-350, GX0, lb], [GX1, 350, rb]]) {
        // 2 m across, 1 m along z so the seam with the terrain grid (1 m) lines up
        const nx = (x1 - x0) / 2, nz = z1 - z0, pos = [], uv = [], idx = [];
        for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
          const x = x0 + i * 2, z = z0 + j;
          pos.push(x, -0.04 + streamCarve(polyDist(STREAM_FAR, x, z)), z);
          uv.push((x + 350) / 10, (150 - z) / 11);
        }
        for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
          const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1;
          idx.push(a, c, b, b, c, d);
        }
        const bg = new THREE.BufferGeometry();
        bg.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
        bg.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
        bg.setIndex(idx);
        bg.computeVertexNormals();
        const bm = new THREE.Mesh(bg, groundMat);
        bm.receiveShadow = true;
        worldGroup.add(bm);
      }
    }
    for (const [x0, x1, z0, z1] of frame) {
      const pg = new THREE.PlaneGeometry(x1 - x0, z1 - z0);
      const uvA = pg.attributes.uv; // keep the same texel density as the old 700x1100 plane
      for (let i = 0; i < uvA.count; i++) uvA.setXY(i, ((x0 + uvA.getX(i) * (x1 - x0)) + 350) / 10, ((150 - z1) + uvA.getY(i) * (z1 - z0)) / 11);
      const gp = new THREE.Mesh(pg, groundMat);
      gp.rotation.x = -Math.PI / 2;
      gp.position.set((x0 + x1) / 2, -0.04, (z0 + z1) / 2);
      gp.receiveShadow = true;
      worldGroup.add(gp);
    }
    genTerrain();
    worldGroup.add(buildTerrainMesh());
    if (TH.road) buildRoadFeatures();

    // defence line wall + floodlight posts
    for (let x = -FIELD_X - 10; x < FIELD_X + 10; x += 6) {
      if (window.PropRig) { worldGroup.add(propMesh("wallbags", () => PropRig.sandbagGeo(5.8, 1.3, 3, { seed: 11 }), null, x, 0, LINE_Z)); continue; }
      const g = new THREE.Group();
      for (let row = 0; row < 3; row++) {
        const off = row % 2 ? 0.5 : 0;
        g.add(mesh(box(5.6, 0.4, 1.3), mat(row % 2 ? 0xa28c62 : 0xb8a074), off, 0.2 + row * 0.4, 0));
      }
      g.position.set(x, 0, LINE_Z);
      worldGroup.add(g);
    }
    for (let x = -60; x <= 60 && window.PropRig; x += 30) {
      worldGroup.add(propMesh("mast", () => PropRig.mastGeo(), PropRig.metal, x, 0, LINE_Z + 1.5));
      worldGroup.add(propMesh("lamps", () => PropRig.mastLamps(), LAMP_MAT, x, 0, LINE_Z + 1.5, false));
    }
    for (let x = -60; x <= 60 && !window.PropRig; x += 30) {
      worldGroup.add(mesh(box(0.25, 5, 0.25), mat(0x333333), x, 2.5, LINE_Z + 1.5));
      worldGroup.add(mesh(box(1.2, 0.5, 0.6), mat(0xfff2b0, { emissive: 0xffe9a0, emissiveIntensity: 0.8 }), x, 5, LINE_Z + 1.2, false));
    }
    // red line marker painted in front of the wall
    const mark = mesh(new THREE.PlaneGeometry(FIELD_X * 2 + 30, 0.7), new THREE.MeshBasicMaterial({ color: 0xff4136, transparent: true, opacity: 0.8 }), 0, 0.06, LINE_Z - 1.4, false);
    mark.rotation.x = -Math.PI / 2;
    worldGroup.add(mark);

    // flag (blue / yellow)
    if (window.PropRig) {
      worldGroup.add(propMesh("flagpole", () => PropRig.flagGeo(), PropRig.metal, 0, 0, LINE_Z + 8));
      const cloth = propMesh("flagcloth", () => PropRig.flagCloth(), FLAG_MAT, 0, 0, LINE_Z + 8, false);
      cloth.onBeforeRender = () => { flagTime.value = performance.now() / 1000; };
      worldGroup.add(cloth);
    } else {
      worldGroup.add(mesh(box(0.2, 11, 0.2), mat(0xcccccc), 0, 5.5, LINE_Z + 8));
      worldGroup.add(mesh(box(4.2, 1.3, 0.08), mat(0x1f5fbf, { roughness: 0.6 }), 2.2, 10.2, LINE_Z + 8, false));
      worldGroup.add(mesh(box(4.2, 1.3, 0.08), mat(0xffd500, { roughness: 0.6 }), 2.2, 8.9, LINE_Z + 8, false));
    }

    // camp behind the line: tents, crates
    for (const tx of [-45, -22, 30, 52]) {
      if (window.PropRig) {
        const tn = propMesh("tent" + (tx > 0 ? 1 : 0), () => PropRig.tentGeo(tx > 0 ? 1 : 0), null, tx, 0, LINE_Z + 14 + (tx % 3));
        worldGroup.add(tn);
        continue;
      }
      const tent = new THREE.Group();
      tent.add(mesh(box(6, 2.4, 8), mat(0x6b7a4a, { tex: "fabric" }), 0, 1.2, 0));
      const roof = mesh(box(6.6, 0.3, 8.6), mat(0x5b6a3c, { tex: "fabric" }), 0, 3, 0);
      tent.add(roof);
      tent.position.set(tx, 0, LINE_Z + 14 + (tx % 3));
      worldGroup.add(tent);
    }
    for (let i = 0; i < 12; i++) {
      const s = rnd(1, 1.6);
      if (window.PropRig) { const cb = propMesh("crate", () => PropRig.crateGeo("box"), null, rnd(-60, 60), 0, LINE_Z + rnd(6, 26)); cb.scale.setScalar(s); cb.rotation.y = rnd(0, 6.28); worldGroup.add(cb); continue; }
      worldGroup.add(mesh(box(s, s, s), mat(0x7a5a33, { tex: "wood" }), rnd(-60, 60), s / 2, LINE_Z + rnd(6, 26)));
    }

    // cover in the field
    for (const [x, z, w] of COVER_SPOTS) addCover(x, z, w);
    RUINS.forEach((r, i) => addRuin(r, i));
    if (TH.tallGrass) addTallGrass();

    // ammo crates at the start position (press E / A nearby to resupply)
    for (const c of CRATES) {
      const g = new THREE.Group();
      if (window.PropRig) g.add(propMesh("ammo", () => PropRig.crateGeo("ammo")));
      else {
        g.add(mesh(box(2.4, 1.2, 1.5), mat(0x6a7a48, { tex: "wood" }), 0, 0.6, 0));
        g.add(mesh(box(2.5, 0.16, 1.6), mat(0x2a3220), 0, 1.25, 0));
        g.add(mesh(box(0.6, 0.5, 0.05), new THREE.MeshBasicMaterial({ color: 0xf2e6a0 }), 0, 0.7, 0.78, false));
        g.add(mesh(box(0.5, 0.35, 0.8), mat(0x6a5a30), 0.5, 1.5, 0.1));
      }
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.6, 4), new THREE.MeshBasicMaterial({ color: 0xffd500, fog: false }));
      cone.rotation.x = Math.PI;
      cone.position.set(0, 3.1, 0);
      g.add(cone);
      const cy = terrainY(c.x, c.z);
      g.position.set(c.x, cy, c.z);
      worldGroup.add(g);
      covers.push({ minx: c.x - 1.25, maxx: c.x + 1.25, minz: c.z - 0.8, maxz: c.z + 0.8, y0: cy - 0.2, h: cy + 1.3 });
    }
    // sandbag walls along the trench lips. Soldiers right behind them fire over the top (see castRay's `lip`)
    TRENCH_BAGS.forEach(([z0, x, w, rows], i) => {
      if (TH.road && Math.abs(x - roadXAt(z0 - 2.3)) < w / 2 + ROAD_HW + 3) return; // leave the road causeway open
      const z = z0 - (z0 === DEF_TRENCHES[0] ? 2.35 : 2.65);
      let y = Infinity;
      for (let k = -1; k <= 1; k++) y = Math.min(y, terrainY(x + (k * w) / 2.2, z));
      const d = 0.95, hh = rows * 0.36;
      let obj;
      if (window.PropRig) obj = propMesh(`tbags${w}|${rows}|${i}`, () => PropRig.sandbagGeo(w, d, rows, { seed: i * 13 + 5 }), null, x, y - 0.05, z);
      else {
        obj = new THREE.Group();
        for (let r = 0; r < rows; r++) obj.add(mesh(box(w - (r % 2) * 0.4, 0.34, d), mat(r % 2 ? 0xa28c62 : 0xb8a074, { tex: "sand" }), 0, 0.17 + r * 0.36, 0));
        obj.position.set(x, y - 0.05, z);
      }
      worldGroup.add(obj);
      const cv = { minx: x - w / 2, maxx: x + w / 2, minz: z - d / 2, maxz: z + d / 2, y0: y - 0.3, h: y - 0.05 + hh, lip: true };
      cv.d = { hp: 160 + w * 10 * rows, max: 160 + w * 10 * rows, kind: "bags", bullet: 0.2, blast: 0.8, crush: true, obj, deb: ["bag"], dust: 0xc2ab7c };
      covers.push(cv);
    });

    // trees, rocks (instanced)
    const treeCount = TH.trees;
    const NT = !!window.PropRig;
    let trunk, leaves, leaves2;
    if (NT) {
      // temperate broadleaf trees: lighter, fresher leaf colours than the old pine greens; bare in the snow and mud levels
      const tl1 = new THREE.Color(TH.leaf1).lerp(new THREE.Color(0x5f9a3a), TH.night ? 0.08 : 0.34), tl2 = new THREE.Color(TH.leaf2).lerp(new THREE.Color(0xa6b845), TH.night ? 0.05 : 0.3);
      const tg = PropRig.treeGeos(tl1.getHex(), tl2.getHex(), !!(TH.snow || TH.mud));
      trunk = new THREE.InstancedMesh(tg.trunk, PropRig.mat, treeCount);
      leaves = new THREE.InstancedMesh(tg.foliage, new THREE.MeshStandardMaterial({ color: tl1.getHex(), vertexColors: true, roughness: 0.95 }), treeCount);
      leaves2 = new THREE.Object3D();
    } else {
      trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.3, 0.4, 3, 6), mat(0x5a3d22, { tex: "wood" }), treeCount);
      leaves = new THREE.InstancedMesh(new THREE.ConeGeometry(2.4, 7, 7), mat(TH.leaf1), treeCount);
      leaves2 = new THREE.InstancedMesh(new THREE.ConeGeometry(1.8, 5, 7), mat(TH.leaf2), treeCount);
    }
    const m4 = new THREE.Matrix4();
    for (let i = 0; i < treeCount; i++) {
      let x, z;
      if (TH.road) { [x, z] = roadTreeSpot(); } else if (Math.random() < 0.6) {
        x = (Math.random() < 0.5 ? -1 : 1) * rnd(FIELD_X + 6, FIELD_X + 130);
        z = rnd(-380, 70);
      } else {
        x = rnd(-170, 170);
        z = rnd(-380, -140);
      }
      const s = rnd(0.8, 1.5);
      const ty = terrainY(x, z);
      if (NT) {
        const sy = s * rnd(0.9, 1.3), ry = rnd(0, 6.28);
        treeData.push({ i, x, z, ty, s, sy, ry, down: false });
        m4.makeRotationY(ry).scale(new THREE.Vector3(s, sy, s)).setPosition(x, ty - 0.1, z);
        trunk.setMatrixAt(i, m4);
        leaves.setMatrixAt(i, m4);
        continue;
      }
      m4.makeScale(s, s, s).setPosition(x, ty + 1.5 * s, z);
      trunk.setMatrixAt(i, m4);
      m4.makeScale(s, s, s).setPosition(x, ty + 5.5 * s, z);
      leaves.setMatrixAt(i, m4);
      m4.makeScale(s, s, s).setPosition(x, ty + 8.5 * s, z);
      leaves2.setMatrixAt(i, m4);
    }
    treeRefs = NT ? { insts: [trunk, leaves] } : null;
    for (const m of NT ? [trunk, leaves] : [trunk, leaves, leaves2]) {
      m.castShadow = true;
      m.receiveShadow = true;
      worldGroup.add(m);
    }
    const rocks = new THREE.InstancedMesh(window.PropRig ? PropRig.rockGeo(5) : new THREE.DodecahedronGeometry(1.2, 0), mat(0x7b7f80, { tex: "grit" }), 60);
    for (let i = 0; i < 60; i++) {
      const s = rnd(0.5, 1.8), rx = rnd(-110, 110), rz = rnd(-300, 2), ry = terrainY(rx, rz);
      if (TH.road && (roadBlocked(rx, rz, 3) || rz > -4)) { m4.makeScale(0, 0, 0); rocks.setMatrixAt(i, m4); continue; }
      if (window.PropRig) m4.makeRotationY(rnd(0, 6.28)).scale(new THREE.Vector3(s * 1.3, s * 0.8, s)).setPosition(rx, ry + 0.3 * s, rz);
      else m4.makeScale(s * 1.3, s * 0.8, s).setPosition(rx, ry + 0.3 * s, rz);
      rocks.setMatrixAt(i, m4);
      // collision box for the rock (slightly smaller than the mesh bounds so it doesn't feel invisible-walled)
      covers.push({ minx: rx - 1.3 * s * 0.95, maxx: rx + 1.3 * s * 0.95, minz: rz - s * 0.95, maxz: rz + s * 0.95, h: ry + 0.3 * s + 0.8 * s * 0.9 });
    }
    rocks.castShadow = rocks.receiveShadow = true;
    worldGroup.add(rocks);

    if (TH.mud) {
      // craters, puddles and burnt-out wrecks
      const crater = new THREE.CircleGeometry(1, 20);
      addPuddles(false);
      for (let i = 0; i < 7; i++) {
        const g = new THREE.Group();
        if (window.PropRig) g.add(propMesh("wreck" + (i % 3), () => PropRig.wreckGeo(false, i % 3 + 1)));
        else {
          g.add(mesh(box(2, 1, 4.2), mat(0x2b2b2b), 0, 0.7, 0));
          g.add(mesh(box(1.8, 0.8, 1.8), mat(0x1f1f1f), 0, 1.5, 0.3));
        }
        { const wx = rnd(-60, 60), wz = rnd(-230, -20); g.position.set(wx, terrainY(wx, wz), wz); }
        g.rotation.y = rnd(0, 6.28);
        worldGroup.add(g);
      }
    }

    if (TH.snow) {
      const disc = new THREE.CircleGeometry(1, 20);
      addPuddles(true);
      const drift = new THREE.SphereGeometry(1, 10, 6);
      for (let i = 0; i < 18; i++) {
        const d = new THREE.Mesh(drift, new THREE.MeshStandardMaterial({ color: 0xf2f7fa, roughness: 1 }));
        d.scale.set(rnd(3, 8), rnd(0.5, 1.2), rnd(3, 7));
        { const dx_ = rnd(-FIELD_X - 20, FIELD_X + 20), dz_ = rnd(-260, -6); d.position.set(dx_, terrainY(dx_, dz_) - 0.1, dz_); }
        d.receiveShadow = true;
        worldGroup.add(d);
      }
      for (let i = 0; i < 6; i++) {
        const g = new THREE.Group();
        if (window.PropRig) g.add(propMesh("swreck" + (i % 3), () => PropRig.wreckGeo(true, i % 3 + 1)));
        else {
          g.add(mesh(box(2, 1, 4.2), mat(0x2b2b2b), 0, 0.7, 0));
          g.add(mesh(box(1.8, 0.8, 1.8), mat(0x1f1f1f), 0, 1.5, 0.3));
        }
        if (!window.PropRig) g.add(mesh(box(2.1, 0.2, 4.3), mat(0xf4f8fb), 0, 1.25, 0));
        { const wx = rnd(-60, 60), wz = rnd(-230, -20); g.position.set(wx, terrainY(wx, wz), wz); }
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
    if (window.SoldierRig) return SoldierRig.build(o); // smooth rigged soldier (soldier-rig.js)
    return buildSoldierBlocky(o);
  }
  function buildSoldierBlocky(o) {
    const root = new THREE.Group();
    root.rotation.order = "YXZ";
    const body = new THREE.Group();
    body.scale.setScalar(o.scale || 1);
    root.add(body);
    const camo = o.pixel ? "pixel" : "camo";
    const mU = mat(o.uniform, { tex: camo }), mP = mat(o.pants, { tex: camo }), mH = mat(o.helmet, { tex: "grit", roughness: 0.55 }), mSkin = mat(0xd2a679), mD = mat(0x1c1c1c);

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
    if (o.vest) body.add(mesh(box(0.54, 0.4, 0.34), mat(o.vest, { tex: "fabric" }), 0, 1.3, 0));
    body.add(mesh(box(0.34, 0.4, 0.14), mat(o.pack || 0x3a3a2a, { tex: "fabric" }), 0, 1.3, 0.22));
    body.add(mesh(new THREE.SphereGeometry(0.15, 8, 6), mSkin, 0, 1.72, 0));
    const helm = mesh(new THREE.SphereGeometry(0.19, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.62), mH, 0, 1.76, 0);
    body.add(helm);
    if (o.band) body.add(mesh(box(0.1, 0.12, 0.32), mat(o.band), 0.28, 1.4, 0, false)); // armband
    if (o.nvg) { // night-vision goggles on a helmet mount
      body.add(mesh(box(0.26, 0.08, 0.1), mD, 0, 1.84, -0.17, false));
      for (const sx of [-0.065, 0.065]) {
        const tubeG = new THREE.CylinderGeometry(0.05, 0.055, 0.15, 8);
        tubeG.rotateX(Math.PI / 2);
        body.add(mesh(tubeG, mD, sx, 1.78, -0.26, false));
        const lensG = new THREE.CircleGeometry(0.04, 8);
        const lens = new THREE.Mesh(lensG, new THREE.MeshBasicMaterial({ color: 0x55ff77, fog: false }));
        lens.rotation.y = Math.PI;
        lens.position.set(sx, 1.78, -0.34);
        body.add(lens);
      }
    }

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
    let rifleG = null, pistolG = null, shovelG = null, javG = null;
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
        shovelG.add(mesh(box(0.045, 0.045, 0.75), mat(0x6b4a2a, { tex: "wood" }), 0, 0, -0.35));
        shovelG.add(mesh(box(0.2, 0.03, 0.26), mat(0x9aa0a4, { tex: "metal", metalness: 0.4 }), 0, 0, -0.82));
        shovelG.visible = false;
        body.add(shovelG);
        javG = new THREE.Group();
        javG.position.set(0.24, 1.66, -0.05);
        const tube = new THREE.Group();
        const tubeM = mat(0x56603f, { tex: "metal" });
        const t1 = mesh(new THREE.CylinderGeometry(0.075, 0.075, 1.2, 10), tubeM, 0, 0, -0.1);
        t1.rotation.x = Math.PI / 2;
        tube.add(t1);
        for (const zz of [-0.66, 0.46]) { const cap = mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.16, 10), mat(0x3b4030), 0, 0, zz); cap.rotation.x = Math.PI / 2; tube.add(cap); }
        javG.add(tube);
        javG.add(mesh(box(0.2, 0.17, 0.26), mat(0x3a3f33, { tex: "metal" }), -0.17, 0.02, -0.28)); // CLU sight
        javG.add(mesh(box(0.08, 0.08, 0.06), mat(0x111111), -0.17, 0.02, -0.43));
        javG.userData.tube = tube;
        javG.visible = false;
        body.add(javG);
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
    return { root, body, legL, legR, armL, armR, muzzle, marker, rifle: rifleG, pistol: pistolG, shovel: shovelG, javelin: javG };
  }

  const FRIEND_LOOK = { uniform: 0x4d6b3a, pants: 0x46603a, helmet: 0x3a4d2a, vest: 0x2e3f22, band: 0x2f7be0, marker: 0x4aa8ff, nvg: true, pixel: true, camo: "pixel", vary: true, heads: ["helmet", "helmet|stubble", "helmet|beard", "helmet"], kit: ["antenna"], kitOpt: ["canteen", "holster"] };
  // first-person weapon + hands, parented to the camera (shown only in first-person view, not while scoped)
  let viewModel = null;
  function ensureViewModel() {
    if (viewModel || !window.SoldierRig || !SoldierRig.viewModel) return viewModel;
    viewModel = SoldierRig.viewModel(PLAYER_LOOK);
    viewModel.root.visible = false;
    camera.add(viewModel.root);
    return viewModel;
  }
  function updateViewModel(dt) {
    const vm = ensureViewModel();
    if (!vm) return;
    const show = firstPerson && !isScoped() && player.alive && !G.inVeh && !G.piloting && G.mode === "playing";
    vm.root.visible = show;
    if (!show) return;
    const w = WEAPONS[player.weapon];
    vm.update(dt, {
      weapon: player.weapon,
      reload: player.reloadT > 0 && w && w.reload ? 1 - player.reloadT / w.reload : -1,
      swap: player.swapT / 0.25,
      melee: player.meleeT > 0 ? 1 - player.meleeT / 0.35 : -1,
      speed: player.speed,
      aim: false,
      javAmmo: player.wp.javelin.ammo
    });
  }
  const PLAYER_LOOK = { uniform: 0x56753f, pants: 0x4a6640, helmet: 0x2f3f22, vest: 0x24331a, band: 0xffd500, pack: 0x2c3a20, extras: true, nvg: true, pixel: true, camo: "pixel", head: "helmet|stubble", kit: ["antenna", "holster", "canteen"] };
  const ENEMY_LOOK = {
    sniper: { uniform: 0x6a4a4a, camo: "woodland", pants: 0x3b2c2c, helmet: 0x232323, vest: 0x3d2323, vary: true, scarf: 0x8c8466, mask: 0x242424, heads: ["shemagh|mask", "helmet|mask", "shemagh|mask|glasses"], kit: ["canteen", "grenades"], kitOpt: ["antenna"] },
    rifle: { uniform: 0x6a4a4a, camo: "woodland", pants: 0x3b2c2c, helmet: 0x232323, vest: 0x3d2323, vary: true, mask: 0x242424, scarf: 0x9c8f6a, cap: 0x2f3a2c, patch: 0xc01c28,
      heads: ["helmet|mask", "helmet|mask", "helmet|beard|glasses", "shemagh|mask|glasses", "beanie|beard", "cap|stubble", "helmet|stubble", "helmet|beard"], kit: ["grenades", "holster"], kitOpt: ["antenna", "canteen", "satchel"] },
    runner: { uniform: 0x8a8a7a, camo: "woodland", pants: 0x4a4a42, helmet: 0x6a6a5a, rifle: false, vary: true, cap: 0x3a3a44, patch: 0xc01c28, scarf: 0x7a7258,
      heads: ["headband|stubble", "beanie|beard", "cap|stubble", "bare|beard", "hood|mask", "bare|stubble"], kit: ["nopack"], kitOpt: ["stripe", "satchel", "stripe"] },
    heavy: { uniform: 0x3a3a44, camo: "woodland", pants: 0x25252d, helmet: 0x15151a, vest: 0x55272a, shoulder: 0x7a1e1e, scale: 1.22, vary: true, mask: 0x1b1b1f, patch: 0xc01c28,
      heads: ["helmet|visor", "helmet|mask", "helmet|mask|glasses", "helmet|beard"], kit: ["neckguard", "thighplate", "ammobox"], kitOpt: ["bandolier", "grenades", "holster"] },
    commander: { uniform: 0x42242a, pants: 0x25171a, helmet: 0x111111, vest: 0x2a1015, shoulder: 0xc01c28, scale: 1.9, pack: 0x7a1e1e },
    rpg: { uniform: 0x5a4a3a, camo: "woodland", pants: 0x3b2f25, helmet: 0x2b2b2b, vest: 0x8a5a1a, shoulder: 0xc77d1a, vary: true, mask: 0x2a2520, scarf: 0xa89a74, cap: 0x4a3f2c,
      heads: ["helmet|mask|glasses", "beanie|beard", "shemagh|mask", "helmet|stubble"], kit: ["rockets", "grenades"], kitOpt: ["holster", "antenna", "canteen"] },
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
    betrayal: false,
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
  let apc = null; // the vehicle you are driving (or last drove / the first one parked)
  const vehs = []; // every friendly vehicle on the field
  const levelVehicles = (L = LEVEL) => L.vehicles || (L.vehicle ? [L.vehicle] : []);
  const _mzApc = new THREE.Vector3();
  function nearVeh(x, z, maxD = 1e9) { // nearest working vehicle
    let best = null, bd = maxD;
    for (const v of vehs) { if (!v.alive) continue; const d = Math.hypot(v.x - x, v.z - z); if (d < bd) { bd = d; best = v; } }
    return best;
  }
  // parking spots on level ground between the two squad trenches (never in a trench, a crater or on the road)
  function vehicleSpot(i) {
    const zc = (DEF_TRENCHES[0] + DEF_TRENCHES[1]) / 2 + 0.5;
    const tries = [];
    for (let k = 0; k < 24; k++) tries.push((k % 2 ? 1 : -1) * (7 + Math.floor(k / 2) * 3.5));
    let found = 0;
    for (const x of tries) {
      let lo = Infinity, hi = -Infinity;
      for (let dx = -2.5; dx <= 2.5; dx += 1.25) for (let dz = -4; dz <= 4; dz += 1) { const y = terrainY(x + dx, zc + dz); lo = Math.min(lo, y); hi = Math.max(hi, y); }
      if (hi - lo > 0.35 || lo < -0.4) continue;
      if (roadBlocked(x, zc, 1)) continue;
      if (covers.some((c) => c.maxx > x - 3.5 && c.minx < x + 3.5 && c.maxz > zc - 5 && c.minz < zc + 5)) continue;
      if (vehs.some((v) => Math.abs(v.x - x) < 7)) continue;
      if (found++ === i) return [x, zc];
    }
    return [i % 2 ? 9 : -9, zc];
  }

  function cylZ(r1, r2, len, seg = 8) {
    const g = new THREE.CylinderGeometry(r1, r2, len, seg);
    g.rotateX(Math.PI / 2);
    return g;
  }
  function cylX(r, len, seg = 10) {
    const g = new THREE.CylinderGeometry(r, r, len, seg);
    g.rotateZ(Math.PI / 2);
    return g;
  }

  // M2 Bradley-style IFV: sloped glacis, side skirts, track + road wheels, 25mm chain gun turret with TOW pod
  function buildApc() {
    if (window.VehicleRig) return VehicleRig.apc();
    return buildApcBlocky();
  }
  function buildApcBlocky() {
    const root = new THREE.Group();
    root.rotation.order = "YXZ";
    const olive = mat(0x6e7a4c, { tex: "metal" }), tan = mat(0x80895c, { tex: "metal" }), dark = mat(0x23272a, { tex: "grit" }), black = mat(0x111111);
    const rubber = mat(0x1d1f20, { tex: "grit" });
    const hull = new THREE.Group();
    root.add(hull);
    // lower hull + sloped glacis plate + angular upper hull
    hull.add(mesh(box(3.0, 0.8, 6.4), olive, 0, 0.95, 0));
    // solid front hull: sloped glacis running from the nose up to deck height, filled all the way back
    // under the turret so there is no gap between the hull and the turret base
    {
      const sh = new THREE.Shape(); // profile in (forward distance, height); extruded across the width
      sh.moveTo(3.75, 0.62);
      sh.lineTo(3.75, 0.95);
      sh.lineTo(2.25, 2.08);
      sh.lineTo(0.6, 2.08);
      sh.lineTo(0.6, 0.62);
      sh.closePath();
      const fg = new THREE.ExtrudeGeometry(sh, { depth: 2.9, bevelEnabled: false });
      fg.rotateY(Math.PI / 2); // shape x -> -z (forward), extrusion -> +x
      fg.translate(-1.45, 0, 0);
      hull.add(mesh(fg, tan));
    }
    hull.add(mesh(box(2.8, 0.2, 0.35), dark, 0, 0.62, -3.75)); // lower nose plate
    hull.add(mesh(box(0.5, 0.08, 0.35), black, -0.85, 2.12, -1.9)); // driver's hatch
    for (const sx of [-0.6, -1.1]) hull.add(mesh(box(0.16, 0.1, 0.12), black, sx, 2.13, -2.2)); // vision blocks
    hull.add(mesh(box(2.9, 0.75, 3.7), tan, 0, 1.7, 1.25)); // troop compartment
    for (const sx of [-1, 1]) { // sloped side plates on the upper hull
      const pl = mesh(box(0.14, 0.7, 3.5), olive, sx * 1.52, 1.62, 1.25);
      pl.rotation.z = sx * 0.28;
      hull.add(pl);
    }
    hull.add(mesh(box(2.85, 0.2, 0.9), olive, 0, 2.12, 2.5)); // rear deck
    hull.add(mesh(box(2.2, 0.55, 0.12), dark, 0, 1.55, 3.12)); // rear ramp
    hull.add(mesh(box(0.7, 0.35, 0.9), black, -0.9, 2.2, 0.6)); // hatch
    hull.add(mesh(box(0.45, 0.06, 0.45), black, 0.95, 2.14, 0.9));
    // tracks, skirts and road wheels
    const wheels = [];
    for (const sx of [-1, 1]) {
      hull.add(mesh(box(0.55, 0.85, 6.7), rubber, sx * 1.78, 0.55, 0)); // track run
      hull.add(mesh(box(0.1, 0.62, 5.5), olive, sx * 2.1, 1.05, 0.4)); // side skirt armour
      hull.add(mesh(box(0.1, 0.4, 1.0), tan, sx * 2.1, 0.88, -2.9));
      for (let i = 0; i < 6; i++) {
        const w = new THREE.Group();
        w.position.set(sx * 2.0, 0.42, -2.6 + i * 1.04);
        w.add(mesh(cylX(0.38, 0.22), dark));
        w.add(mesh(cylX(0.18, 0.26, 6), mat(0x6a6e70)));
        hull.add(w);
        wheels.push(w);
      }
      const sprocket = new THREE.Group();
      sprocket.position.set(sx * 2.0, 0.62, 3.3);
      sprocket.add(mesh(cylX(0.5, 0.2), dark));
      hull.add(sprocket);
      wheels.push(sprocket);
    }
    // turret (offset slightly, boxy Bradley shape)
    const turret = new THREE.Group();
    turret.position.set(0, 2.55, -0.55);
    hull.add(turret);
    turret.add(mesh(box(2.0, 0.85, 2.3), olive, 0, 0, 0.1));
    const front = mesh(box(2.0, 0.5, 0.5), tan, 0, 0.12, -1.18);
    front.rotation.x = -0.35;
    turret.add(front);
    turret.add(mesh(box(2.1, 0.12, 2.4), tan, 0, 0.48, 0.1)); // roof
    turret.add(mesh(box(0.6, 0.45, 0.6), black, 0.55, 0.78, 0.5)); // commander cupola
    turret.add(mesh(cylX(0.22, 0.5, 8), black, 0.55, 1.05, 0.5));
    // TOW launcher pod on the left side
    const tow = new THREE.Group();
    tow.position.set(-1.28, 0.2, 0.05);
    tow.add(mesh(box(0.55, 0.85, 1.3), olive, 0, 0, 0));
    for (const ty of [0.2, -0.2]) tow.add(mesh(cylZ(0.17, 0.17, 0.08, 8), black, 0, ty, -0.68));
    tow.add(mesh(box(0.18, 0.18, 0.12), black, 0.15, 0.5, -0.55)); // sight
    turret.add(tow);
    // smoke grenade launchers
    for (const sz of [-0.2, 0.05, 0.3]) turret.add(mesh(cylX(0.07, 0.2, 6), black, 1.08, 0.3, sz));
    // 25mm Bushmaster chain gun
    const gun = new THREE.Group();
    gun.position.set(-0.1, 0.12, -1.35);
    turret.add(gun);
    gun.add(mesh(box(0.42, 0.42, 0.7), dark, 0, 0, 0));
    gun.add(mesh(cylZ(0.12, 0.12, 2.0, 8), dark, 0, 0, -1.25)); // shroud
    gun.add(mesh(cylZ(0.05, 0.05, 1.2, 6), black, 0, 0, -2.55));
    const muzzle = new THREE.Object3D();
    muzzle.position.set(0, 0, -3.1);
    gun.add(muzzle);
    gun.add(mesh(box(0.3, 0.3, 0.5), tan, 0.65, 0, 0.1)); // coax MG housing
    hull.add(mesh(box(0.05, 1.6, 0.05), black, 1.3, 2.8, 2.9)); // antenna
    return { root, hull, wheels, turret, gun, muzzle };
  }

  const VEH = {
    apc: { hp: 700, r: 2.3, h: 2.7, max: 11, rev: 4.5, turn: 1.5, armor: 0.4, name: "APC" },
    tank: { hp: 1400, r: 2.6, h: 2.7, max: 8.5, rev: 3.5, turn: 1.1, armor: 0.15, name: "TANK" }
  };

  function buildTankVeh() {
    if (window.VehicleRig) return VehicleRig.tank();
    return buildTankVehBlocky();
  }
  function buildTankVehBlocky() {
    const root = new THREE.Group();
    root.rotation.order = "YXZ";
    const olive = mat(0x6c8352, { tex: "metal" }), dark = mat(0x23272b, { tex: "grit" }), white = mat(0xe8eef0);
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
    const v = { team: "friend", isVehicle: true, kind, spec, name: spec.name, armor: spec.armor, x, z, yaw: 0, speed: 0, hp: spec.hp, maxHp: spec.hp, alive: true, r: spec.r, h: spec.h, model, smokeT: 0, wheel: 0, wreckCover: null, home: [x, z] };
    model.root.position.set(x, terrainY(x, z), z);
    vehs.push(v);
    if (!apc || !apc.alive) apc = v;
    return v;
  }

  function removeVehicle(v) {
    scene.remove(v.model.root);
    if (v.wreckCover) covers.splice(covers.indexOf(v.wreckCover), 1);
    vehs.splice(vehs.indexOf(v), 1);
    if (apc === v) apc = vehs[0] || null;
  }
  function removeApc() { // all of them
    while (vehs.length) removeVehicle(vehs[0]);
    apc = null;
  }

  function damageApc(d, v = apc) {
    if (!v || !v.alive) return;
    v.hp -= d;
    if (G.inVeh && v === apc) {
      shake = Math.min(1, shake + 0.06);
      sfx("vehHit", { vol: 0.8, gap: 0.12 });
    }
    if (v.hp <= 0) destroyApc(v);
  }

  function destroyApc(v = apc) {
    v.hp = 0;
    v.alive = false;
    v.speed = 0;
    spawnFx(v.x, 1.6, v.z, 0xff8a1f, 45, 14, 0.22, 1.1);
    puff(v.x, 1.5, v.z, 0x222222, 2.2, 12);
    sfxAt("explosion", v.x, v.z, { size: 1.8, vol: 1.6, important: true });
    v.model.root.traverse((o) => {
      if (o.isMesh) o.material = mat(0x1a1a1a);
    });
    v.wreckCover = { minx: v.x - 1.7, maxx: v.x + 1.7, minz: v.z - 3.2, maxz: v.z + 3.2, y0: (v.gy || 0) - 0.3, h: (v.gy || 0) + 2.2 };
    covers.push(v.wreckCover);
    if (G.inVeh && v === apc) {
      exitVehicle();
      msg(`${v.name} DESTROYED`, 2);
    }
  }

  function enterVehicle() {
    G.inVeh = true;
    G.apcHeat = 0;
    player.yaw = apc.yaw;
    mouse.fire = false;
    msg(apc.kind === "tank" ? "TANK: W/S drive · A/D steer · Click = CANNON · Right-click = MG" : "APC: W/S drive · A/D steer · Click = 25mm · Right-click = gunner sight", 3);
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
    if (G.piloting) return;
    if (G.inVeh) return apc && apc.alive ? exitVehicle() : undefined;
    const v = nearVeh(player.x, player.z, 5.5);
    if (v) { apc = v; enterVehicle(); }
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
          killUnit(e, false, "runover");
          sfx("impact", { vol: 0.9, gap: 0.08 }); // run over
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
    fireShot(player, _mzApc.x, _mzApc.y, _mzApc.z, dir.x, dir.y, dir.z, 0.012 + (Math.abs(apc.speed) > 1 ? 0.006 : 0), 24, _mzApc.clone(), 300, apc.kind === "tank" ? "tankmg" : "apc");
    STATS.shots++;
    shake = Math.min(1, shake + 0.015);
    sfx("mg", { vol: 0.75, gap: 0.04, wet: 0.05 });
  }

  function fireCannon() {
    G.cannonCd = 1.6;
    STATS.shots++;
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
    sfx("cannon", { vol: 1.2, important: true, wet: 0.1 });
    if (hit.kind !== "none") explode(end.x, Math.max(end.y, 0.5), end.z, 7, 280, "cannon");
  }

  // area damage to enemies (player explosives); ignores armour
  // ---- cooked-off turrets: some destroyed tanks have their turret catch fire, then a few seconds later it is blasted
  // straight up (ammunition cook-off), tumbles through the air and crashes back down next to the wreck.
  const turretFx = [], turretWrecks = [];
  const TURRET_CHANCE = 0.45;
  const _tw = new THREE.Vector3();
  function startTurretFire(u) {
    const tur = u.model.turret;
    if (!tur || u.def.boss || Math.random() > TURRET_CHANCE) return;
    turretFx.push({ u, tur, t: 0, delay: rnd(3.2, 5.5), phase: 0, acc: 0, vx: 0, vy: 0, vz: 0, sx: 0, sy: 0, sz: 0, base: tur.rotation.clone(), bpos: tur.position.clone(), bounces: 0, rest: 0 });
  }
  function updateTurrets(dt) {
    for (let i = turretFx.length - 1; i >= 0; i--) {
      const f = turretFx[i], tur = f.tur;
      f.t += dt;
      if (f.phase === 0) { // burning: flames and smoke from the hatch, growing; shudders just before the blast
        tur.matrixAutoUpdate = true;
        tur.getWorldPosition(_tw);
        const k = Math.min(1, f.t / f.delay);
        f.acc += dt * (14 + 40 * k);
        while (f.acc >= 1) {
          f.acc -= 1;
          spawnFx(_tw.x + rnd(-0.5, 0.5), _tw.y + 0.7, _tw.z + rnd(-0.5, 0.5), Math.random() < 0.5 ? 0xff7a1a : 0xffc04a, 1, 1.2 + 2 * k, 0.28 + 0.25 * k, 0.55, -3);
          if (Math.random() < 0.6) puff(_tw.x + rnd(-0.4, 0.4), _tw.y + 1.0, _tw.z + rnd(-0.4, 0.4), 0x1d1d1d, 1.0 + k, 1);
        }
        if (f.delay - f.t < 0.8) { const j = (0.8 - (f.delay - f.t)) * 0.05; tur.rotation.set(f.base.x + rnd(-j, j), f.base.y + rnd(-j, j), f.base.z + rnd(-j, j)); tur.position.y = f.bpos.y + rnd(0, j * 1.5); }
        if (f.t >= f.delay) { // cook-off: the turret leaves the hull
          scene.attach(tur);
          tur.matrixAutoUpdate = true;
          tur.getWorldPosition(_tw);
          const a = rnd(0, Math.PI * 2), s = rnd(1.5, 4);
          f.vx = Math.cos(a) * s; f.vz = Math.sin(a) * s; f.vy = rnd(19, 25);
          f.sx = rnd(-3, 3); f.sy = rnd(-4, 4); f.sz = rnd(-3, 3);
          spawnFx(_tw.x, _tw.y, _tw.z, 0xff8a1f, 40, 14, 0.3, 0.9);
          spawnFx(_tw.x, _tw.y, _tw.z, 0xffe39a, 18, 18, 0.18, 0.5);
          puff(_tw.x, _tw.y + 0.5, _tw.z, 0x222222, 2.4, 10);
          flashAt(_tw, 2.2);
          sfxAt("explosion", _tw.x, _tw.z, { size: 1.6, vol: 1.7, important: true });
          if (Math.hypot(_tw.x - camPos.x, _tw.z - camPos.z) < 45) shake = Math.min(1, shake + 0.35);
          f.phase = 1;
        }
      } else if (f.phase === 1) { // ballistic flight, still burning
        f.vy -= 18 * dt;
        tur.position.x += f.vx * dt; tur.position.y += f.vy * dt; tur.position.z += f.vz * dt;
        tur.rotation.x += f.sx * dt; tur.rotation.y += f.sy * dt; tur.rotation.z += f.sz * dt;
        f.acc += dt * 30;
        while (f.acc >= 1) { f.acc -= 1; spawnFx(tur.position.x, tur.position.y, tur.position.z, 0xff7a1a, 1, 1.5, 0.3, 0.45, -2); puff(tur.position.x, tur.position.y, tur.position.z, 0x1d1d1d, 1.1, 1); }
        const gy = vgy(tur.position.x, tur.position.z) + 0.9;
        if (f.vy < 0 && tur.position.y <= gy) {
          tur.position.y = gy;
          if (f.bounces === 0) { // first impact: crash
            explode(tur.position.x, gy, tur.position.z, 4.5, 140, "turret");
            crushTrees(tur.position.x, tur.position.z, 3);
            puff(tur.position.x, 0.5, tur.position.z, 0x7b6a48, 2.2, 8);
            spawnDebris("chunk", tur.position.x, gy + 0.5, tur.position.z, 8, 7);
            if (Math.hypot(tur.position.x - camPos.x, tur.position.z - camPos.z) < 45) shake = Math.min(1, shake + 0.45);
          }
          f.bounces++;
          if (f.bounces >= 3 || Math.abs(f.vy) < 4) { f.phase = 2; f.rest = 0; }
          else { f.vy = -f.vy * 0.28; f.vx *= 0.4; f.vz *= 0.4; f.sx *= 0.4; f.sy *= 0.4; f.sz *= 0.4; }
        }
      } else { // settles at a tilt, burns on for a while, then is left as part of the wreck
        f.rest += dt;
        tur.rotation.x += (Math.round(tur.rotation.x / Math.PI) * Math.PI + 0.12 - tur.rotation.x) * Math.min(1, dt * 6);
        tur.rotation.z += (Math.round(tur.rotation.z / Math.PI) * Math.PI - 0.1 - tur.rotation.z) * Math.min(1, dt * 6);
        tur.position.y += (vgy(tur.position.x, tur.position.z) + 0.8 - tur.position.y) * Math.min(1, dt * 6);
        f.acc += dt * 10;
        while (f.acc >= 1) { f.acc -= 1; spawnFx(tur.position.x + rnd(-0.4, 0.4), tur.position.y + 0.5, tur.position.z + rnd(-0.4, 0.4), 0xff7a1a, 1, 1, 0.3, 0.5, -3); puff(tur.position.x, tur.position.y + 0.8, tur.position.z, 0x1d1d1d, 1.0, 1); }
        if (f.rest > 9) { turretWrecks.push(tur); turretFx.splice(i, 1); }
      }
    }
  }
  function clearTurrets() {
    for (const f of turretFx) if (f.phase > 0) scene.remove(f.tur);
    for (const t of turretWrecks) scene.remove(t);
    turretFx.length = 0; turretWrecks.length = 0;
  }

  function explode(x, y, z, radius, dmg, src) {
    addBlastMark(x, y, z, Math.max(1.2, radius * 0.7));
    spawnFx(x, y, z, 0xff8a1f, 28, 12, 0.2, 0.9);
    spawnFx(x, y, z, 0xffd27a, 12, 16, 0.12, 0.5);
    puff(x, y, z, 0x333333, 1.8, 6);
    flashAt(new THREE.Vector3(x, y, z), radius * 0.45);
    coverBlast(x, y, z, radius, dmg);
    sfxAt("explosion", x, z, { size: radius / 6.5, vol: 1.5, gap: 0.06, important: true });
    let any = false;
    for (const e of [...G.enemies]) {
      const d = Math.hypot(e.x - x, e.z - z), reach = radius + e.r;
      if (d < reach && y < e.h + 3) {
        damageUnit(e, dmg * (1 - 0.65 * (d / reach)), false, true, src);
        any = true;
      }
    }
    for (const d of [...eDrones]) if (Math.hypot(d.x - x, d.y - y, d.z - z) < radius + 2) { killDrone(d, src); any = true; }
    if (any) hitMarker(false);
    if (Math.hypot(x - camPos.x, z - camPos.z) < 35) shake = Math.min(1, shake + 0.2);
  }

  function updateApcVisual(dt) {
    for (const v of vehs) updateVehVisual(v, dt, v === apc);
  }
  function updateVehVisual(apc, dt, current) { // (param named apc so the per-vehicle code below reads as before)
    const m = apc.model;
    apc.gy = vgy(apc.x, apc.z);
    m.root.position.set(apc.x, apc.gy, apc.z);
    m.root.rotation.y = apc.yaw;
    if (apc.alive) {
      apc.wheel += (apc.speed * dt) / 0.62;
      for (const w of m.wheels) w.rotation.x = apc.wheel;
      if (m.animate) m.animate(dt, apc.speed);
      { const fw = [-Math.sin(apc.yaw), -Math.cos(apc.yaw)]; m.root.rotation.x = clamp(-apc.speed * 0.002, -0.03, 0.03) + Math.atan2(vgy(apc.x + fw[0] * 2.5, apc.z + fw[1] * 2.5) - vgy(apc.x - fw[0] * 2.5, apc.z - fw[1] * 2.5), 5); }
      if (G.inVeh && current) {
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
    for (const v of vehs) if (v.alive) t.push(v);
    return t;
  }

  // ------------------------------------------------------------------ drones
  const strikeDrones = [];
  const bombs = [];
  let pilot = null;

  function buildDrone(color, scale = 1) {
    if (window.PropRig) { const d = PropRig.drone(color, scale); scene.add(d.root); return d; }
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
    sfx("droneLaunch", { vol: 0.9 });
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
            explode(d.x, 1, d.z, 6.5, 190, "fpv");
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
    G.visionBeforePilot = visionMode();
    if (LEVEL.night && !heatOn) setVision(1); // drone cameras have night vision (or keep thermal)
    mouse.fire = false;
    const mk = new THREE.Mesh(new THREE.RingGeometry(0.8, 1.15, 24), new THREE.MeshBasicMaterial({ color: 0xff3b2f, side: THREE.DoubleSide, transparent: true, opacity: 0.85, depthTest: false }));
    mk.rotation.x = -Math.PI / 2;
    mk.renderOrder = 10;
    scene.add(mk);
    pilot = { x: player.x, y: 48, z: player.z - 20, vx: 0, vz: 0, battery: 30, bombs: 8, bombCd: 0, model: buildDrone(0xffd500, 1.1), marker: mk };
    msg("BOMBER: WASD fly · Space/Shift altitude · Click drops a bomb on the square · F recall", 3.5);
  }
  function endPilot(text) {
    if (pilot) { scene.remove(pilot.model.root); scene.remove(pilot.marker); }
    pilot = null;
    G.piloting = false;
    if (LEVEL.night) setVision(G.visionBeforePilot || 0);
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
    const tvx = (mx / ml) * 26 * (mx || mz ? 1 : 0), tvz = (mz / ml) * 26 * (mx || mz ? 1 : 0);
    pilot.vx += (tvx - pilot.vx) * Math.min(1, dt * 5);
    pilot.vz += (tvz - pilot.vz) * Math.min(1, dt * 5);
    pilot.x = clamp(pilot.x + pilot.vx * dt, -FIELD_X, FIELD_X);
    pilot.z = clamp(pilot.z + pilot.vz * dt, -260, LINE_Z - 2);
    if (keys.Space || pad.rb) pilot.y += 16 * dt;
    if (keys.ShiftLeft || keys.ShiftRight || pad.lb) pilot.y -= 16 * dt;
    pilot.y = clamp(pilot.y, 25, 90);
    pilot.battery -= dt;
    pilot.bombCd -= dt;
    if (mouse.fire && pilot.bombCd <= 0 && pilot.bombs > 0) dropBomb();
    const m = pilot.model;
    m.root.position.set(pilot.x, pilot.y, pilot.z);
    m.root.visible = false; // the camera is under the drone
    pilot.marker.visible = false; // the square reticle marks the drop point
    m.root.rotation.y = player.yaw;
    m.root.rotation.x = -(mx || mz ? 0.25 : 0);
    pilot.marker.position.set(pilot.x, terrainY(pilot.x, pilot.z) + 0.3, pilot.z);
    pilot.marker.scale.setScalar(2.2);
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
    bombs.push({ x: pilot.x, y: pilot.y - 0.6, z: pilot.z, vx: 0, vz: 0, vy: 0, mesh: mesh_ });
    sfx("bombDrop", { vol: 0.9 });
  }

  function updateBombs(dt) {
    for (let i = bombs.length - 1; i >= 0; i--) {
      const b = bombs[i];
      b.vy -= 34 * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.z += b.vz * dt;
      b.mesh.position.set(b.x, b.y, b.z);
      if (b.y <= terrainY(b.x, b.z) + 0.3) {
        explode(b.x, terrainY(b.x, b.z) + 0.5, b.z, 7, 190, "bomber");
        scene.remove(b.mesh);
        bombs.splice(i, 1);
      }
    }
  }

  // ---- enemy kamikaze drones (Level 3): lock onto where you stood at launch, so you can dodge
  const eDrones = [];
  function launchEnemyDrone() {
    const tx = G.inVeh && apc ? apc.x : player.x, tz = G.inVeh && apc ? apc.z : player.z;
    const ang = rnd(-0.6, 0.6), dist = rnd(130, 160);
    const sx = clamp(tx + Math.sin(ang) * dist, -FIELD_X, FIELD_X), sz = tz - Math.cos(ang) * dist;
    const model = buildDrone(0xd32b2b, 1.5);
    model.root.position.set(sx, 40, sz);
    scene.add(model.root);
    const mk = new THREE.Mesh(new THREE.RingGeometry(5.6, 7, 32), new THREE.MeshBasicMaterial({ color: 0xff2a1a, side: THREE.DoubleSide, transparent: true, opacity: 0.8, depthTest: false }));
    mk.rotation.x = -Math.PI / 2;
    mk.position.set(tx, terrainY(tx, tz) + 0.25, tz);
    mk.renderOrder = 10;
    scene.add(mk);
    eDrones.push({ isDrone: true, alive: true, hp: 60, r: 1.3, h: 1.8, gy: 39, x: sx, y: 40, z: sz, sy: 40, tx, tz, total: Math.hypot(tx - sx, tz - sz), model, marker: mk, t: 0 });
    msg("ENEMY DRONE INBOUND — MOVE!", 2.4);
    sfx("alarm", { vol: 1, important: true });
  }
  function enemyBlast(x, y, z, radius, dmg) {
    spawnFx(x, y, z, 0xff8a1f, 28, 12, 0.2, 0.9);
    spawnFx(x, y, z, 0xffd27a, 12, 16, 0.12, 0.5);
    puff(x, y, z, 0x333333, 1.8, 6);
    flashAt(new THREE.Vector3(x, y, z), radius * 0.45);
    coverBlast(x, y, z, radius, dmg);
    sfxAt("explosion", x, z, { size: radius / 6.5, vol: 1.5, gap: 0.06, important: true });
    for (const t of enemyTargets()) {
      const d = Math.hypot(t.x - x, t.z - z), reach = radius + (t.r || 0.5);
      if (d < reach) damageUnit(t, dmg * (1 - 0.6 * (d / reach)) * (t.isVehicle ? 1.2 : 1), false, true);
    }
    if (Math.hypot(x - camPos.x, z - camPos.z) < 50) shake = Math.min(1, shake + 0.5);
    rumble(0.8, 0.6, 250);
  }
  function killDrone(d, src) {
    if (!d.alive) return;
    d.alive = false;
    if (src) STATS.dronesDown++;
    spawnFx(d.x, d.y, d.z, 0xff8a1f, 22, 9, 0.18, 0.7);
    spawnFx(d.x, d.y, d.z, 0xffd27a, 8, 12, 0.1, 0.4);
    puff(d.x, d.y, d.z, 0x333333, 1.4, 5);
    flashAt(new THREE.Vector3(d.x, d.y, d.z), 3);
    sfxAt("explosion", d.x, d.z, { size: 0.6, vol: 1.2, gap: 0.06 });
    scene.remove(d.model.root);
    scene.remove(d.marker);
    const i = eDrones.indexOf(d);
    if (i >= 0) eDrones.splice(i, 1);
    msg("ENEMY DRONE SHOT DOWN", 1.6);
  }
  function updateEnemyDrones(dt) {
    if (LEVEL.enemyDrones && player.alive && (G.waveState === "spawning" || G.waveState === "fighting") && G.enemies.length + G.spawnQueue.length > 0) {
      G.edT -= dt;
      if (G.edT <= 0) {
        launchEnemyDrone();
        G.edT = LEVEL.road ? rnd(38, 52) : rnd(55, 70);
      }
    }
    for (let i = eDrones.length - 1; i >= 0; i--) {
      const d = eDrones[i];
      d.t += dt;
      const sp = 34, dx = d.tx - d.x, dz = d.tz - d.z, dist = Math.hypot(dx, dz);
      const step = Math.min(dist, sp * dt);
      if (dist > 0.01) { d.x += (dx / dist) * step; d.z += (dz / dist) * step; }
      const k = d.total > 0 ? 1 - Math.hypot(d.tx - d.x, d.tz - d.z) / d.total : 1;
      d.y = d.sy + (terrainY(d.tx, d.tz) + 1.2 - d.sy) * Math.min(1, k * k * 0.6 + k * 0.4);
      d.gy = d.y - 0.9;
      d.model.root.position.set(d.x, d.y, d.z);
      d.model.root.rotation.y = Math.atan2(-dx, -dz);
      d.model.root.rotation.x = -0.35;
      for (const r of d.model.rotors) r.material.opacity = 0.2 + Math.random() * 0.3;
      d.marker.material.opacity = 0.5 + 0.4 * Math.sin(d.t * 14);
      d.marker.scale.setScalar(1 + 0.08 * Math.sin(d.t * 14));
      if (dist < 1.5) {
        enemyBlast(d.tx, terrainY(d.tx, d.tz) + 0.6, d.tz, 7, 95);
        scene.remove(d.model.root);
        scene.remove(d.marker);
        eDrones.splice(i, 1);
      }
    }
  }

  function clearDrones() {
    for (const d of eDrones) { scene.remove(d.model.root); scene.remove(d.marker); }
    eDrones.length = 0;
    G.edT = 40;
    for (const d of strikeDrones) scene.remove(d.model.root);
    strikeDrones.length = 0;
    for (const b of bombs) scene.remove(b.mesh);
    bombs.length = 0;
    if (pilot) { scene.remove(pilot.model.root); scene.remove(pilot.marker); }
    pilot = null;
    G.piloting = false;
    G.pilotCd = 0;
    G.droneCharges = 3;
    G.cannonCd = 0;
  }

  // ------------------------------------------------------------------- audio
  const SND = {}; // SND.fire is set once the audio engine has started (needs a user gesture)
  const MUTE = new URLSearchParams(location.search).has("mute");
  function loadAudio() {
    if (MUTE) return;
    if (window.SFX) Promise.resolve(SFX.init()).then(() => { if (G.mode !== "playing") menuMusic(true); }); // menu was already up
    SND.fire = true;
  }
  window.addEventListener("pointerdown", loadAudio, { once: true }); // browsers only allow audio after a gesture
  window.addEventListener("keydown", loadAudio, { once: true });
  const sfx = (name, o) => !MUTE && window.SFX && SFX.play(name, o);
  const cue = (name) => !MUTE && window.SFX && SFX.music(name);
  // positional sound: distance from the camera sets loudness / muffling / echo, bearing sets stereo pan
  function sfxAt(name, x, z, o = {}) {
    const dx = x - camPos.x, dz = z - camPos.z, d = Math.hypot(dx, dz);
    const pan = d > 0.5 ? ((dx * Math.cos(player.yaw) - dz * Math.sin(player.yaw)) / d) * 0.8 : 0;
    sfx(name, Object.assign({ dist: d, pan }, o));
  }
  // ---- vehicle audio: your APC / tank engine + turret motor, and engines on the nearest enemy tanks
  const vAud = { apc: null, eng: null, tur: null, yaw: 0, pitch: 0, enemy: new Map() };
  const panOf = (x, z) => {
    const dx = x - camPos.x, dz = z - camPos.z, d = Math.hypot(dx, dz);
    return d > 0.5 ? ((dx * Math.cos(player.yaw) - dz * Math.sin(player.yaw)) / d) * 0.8 : 0;
  };
  function stopVehicleAudio() {
    if (vAud.eng) vAud.eng.stop();
    if (vAud.tur) vAud.tur.stop();
    vAud.eng = vAud.tur = vAud.apc = null;
    for (const v of vAud.enemy.values()) v.stop();
    vAud.enemy.clear();
  }
  function updateVehicleAudio(dt) {
    if (!window.SFX || !SFX.ctx) return;
    // own vehicle
    if (vAud.apc && (vAud.apc !== apc || !apc || !apc.alive)) {
      if (vAud.eng) vAud.eng.stop();
      if (vAud.tur) vAud.tur.stop();
      vAud.eng = vAud.tur = vAud.apc = null;
    }
    if (apc && apc.alive) {
      if (!vAud.apc) {
        vAud.apc = apc;
        vAud.eng = SFX.engine(apc.kind === "tank" ? "tank" : "apc");
        vAud.tur = SFX.turret();
        vAud.yaw = player.yaw;
        vAud.pitch = player.pitch;
      }
      const sp = clamp(Math.abs(apc.speed) / (apc.spec.max || 10), 0, 1);
      const thr = G.inVeh ? Math.abs(clamp((keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0) - pad.ly, -1, 1)) : 0;
      const d = Math.hypot(apc.x - camPos.x, apc.z - camPos.z);
      if (G.inVeh) vAud.eng.set({ rpm: 0.12 + 0.55 * sp + 0.3 * thr, load: thr, speed: sp, vol: 1 });
      else vAud.eng.set({ rpm: 0.06, load: 0, speed: 0, vol: 1.1, dist: d, pan: panOf(apc.x, apc.z) }); // parked, idling
      // turret traverse / gun elevation speed
      let w = 0;
      if (G.inVeh && !G.piloting) {
        const dy = Math.atan2(Math.sin(player.yaw - vAud.yaw), Math.cos(player.yaw - vAud.yaw));
        w = (Math.abs(dy) + Math.abs(player.pitch - vAud.pitch) * 0.6) / Math.max(dt, 1e-3);
      }
      vAud.yaw = player.yaw;
      vAud.pitch = player.pitch;
      vAud.tur.set({ speed: clamp(w / 1.8, 0, 1), vol: apc.kind === "tank" ? 1 : 0.8 });
    }
    // the three nearest enemy armoured vehicles
    const near = G.enemies.filter((e) => e.alive && e.def.vehicle).map((e) => [e, Math.hypot(e.x - camPos.x, e.z - camPos.z)]).filter(([, d]) => d < 170).sort((a, b) => a[1] - b[1]).slice(0, 3);
    const keep = new Set(near.map(([e]) => e));
    for (const [u, v] of vAud.enemy) if (!keep.has(u)) { v.stop(); vAud.enemy.delete(u); }
    for (const [u, d] of near) {
      let v = vAud.enemy.get(u);
      if (!v) { v = SFX.engine("tank"); vAud.enemy.set(u, v); }
      const sp = clamp((u.speed || 0) / ((u.def.speed || 2) * 1.2), 0, 1);
      v.set({ rpm: 0.12 + 0.6 * sp + (u.def.boss ? 0.1 : 0), load: sp, speed: sp, vol: u.def.boss ? 1.5 : 1.2, dist: d, pan: panOf(u.x, u.z) });
    }
  }

  // enemy gunfire
  function playAt(src, vol, kind = "eshot") {
    sfxAt(kind, src.x, src.z, { vol: vol * 1.6, gap: kind === "eshot" ? 0.03 : 0.08 });
  }

  // --------------------------------------------------------------- particles
  const fx = [];
  const sphereGeo = new THREE.SphereGeometry(1, 6, 5);
  const tracerGeo = new THREE.BoxGeometry(1, 1, 1);
  const tracerPool = [];
  function spawnFx(x, y, z, color, n, speed, size, life, gravity = GRAVITY_PARTICLE) {
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(sphereGeo, new THREE.MeshBasicMaterial({ color: hc(color), transparent: true }));
      m.position.set(x, y, z);
      m.scale.setScalar(size * rnd(0.6, 1.3));
      scene.add(m);
      const a = Math.random() * Math.PI * 2;
      const s = speed * rnd(0.3, 1);
      fx.push({ m, vx: Math.cos(a) * s, vy: rnd(0.3, 1) * speed, vz: Math.sin(a) * s, life: life * rnd(0.6, 1), max: life, g: gravity, grow: 0 });
    }
  }
  function flashAt(v, size = 0.28) {
    const night = !!TH.night;
    const m = new THREE.Mesh(sphereGeo, new THREE.MeshBasicMaterial({ color: hc(0xffe9a0), transparent: true, fog: false }));
    m.position.copy(v);
    m.scale.setScalar(night ? size * 2.4 : size);
    if (night) {
      const l = flashLights[flashLi++ % flashLights.length];
      l.position.copy(v);
      l.intensity = 25 + Math.min(120, size * 120);
    }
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
    t.material.color.setHex(heatOn ? 0xf0f0f0 : color);
    t.visible = true;
    const len = a.distanceTo(b);
    t.position.copy(a).add(b).multiplyScalar(0.5);
    t.lookAt(b);
    t.scale.set(0.035, 0.035, len);
    t.material.opacity = 0.9;
    fx.push({ tracer: t, life: 0.07, max: 0.07 });
  }
  function updateFx(dt) {
    for (const l of flashLights) if (l.intensity > 0.05) l.intensity *= Math.exp(-dt * 22); else l.intensity = 0;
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
      [oy, dy, c.y0 || 0, c.h],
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
    if (!(dy >= 0 && oy > 3.5)) {
      // march the ray against the terrain heightfield
      const maxS = Math.min(best.t, 600);
      let tp = 0;
      for (let t = 1.5; ; t += t < 150 ? 1.5 : 4) {
        const tt = Math.min(t, maxS);
        if (oy + dy * tt < terrainY(ox + dx * tt, oz + dz * tt)) {
          let lo = tp, hi = tt;
          for (let k = 0; k < 6; k++) {
            const mid = (lo + hi) / 2;
            if (oy + dy * mid < terrainY(ox + dx * mid, oz + dz * mid)) hi = mid;
            else lo = mid;
          }
          if (hi > 0) best = { t: hi, kind: "ground" };
          break;
        }
        tp = tt;
        if (tt >= maxS) break;
      }
    }
    for (const c of covers) {
      if (c.lip && Math.max(c.minx - ox, 0, ox - c.maxx) ** 2 + Math.max(c.minz - oz, 0, oz - c.maxz) ** 2 < 49) continue; // resting the rifle on the bags
      if (c.jamUnit && Math.hypot(c.jamUnit.x - ox, c.jamUnit.z - oz) < c.jamUnit.r + 3) continue; // the tank's own guns fire past its jammer
      const t = rayAABB(ox, oy, oz, dx, dy, dz, c, best.t);
      if (t > 0 && t < best.t) best = { t, kind: "cover", cover: c };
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
        const ya = y - (u.gy || 0);
        if (ya < 0 || ya > u.h) continue;
        best = { t, kind: "unit", unit: u, y: ya };
      }
    }
    if (best.kind === "unit" && jammed(best.unit) && Math.hypot(best.unit.x - ox, best.unit.z - oz) > best.unit.r + 3) { // the jammer box sits inside the tank's hit cylinder
      const tj = rayAABB(ox, oy, oz, dx, dy, dz, best.unit.jam, best.t + best.unit.r * 2.2);
      if (tj > 0) best = { t: tj, kind: "cover", cover: best.unit.jam };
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
    sfx("hurt", { vol: 0.9, gap: 0.15 });
    rumble(0.7, 0.9, 160);
    if (player.hp <= 0) {
      player.hp = 0;
      player.alive = false;
      STATS.deaths++;
      endGame(false, G.betrayal ? "Your own squad turned on you." : "You were killed in action.");
    }
  }

  // src: what dealt the damage — a player weapon tag (rifle, grenade, fpv, ...) or empty for the squad / enemies
  function damageUnit(u, dmg, headshot, heavy, src) {
    if (!u.alive) return;
    if (u.isVehicle) return damageApc(dmg, u);
    if (G.betrayal && u.team === "friend" && !u.isPlayer) return; // the squad is invincible once turned
    if (u.isDrone) {
      u.hp -= dmg;
      if (u.hp <= 0) killDrone(u, src);
      return;
    }
    if (u.isPlayer) return hurtPlayer(dmg);
    if (u.team === "friend" && (u.gy || 0) < -(REAR_DEPTH - 0.45)) dmg *= 0.45; // hunkered down in the deep rear trench
    if (u.def && u.def.shell) dmg *= shellMul(u, heavy, src);
    else if (u.def && u.def.armor && !heavy) dmg *= u.def.armor;
    u.hp -= dmg;
    if (u.model.shell) shedShell(u, false, src === "mine");
    if (u.hp > 0 && u.model && u.model.flinch && dmg >= 8) u.model.flinch();
    if (u.hp <= 0) killUnit(u, headshot, src);
  }

  // hedgehog boss: how much of a hit gets through the cage. Fully caged, bullets do 3% and blasts 26%;
  // as panels come off it trends toward a bare tank (bullets 15%, blasts 100%). Mines always hit hard.
  function shellMul(u, heavy, src) {
    const d = u.def, m = u.model, left = m.shellN ? m.shell.length / m.shellN : 0;
    if (src === "mine") return d.mineMul;
    const bare = heavy ? 1 : 0.15, caged = heavy ? d.shell : d.armor;
    return caged * left + bare * (1 - left);
  }
  // knock shell panels off so the number left tracks the boss's health; all of it goes on death
  function shedShell(u, all, under) {
    const m = u.model, frac = Math.max(0, u.hp / u.maxHp);
    const keep = all ? 0 : Math.max(0, Math.ceil(m.shellN * Math.min(1, frac * 1.08 - 0.08)));
    let fell = 0;
    while (m.shell.length > keep) {
      // mines blow the skirts off first; otherwise a random panel
      let i = Math.floor(Math.random() * m.shell.length);
      if (under) { const lo = m.shell.findIndex((p) => p.parent === m.body); if (lo >= 0) i = lo; }
      dropPiece(u, m.shell.splice(i, 1)[0]);
      fell++;
    }
    if ((all || frac < 0.22) && m.frame && m.frame.length) for (const f of m.frame.splice(0)) dropPiece(u, f);
    if (fell) {
      sfxAt("impact", u.x, u.z, { vol: 1.1, gap: 0.1 });
      puff(u.x, 2.5, u.z, 0x3a3a30, 0.8, 3);
    }
  }
  const fallingBits = [];
  function dropPiece(u, obj) {
    if (!obj.parent) return;
    scene.attach(obj); // keep its world transform
    const dx = obj.position.x - u.x, dz = obj.position.z - u.z, d = Math.hypot(dx, dz) || 1;
    const sp = rnd(2.5, 6);
    fallingBits.push({ obj, vx: (dx / d) * sp + rnd(-1, 1), vy: rnd(3, 7), vz: (dz / d) * sp + rnd(-1, 1), sx: rnd(-4, 4), sy: rnd(-3, 3), sz: rnd(-4, 4), t: 0, rest: false });
    if (fallingBits.length > 60) { const o = fallingBits.shift(); scene.remove(o.obj); }
    spawnFx(obj.position.x, obj.position.y, obj.position.z, 0xffc070, 6, 8, 0.08, 0.3);
  }
  function updateFallingBits(dt) {
    for (let i = fallingBits.length - 1; i >= 0; i--) {
      const b = fallingBits[i], o = b.obj;
      b.t += dt;
      if (!b.rest) {
        b.vy -= 20 * dt;
        o.position.x += b.vx * dt; o.position.y += b.vy * dt; o.position.z += b.vz * dt;
        o.rotation.x += b.sx * dt; o.rotation.y += b.sy * dt; o.rotation.z += b.sz * dt;
        const gy = terrainY(o.position.x, o.position.z) + 0.1;
        if (o.position.y < gy) {
          o.position.y = gy;
          if (b.vy < -4) { b.vy *= -0.3; b.vx *= 0.5; b.vz *= 0.5; b.sx *= 0.4; b.sy *= 0.4; b.sz *= 0.4; }
          else { // settle: sheets lie flat (wires up or down), the welded frame sits upright like a collapsed shed
            b.rest = true;
            o.rotation.order = "XYZ";
            if (o.userData.frame !== undefined) { o.rotation.set(rnd(-0.08, 0.08), o.rotation.y, rnd(-0.12, 0.12)); o.position.y = gy - 0.1 + o.userData.frame * o.scale.y - 0.08; }
            else { o.rotation.set(Math.random() < 0.6 ? -Math.PI / 2 : Math.PI / 2, 0, rnd(0, 6.28)); o.position.y = gy - 0.06; }
          }
        }
      } else if (b.t > 25) { // sink away after a while
        o.position.y -= dt * 0.15;
        if (b.t > 32) { scene.remove(o); fallingBits.splice(i, 1); }
      }
    }
  }
  function clearFallingBits() {
    for (const b of fallingBits) scene.remove(b.obj);
    fallingBits.length = 0;
  }

  const CORPSE_CAP = 160; // bodies kept on the field at once (wrecks are not counted and never removed)
  function freezeCorpse(c, noShadow) {
    c.frozen = true;
    c.model.root.updateMatrixWorld(true);
    c.model.root.traverse((o) => {
      o.matrixAutoUpdate = false;
      if (noShadow && o.isMesh) o.castShadow = false;
    });
  }

  // the Terminator's jammer: a small destructible box riding on its turret (see castRay / canLock)
  const _jw = new THREE.Vector3();
  function addJammer(u) {
    u.jam = { minx: 0, maxx: 0, minz: 0, maxz: 0, y0: 0, h: 0, jamUnit: u,
      d: { hp: 300, max: 300, kind: "crate", bullet: 1, blast: 1.2, obj: u.model.jammer, deb: ["chunk"], dust: 0x3f8f2f,
        onBreak: () => { if (u.alive) { msg("JAMMER DESTROYED — JAVELIN CAN LOCK THE TERMINATOR", 2.6); sfx("alarm", { vol: 0.6 }); } } } };
    covers.push(u.jam);
    updateJammer(u);
  }
  function updateJammer(u) {
    const j = u.jam;
    u.model.root.updateMatrixWorld(true);
    u.model.jammer.getWorldPosition(_jw);
    const hw = 0.55, hh = 0.5;
    j.minx = _jw.x - hw; j.maxx = _jw.x + hw; j.minz = _jw.z - hw; j.maxz = _jw.z + hw; j.y0 = _jw.y - hh; j.h = _jw.y + hh;
  }
  function jammed(u) { return !!(u && u.jam && !u.jam.d.dead); }
  function dropJammer(u) {
    if (!u.jam) return;
    const i = covers.indexOf(u.jam);
    if (i >= 0) covers.splice(i, 1);
  }

  function killUnit(u, headshot, src) {
    dropJammer(u);
    u.alive = false;
    u.deathT = 0;
    u.fallDir = Math.random() < 0.5 ? 1 : -1;
    if (u.team === "enemy") {
      if (src) { // the player's kill
        G.kills++;
        STATS.kills++;
        if (u.def.boss) STATS.bosses++;
        else if (u.def.vehicle) STATS.tanks++;
        else STATS.soldiers++;
        STATS.weapon[src] = (STATS.weapon[src] || 0) + 1;
      } else {
        G.squadKills++;
        STATS.squadKills++;
      }
      G.enemies.splice(G.enemies.indexOf(u), 1);
      if (nvOn || heatOn) setUnitMats(u, null);
      puff(u.x, 0.5, u.z, 0x8a7a55, 0.7, 4);
      if (u.model.shell) shedShell(u, true, false);
      if (u.def.vehicle) {
        spawnFx(u.x, 1.5, u.z, 0xff8a1f, 30, 12, 0.2, 1);
        puff(u.x, 1.5, u.z, 0x222222, 2, 8);
        sfxAt("explosion", u.x, u.z, { size: 1.5, vol: 1.6, important: true });
        u.model.root.traverse((o) => {
          if (o.isMesh) o.material = mat(0x1a1a1a);
        });
        startTurretFire(u);
      }
      if (u.def.boss) {
        cue("bossDie");
        spawnFx(u.x, 1.5, u.z, 0xff8a1f, 35, 14, 0.2, 1.1);
        puff(u.x, 1, u.z, 0x222222, 1.6, 10);
      }
    } else {
      G.friends.splice(G.friends.indexOf(u), 1);
      puff(u.x, 0.5, u.z, 0x8a7a55, 0.7, 4);
      if (u.model.marker) u.model.marker.visible = false;
      if (!u.isPlayer) STATS.squadLost++;
      msg("Soldier down!", 1.2);
    }
    G.corpses.push(u);
    if (heatOn) applyVision(u);
  }

  const hitEl = $("hit");
  let hitTimer = 0;
  function hitMarker(head) {
    sfx("hitTick", { vol: head ? 1.3 : 0.8, gap: 0.04 });
    hitEl.className = "on" + (head ? " head" : "");
    clearTimeout(hitTimer);
    hitTimer = setTimeout(() => (hitEl.className = ""), 90);
  }

  // ---- the Ukrainian flag: shoot it and your squad turns on you
  const FLAG = { minx: 0.1, maxx: 4.3, miny: 8.25, maxy: 10.85, minz: LINE_Z + 7.9, maxz: LINE_Z + 8.1 };
  function rayBox(ox, oy, oz, dx, dy, dz, b, maxT) {
    let t0 = 0, t1 = maxT;
    for (const [o, d, lo, hi] of [[ox, dx, b.minx, b.maxx], [oy, dy, b.miny, b.maxy], [oz, dz, b.minz, b.maxz]]) {
      if (Math.abs(d) < 1e-9) {
        if (o < lo || o > hi) return -1;
      } else {
        let a = (lo - o) / d, c = (hi - o) / d;
        if (a > c) [a, c] = [c, a];
        t0 = Math.max(t0, a);
        t1 = Math.min(t1, c);
        if (t0 > t1) return -1;
      }
    }
    return t0 > 0 ? t0 : -1;
  }
  function traitorTargets() {
    const t = [];
    if (player.alive && !G.inVeh) t.push(player);
    if (apc && apc.alive && G.inVeh) t.push(apc);
    return t;
  }
  function triggerBetrayal() {
    if (G.betrayal) return;
    G.betrayal = true;
    for (const f of G.friends) {
      f.target = null;
      f.cd = rnd(2.2, 3.4); // brief pause before they open fire; no alert, the player works it out
    }
  }

  // shooter fires along (dx,dy,dz) from origin; applies damage to units on the opposing team
  function fireShot(shooter, ox, oy, oz, dx, dy, dz, spread, dmg, muzzleV, maxT = 160, src) {
    if (shooter.isPlayer && !src) src = player.weapon;
    if (shooter.model && shooter.model.kick) shooter.model.kick();
    const sx = rnd(-spread, spread), sy = rnd(-spread, spread);
    _v.set(dx + sx, dy + sy, dz + sx * 0.5).normalize();
    const targets = shooter.team === "friend" && G.betrayal && !shooter.isPlayer ? traitorTargets() : shooter.team === "friend" ? (eDrones.length ? G.enemies.concat(eDrones) : G.enemies) : enemyTargets();
    const hit = castRay(ox, oy, oz, _v.x, _v.y, _v.z, maxT, targets);
    if (shooter.isPlayer && !G.betrayal) {
      const tf = rayBox(ox, oy, oz, _v.x, _v.y, _v.z, FLAG, hit.t);
      if (tf > 0 && tf < hit.t) {
        hit.t = tf;
        hit.kind = "flag";
        triggerBetrayal();
      }
    }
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
    else if (hit.kind === "cover") {
      puff(end.x, end.y, end.z, 0xc8b078, 0.3, 3);
      if (hit.cover && hit.cover.d) damageCover(hit.cover, dmg * (hit.cover.d.bullet || 0.1), end.x, end.y, end.z);
      if (shooter.team === "enemy" && shooter.def && (shooter.def.rocket || shooter.def.vehicle)) coverBlast(end.x, end.y, end.z, 4, 150);
    }
    else if (hit.kind === "unit") {
      const veh = hit.unit.isVehicle;
      const head = !veh && !(hit.unit.def && hit.unit.def.vehicle) && hit.y > hit.unit.h * 0.85;
      if (veh) {
        dmg *= (shooter.def && shooter.def.vehMul) || hit.unit.armor || 0.4;
        if (shooter.def && shooter.def.rocket) {
          spawnFx(end.x, end.y, end.z, 0xff8a1f, 12, 8, 0.25, 0.5);
          sfxAt("explosion", end.x, end.z, { size: 0.7, vol: 1.1, gap: 0.2 });
        }
      }
      spawnFx(end.x, end.y, end.z, 0xffd27a, 3, 3, 0.07, 0.3);
      if (shooter.isPlayer) {
        hitMarker(head);
        if (hit.unit.team === "enemy" || hit.unit.isDrone) {
          STATS.hits++;
          if (head) STATS.headshots++;
        }
        damageUnit(hit.unit, head ? dmg * 2.5 : dmg, head, false, src);
      } else {
        damageUnit(hit.unit, dmg, head);
      }
    }
    return hit;
  }

  // ----------------------------------------------------------------- spawning
  function addSoldierModel(look) {
    if (look.nvg && !LEVEL.night) look = Object.assign({}, look, { nvg: false }); // goggles only on the night raid
    const m = buildSoldier(look);
    scene.add(m.root);
    return m;
  }

  // ---- boss vehicles (modelled after the original game's three bosses)
  function chassis(body, hullM, trackM, len = 6.8, wheelsN = 6) {
    body.add(mesh(box(3.2, 1.0, len), hullM, 0, 1.0, 0));
    const nose = mesh(box(3.1, 0.8, 1.9), hullM, 0, 0.95, -len / 2 - 0.2);
    nose.rotation.x = 0.4;
    body.add(nose);
    for (const sx of [-1, 1]) {
      body.add(mesh(box(0.85, 1.0, len + 0.4), trackM, sx * 1.95, 0.6, 0));
      for (let i = 0; i < wheelsN; i++) body.add(mesh(cylX(0.42, 0.2), mat(0x4a4f52), sx * 2.4, 0.5, -len / 2 + 0.6 + (i * (len - 1.2)) / (wheelsN - 1)));
    }
  }
  function washer(x, y, z, yaw, k = 1) {
    const g = new THREE.Group();
    const white = mat(0xe6eaec, { roughness: 0.4, metalness: 0.2 });
    g.add(mesh(box(0.95 * k, 1.05 * k, 0.9 * k), white, 0, 0, 0));
    g.add(mesh(cylZ(0.34 * k, 0.34 * k, 0.1, 14), mat(0xb9c0c4, { metalness: 0.5 }), 0, -0.05 * k, -0.45 * k)); // door rim
    g.add(mesh(cylZ(0.27 * k, 0.27 * k, 0.12, 14), mat(0x3a5a78, { roughness: 0.15, metalness: 0.4 }), 0, -0.05 * k, -0.47 * k)); // glass
    g.add(mesh(box(0.85 * k, 0.16 * k, 0.06), mat(0x9aa4aa), 0, 0.42 * k, -0.46 * k)); // control panel
    g.add(mesh(cylZ(0.05, 0.05, 0.08, 6), mat(0xd33030), 0.25 * k, 0.42 * k, -0.5 * k));
    g.position.set(x, y, z);
    g.rotation.y = yaw;
    return g;
  }
  function bossPack(body, kind, out) {
    if (window.VehicleRig) {
      const b = VehicleRig.boss(body, kind, { rider: () => buildSoldier(ENEMY_LOOK.rifle) });
      if (out) Object.assign(out, { animate: b.animate, turret: b.turret, shell: b.shell, frame: b.frame, jammer: b.jammer });
      return b.muzzle;
    }
    const rust = mat(0x6a5a40, { tex: "metal" }), dark = mat(0x1d1d1f, { tex: "grit" }), camo = mat(0x5d6a45, { tex: "camo" });
    const bolts = mat(0x2a2a2a);
    let muzzle = new THREE.Object3D();
    if (kind === "washer") {
      chassis(body, rust, dark);
      const tur = new THREE.Group();
      tur.position.set(0, 1.9, 0.3);
      body.add(tur);
      tur.add(mesh(box(2.3, 0.8, 2.6), rust, 0, 0, 0));
      tur.add(mesh(cylZ(0.14, 0.14, 4.0, 8), dark, 0, 0.1, -3.0));
      muzzle.position.set(0, 0.1, -5.0);
      tur.add(muzzle);
      // washing machines strapped on everywhere
      const spots = [[-0.9, 2.55, 0.5, 0.1], [0.9, 2.55, 0.9, -0.2], [0, 3.55, 0.7, 0.4], [-0.9, 2.7, 1.8, 1.4], [0.9, 2.7, 2.0, 3.1]];
      for (const [x, y, z, yw] of spots) tur.add(washer(x, y - 1.9, z - 0.3, yw, 1));
      for (const [x, y, z, yw] of [[-1.0, 2.1, -1.8, 0.2], [1.0, 2.1, -2.0, -0.3], [-1.0, 2.1, 2.2, 3], [1.0, 2.1, 2.4, 3.3], [0, 2.1, 3.0, 3.14]]) body.add(washer(x, y, z, yw, 1));
      for (const sx of [-1, 1]) body.add(washer(sx * 2.15, 1.75, 0.2, sx * 1.57, 0.9)); // side-mounted
      body.add(mesh(box(0.06, 0.06, 5.5), bolts, 0, 3.1, 0)); // strap
      body.add(mesh(box(3.4, 0.06, 0.06), bolts, 0, 3.1, -0.8));
    } else if (kind === "desant") {
      chassis(body, camo, dark, 7.2);
      const tur = new THREE.Group();
      tur.position.set(0, 1.95, 0.4);
      body.add(tur);
      tur.add(mesh(box(2.6, 0.85, 3.0), camo, 0, 0, 0));
      tur.add(mesh(cylZ(0.15, 0.15, 4.4, 8), dark, 0, 0.1, -3.0));
      muzzle.position.set(0, 0.1, -5.2);
      tur.add(muzzle);
      // infantry riding on the hull and turret
      const place = [[-1.0, 1.55, -2.2, 0.5], [1.0, 1.55, -2.0, -0.4], [-1.1, 1.55, 2.2, 2.7], [1.1, 1.55, 2.4, -2.7], [-1.0, 1.55, 0.2, 1.57], [1.0, 1.55, 0.4, -1.57], [0, 2.4, 1.1, 3.14], [-0.5, 2.4, -0.3, 1.0], [0.6, 2.4, -0.2, -1.0]];
      for (const [x, y, z, yw] of place) {
        const sol = buildSoldier(ENEMY_LOOK.rifle);
        sol.root.scale.setScalar(0.85);
        sol.root.position.set(x, y, z);
        sol.root.rotation.y = yw;
        if (!sol.update) { sol.legL.rotation.x = -0.15; sol.legR.rotation.x = 0.15; sol.armL.rotation.x = 1.15; }
        body.add(sol.root);
        (body.userData.riders = body.userData.riders || []).push({ model: sol, root: sol.root, muzzle: sol.muzzle, baseYaw: yw, cd: rnd(0.3, 2), target: null, thinkT: rnd(0, 0.5) });
      }
      for (const sx of [-1, 1]) body.add(mesh(box(0.06, 1.2, 0.06), dark, sx * 0.6, 3.0, 2.8)); // handrails
    } else { // terminator: BMPT-style twin-cannon turret on a T-72 hull
      const grey = mat(0x5c6a58, { tex: "camo" }), steel = mat(0x3c4144, { tex: "metal" });
      chassis(body, grey, dark, 7.0);
      body.add(mesh(box(3.0, 0.14, 1.2), steel, 0, 1.6, -2.4)); // glacis spares
      for (const sx of [-1, 1]) body.add(mesh(cylZ(0.13, 0.13, 1.4, 6), steel, sx * 0.7, 1.55, -3.8)); // hull grenade launchers
      const tur = new THREE.Group();
      tur.position.set(0, 1.95, 0.3);
      body.add(tur);
      tur.add(mesh(box(3.0, 1.0, 3.0), grey, 0, 0.1, 0));
      tur.add(mesh(box(2.8, 0.3, 1.2), steel, 0, 0.75, -0.6));
      tur.add(mesh(cylX(0.35, 0.5, 8), dark, -0.8, 0.85, 0.7));
      for (const sx of [-1, 1]) { // twin 30mm cannons
        tur.add(mesh(cylZ(0.15, 0.15, 4.2, 8), dark, sx * 0.55, 0.35, -3.0));
        tur.add(mesh(cylZ(0.2, 0.2, 0.7, 8), steel, sx * 0.55, 0.35, -4.9));
        tur.add(mesh(box(0.5, 0.55, 0.9), steel, sx * 0.55, 0.3, -1.3));
      }
      muzzle.position.set(0, 0.35, -5.4);
      tur.add(muzzle);
      for (const sx of [-1, 1]) { // ATGM pods on the turret flanks
        tur.add(mesh(box(0.55, 0.65, 1.1), steel, sx * 1.75, 0.35, 0.3));
        for (const ty of [0.12, 0.55]) tur.add(mesh(cylZ(0.14, 0.14, 0.12, 8), dark, sx * 1.75, ty, -0.3));
        for (const sz of [-0.35, 0, 0.35]) tur.add(mesh(cylX(0.08, 0.3, 6), dark, sx * 1.45, 0.75, -0.9 + sz * 0.6)); // smoke
      }
      // Russian tricolour on the turret rear
      for (const [i, c] of [[0, 0xf2f2f2], [1, 0x1f4fb0], [2, 0xd32b2b]]) tur.add(mesh(box(1.5, 0.13, 0.05), new THREE.MeshBasicMaterial({ color: c }), 0, 0.2 + (2 - i) * 0.14, 1.53, false));
      body.add(mesh(box(0.06, 2.0, 0.06), dark, 1.2, 3.6, 2.6)); // antenna
    }
    return muzzle;
  }

  function addEnemyTankModel(def) {
    if (def.look) {
      const root = new THREE.Group();
      root.rotation.order = "YXZ";
      const body = new THREE.Group();
      body.scale.setScalar(def.modelScale || 1);
      root.add(body);
      const out = {};
      const muzzle = bossPack(body, def.look, out);
      scene.add(root);
      return { root, body, legL: new THREE.Group(), legR: new THREE.Group(), armL: new THREE.Group(), armR: new THREE.Group(), muzzle, marker: null, animate: out.animate, turret: out.turret, shell: out.shell, frame: out.frame, jammer: out.jammer, shellN: out.shell ? out.shell.length : 0 };
    }
    const k = def.modelScale || 1;
    const root = new THREE.Group();
    root.rotation.order = "YXZ";
    const body = new THREE.Group();
    body.scale.setScalar(k);
    root.add(body);
    if (window.VehicleRig) {
      const e = VehicleRig.enemyTank(!!def.boss);
      body.add(e.group);
      scene.add(root);
      return { root, body, legL: new THREE.Group(), legR: new THREE.Group(), armL: new THREE.Group(), armR: new THREE.Group(), muzzle: e.muzzle, marker: null, animate: e.animate, turret: e.turret };
    }
    const hullM = mat(def.boss ? 0x2d2a35 : 0x5e5543, { tex: "metal" }), dark = mat(0x1c1c1f, { tex: "grit" }), accent = mat(def.boss ? 0xb3202a : 0x7a2a2a);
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
    return { root, body, legL: new THREE.Group(), legR: new THREE.Group(), armL: new THREE.Group(), armR: new THREE.Group(), muzzle, marker: null, turret: tur };
  }

  function spawnFriend(x, z) {
    const v = spawnFriendRaw(x, z);
    if (heatOn) applyVision(v);
    return v;
  }
  // put a freshly built model where its unit actually is. Models are created at the world origin (just in front
  // of the start position) and would otherwise be drawn there for a frame before their first update moves them.
  function placeModel(u) {
    const gy = u.def && u.def.vehicle ? vgy(u.x, u.z) : terrainY(u.x, u.z);
    u.model.root.position.set(u.x, gy, u.z);
    u.model.root.rotation.y = u.yaw;
  }
  function spawnFriendRaw(x, z) {
    const model = addSoldierModel(FRIEND_LOOK);
    const u = {
      team: "friend", x, z, yaw: 0, hp: 100, maxHp: 100, alive: true, r: 0.5, h: 1.85,
      cd: rnd(0, 0.5), thinkT: rnd(0, 0.3), target: null, walk: rnd(0, 6), speed: 0, model, slot: 0, aimYaw: 0
    };
    placeModel(u);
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
    if (LEVEL.road && def.vehicle) { // enemy armour drives the road (and so crosses the bridge, not the stream)
      const k = (G.roadK = (G.roadK || 0) + 1) - 1, wi = Math.min(ROAD_WP.length - 3, k * 3);
      u.x = ROAD_WP[wi][0]; u.z = ROAD_WP[wi][1];
      u.roadI = wi + 1;
      u.yaw = Math.atan2(-(ROAD_WP[wi + 1][0] - u.x), -(ROAD_WP[wi + 1][1] - u.z));
    }
    if (def.sniper) {
      const eyes = new THREE.Group();
      for (const sx of [-0.033, 0.033]) {
        const e = new THREE.Mesh(sphereGeo, new THREE.MeshBasicMaterial({ color: 0xb8b8b8, fog: false }));
        e.scale.setScalar(0.016);
        e.position.set(sx, 0.012, -0.099);
        eyes.add(e);
      }
      eyes.visible = false;
      (model.head || model.body).add(eyes);
      u.eyes = eyes;
      u.cd = rnd(3, 8);
    }
    placeModel(u);
    if (u.model.jammer) addJammer(u);
    G.enemies.push(u);
    if (nvOn || heatOn) applyVision(u);
    if (def.boss) {
      G.boss = u;
      $("boss").firstElementChild.textContent = LEVEL.bossName;
      $("boss").classList.remove("hidden");
      cue("bossIntro");
      msg(`${LEVEL.bossName} APPROACHES`, 3);
    }
    return u;
  }

  function startWave(i) {
    G.waveIdx = i;
    const isBoss = i >= LEVEL.waves.length;
    const spec = isBoss ? LEVEL.boss : LEVEL.waves[i];
    const q = [];
    for (const [type, n] of Object.entries(spec)) for (let k = 0; k < (ENEMY_TYPES[type].boss || ENEMY_TYPES[type].noMult || ENEMY_TYPES[type].vehicle ? n : n * ENEMY_MULT); k++) q.push(type);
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
      cue("waveStart");
    }
  }

  function updateSpawning(dt) {
    if (G.waveState !== "spawning") return;
    G.spawnTimer -= dt;
    if (G.spawnTimer > 0) return;
    if (G.spawnQueue[0] === "sniper" && LEVEL.night && LEVEL.boss.sniper) { // (the night level's all-sniper finale only) // snipers arrive in pairs: next pair once the last pair is dead, or after a while
      const alive = G.enemies.filter((e) => e.def.sniper).length;
      G.snipeWait = (G.snipeWait || 0) + dt;
      if (alive > 0 && G.snipeWait < 45) { G.spawnTimer = 0; return; }
      G.snipeWait = 0;
      for (let k = 0; k < 2 && G.spawnQueue.length; k++) {
        const type = G.spawnQueue.shift();
        spawnEnemy(type, clamp(rnd(-FIELD_X + 10, FIELD_X - 10), -FIELD_X + 3, FIELD_X - 3), rnd(SPAWN_Z[1], SPAWN_Z[0]));
      }
      msg(`SNIPER TEAM — ${6 - G.spawnQueue.length} / 6`, 2);
      G.spawnTimer = 1;
      if (G.spawnQueue.length === 0) G.waveState = "fighting";
      return;
    }
    G.roadK = 0;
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
      STATS.wavesCleared++;
      if (G.waveIdx >= LEVEL.waves.length) {
        endGame(true);
        return;
      }
      cue("waveClear");
      G.waveState = "intermission";
      G.timer = PREP;
      msg(G.waveIdx === LEVEL.waves.length - 1 ? "FINAL ASSAULT INCOMING — PREPARE" : `WAVE CLEARED — ${PREP}s TO PREPARE`, 3);
      // reinforcements, repairs, medkit
      const add = Math.max(0, Math.min(LEVEL.reinforcements, (LEVEL.maxSquad || MAX_SQUAD) - G.friends.length));
      for (let i = 0; i < add; i++) spawnFriend(rnd(-20, 20), LINE_Z + 6);
      if (add > 0) sfx("radio", { vol: 1 });
      for (const f of G.friends) f.hp = Math.min(f.maxHp, f.hp + 35);
      G.line = Math.min(LEVEL.lineHp, G.line + 2);
      spawnPickup(rnd(-12, 12), PLAYER_START.z + rnd(6, 14));
      for (const v of [...vehs]) {
        if (!v.alive) { // a replacement rolls in at the same parking spot
          const kind = v.kind, [hx, hz] = v.home;
          removeVehicle(v);
          const nv = spawnApc(hx, hz, kind);
          setTimeout(() => msg(`A NEW ${nv.name} HAS BEEN DELIVERED`, 2.2), 2600);
        } else v.hp = Math.min(v.maxHp, v.hp + v.maxHp * 0.4);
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
    const feet = u.gy || 0, head = feet + (u.h || 1.85);
    const heavy = (u.isVehicle || (u.def && u.def.vehicle)) && Math.abs(u.speed || 0) > 0.8;
    let crushed = null;
    if (heavy) crushTrees(u.x, u.z, u.r);
    for (const c of covers) {
      if (c.floor || c.jamUnit || feet >= c.h - 0.4 || head <= (c.y0 || 0)) continue; // standing on top of it / walking underneath it (the jammer rides on its tank)
      const px = clamp(u.x, c.minx, c.maxx), pz = clamp(u.z, c.minz, c.maxz);
      let dx = u.x - px, dz = u.z - pz;
      const d2 = dx * dx + dz * dz;
      if (heavy && c.d && c.d.crush) { // tanks and APCs flatten sandbags, crates and walls instead of being blocked
        if (d2 < (u.r + 0.2) * (u.r + 0.2)) (crushed = crushed || []).push(c);
        continue;
      }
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
    if (crushed) for (const c of crushed) breakCover(c, u.x, u.z);
    for (const v of vehs) {
      if (!v.alive || u === v) continue;
      const dx = u.x - v.x, dz = u.z - v.z, d = Math.hypot(dx, dz), m = v.r + u.r;
      if (d < m && d > 1e-4) {
        u.x = v.x + (dx / d) * m;
        u.z = v.z + (dz / d) * m;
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
    const tgt = u.def && u.def.vehicle ? vgy(u.x, u.z) : groundY(u.x, u.z, u.gy === undefined ? -99 : u.gy);
    if (u.gy === undefined || tgt >= u.gy - 0.35) { u.gy = tgt; u.vy = 0; } // walk / step / follow slopes
    else { u.vy = (u.vy || 0) + 22 * dt; u.gy = Math.max(tgt, u.gy - u.vy * dt); } // dropped off a ledge
    if (m.update) { // rigged soldier: procedural gait / aim / death
      m.root.position.set(u.x, u.gy, u.z);
      m.root.rotation.y = u.yaw;
      if (u.alive) {
        let st;
        if (u === player) {
          const w = WEAPONS[player.weapon];
          st = { speed: player.speed, aim: mouse.ads ? 1 : undefined, reload: player.reloadT > 0 && w && w.reload ? 1 - player.reloadT / w.reload : -1 };
        } else st = { speed: u.speed };
        m.update(dt, st);
      } else {
        u.deathT += dt;
        m.update(dt, { dead: u.deathT, dir: u.fallDir || 1 });
      }
      return;
    }
    if (u.alive) {
      if (m.animate) m.animate(dt, moving ? u.speed : 0);
      u.walk += dt * (u.speed * 2.2);
      const sw = moving ? Math.sin(u.walk) * 0.75 : 0;
      m.legL.rotation.x = sw;
      m.legR.rotation.x = -sw;
      m.armL.rotation.x = 1.15 + (moving ? Math.sin(u.walk * 2) * 0.03 : 0);
      m.body.position.y = moving ? Math.abs(Math.sin(u.walk)) * 0.05 : 0;
      m.root.position.set(u.x, u.gy, u.z);
      m.root.rotation.y = u.yaw;
    } else {
      u.deathT += dt;
      if (u.def && u.def.vehicle) {
        m.root.position.set(u.x, u.gy, u.z);
        m.root.rotation.y = u.yaw;
        return;
      }
      const k = Math.min(1, u.deathT / 0.5);
      m.root.rotation.x = k * 1.5 * (u.fallDir || 1);
      m.root.position.set(u.x, u.gy - 0.05, u.z);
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

  // squad movement: straight to the slot, but if a sandbag wall or other cover holds them up, walk along it
  // (toward the nearer end, flipping if that fails) until they are clear
  function friendMove(u, tx, tz, speed, dt, dist) {
    u.fChk = (u.fChk === undefined ? 0.5 : u.fChk) - dt;
    if (u.fChk <= 0) {
      const moved = u.fLast ? Math.hypot(u.x - u.fLast[0], u.z - u.fLast[1]) : 99;
      if (!u.detourT && moved < speed * 0.5 * 0.3 && dist > 2) {
        let dir = Math.sign(tx - u.x) || (Math.random() < 0.5 ? -1 : 1);
        for (const c of covers) { // go round the short way: toward the closer end of whatever is in the way
          if (c.jamUnit) continue;
          if (u.x > c.minx - 1 && u.x < c.maxx + 1 && u.z > c.minz - 1.2 && u.z < c.maxz + 1.2) { dir = u.x - c.minx < c.maxx - u.x ? -1 : 1; break; }
        }
        if (u.detourTries > 0) dir = -u.detourDir; // last detour didn't work: try the other way
        u.detourDir = dir; u.detourT = 2.4; u.detourTries = (u.detourTries || 0) + 1;
      } else if (moved > speed * 0.5 * 0.6) u.detourTries = 0;
      u.fLast = [u.x, u.z]; u.fChk = 0.5;
    }
    if (u.detourT > 0) {
      u.detourT -= dt;
      if (u.detourT <= 0) u.detourT = 0;
      const dz = Math.sign(tz - u.z) * 0.3; // mostly sideways, still edging toward the slot
      return moveToward(u, u.x + u.detourDir * 2, u.z + dz * 2, speed, dt);
    }
    return moveToward(u, tx, tz, speed, dt);
  }

  // advance toward (tx,tz); strafes sideways at random intervals, and breaks out when stuck on terrain / walls
  function enemyMove(u, tx, tz, speed, dt) {
    u.strafeT = (u.strafeT === undefined ? rnd(1.5, 5) : u.strafeT) - dt;
    u.strafeFor = u.strafeFor || 0;
    u.chk = (u.chk === undefined ? 0.6 : u.chk) - dt;
    if (u.strafeFor > 0) {
      u.strafeFor -= dt;
      if (u.strafeFor <= 0) { u.strafeDir = 0; u.stuckMode = false; }
    } else if (u.strafeT <= 0) {
      u.strafeT = rnd(2.5, 6.5);
      if (Math.random() < 0.55) { u.strafeDir = Math.random() < 0.5 ? -1 : 1; u.strafeFor = rnd(0.6, 1.6); }
    }
    if (u.chk <= 0) {
      u.chk = 0.6;
      const moved = Math.hypot(u.x - (u.px === undefined ? u.x - 99 : u.px), u.z - (u.pz === undefined ? u.z : u.pz));
      if (u.px !== undefined && moved < speed * 0.6 * 0.3 && !u.stuckMode) {
        u.stuckDir = -(u.stuckDir || (Math.random() < 0.5 ? -1 : 1)); // alternate side each time
        u.strafeDir = u.stuckDir;
        u.strafeFor = rnd(1.2, 2.2);
        u.stuckMode = true;
        u.laneX = clamp(u.x + u.stuckDir * rnd(6, 10), -FIELD_X + 2, FIELD_X - 2); // re-route around the obstacle
      }
      u.px = u.x; u.pz = u.z;
    }
    const dx = tx - u.x, dz = tz - u.z, d = Math.hypot(dx, dz);
    if (d < 0.05) return 0;
    const fx = dx / d, fz = dz / d;
    const side = u.strafeFor > 0 ? u.strafeDir || 0 : 0;
    const fw = u.stuckMode ? 0.15 : side ? 0.55 : 1;
    const lat = side * (u.stuckMode ? 1 : 0.85);
    const s = Math.min(speed, d / dt);
    u.x += (fx * fw + -fz * lat) * s * dt;
    u.z += (fz * fw + fx * lat) * s * dt;
    return s * Math.hypot(fw, lat);
  }

  function roadMove(u, tx, tz, speed, dt) {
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
    // a squadmate down in the deep trench steps up onto the fire step to shoot
    const sgy = shooter.team === "friend" ? Math.max(shooter.gy || 0, -FRONT_DEPTH - 0.05) : shooter.gy || 0;
    const ox = shooter.x, oy = sgy + 1.4 * (shooter.def ? shooter.def.scale : 1), oz = shooter.z;
    const tx = target.x, ty = (target.gy || 0) + 1.25 * (target.def ? target.def.scale : 1), tz = target.z;
    const dx = tx - ox, dy = ty - oy, dz = tz - oz;
    const len = Math.hypot(dx, dy, dz) || 1;
    fireShot(shooter, ox, oy, oz, dx / len, dy / len, dz / len, spread + len * 0.00018, dmg, _mz.clone());
  }
  const _mz = new THREE.Vector3();

  function updateTraitor(u, dt) {
    u.thinkT -= dt;
    if (u.thinkT <= 0) {
      u.thinkT = rnd(0.3, 0.55);
      const ts = traitorTargets();
      u.target = ts.length ? ts[0] : null;
    }
    let moving = false;
    if (u.target) {
      const d = Math.hypot(u.target.x - u.x, u.target.z - u.z);
      const want = Math.atan2(-(u.target.x - u.x), -(u.target.z - u.z));
      if (d > 14) {
        u.speed = enemyMove(u, u.target.x, u.target.z, d > 40 ? 7 : 4.8, dt);
        moving = true;
      } else u.speed = 0;
      u.yaw = lerpAngle(u.yaw, want, Math.min(1, dt * 9));
      u.cd -= dt;
      if (d < 80 && u.cd <= 0) {
        u.cd = rnd(0.5, 1.0);
        aimAt(u, u.target, 0.06, 6);
        sfxAt("rifle", u.x, u.z, { vol: 0.9, gap: 0.04 });
      }
    } else u.speed = 0;
    pushOutCovers(u);
    poseUnit(u, dt, moving);
  }

  function updateFriend(u, dt, idx, total) {
    if (G.betrayal) return updateTraitor(u, dt);
    // slot position from order
    const ord = ORDERS[G.order];
    let slotX = (idx - (total - 1) / 2) * Math.min(9, 60 / Math.max(total, 1)) + (idx % 2 ? 2 : -2);
    let slotZ = ord.z + (ord.trench ? 0 : (idx % 2) * 2.8);
    let follow = false;
    if (ord.follow) { // loose fan around whoever you are controlling, spread out toward the enemy side (-z).
      // Laid out in world space, not off your facing, so looking around doesn't swing the squad round you.
      follow = true;
      const lead = G.inVeh && apc ? apc : player;
      if (!u.fm) u.fm = { ph: rnd(0, 6.28), sp: rnd(0.25, 0.5), jx: rnd(-0.12, 0.12), jz: rnd(-0.8, 0.8) };
      const f = total > 1 ? idx / (total - 1) : 0.5; // 0..1 across the fan
      let ang = (f - 0.5) * 2 * Math.min(1.25, 0.45 + total * 0.12) + u.fm.jx; // up to ~±72°, centred on the enemy
      ang = (ang < 0 || (ang === 0 && idx % 2) ? -1 : 1) * Math.max(Math.abs(ang), 0.55); // keep your line of fire clear
      const r = (lead === apc ? 8 : 4.2) + (idx % 2) * 2.2 + u.fm.jz + 0.4 * Math.sin(G.time * u.fm.sp + u.fm.ph);
      slotX = lead.x + Math.sin(ang) * r * 1.25; // a little wider than deep
      slotZ = lead.z - Math.cos(ang) * r * 0.95 + 0.3;
      slotZ = Math.min(slotZ, LINE_Z - 4);
      slotX = clamp(slotX, -FIELD_X + 3, FIELD_X - 3);
    }

    u.thinkT -= dt;
    if (u.thinkT <= 0) {
      u.thinkT = rnd(0.3, 0.55);
      u.target = nearest(u, eDrones.length ? G.enemies.concat(eDrones) : G.enemies, 95);
    }
    if (u.target && !u.target.alive) u.target = null;

    const dxs = slotX - u.x, dzs = slotZ - u.z, ds = Math.hypot(dxs, dzs);
    let moving = false;
    // following: stay loose (only close the gap once you are a few metres off the slot), jog to catch up, match your pace
    if (follow ? ds > (u.following ? 1.2 : 3.2) : ds > 1.5) {
      u.following = true;
      const speed = follow ? clamp(ds * 1.1 + 1.5, 2.2, 6.6) : ds > 18 ? 6.2 : 4.2;
      u.speed = friendMove(u, slotX, slotZ, speed, dt, ds);
      moving = true;
    } else { u.speed = 0; u.following = false; }

    if (u.target) {
      const want = Math.atan2(-(u.target.x - u.x), -(u.target.z - u.z));
      u.yaw = lerpAngle(u.yaw, want, Math.min(1, dt * 9));
      u.cd -= dt;
      if (u.cd <= 0 && Math.abs(((want - u.yaw + Math.PI) % (Math.PI * 2)) - Math.PI) < 0.35) {
        u.cd = rnd(0.45, 0.9);
        aimAt(u, u.target, 0.03, 26);
        sfxAt("rifle", u.x, u.z, { vol: 0.9, gap: 0.04 });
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
    STATS.breached++;
    spawnFx(u.x, 1, u.z, 0xff4136, 10, 6, 0.2, 0.5);
    sfx("breach", { vol: 1, important: true });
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
    if (u.jam && !u.jam.d.dead) updateJammer(u);
    const def = u.def;
    u.thinkT -= dt;
    if (u.thinkT <= 0) {
      u.thinkT = rnd(0.25, 0.5);
      u.target = nearest(u, enemyTargets(), def.melee ? 60 : def.range + 10);
      if (def.rocket) { const v = nearVeh(u.x, u.z, def.range); if (v) u.target = v; }
    }
    if (u.target && !u.target.alive) u.target = null;
    if (def.sniper) return updateSniper(u, dt);

    let moving = false;
    let tx = u.laneX, tz = LINE_Z;
    const onRoad = u.roadI !== undefined;
    if (onRoad) {
      let wp = ROAD_WP[u.roadI];
      if (Math.hypot(wp[0] - u.x, wp[1] - u.z) < 5.5) u.roadI++;
      if (u.roadI >= ROAD_WP.length || ROAD_WP[u.roadI][1] > ROAD_LEAVE_Z) { u.roadI = undefined; u.laneX = u.x + rnd(-9, 9); tx = u.laneX; }
      else { wp = ROAD_WP[u.roadI]; tx = wp[0]; tz = wp[1]; }
    }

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
            if (u.target.isPlayer) sfx("impact", { vol: 0.9, gap: 0.25 }); // knifed at close quarters
          }
          u.yaw = lerpAngle(u.yaw, Math.atan2(-(tx - u.x), -(tz - u.z)), Math.min(1, dt * 12));
          pushOutCovers(u);
          poseUnit(u, dt, false);
          return;
        }
      }
      u.speed = enemyMove(u, tx, tz, def.speed, dt);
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

      const tur = def.vehicle && u.model.turret, px = u.x, pz = u.z;
      if (u.phase !== "fire") {
        u.speed = u.roadI !== undefined ? roadMove(u, tx, tz, def.speed, dt) : enemyMove(u, tx, tz, def.speed, dt);
        moving = true;
      } else u.speed = 0;
      if (tur) { // armour: the hull points where it is driving, only the turret tracks the target
        const mdx = u.x - px, mdz = u.z - pz;
        if (mdx * mdx + mdz * mdz > 1e-6) u.yaw = lerpAngle(u.yaw, Math.atan2(-mdx, -mdz), Math.min(1, dt * 2.5));
        if (u.aimYaw === undefined) u.aimYaw = u.yaw;
      }

      if (inRange && (u.phase === "fire" || u.phase === "both")) {
        const want = Math.atan2(-(u.target.x - u.x), -(u.target.z - u.z));
        let onTarget = true;
        if (tur) {
          u.aimYaw = lerpAngle(u.aimYaw, want, Math.min(1, dt * (def.boss ? 1.6 : 2.4)));
          onTarget = Math.abs(Math.atan2(Math.sin(want - u.aimYaw), Math.cos(want - u.aimYaw))) < 0.2;
        } else u.yaw = lerpAngle(u.yaw, want, Math.min(1, dt * 8));
        u.cd -= dt;
        if (u.cd <= 0 && onTarget) {
          u.cd = def.rate * rnd(0.8, 1.4);
          aimAt(u, u.target, def.spread * (moving ? 1.5 : 1), def.dmg);
          playAt(u, def.boss ? 1 : def.rocket || def.vehicle ? 0.9 : 0.6, def.rocket || def.vehicle ? "eheavy" : "eshot");
        }
      } else if (tur) u.aimYaw = lerpAngle(u.aimYaw, u.yaw, Math.min(1, dt * 1.2)); // turret drifts back to the front
      else u.yaw = lerpAngle(u.yaw, Math.atan2(-(tx - u.x), -(tz - u.z)), Math.min(1, dt * 6));
      if (tur) tur.rotation.y = Math.atan2(Math.sin(u.aimYaw - u.yaw), Math.cos(u.aimYaw - u.yaw));
    }

    if (u.model.body.userData.riders) updateRiders(u, dt);
    if (u.roadI !== undefined && !u.model.turret) u.yaw = lerpAngle(u.yaw, Math.atan2(-(tx - u.x), -(tz - u.z)), Math.min(1, dt * 4)); // hull follows the road
    pushOutCovers(u);
    if (u.z >= LINE_Z - 1) return breach(u);
    poseUnit(u, dt, moving);
  }

  // snipers: keep advancing until they have a clear line of sight to you or a squadmate, then hold and
  // take one deadly shot every 10-20 seconds; if the target breaks line of sight they move on again
  function sniperShot(u) {
    const ox = u.x, oy = (u.gy || 0) + 1.5, oz = u.z;
    let best = null, bd = 1e9;
    for (const t of enemyTargets()) {
      const dx = t.x - ox, dz = t.z - oz, d = Math.hypot(dx, dz);
      if (d > u.def.range || d >= bd) continue;
      const dy = (t.gy || 0) + 1.2 - oy, len = Math.hypot(dx, dy, dz) || 1;
      if (castRay(ox, oy, oz, dx / len, dy / len, dz / len, len + 2, [t]).kind === "unit") {
        best = t;
        bd = d;
      }
    }
    return best;
  }
  function updateSniper(u, dt) {
    const def = u.def;
    let moving = false;
    u.losT = (u.losT || 0) - dt;
    if (u.losT <= 0) {
      u.losT = 0.5;
      const had = u.shotTarget;
      u.shotTarget = sniperShot(u);
      if (u.shotTarget && !had) u.cd = Math.max(u.cd, 2); // a moment to settle before the first shot
    }
    if (u.shotTarget && !u.shotTarget.alive) u.shotTarget = null;
    u.cd -= dt;
    if (!u.shotTarget && u.z < LINE_Z - 28) {
      u.speed = enemyMove(u, u.laneX, LINE_Z, def.speed, dt);
      moving = true;
      u.yaw = lerpAngle(u.yaw, Math.atan2(-(u.laneX - u.x), -(LINE_Z - u.z)), Math.min(1, dt * 5));
    } else {
      u.speed = 0;
      const t = u.shotTarget || u.target;
      if (t) {
        const want = Math.atan2(-(t.x - u.x), -(t.z - u.z));
        u.yaw = lerpAngle(u.yaw, want, Math.min(1, dt * 4));
      }
      if (u.shotTarget && u.cd <= 0) {
        u.cd = rnd(10, 20);
        u.model.muzzle.getWorldPosition(_mz);
        const ox = u.x, oy = (u.gy || 0) + 1.5, oz = u.z;
        const tx = u.shotTarget.x, ty = (u.shotTarget.gy || 0) + 1.2, tz = u.shotTarget.z;
        const dx = tx - ox, dy = ty - oy, dz = tz - oz, len = Math.hypot(dx, dy, dz) || 1;
        fireShot(u, ox, oy, oz, dx / len, dy / len, dz / len, 0.0025, def.dmg, _mz.clone(), 320);
        flashAt(_mz, 0.5);
        playAt(u, 1.0, "sniper");
      }
    }
    pushOutCovers(u);
    poseUnit(u, dt, moving);
  }

  // while any sniper is still out there, knife runners keep pouring in
  function updateSniperEscort(dt) {
    if (!LEVEL.boss.sniper || !G.bossSpawned || G.waveIdx < LEVEL.waves.length) return;
    const left = G.enemies.filter((e) => e.def.sniper).length + G.spawnQueue.filter((t) => t === "sniper").length;
    if (left <= 0) return;
    G.escortT = (G.escortT === undefined ? 8 : G.escortT) - dt;
    if (G.escortT > 0) return;
    G.escortT = rnd(10, 14);
    const runners = G.enemies.filter((e) => e.type === "runner").length;
    if (runners >= 4) return; // a trickle, not a flood: never more than a handful charging at once
    const n = Math.min(4 - runners, 1 + ((Math.random() * 2) | 0)), cx = rnd(-FIELD_X + 15, FIELD_X - 15);
    for (let k = 0; k < n; k++) spawnEnemy("runner", clamp(cx + rnd(-14, 14), -FIELD_X + 3, FIELD_X - 3), rnd(SPAWN_Z[1], SPAWN_Z[0]) + 40);
  }

  // soldiers riding on the Level 2 boss tank each pick targets and shoot independently
  const _rw = new THREE.Vector3();
  function updateRiders(u, dt) {
    for (const r of u.model.body.userData.riders) {
      r.root.getWorldPosition(_rw);
      r.thinkT -= dt;
      if (r.thinkT <= 0) {
        r.thinkT = rnd(0.4, 0.8);
        r.target = nearest(_rw, enemyTargets(), 75);
      }
      if (r.target && !r.target.alive) r.target = null;
      if (r.model && r.model.update) r.model.update(dt, { speed: 0, aim: r.target ? 1 : 0.2 });
      if (!r.target) continue;
      const want = Math.atan2(-(r.target.x - _rw.x), -(r.target.z - _rw.z)) - u.yaw;
      r.root.rotation.y = lerpAngle(r.root.rotation.y, want, Math.min(1, dt * 6));
      r.cd -= dt;
      if (r.cd > 0) continue;
      r.cd = rnd(1.0, 2.2);
      if (r.model && r.model.kick) r.model.kick();
      r.muzzle.getWorldPosition(_mz);
      const oy = _rw.y + 1.35;
      const ty = (r.target.gy || 0) + 1.25 * (r.target.def ? r.target.def.scale : 1);
      const dx = r.target.x - _rw.x, dy = ty - oy, dz = r.target.z - _rw.z, len = Math.hypot(dx, dy, dz) || 1;
      fireShot(u, _rw.x, oy, _rw.z, dx / len, dy / len, dz / len, 0.05 + len * 0.0002, 4.5, _mz.clone());
      playAt(_rw, 0.45);
    }
  }

  // --------------------------------------------- loadout, throwables, controller
  const pad = { active: false, lx: 0, ly: 0, rx: 0, ry: 0, fire: false, ads: false, sprint: false, lb: false, rb: false, prev: [] };
  let padRef = null;
  const grenades = [];
  const mines = [];

  function isScoped() {
    return !!(mouse.ads && player.alive && !G.inVeh && !G.piloting && WEAPONS[player.weapon] && G.mode === "playing");
  }
  function adsZoom() {
    return isScoped() ? WEAPONS[player.weapon].zoom : 1;
  }
  // APC gunner sight: hold right-click in the Bradley for a zoomed digital camera view from the turret
  const APC_ZOOM = 4;
  function apcSight() {
    return !!(G.inVeh && apc && apc.alive && apc.kind === "apc" && mouse.ads && G.mode === "playing");
  }
  function viewZoom() {
    return isScoped() ? WEAPONS[player.weapon].zoom : apcSight() ? APC_ZOOM : 1;
  }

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
    player.wp = { rifle: { ammo: WEAPONS.rifle.mag, res: WEAPONS.rifle.resMax }, pistol: { ammo: WEAPONS.pistol.mag, res: WEAPONS.pistol.resMax }, javelin: { ammo: 1, res: 0 } };
    clearJavelin();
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
    sfx("swap", { vol: 0.9 });
  }
  function cycleWeapon() {
    setWeapon(WEAPON_ORDER[(WEAPON_ORDER.indexOf(player.weapon) + 1) % WEAPON_ORDER.length]);
  }

  function startReload() {
    const w = WEAPONS[player.weapon];
    if (!w || player.reloadT > 0 || G.inVeh || G.piloting) return;
    if (w.missile) return player.wp.javelin.ammo ? undefined : msg("NO MISSILE — RESUPPLY AT A CRATE", 1.4);
    const st = player.wp[player.weapon];
    if (st.ammo >= w.mag) return;
    if (st.res <= 0) return msg("NO AMMO — RESUPPLY AT A CRATE", 1.4);
    player.reloadT = w.reload;
    player.reloadWeapon = player.weapon;
    sfx("reload", { vol: 0.9, dur: w.reload });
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
    STATS.shots++;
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
      if (viewModel) viewModel.kick();
    }
    recoilKick = Math.min(0.05, recoilKick + w.kick * 2);
    player.pitch += w.kick + recoilKick * 0.15;
    sfx(player.weapon === "pistol" ? "pistol" : "rifle", { vol: 0.95, gap: 0.02, wet: 0.05 });
    rumble(0, 0.35, 40);
    if (st.ammo <= 0 && st.res > 0) startReload();
  }

  function meleeSwing() {
    if (player.meleeCd > 0 || G.inVeh || G.piloting || !player.alive) return;
    player.meleeCd = 0.55;
    player.meleeT = 0.35;
    sfx("whoosh", { vol: 0.9 });
    player.reloadT = 0;
    const [fx_, fz_] = forwardVec(player.yaw);
    let hit = false;
    for (const e of [...G.enemies]) {
      const dx = e.x - player.x, dz = e.z - player.z, d = Math.hypot(dx, dz);
      if (d < 2.5 + e.r && (dx * fx_ + dz * fz_) / (d || 1) > 0.2) {
        damageUnit(e, 80, false, false, "shovel");
        puff(e.x, 1.2, e.z, 0xcc3322, 0.4, 3);
        hit = true;
      }
    }
    if (hit) {
      hitMarker(false);
      sfx("meleeHit", { vol: 1 });
      shake = Math.min(1, shake + 0.1);
      rumble(0.5, 0.3, 90);
    }
  }

  function throwGrenade() {
    if (G.inVeh || G.piloting || !player.alive || G.mode !== "playing") return;
    if (player.grenCd > 0) return;
    if (kit.gren <= 0) return msg("NO GRENADES — RESUPPLY AT A CRATE", 1.4);
    kit.gren--;
    STATS.grenades++;
    player.grenCd = 0.9;
    const cp = Math.cos(player.pitch + 0.18);
    const dx = -Math.sin(player.yaw) * cp, dy = Math.sin(player.pitch + 0.18), dz = -Math.cos(player.yaw) * cp;
    const m = new THREE.Mesh(sphereGeo, new THREE.MeshStandardMaterial({ color: 0x3b4a2a }));
    m.scale.setScalar(0.14);
    scene.add(m);
    grenades.push({ x: player.x + dx * 0.7, y: (player.gy || 0) + 1.55, z: player.z + dz * 0.7, vx: dx * 18, vy: dy * 18 + 3.5, vz: dz * 18, fuse: 2.4, mesh: m });
    sfx("grenade", { vol: 0.9 });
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
      const gyy = groundY(g.x, g.z, g.y) + 0.14;
      if (g.y < gyy) {
        g.y = gyy;
        g.vy = Math.abs(g.vy) * 0.35;
        g.vx *= 0.6;
        g.vz *= 0.6;
      }
      for (const c of covers) {
        if (c.jamUnit) continue;
        if (g.y < c.h && g.y > (c.y0 || 0) && g.x > c.minx - 0.1 && g.x < c.maxx + 0.1 && g.z > c.minz - 0.1 && g.z < c.maxz + 0.1) {
          g.x = ox;
          g.z = oz;
          g.vx *= -0.4;
          g.vz *= -0.4;
        }
      }
      g.x = clamp(g.x, -FIELD_X, FIELD_X);
      g.mesh.position.set(g.x, g.y, g.z);
      if (g.fuse <= 0) {
        explode(g.x, Math.max(g.y, 0.4), g.z, 6.5, 200, "grenade");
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
    const my = groundY(x, z, player.gy || 0);
    g.position.set(x, my, z);
    scene.add(g);
    kit.mines--;
    STATS.minesPlaced++;
    mines.push({ x, z, armT: 1.2, mesh: g, lightMat });
    sfx("mine", { vol: 0.9 });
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
          for (const v of [...G.enemies]) { // same punch against armour as a javelin's tandem warhead
            if (v.def.vehicle && v.alive && Math.hypot(v.x - m.x, v.z - m.z) < v.r + 2.5) damageUnit(v, rnd(580, 820) * (v.def.boss ? 0.5 : 1), false, true, "javelin");
          }
          explode(m.x, 0.4, m.z, 6, 260, "mine");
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
    player.wp.javelin.ammo = 1;
    sfx("resupply", { vol: 1 });
    msg("RESUPPLIED — ammo · grenades · mines · javelin", 1.6);
  }
  function interact() {
    if (G.piloting || G.mode !== "playing") return;
    if (G.inVeh) return toggleVehicle();
    const c = nearCrate();
    const nv = nearVeh(player.x, player.z), dv = nv ? Math.hypot(nv.x - player.x, nv.z - player.z) : 1e9;
    if (c && Math.hypot(c.x - player.x, c.z - player.z) <= dv) return resupply();
    toggleVehicle();
  }
  function skipPrep() {
    if (G.mode === "playing" && G.waveState === "intermission" && G.timer > 1) G.timer = 0.01;
  }

  // ---- Javelin: laser-mark a target through the sight, hold it until the seeker locks, fire.
  // Soft launch, motor lights, climbs, then dives onto the target's roof. The Terminator jams the seeker.
  const JAV = { lockTime: 1.5, range: 450, speed: 52, lostGrace: 0.35 };
  const jav = { target: null, lockT: 0, lostT: 0, locked: false, noLock: false, prevFire: false, aimPt: new THREE.Vector3() };
  const missiles = [];
  const laserGeo = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, -1], 3));
  const laser = new THREE.Line(laserGeo, new THREE.LineBasicMaterial({ color: 0xff2a2a, transparent: true, opacity: 0.55, fog: false }));
  laser.frustumCulled = false;
  laser.visible = false;
  scene.add(laser);
  const laserDot = new THREE.Mesh(sphereGeo, new THREE.MeshBasicMaterial({ color: 0xff2a2a, fog: false }));
  laserDot.visible = false;
  scene.add(laserDot);
  const _jv = new THREE.Vector3();

  // seeker growl (WebAudio square wave): slow pulse while tracking, steady high tone once locked
  let actx = null, toneOsc = null, toneGain = null, toneKey = "";
  function seekerTone(freq, gain) {
    if (MUTE) return;
    const key = freq + ":" + gain;
    if (key === toneKey) return;
    toneKey = key;
    try {
      if (!actx) {
        if (!gain) return;
        actx = new (window.AudioContext || window.webkitAudioContext)();
        toneOsc = actx.createOscillator();
        toneGain = actx.createGain();
        toneOsc.type = "square";
        toneGain.gain.value = 0;
        toneOsc.connect(toneGain).connect(actx.destination);
        toneOsc.start();
      }
      const now = actx.currentTime;
      if (freq) toneOsc.frequency.setValueAtTime(freq, now);
      toneGain.gain.setTargetAtTime(gain, now, 0.015);
    } catch (e) {}
  }

  function clearJavelin() {
    for (const M of missiles) scene.remove(M.mesh);
    missiles.length = 0;
    jav.target = null;
    jav.lockT = jav.lostT = 0;
    jav.locked = jav.noLock = false;
    laser.visible = laserDot.visible = false;
    seekerTone(0, 0);
  }

  // the Terminator's jammer blocks the seeker until it has been shot off the turret
  const canLock = (u) => u && u.alive && u.team === "enemy" && !jammed(u);
  const aimPointOf = (u, out) => out.set(u.x, (u.gy === undefined ? terrainY(u.x, u.z) : u.gy) + u.h * 0.7, u.z);

  function updateJavelin(dt) {
    updateMissiles(dt);
    const press = mouse.fire && !jav.prevFire;
    jav.prevFire = mouse.fire;
    const holding = player.alive && player.weapon === "javelin" && !G.inVeh && !G.piloting;
    const aiming = holding && isScoped() && player.swapT <= 0;
    if (!aiming) {
      if (jav.target || jav.lockT) { jav.target = null; jav.lockT = 0; }
      jav.locked = jav.noLock = false;
      laser.visible = laserDot.visible = false;
      seekerTone(0, 0);
      if (press && holding) msg(player.wp.javelin.ammo ? "AIM (RIGHT-CLICK) TO LASER-MARK A TARGET" : "NO MISSILE — RESUPPLY AT A CRATE", 1.4);
      return;
    }
    const o = camRayOrigin();
    const cp = Math.cos(player.pitch);
    const dx = -Math.sin(player.yaw) * cp, dy = Math.sin(player.pitch), dz = -Math.cos(player.yaw) * cp;
    const hit = castRay(o.x, o.y, o.z, dx, dy, dz, JAV.range, G.enemies);
    const end = jav.aimPt.set(o.x + dx * hit.t, o.y + dy * hit.t, o.z + dz * hit.t);
    // laser beam from the launcher to the marked spot, dot on whatever it touches
    const rx = Math.cos(player.yaw), rz = -Math.sin(player.yaw);
    const pa = laserGeo.attributes.position.array;
    pa[0] = o.x + rx * 0.22 + dx * 0.6; pa[1] = o.y - 0.12; pa[2] = o.z + rz * 0.22 + dz * 0.6;
    pa[3] = end.x; pa[4] = end.y; pa[5] = end.z;
    laserGeo.attributes.position.needsUpdate = true;
    laser.visible = hit.kind !== "none";
    laserDot.visible = hit.kind !== "none";
    laserDot.position.set(end.x - dx * 0.15, end.y - dy * 0.15, end.z - dz * 0.15);
    laserDot.scale.setScalar(0.06 + hit.t * 0.0035);

    const u = hit.kind === "unit" ? hit.unit : hit.kind === "cover" && hit.cover.jamUnit ? hit.cover.jamUnit : null;
    jav.noLock = !!(u && u.alive && jammed(u));
    if (canLock(u) && player.wp.javelin.ammo > 0) {
      if (u !== jav.target) { jav.target = u; jav.lockT = 0; }
      jav.lostT = 0;
      jav.lockT = Math.min(JAV.lockTime, jav.lockT + dt);
    } else if (jav.target) { // brief slips off the target keep the track
      jav.lostT += dt;
      if (jav.lostT > JAV.lostGrace || !jav.target.alive) { jav.target = null; jav.lockT = 0; }
    }
    if (jav.target && !jav.target.alive) { jav.target = null; jav.lockT = 0; }
    const was = jav.locked;
    jav.locked = !!(jav.target && jav.lockT >= JAV.lockTime);
    if (jav.locked && !was) rumble(0.2, 0.2, 60);
    if (jav.locked) seekerTone(1180, 0.03);
    else if (jav.target) seekerTone(560, (G.time * 5) % 1 < 0.45 ? 0.03 : 0);
    else seekerTone(0, 0);

    if (press) {
      if (player.wp.javelin.ammo <= 0) { sfx("click", { vol: 1 }); msg("NO MISSILE — RESUPPLY AT A CRATE", 1.4); }
      else if (jav.locked) fireJavelin(jav.target);
      else if (jav.noLock) msg("SEEKER JAMMED — SHOOT OFF THE GREEN JAMMER FIRST", 1.6);
      else msg("NO LOCK — HOLD THE LASER ON A TARGET", 1.2);
    }
  }

  function buildMissile() {
    const g = new THREE.Group();
    const bodyM = mat(0x5b6148, { tex: "metal" });
    const b = mesh(new THREE.CylinderGeometry(0.065, 0.065, 1.0, 8), bodyM, 0, 0, 0);
    b.rotation.x = Math.PI / 2;
    g.add(b);
    const nose = mesh(new THREE.ConeGeometry(0.065, 0.22, 8), mat(0x2f3328), 0, 0, 0.61);
    nose.rotation.x = Math.PI / 2;
    g.add(nose);
    for (let i = 0; i < 4; i++) {
      const f = mesh(box(0.012, 0.22, 0.16), bodyM, 0, 0, -0.38);
      f.rotation.z = (i * Math.PI) / 2 + Math.PI / 4;
      f.geometry = f.geometry.clone().translate(0, 0.13, 0);
      g.add(f);
    }
    const plume = new THREE.Mesh(sphereGeo, new THREE.MeshBasicMaterial({ color: hc(0xffb347), fog: false }));
    plume.scale.set(0.09, 0.09, 0.32);
    plume.position.z = -0.75;
    plume.visible = false;
    g.add(plume);
    g.userData.plume = plume;
    return g;
  }

  function fireJavelin(t) {
    player.wp.javelin.ammo = 0;
    STATS.shots++;
    const o = camRayOrigin();
    const rx = Math.cos(player.yaw), rz = -Math.sin(player.yaw);
    const [fx_, fz_] = forwardVec(player.yaw);
    const x = o.x + rx * 0.25 + fx_ * 0.9, y = o.y - 0.05, z = o.z + rz * 0.25 + fz_ * 0.9;
    aimPointOf(t, _jv);
    const d = Math.hypot(_jv.x - x, _jv.z - z);
    const m = buildMissile();
    m.position.set(x, y, z);
    scene.add(m);
    const cp = Math.cos(player.pitch);
    missiles.push({
      x, y, z, vx: fx_ * 13 * cp, vy: 3 + Math.sin(player.pitch) * 13, vz: fz_ * 13 * cp,
      t, tx: _jv.x, ty: _jv.y, tz: _jv.z, peak: Math.max(y, _jv.y) + clamp(d * 0.35, 14, 60),
      dive: false, age: 0, smokeT: 0, mesh: m
    });
    jav.target = null;
    jav.lockT = 0;
    jav.locked = false;
    seekerTone(0, 0);
    puff(x, y, z, 0xdddddd, 0.6, 5);
    sfx("javelin", { vol: 1.1, important: true });
    shake = Math.min(1, shake + 0.12);
    rumble(0.6, 0.4, 160);
    msg("MISSILE AWAY", 1.0);
  }

  function updateMissiles(dt) {
    for (let i = missiles.length - 1; i >= 0; i--) {
      const M = missiles[i];
      M.age += dt;
      if (M.t && M.t.alive) aimPointOf(M.t, _jv), (M.tx = _jv.x), (M.ty = _jv.y), (M.tz = _jv.z);
      else M.t = null;
      const lit = M.age > 0.32; // soft launch: ejected and coasting before the flight motor lights
      if (!lit) M.vy -= 9 * dt;
      else {
        const hx = M.tx - M.x, hz = M.tz - M.z, hd = Math.hypot(hx, hz) || 1e-3;
        if (!M.dive && (M.y >= M.peak || hd < (M.y - M.ty) * 0.85)) M.dive = true; // top out, then dive
        let ax, ay, az;
        if (!M.dive) { ax = hx / hd; az = hz / hd; ay = 1.15; }
        else { ax = hx; ay = M.ty - M.y; az = hz; }
        const al = Math.hypot(ax, ay, az) || 1;
        ax /= al; ay /= al; az /= al;
        const v = Math.hypot(M.vx, M.vy, M.vz) || 1;
        const k = 1 - Math.exp(-(M.dive ? 7 : 3.2) * dt);
        let nx = M.vx / v + (ax - M.vx / v) * k, ny = M.vy / v + (ay - M.vy / v) * k, nz = M.vz / v + (az - M.vz / v) * k;
        const nl = Math.hypot(nx, ny, nz) || 1;
        const sp = Math.min(JAV.speed, 14 + (M.age - 0.32) * 75);
        M.vx = (nx / nl) * sp; M.vy = (ny / nl) * sp; M.vz = (nz / nl) * sp;
        M.smokeT -= dt;
        if (M.smokeT <= 0) { M.smokeT = 0.03; puff(M.x, M.y, M.z, 0xc4c4c4, 0.3, 1); }
      }
      M.x += M.vx * dt; M.y += M.vy * dt; M.z += M.vz * dt;
      M.mesh.position.set(M.x, M.y, M.z);
      _jv.set(M.x + M.vx, M.y + M.vy, M.z + M.vz);
      M.mesh.lookAt(_jv);
      const pl = M.mesh.userData.plume;
      pl.visible = lit;
      if (lit) pl.scale.z = 0.25 + Math.random() * 0.2;
      const gy = terrainY(M.x, M.z);
      let boom = M.y <= gy + 0.1 || M.age > 14 || Math.hypot(M.tx - M.x, M.ty - M.y, M.tz - M.z) < 1.6;
      if (!boom && M.age > 0.25) for (const c of covers) if (M.y < c.h && M.y > (c.y0 || 0) && M.x > c.minx && M.x < c.maxx && M.z > c.minz && M.z < c.maxz) { boom = true; break; }
      if (boom) {
        detonateMissile(M, gy);
        scene.remove(M.mesh);
        missiles.splice(i, 1);
      }
    }
  }

  function detonateMissile(M, gy) {
    const t = M.t;
    if (t && t.alive && Math.hypot(t.x - M.x, t.z - M.z) < t.r + 2.5) {
      // tandem warhead through the thin roof armour: a standard tank is knocked out by one hit 90% of the time;
      // otherwise it is left crippled (warhead + blast stay under its full health). Boss tanks take several.
      let dmg;
      if (t.type === "overlord") dmg = t.maxHp * rnd(0.27, 0.3); // jammer gone: with the blast, about a third of the Terminator
      else if (t.def.boss) dmg = rnd(290, 410);
      else if (t.def.vehicle) dmg = Math.random() < 0.9 ? t.maxHp * 1.1 : rnd(480, 640);
      else dmg = rnd(580, 820);
      damageUnit(t, dmg, false, true, "javelin");
      STATS.hits++;
      hitMarker(false);
    }
    explode(M.x, Math.max(M.y, gy + 0.4), M.z, 6, 200, "javelin");
    spawnFx(M.x, Math.max(M.y, gy + 0.4), M.z, 0xff8a1f, 16, 10, 0.25, 0.8);
  }

  function updateCluHud() {
    const box_ = $("jvGate"), txt = $("jvTxt");
    if (!box_) return;
    let gx = 0, gyv = 0, sc = 2.4;
    const t = jav.target;
    if (t && t.alive) {
      aimPointOf(t, _jv).project(camera);
      const W = window.innerWidth, H = window.innerHeight, k = Math.max(W / 320, H / 200);
      gx = clamp(((_jv.x * 0.5) * W) / k, -110, 110);
      gyv = clamp(((-_jv.y * 0.5) * H) / k, -62, 62);
      sc = 1 + 1.6 * (1 - jav.lockT / JAV.lockTime);
    }
    box_.setAttribute("transform", `translate(${gx.toFixed(1)} ${gyv.toFixed(1)}) scale(${sc.toFixed(2)})`);
    box_.setAttribute("stroke", jav.locked ? "#ff3b30" : "#e8f0e0");
    box_.setAttribute("stroke-dasharray", jav.locked || t ? "" : "3 3");
    txt.textContent = player.wp.javelin.ammo <= 0 ? "NO MISSILE" : jav.locked ? "LOCK — FIRE" : t ? `TRACK ${Math.round((jav.lockT / JAV.lockTime) * 100)}%` : jav.noLock ? "NO LOCK — JAMMED" : "SEEK";
    txt.setAttribute("fill", jav.locked ? "#ff3b30" : "#e8f0e0");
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
      if (edge(15)) toggleNV();
      if (edge(14)) {
        const ks = Object.keys(ORDERS);
        setOrder(ks[(ks.indexOf(G.order) + 1) % ks.length]);
      }
    } else if (!$("overlay").classList.contains("hidden")) {
      if (edge(12)) menuMove(-1);
      if (edge(13)) menuMove(1);
      const ly = gp.axes[1] || 0;
      if (Math.abs(ly) > 0.6 && !pad.stickNav) { pad.stickNav = true; menuMove(ly > 0 ? 1 : -1); }
      if (Math.abs(ly) < 0.3) pad.stickNav = false;
      if (pane === "levels" && (edge(14) || edge(15))) selectLevel((selLevel + (edge(15) ? 1 : LEVELS.length - 1)) % LEVELS.length);
      if (edge(0)) menuActivate();
      if (edge(1)) menuBack();
      if (edge(9) && G.mode === "paused") resume();
    }
    pad.prev = now;
    mouse.fire = !!(mouse.mFire || mouse.kFire || pad.fire);
    mouse.ads = !!(mouse.mAds || pad.ads);
  }
  function padLook(dt) {
    if (!pad.active) return;
    const k = (viewZoom() > 1 ? 1 / (viewZoom() * 0.75) : 1) * SETTINGS.padSens;
    player.yaw -= pad.rx * 2.9 * dt * k;
    player.pitch = clamp(player.pitch - pad.ry * 2.2 * dt * k * (SETTINGS.invertY ? -1 : 1), -1.15, 1.2);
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
    if (w && w.missile) {
      // handled in updateJavelin
    } else if (mouse.fire && player.reloadT <= 0 && player.fireCd <= 0 && player.swapT <= 0) {
      const st = w && player.wp[player.weapon];
      if (!w) meleeSwing();
      else if (st.ammo <= 0) {
        player.fireCd = 0.4;
        if (st.res > 0) startReload();
        else { sfx("click", { vol: 1 }); msg("NO AMMO — RESUPPLY AT A CRATE", 1.2); }
      } else shootPlayer();
    }
    recoilKick *= Math.pow(0.0005, dt);

    poseUnit(player, dt, ml > 0.01);
    const m = player.model;
    const swing = player.meleeT > 0;
    if (m.rifle) m.rifle.visible = player.weapon === "rifle" && !swing;
    if (m.pistol) m.pistol.visible = player.weapon === "pistol" && !swing;
    if (m.javelin) {
      m.javelin.visible = player.weapon === "javelin" && !swing;
      m.javelin.userData.tube.visible = player.wp.javelin.ammo > 0;
    }
    if (m.shovel) {
      m.shovel.visible = player.weapon === "shovel" || swing;
      m.shovel.rotation.x = swing ? -1.0 + (1 - player.meleeT / 0.35) * 1.6 : -0.2;
    }
    m.root.visible = !firstPerson && !isScoped();
  }

  const _origin = new THREE.Vector3();
  function camRayOrigin() {
    if (G.piloting && pilot) return _origin.set(pilot.x, pilot.y + 0.9, pilot.z);
    if (G.inVeh && apc && apcSight()) { // gunner sight sits on top of the 25mm gun mantlet
      apc.model.gun.getWorldPosition(_origin);
      _origin.y += 0.5;
      return _origin;
    }
    if (G.inVeh && apc) return _origin.set(apc.x, vgy(apc.x, apc.z) + (apc.kind === "tank" ? 3.9 : 3.3), apc.z);
    const rx = Math.cos(player.yaw), rz = -Math.sin(player.yaw);
    const fp = firstPerson || isScoped();
    const side = fp ? 0 : mouse.ads ? 0.5 : 0.8;
    return _origin.set(player.x + rx * side, (player.gy === undefined ? terrainY(player.x, player.z) : player.gy) + (fp ? 1.62 : 1.95), player.z + rz * side);
  }

  // ------------------------------------------------------- camera-view effects
  // bomber drone: a wide square render warped (equidistant fisheye) into a round image
  const FISH_DEG = 52; // view angle from straight down at the rim of the circle (lower = less fisheye)
  const FISH_TH = (FISH_DEG * Math.PI) / 180;
  const droneCam = new THREE.PerspectiveCamera(FISH_DEG * 2, 1, 0.3, 1600);
  const fishRT = new THREE.WebGLRenderTarget(1024, 1024);
  const fishMat = new THREE.ShaderMaterial({
    uniforms: { tDiffuse: { value: fishRT.texture }, aspect: { value: 1 }, thMax: { value: FISH_TH } },
    vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
    fragmentShader: `
      uniform sampler2D tDiffuse; uniform float aspect; uniform float thMax; varying vec2 vUv;
      void main() {
        vec2 p = vUv * 2.0 - 1.0; p.x *= aspect;
        float r = length(p);
        if (r > 1.0) { gl_FragColor = vec4(0.012, 0.012, 0.012, 1.0); return; }
        vec2 s = r > 1e-5 ? (p / r) * tan(r * thMax) / tan(thMax) : vec2(0.0);
        vec4 c = texture2D(tDiffuse, s * 0.5 + 0.5);
        c.rgb *= mix(0.25, 1.0, 1.0 - smoothstep(0.78, 1.0, r));
        gl_FragColor = c;
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    depthTest: false,
    depthWrite: false
  });
  const fishScene = new THREE.Scene();
  const fishOrtho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  {
    const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), fishMat);
    q.frustumCulled = false;
    fishScene.add(q);
  }
  // camera views (gunner sight, drone) are slightly desaturated; night vision stacks on top
  const CAM_FILTER = "grayscale(0.6) contrast(1.1) brightness(0.96)";
  let curFilter = "";
  function syncFilter() {
    const cam = G.mode === "playing" && ((G.piloting && pilot) || apcSight());
    const f = ((cam ? CAM_FILTER : "") + " " + (nvOn ? NV_FILTER : heatOn ? HEAT_FILTER : "")).trim();
    if (f !== curFilter) {
      curFilter = f;
      canvas.style.filter = f;
    }
  }

  // ------------------------------------------------------------------ camera
  const camPos = new THREE.Vector3();
  // main-menu backdrop: a high, slow fly-over of the battlefield, looking toward the enemy side
  let menuCamT = 0, menuSeed = 0;
  function updateMenuCamera(dt) {
    menuCamT += dt;
    const t = menuCamT, k = menuSeed;
    const ang = k + t * 0.028; // slow constant orbit around the middle of the battlefield
    const R = 118 + Math.sin(t * 0.05 + k) * 14;
    const cx = 0, cz = -85;
    const x = cx + Math.sin(ang) * R, z = cz + Math.cos(ang) * R;
    const y = Math.max(terrainY(x, z), 0) + 44 + Math.sin(t * 0.07 + k) * 6;
    const tx = cx + Math.sin(ang * 1.7) * 18, tz = cz + Math.cos(ang * 1.3) * 18;
    camera.up.set(0, 1, 0);
    camera.position.set(x, y, z);
    camPos.copy(camera.position);
    camera.lookAt(tx, terrainY(tx, tz), tz);
    if (camera.fov !== 60) { camera.fov = 60; camera.updateProjectionMatrix(); }
    // push the fog back so the whole field reads from up here
    scene.fog.near = TH.night ? 20 : TH.fogN + 40;
    scene.fog.far = TH.night ? 230 : TH.fogF * 1.6 + 70;
    if (TH.night) { // moonlit for the menu: readable, still clearly night
      hemi.color.setHex(0x8fa6d6);
      hemi.groundColor.setHex(0x1e2a1c);
      hemi.intensity = 2.0;
      setSun(0xaac0ff, 0.9);
      renderer.toneMappingExposure = 1.55;
      scene.fog.color.setHex(0x0b1424);
    }
    player.x = tx; // keeps the sun's shadow box on what the camera is looking at
    player.z = tz + 20;
    if (player.model) player.model.root.visible = false;
    placeSun();
    skyMesh.position.copy(camera.position); // sky dome and stars travel with the camera
    stars.position.copy(camera.position);
    moon.visible = false; // the moon is parked at the origin otherwise: a giant white ball on the field
  }

  // pick a random level for the menu backdrop and clear the field of units
  function menuBackdrop() {
    const i = (Math.random() * LEVELS.length) | 0;
    clearDrones();
    removeApc();
    G.inVeh = false;
    G.piloting = false;
    for (const u of [...G.friends, ...G.enemies, ...G.corpses]) { scene.remove(u.model.root); dropJammer(u); }
    for (const p of G.pickups) scene.remove(p.g);
    G.friends = []; G.enemies = []; G.corpses = []; clearTurrets(); G.pickups = []; G.spawnQueue = [];
    G.boss = null;
    if (player.wp) resetLoadout();
    setVision(0);
    if (TH !== THEMES[LEVELS[i].theme] || !worldBuilt) {
      TH = THEMES[LEVELS[i].theme];
      buildWorld();
      worldBuilt = true;
    }
    applyTheme(TH);
    menuSeed = Math.random() * 100;
    menuCamT = 0;
  }

  function updateCamera(dt) {
    if (viewModel && G.mode !== "playing") viewModel.root.visible = false;
    if (G.mode === "menu") return updateMenuCamera(dt);
    const origin = camRayOrigin();
    const cp = Math.cos(player.pitch + recoilKick * 0.5), sp = Math.sin(player.pitch + recoilKick * 0.5);
    const fwd = _v.set(-Math.sin(player.yaw) * cp, sp, -Math.cos(player.yaw) * cp);
    const dist = G.piloting ? 6.5 : apcSight() ? 0 : G.inVeh ? (apc && apc.kind === "tank" ? 11.5 : 10) : firstPerson || isScoped() ? 0 : mouse.ads ? 2.4 : 4.2;
    camPos.copy(origin).addScaledVector(fwd, -dist);
    camPos.y = Math.max(terrainY(camPos.x, camPos.z) + 0.5, camPos.y);
    if (shake > 0) {
      camPos.x += rnd(-1, 1) * shake * 0.12;
      camPos.y += rnd(-1, 1) * shake * 0.12;
      shake = Math.max(0, shake - dt * 1.6);
    }
    if (G.piloting && pilot) { // fisheye camera under the drone looking straight down, screen-up = drone heading
      camPos.set(pilot.x, pilot.y - 0.5, pilot.z);
      droneCam.position.copy(camPos);
      droneCam.up.set(-Math.sin(player.yaw), 0, -Math.cos(player.yaw));
      droneCam.lookAt(pilot.x, pilot.y - 10, pilot.z);
      camera.position.copy(camPos);
      camera.up.copy(droneCam.up);
      camera.lookAt(pilot.x, pilot.y - 10, pilot.z);
    } else {
      camera.up.set(0, 1, 0);
      camera.position.copy(camPos);
      camera.lookAt(camPos.x + fwd.x, camPos.y + fwd.y, camPos.z + fwd.z);
    }
    const targetFov = 70 / viewZoom();
    camera.fov = apcSight() ? targetFov : camera.fov + (targetFov - camera.fov) * Math.min(1, dt * 12);
    camera.updateProjectionMatrix();

    placeSun();
    skyMesh.position.copy(camera.position);
    stars.position.copy(camera.position);
    moon.position.set(camera.position.x - 260, camera.position.y + 420, camera.position.z - 330);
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
    for (const c of covers) if (!c.jamUnit) mctx.fillRect(px(c.minx), pz(c.minz), Math.max(2, px(c.maxx) - px(c.minx)), 3);
    mctx.fillStyle = "#ef4444";
    for (const e of G.enemies) {
      const y = pz(e.z);
      if (y < -3 || y > h) continue;
      const s = e.def.boss ? 7 : e.type === "heavy" ? 5 : 3;
      mctx.fillRect(px(e.x) - s / 2, y - s / 2, s, s);
    }
    mctx.fillStyle = "#60a5fa";
    for (const f of G.friends) mctx.fillRect(px(f.x) - 2, pz(f.z) - 2, 4, 4);
    for (const v of vehs) {
      mctx.fillStyle = v.alive ? "#9ca3af" : "#444";
      mctx.fillRect(px(v.x) - 3, pz(v.z) - 5, 6, 10);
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

  const pad3 = (n) => String(Math.max(0, Math.round(n))).padStart(3, "0");
  const hdg = (yaw) => ((((-yaw * 180) / Math.PI) % 360) + 360) % 360;
  let camHudMode = null;
  function updateCamHud(mode) {
    const el = $("cam");
    if (mode !== camHudMode) {
      camHudMode = mode;
      el.className = mode || "hidden";
      $("hud").classList.toggle("camview", !!mode);
    }
    if (!mode) return;
    const blink = Math.floor(G.time * 2) % 2 === 0;
    if (mode === "apc") {
      const cp = Math.cos(player.pitch), f = [-Math.sin(player.yaw) * cp, Math.sin(player.pitch), -Math.cos(player.yaw) * cp];
      const pr = castRay(camPos.x, camPos.y, camPos.z, f[0], f[1], f[2], 600, G.enemies);
      const el_ = Math.round((clamp(player.pitch, -0.12, 0.6) * 180) / Math.PI);
      $("camTL").textContent = `GPS  M242 25MM
MODE HE   ${G.apcLock ? "LOCKED" : "READY "}`;
      $("camTR").textContent = `${APC_ZOOM.toFixed(1)}x NFOV
RNG ${pr.kind === "none" ? "----" : String(Math.round(pr.t)).padStart(4, "0")} m`;
      $("camBL").textContent = `HULL ${pad3((apc.hp / apc.maxHp) * 100)}%
SPD  ${pad3(Math.abs(apc.speed) * 3.6)} km/h`;
      $("camBR").textContent = `AZ ${pad3(hdg(player.yaw))}°  EL ${el_ >= 0 ? "+" : "-"}${String(Math.abs(el_)).padStart(2, "0")}°
GUN HEAT ${pad3(G.apcHeat * 100)}%`;
    } else {
      $("camTL").innerHTML = `UAV-B  BOMBER CAM
<span class="rec">${blink ? "●" : " "} REC</span>`;
      $("camTR").textContent = `ALT ${pad3(pilot.y)} m
SPD ${pad3(Math.hypot(pilot.vx, pilot.vz) * 3.6)} km/h`;
      $("camBL").textContent = `BATT  ${String(Math.max(0, Math.ceil(pilot.battery))).padStart(2, "0")} s
BOMBS ${pilot.bombs}${pilot.bombCd > 0 ? "  ARMING" : "  READY "}`;
      $("camBR").textContent = `HDG ${pad3(hdg(player.yaw))}°
GRID ${pad3(pilot.x + 100)}-${pad3(-pilot.z + 300)}`;
    }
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
      const nv = nearVeh(player.x, player.z), dv = nv ? Math.hypot(nv.x - player.x, nv.z - player.z) : 1e9;
      const K = pad.active ? "A" : "E";
      if (c && Math.hypot(c.x - player.x, c.z - player.z) <= dv) pr.textContent = `${K} — resupply (ammo · grenades · mines · javelin)`;
      else if (dv < 5.5) pr.textContent = `${K} — enter ${nv.name}`;
      else pr.textContent = "";
    }
    const bossWave = G.waveIdx >= LEVEL.waves.length;
    $("wave").textContent = bossWave ? "FINAL WAVE" : G.waveIdx < 0 ? "" : `WAVE ${G.waveIdx + 1} / ${LEVEL.waves.length}`;
    $("sub").textContent =
      G.waveState === "intermission" ? `PREP ${Math.ceil(G.timer)}s — mines · resupply · reload · ${pad.active ? "D-pad↓" : "N"} start now` : `Hostiles: ${G.enemies.length + G.spawnQueue.length}   Your kills: ${G.kills}`;
    $("ammo").innerHTML = G.piloting && pilot
      ? `BOMBS ${pilot.bombs}<small> BATT ${Math.ceil(pilot.battery)}s</small>`
      : G.inVeh && apc && apc.kind === "tank"
        ? `${G.cannonCd > 0 ? "RELOAD" : "CANNON"}<small> MG ${Math.round(G.apcHeat * 100)}%${G.apcLock ? " !" : ""}</small>`
        : G.inVeh
          ? `${G.apcLock ? "OVERHEAT" : "GUN"}<small> ${Math.round(G.apcHeat * 100)}%</small>`
          : player.weapon === "shovel"
            ? `SHOVEL<small> melee</small>`
            : player.weapon === "javelin"
            ? `${player.wp.javelin.ammo ? "MISSILE" : "EMPTY"}<small> ${player.wp.javelin.ammo} / 1</small>`
            : `${player.wp[player.weapon].ammo}<small> / ${player.wp[player.weapon].res}</small>`;
    const wdef = WEAPONS[player.weapon];
    $("kit").textContent = G.inVeh || G.piloting ? "" : `${wdef ? wdef.name : "SHOVEL"}  ·  GRENADES ${kit.gren}  ·  MINES ${kit.mines}` + (LEVEL.night ? `  ·  VISION (${pad.active ? "D-pad →" : "B"}): ${VISION_NAMES[visionMode()]}` : "");
    $("order").textContent = `ORDER: ${ORDERS[G.order].label}`;
    $("squad").textContent = `SQUAD: ${G.friends.length} soldier${G.friends.length === 1 ? "" : "s"}` + (LEVEL.drones ? `  ·  STRIKE (Q): ${G.droneCharges}  ·  BOMBER (F): ${G.pilotCd > 0 ? Math.ceil(G.pilotCd) + "s" : "READY"}` : "");
    $("reload").style.opacity = player.reloadT > 0 && !G.inVeh ? 1 : 0;
    $("reload").textContent = player.reloadT > 0 ? "RELOADING…" : "";
    $("crosshair").classList.toggle("ads", mouse.ads);
    const camMode = G.piloting && pilot ? "drone" : apcSight() ? "apc" : "";
    $("crosshair").style.display = isScoped() || camMode ? "none" : "";
    updateCamHud(camMode);
    $("scope").className = isScoped() ? player.weapon : "hidden";
    if (isScoped() && player.weapon === "javelin") updateCluHud();
    if (LEVEL.night && G.waveIdx >= LEVEL.waves.length) {
      const left = G.enemies.filter((e) => e.def.sniper).length + G.spawnQueue.length;
      $("boss").classList.remove("hidden");
      $("boss").firstElementChild.textContent = `SNIPERS REMAINING: ${left} / 6`;
      $("bossBar").firstElementChild.style.width = (left / 6) * 100 + "%";
    } else {
      let hp = 0, mx = 0;
      for (const e of G.enemies) if (e.def.boss && e.alive) { hp += e.hp; mx += e.maxHp; }
      if (mx > 0) $("bossBar").firstElementChild.style.width = (hp / mx) * 100 + "%";
      else $("boss").classList.add("hidden");
    }
  }

  // --------------------------------------------------------------- game flow
  let objectsCleanup = [];
  function resetGame() {
    clearDrones();
    removeApc();
    G.inVeh = false;
    G.apcHeat = 0;
    G.apcLock = false;
    for (const u of [...G.friends, ...G.enemies, ...G.corpses]) { scene.remove(u.model.root); dropJammer(u); }
    for (const p of G.pickups) scene.remove(p.g);
    G.friends = [];
    G.enemies = [];
    G.corpses = []; clearTurrets();
    G.pickups = [];
    G.boss = null;
    G.bossSpawned = false;
    G.line = LEVEL.lineHp;
    G.betrayal = false;
    G.kills = 0;
    G.squadKills = 0;
    G.waveIdx = -1;
    G.waveState = "idle";
    G.spawnQueue = [];
    G.order = "hold";
    G.escortT = undefined;
    G.snipeWait = 0;
    player.gy = undefined;
    Object.assign(player, { x: PLAYER_START.x, z: PLAYER_START.z, yaw: 0, pitch: 0.05, hp: player.maxHp, alive: true, fireCd: 0 });
    resetLoadout();
    $("boss").classList.add("hidden");
    levelVehicles().forEach((kind, i) => { const [x, z] = vehicleSpot(i); spawnApc(x, z, kind); });
    apc = vehs[0] || null;
    for (let i = 0; i < Math.min(LEVEL.squadStart, LEVEL.maxSquad || MAX_SQUAD); i++) {
      spawnFriend(rnd(-20, 20), LINE_Z + 8);
    }
    G.waveState = "intermission";
    G.timer = PREP_FIRST;
    G.waveIdx = -1;
    msg(LEVEL.night ? "NIGHT RAID — night vision (B) · drones (Q/F) · mines (T)" : LEVEL.drones ? "PREP TIME — mines (T) · crate (E) · tank + drones (Q/F)" : LEVEL.vehicle ? "AN APC IS WAITING — PRESS E" : "DEFEND THE LINE", 4);
  }

  // ---- level select: every level is open; beaten ones carry the trident
  const TRIDENT_SVG = `<svg class="tryzub" viewBox="0 0 100 124" aria-hidden="true"><g fill="none" stroke="#ffd500" stroke-width="7" stroke-linejoin="round" stroke-linecap="round">
    <path d="M14 14 L14 80 Q14 98 34 98 L66 98 Q86 98 86 80 L86 14"/>
    <path d="M14 62 Q34 62 50 82 Q66 62 86 62"/>
    <path d="M50 30 L50 116"/><path d="M40 108 L60 108"/></g>
    <path d="M50 2 L60 20 L50 34 L40 20 Z M14 4 L20 16 L8 16 Z M86 4 L92 16 L80 16 Z" fill="#ffd500"/></svg>`;
  function firstUnbeaten() {
    for (let i = 0; i < LEVELS.length; i++) if (!PROG.done.includes(i)) return i;
    return 0;
  }

  // ---- installable app: service worker + the browser's install prompt (shown as a main-menu item)
  let installPrompt = null;
  function refreshMainMenu() {
    if (menuCtx === "menu" && !$("overlay").classList.contains("hidden")) {
      menuItems = menuItemsFor("menu");
      menuFocus = Math.min(menuFocus, menuItems.length - 1);
      renderMenuList();
    }
  }
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    installPrompt = e;
    refreshMainMenu();
  });
  window.addEventListener("appinstalled", () => {
    installPrompt = null;
    refreshMainMenu();
  });
  async function installGame() {
    if (!installPrompt) return;
    const p = installPrompt;
    installPrompt = null;
    p.prompt();
    try { await p.userChoice; } catch (e) {}
    refreshMainMenu();
  }
  if ("serviceWorker" in navigator && location.protocol !== "file:") {
    window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
  }

  // ---- front-end: menu list on the left, content pane on the right
  let menuOpenT = 0;
  let pane = "brief", menuCtx = "menu", menuItems = [], menuFocus = -1, selLevel = 0;
  const brief = { kicker: "", title: "", text: "" };
  const PANES = { brief: "pBrief", levels: "pLevels", stats: "pStats", controls: "pControls" };

  function menuItemsFor(ctx) {
    const lv = (label) => ({ label, pane: "levels" });
    const common = [{ label: "Service Record", pane: "stats" }, { label: "Controls & Settings", pane: "controls" }];
    if (ctx === "paused") return [{ label: "Resume", primary: true, act: resume }, { label: "Restart Mission", act: () => begin(G.levelIdx) }, ...common, { label: "Quit to Main Menu", act: quitToMenu }];
    if (ctx === "won") return [{ label: "Next Mission", primary: true, act: () => begin(G.nextLevel) }, { label: "Replay Mission", act: () => begin(G.levelIdx) }, lv("Select Mission"), ...common, { label: "Main Menu", act: () => openMenu("menu") }];
    if (ctx === "lost") return [{ label: "Try Again", primary: true, act: () => begin(G.levelIdx) }, lv("Select Mission"), ...common, { label: "Main Menu", act: () => openMenu("menu") }];
    const install = installPrompt ? [{ label: "Install Game", act: installGame }] : [];
    return [{ label: PROG.done.length ? "Continue Campaign" : "Start Campaign", primary: true, act: () => begin(G.nextLevel) }, lv("Select Mission"), ...common, ...install];
  }

  function renderMenuList() {
    const list = $("mList");
    list.innerHTML = "";
    menuItems.forEach((it, i) => {
      const b = document.createElement("button");
      b.className = "mi" + (it.primary ? " primary" : "") + (it.pane && it.pane === pane ? " on" : "") + (i === menuFocus ? " focus" : "");
      b.textContent = it.label;
      b.addEventListener("mouseenter", () => { menuFocus = i; markFocus(); });
      b.addEventListener("click", () => { menuFocus = i; menuActivate(); });
      list.appendChild(b);
    });
  }
  function markFocus() {
    [...$("mList").children].forEach((b, i) => b.classList.toggle("focus", i === menuFocus));
  }
  function menuMove(d) {
    menuFocus = (Math.max(0, menuFocus) + d + menuItems.length) % menuItems.length;
    markFocus();
    sfx("ui", { vol: 1, gap: 0.03 });
  }
  function menuActivate() {
    const it = menuItems[Math.max(0, menuFocus)];
    if (!it) return;
    if (!SND.fire) loadAudio();
    sfx("uiSelect", { vol: 1 });
    if (it.pane) {
      if (pane === "levels" && it.pane === "levels") return startSelected();
      return showPane(it.pane);
    }
    it.act();
  }
  function menuBack() {
    if (pane !== "brief") showPane("brief");
    else if (G.mode === "paused" && performance.now() - menuOpenT > 400) resume();
  }

  function showPane(name) {
    pane = name;
    for (const [k, id] of Object.entries(PANES)) $(id).classList.toggle("show", k === name);
    if (name === "levels") buildLevelSelect();
    if (name === "stats") { saveStats(); $("statsGrid").innerHTML = statsHtml(); }
    if (name === "controls") syncSettingsUi();
    if (name === "brief") renderBrief();
    renderMenuList();
  }
  function showStats(on) { // kept for callers: opens / closes the service record
    if (on) showPane("stats");
    else if (pane === "stats") showPane("brief");
  }

  function renderBrief() {
    $("brKicker").textContent = brief.kicker;
    $("brTitle").innerHTML = "";
    $("brTitle").append(brief.title);
    if (brief.trident) $("brTitle").insertAdjacentHTML("beforeend", TRIDENT_SVG);
    $("brText").textContent = brief.text;
  }

  function levelMeta(i) {
    return `<span>Best <b>${PROG.best[i] || 0}</b> kills</span><span>Total <b>${PROG.total[i] || 0}</b></span><span>${PROG.done.includes(i) ? "<b>✓ Beaten</b>" : "Not beaten"}</span>`;
  }
  // what you get to use on a level, listed under its description
  function levelKit(L) {
    const sq = Math.min(L.squadStart, L.maxSquad || MAX_SQUAD), mx = L.maxSquad || MAX_SQUAD;
    const k = [
      `You + ${sq} squadmates` + (sq < mx ? ` (up to ${mx})` : ""),
      "Standard loadout" // rifle, pistol, shovel, javelin, grenades and mines: the same on every level
    ];
    for (const v of levelVehicles(L)) k.push(v === "tank" ? "Main battle tank" : "Bradley APC (25mm + gunner sight)");
    if (L.night) k.push("Night vision + thermal");
    if (L.drones) k.push("Strike drones + bomber drone");
    if (L.reinforcements) k.push(`+${L.reinforcements} reinforcement${L.reinforcements > 1 ? "s" : ""} per wave`);
    return k;
  }
  function showLevelDetail(i) {
    const L = LEVELS[i];
    $("lvName").textContent = L.name;
    $("lvPic").style.backgroundImage = `url(assets/levels/lv${i + 1}.jpg)`;
    $("lvDesc").textContent = L.desc;
    const ul = $("lvKit");
    ul.innerHTML = "";
    for (const t of levelKit(L)) { const li = document.createElement("li"); li.textContent = t; ul.append(li); }
    $("lvMeta").innerHTML = levelMeta(i);
  }
  function selectLevel(i) {
    selLevel = i;
    [...$("levels").children].forEach((c, k) => c.classList.toggle("sel", k === i));
    showLevelDetail(i);
  }
  function startSelected() {
    if (!SND.fire) loadAudio();
    G.nextLevel = selLevel;
    begin(selLevel);
  }
  function buildLevelSelect() {
    const grid = $("levels");
    grid.innerHTML = "";
    selLevel = clamp(G.nextLevel || 0, 0, LEVELS.length - 1);
    LEVELS.forEach((L, i) => {
      const d = document.createElement("div");
      d.className = `lv lv-${L.theme}` + (i === selLevel ? " sel" : "");
      d.innerHTML = `<span class="num">MISSION ${String(i + 1).padStart(2, "0")}</span><span class="nm">${L.short}</span>` + (PROG.done.includes(i) ? TRIDENT_SVG : "");
      d.addEventListener("mouseenter", () => showLevelDetail(i));
      d.addEventListener("mouseleave", () => showLevelDetail(selLevel));
      d.addEventListener("click", () => selectLevel(i));
      d.addEventListener("dblclick", () => { selectLevel(i); startSelected(); });
      grid.appendChild(d);
    });
    showLevelDetail(selLevel);
  }
  $("lvGo").addEventListener("click", startSelected);
  document.querySelectorAll("[data-back]").forEach((b) => b.addEventListener("click", () => showPane("brief")));

  // ---- graphics settings: live toggles for the heavy effects (saved with the other settings)
  function applyGfx() {
    sun.castShadow = gfx.shadows >= 1;
    sunFar.castShadow = gfx.shadows >= 2;
    renderer.shadowMap.enabled = gfx.shadows >= 1;
    DETU.value = gfx.detail ? 1 : 0;
    for (const m of matCache.values()) {
      const dm = m.userData.det;
      if (!dm) continue;
      const rm = gfx.detail ? dm.rough : null;
      if (m.roughnessMap !== rm) { m.roughnessMap = rm; m.normalMap = gfx.detail ? dm.normal : null; m.needsUpdate = true; }
    }
    scene.traverse((o) => { if (o.material && o.material.isMeshStandardMaterial) o.material.needsUpdate = true; });
    renderer.setPixelRatio(pixelRatio());
    if (!captureMode) resize();
    if (worldBuilt) applyTheme(TH);
  }
  const GFX_ROWS = [
    { k: "ao", label: "Ambient occlusion", opts: [[false, "Off"], [true, "On"]], note: "contact shadows · heavy" },
    { k: "shadows", label: "Shadows", opts: [[0, "Off"], [1, "Near"], [2, "Full"]], note: "Full adds the far shadow cascade" },
    { k: "detail", label: "Surface detail", opts: [[false, "Off"], [true, "On"]], note: "rough / scuffed materials" },
    { k: "clouds", label: "Clouds", opts: [[false, "Off"], [true, "On"]], note: "" },
    { k: "res", label: "Render scale", opts: [[0.6, "60%"], [0.8, "80%"], [1, "100%"]], note: "lower = faster" },
    { k: "veg", label: "Grass density", opts: [[0.4, "Low"], [0.7, "Med"], [1, "High"]], note: "applies next mission" },
  ];
  const GFX_PRESETS = { Low: { ao: false, shadows: 1, clouds: false, detail: false, res: 0.8, veg: 0.4 }, Medium: { ao: false, shadows: 2, clouds: true, detail: true, res: 1, veg: 0.7 }, High: { ao: true, shadows: 2, clouds: true, detail: true, res: 1, veg: 1 } };
  function buildGfxUi() {
    const box = $("gfxBox");
    if (!box || box.dataset.built) return;
    box.dataset.built = "1";
    const pre = document.createElement("div");
    pre.className = "set";
    pre.innerHTML = "<span>Quality preset</span><span class='gp'></span><span></span>";
    for (const name of Object.keys(GFX_PRESETS)) {
      const b = document.createElement("button");
      b.className = "btn ghost sm";
      b.textContent = name;
      b.addEventListener("click", () => { Object.assign(gfx, GFX_PRESETS[name]); saveSettings(); applyGfx(); syncSettingsUi(); });
      pre.querySelector(".gp").appendChild(b);
    }
    box.appendChild(pre);
    for (const r of GFX_ROWS) {
      const row = document.createElement("div");
      row.className = "set";
      row.innerHTML = `<span>${r.label}</span><button class="tog" data-k="${r.k}">${r.opts.map((o, i) => `<span data-i="${i}">${o[1]}</span>`).join("")}</button><span class="gn">${r.note}</span>`;
      row.querySelector(".tog").addEventListener("click", () => {
        const i = r.opts.findIndex((o) => o[0] === gfx[r.k]);
        gfx[r.k] = r.opts[(i + 1) % r.opts.length][0];
        saveSettings(); applyGfx(); syncSettingsUi();
      });
      box.appendChild(row);
    }
  }
  function syncGfxUi() {
    buildGfxUi();
    for (const r of GFX_ROWS) {
      const t = document.querySelector(`#gfxBox .tog[data-k="${r.k}"]`);
      if (t) for (const sp of t.children) sp.classList.toggle("on", r.opts[+sp.dataset.i][0] === gfx[r.k]);
    }
  }
  // ---- settings UI
  function syncSettingsUi() {
    syncGfxUi();
    $("setSens").value = SETTINGS.sens;
    $("setSensV").textContent = SETTINGS.sens.toFixed(2) + "×";
    $("setPad").value = SETTINGS.padSens;
    $("setPadV").textContent = SETTINGS.padSens.toFixed(2) + "×";
    for (const sp of $("setInv").children) sp.classList.toggle("on", (sp.dataset.v === "1") === SETTINGS.invertY);
  }
  $("setSens").addEventListener("input", (e) => { SETTINGS.sens = +e.target.value; saveSettings(); syncSettingsUi(); });
  $("setPad").addEventListener("input", (e) => { SETTINGS.padSens = +e.target.value; saveSettings(); syncSettingsUi(); });
  $("setInv").addEventListener("click", () => { SETTINGS.invertY = !SETTINGS.invertY; saveSettings(); syncSettingsUi(); });

  function menuFoot() {
    $("mFoot").innerHTML = pad.active
      ? "<b>A</b> select &nbsp; <b>B</b> back &nbsp; <b>D-pad</b> navigate"
      : "<b>Click</b> select &nbsp; <b>Esc</b> back" + (G.mode === "paused" ? "<br><b>Enter</b> resume" : "");
  }

  // ctx: menu | paused | won | lost; info: { head, kicker, title, text, trident }
  function openMenu(ctx, info = {}) {
    if (ctx === "menu") {
      if (G.mode !== "menu" || !worldBuilt) menuBackdrop();
      G.mode = "menu";
      const i = (G.nextLevel = PROG.done.length >= LEVELS.length ? clamp(G.nextLevel || 0, 0, LEVELS.length - 1) : firstUnbeaten());
      const L = LEVELS[i];
      info = { head: "Main menu", kicker: PROG.done.length ? "Next mission" : "First mission", title: L.name, text: `${L.desc}\n\nYour kills here — best ${PROG.best[i] || 0} · total ${PROG.total[i] || 0}`, trident: PROG.done.includes(i) };
    }
    menuCtx = ctx;
    menuOpenT = performance.now();
    brief.kicker = info.kicker || "";
    brief.title = info.title || "";
    brief.text = info.text || "";
    brief.trident = !!info.trident;
    $("mHead").textContent = info.head || "";
    $("victoryFoot").classList.toggle("hidden", !info.victory); // campaign victory banner
    menuItems = menuItemsFor(ctx);
    menuFocus = 0;
    menuFoot();
    $("overlay").classList.remove("hidden");
    $("hud").classList.add("hidden");
    showPane("brief");
    menuMusic(true);
  }
  function quitToMenu() {
    clearJavelin();
    saveStats();
    openMenu("menu");
  }

  // ---- stats screen
  const fmtTime = (t) => { const m = Math.floor(t / 60); return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m ${Math.floor(t % 60)}s`; };
  function statsHtml() {
    const S = STATS, W = S.weapon, w = (k) => W[k] || 0;
    const acc = S.shots ? Math.round((S.hits / S.shots) * 100) + "%" : "—";
    const sec = (title, rows) => `<div class="st-sec card"><h3>${title}</h3>${rows.map(([k, v]) => `<div class="st-row"><span>${k}</span><b>${v}</b></div>`).join("")}</div>`;
    const lv = LEVELS.map((L, i) => [`${L.short}${PROG.done.includes(i) ? " ✔" : ""}`, `best ${PROG.best[i] || 0} · total ${PROG.total[i] || 0}`]);
    return sec("Combat", [["Enemies killed (you)", S.kills], ["Soldiers killed", S.soldiers], ["Tanks destroyed", S.tanks], ["Bosses defeated", S.bosses], ["Enemy drones shot down", S.dronesDown], ["Headshots", S.headshots], ["Shots fired", S.shots], ["Hits", S.hits], ["Accuracy", acc]]) +
      sec("Kills by weapon", [["Assault rifle", w("rifle")], ["Pistol", w("pistol")], ["Shovel", w("shovel")], ["Javelin", w("javelin")], ["Grenades", w("grenade")], ["Mines", w("mine")], ["APC 25mm", w("apc")], ["Tank cannon", w("cannon")], ["Tank MG", w("tankmg")], ["Run over", w("runover")], ["FPV drone", w("fpv")], ["Bomber drone", w("bomber")]]) +
      sec("Campaign", [["Levels beaten", `${PROG.done.length} / ${LEVELS.length}`], ["Levels won (total)", S.levelsWon], ["Levels played", S.levelsPlayed], ["Waves cleared", S.wavesCleared], ["Enemies breached the line", S.breached], ["Deaths", S.deaths], ["Squad losses", S.squadLost], ["Kills by your squad", S.squadKills], ["Grenades thrown", S.grenades], ["Mines placed", S.minesPlaced], ["Time in combat", fmtTime(S.time)]]) +
      sec("Your kills per level", lv);
  }
  $("statsReset").addEventListener("click", () => {
    if (!confirm("Reset all stats and level progress? This cannot be undone.")) return;
    STATS = newStats();
    Object.assign(PROG, { done: [], best: {}, total: {}, victory: false });
    saveStats();
    saveProg();
    $("statsGrid").innerHTML = statsHtml();
  });

  // background music: the anthem loops on the menu screens (main, pause, results), never during play
  function menuMusic(on) {
    if (!MUTE && window.SFX) SFX.loop(on);
  }

  function endGame(won, reason) {
    if (G.mode !== "playing") return;
    G.mode = won ? "won" : "lost";
    clearMouse();
    if (document.pointerLockElement) document.exitPointerLock();
    const i = G.levelIdx;
    PROG.total[i] = (PROG.total[i] || 0) + G.kills;
    PROG.best[i] = Math.max(PROG.best[i] || 0, G.kills);
    const stats = `Your kills: ${G.kills}  ·  Squad kills: ${G.squadKills}  ·  Squad survivors: ${G.friends.length}  ·  Line: ${Math.ceil(G.line)} / ${LEVEL.lineHp}`;
    if (won) {
      STATS.levelsWon++;
      if (!PROG.done.includes(i)) PROG.done.push(i);
      const allNow = PROG.done.length >= LEVELS.length, firstVictory = allNow && !PROG.victory;
      if (firstVictory) PROG.victory = true;
      G.nextLevel = allNow ? (i + 1) % LEVELS.length : firstUnbeaten();
      const next = LEVELS[G.nextLevel];
      saveProg();
      saveStats();
      if (firstVictory) { // every level beaten: the victory screen, with music
        cue("victory");
        setTimeout(() => {
          openMenu("won", { victory: true, head: "Campaign complete", kicker: "Every line held · Glory to the defenders", title: "Victory", trident: true, text: `${stats}\n\nAll ${LEVELS.length} missions beaten. Career: ${STATS.kills} kills · ${STATS.tanks} tanks · ${STATS.wavesCleared} waves cleared. Every mission now carries the trident.` });
        }, 1800);
      } else {
        cue("levelClear");
        setTimeout(() => openMenu("won", { head: "Mission complete", kicker: `${LEVEL.name} · The line holds`, title: "Mission Cleared", trident: true, text: `${stats}\n\nNext mission: ${next.name}` }), 1800);
      }
    } else {
      saveProg();
      saveStats();
      G.nextLevel = G.levelIdx;
      cue("fail");
      setTimeout(() => openMenu("lost", { head: "Mission failed", kicker: LEVEL.name, title: "Fall Back!", text: `${reason}\n\n${stats}` }), 1500);
    }
  }

  function begin(idx = 0) {
    menuMusic(false);
    setVision(0);
    STATS.levelsPlayed++;
    G.levelIdx = idx;
    LEVEL = LEVELS[idx];
    if (TH !== THEMES[LEVEL.theme] || !worldBuilt) {
      TH = THEMES[LEVEL.theme];
      applyTheme(TH);
      buildWorld();
      worldBuilt = true;
    }
    applyTheme(TH); // undo the menu backdrop's fog / light
    if (player.model) scene.remove(player.model.root); // rebuild: goggles depend on the level
    player.model = addSoldierModel(PLAYER_LOOK);
    resetGame();
    G.mode = "playing";
    $("overlay").classList.add("hidden");
    $("hud").classList.remove("hidden");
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
    openMenu("paused", { head: "Paused", kicker: `Wave ${Math.max(1, G.waveIdx + 1)} · ${G.kills} kills`, title: LEVEL.name, text: LEVEL.desc });
  }
  function resume() {
    menuMusic(false);
    G.mode = "playing";
    $("overlay").classList.add("hidden");
    $("hud").classList.remove("hidden");
    if (!params.has("auto")) tryLock();
  }

  // ------------------------------------------------------------------- input
  document.addEventListener("pointerlockchange", () => {
    locked = document.pointerLockElement === canvas;
    if (!locked && G.mode === "playing" && !params.has("auto")) pause();
  });
  document.addEventListener("mousemove", (e) => {
    if (!locked || G.mode !== "playing") return;
    const s = (0.0022 * SETTINGS.sens) / (viewZoom() > 1 ? viewZoom() * 0.75 : 1);
    player.yaw -= e.movementX * s;
    player.pitch = clamp(player.pitch - e.movementY * s * (SETTINGS.invertY ? -1 : 1), -1.15, 1.2);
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
      if (e.code === "Digit4") setWeapon("javelin");
      if (e.code === "KeyZ") setOrder("advance");
      if (e.code === "KeyX") setOrder("hold");
      if (e.code === "KeyC") setOrder("fallback");
      if (e.code === "KeyH") firstPerson = !firstPerson;
      if (e.code === "KeyV") meleeSwing();
      if (e.code === "KeyG") throwGrenade();
      if (e.code === "KeyT") placeMine();
      if (e.code === "KeyN") skipPrep();
      if (e.code === "KeyB") toggleNV();
      if (e.code === "KeyE") interact();
      if (e.code === "KeyQ") launchStrike();
      if (e.code === "KeyF") togglePilot();
      if (e.code === "KeyP") pause();
      if (e.code === "Space" && !G.piloting && !G.inVeh) mouse.kFire = true;
    } else if (!$("overlay").classList.contains("hidden")) {
      if (e.code === "Escape" || e.code === "Backspace") menuBack();
      else if (e.code === "ArrowDown" || e.code === "KeyS") menuMove(1);
      else if (e.code === "ArrowUp" || e.code === "KeyW") menuMove(-1);
      else if (e.code === "Enter") G.mode === "paused" && pane === "brief" ? resume() : menuActivate();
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
    sfx("radio", { vol: 0.9 });
  }

  function resize() {
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    fishMat.uniforms.aspect.value = camera.aspect;
    const side = Math.min(2048, Math.round(window.innerHeight * renderer.getPixelRatio() * 1.3));
    fishRT.setSize(side, side);
  }
  window.addEventListener("resize", resize);

  // -------------------------------------------------------------------- loop
  function update(dt) {
    G.time += dt;
    STATS.time += dt;
    statSaveT -= dt;
    if (statSaveT <= 0) { statSaveT = 15; saveStats(); }
    padLook(dt);
    updatePlayer(dt);
    updateViewModel(dt);
    updateJavelin(dt);
    updateGrenades(dt);
    updateMines(dt);
    updateApcVisual(dt);
    updateFallingBits(dt);
    updateDebris(dt);
    updateVehicleAudio(dt);
    updateStrikeDrones(dt);
    updateBombs(dt);
    updateEnemyDrones(dt);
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

    // the dead stay where they fell for the whole level. Once a body has settled it is frozen (no more posing,
    // no matrix updates, no shadow) so it costs little; only bodies beyond CORPSE_CAP (oldest first) sink away.
    // Vehicle wrecks always stay.
    let bodies = 0;
    for (let i = G.corpses.length - 1; i >= 0; i--) {
      const c = G.corpses[i], veh = c.def && c.def.vehicle;
      if (!veh && !c.sinkT) bodies++;
      if (!veh && !c.sinkT && bodies > CORPSE_CAP) c.sinkT = 0.001;
      if (c.sinkT) { // sink into the ground, then go
        c.sinkT += dt;
        c.model.root.position.y -= dt * 0.5;
        if (c.frozen) c.model.root.updateMatrix(), c.model.root.updateMatrixWorld(true);
        if (c.sinkT > 2) { scene.remove(c.model.root); G.corpses.splice(i, 1); }
        continue;
      }
      if (c.frozen) {
        if (veh && c.deathT < 8) { c.deathT += dt; if (Math.random() < dt * 6) puff(c.x + rnd(-1, 1), 2.2, c.z + rnd(-1, 1), 0x1a1a1a, 1.1, 1); }
        continue;
      }
      poseUnit(c, dt, false);
      if (veh && Math.random() < dt * 6) puff(c.x + rnd(-1, 1), 2.2, c.z + rnd(-1, 1), 0x1a1a1a, 1.1, 1);
      if (c.deathT > (veh ? 2.5 : 3)) freezeCorpse(c, !veh);
    }
    updateTurrets(dt);

    for (let i = G.pickups.length - 1; i >= 0; i--) {
      const p = G.pickups[i];
      p.g.rotation.y += dt * 1.5;
      p.g.position.y = terrainY(p.x, p.z) + 0.8 + Math.sin(G.time * 3) * 0.1;
      if (Math.hypot(p.x - player.x, p.z - player.z) < 1.8) {
        player.hp = player.maxHp;
        scene.remove(p.g);
        G.pickups.splice(i, 1);
        sfx("heal", { vol: 1 });
        msg("HEALTH RESTORED", 1.2);
      }
    }

    updateSpawning(dt);
    updateSniperEscort(dt);
    updateWaveFlow(dt);
    updateFx(dt);
  }

  let last = performance.now();
  // ---- capture mode (promo videos): the normal loop stands down and a script steps + renders each frame
  let captureMode = false;
  function setCapture(on, w, h) {
    captureMode = !!on;
    if (on) {
      renderer.setPixelRatio(1);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      fishMat.uniforms.aspect.value = camera.aspect;
      fishRT.setSize(Math.round(h * 1.1), Math.round(h * 1.1));
    } else {
      renderer.setPixelRatio(pixelRatio());
      resize();
    }
  }
  // one frame of the game at a fixed time step; camHook(camera) can reposition the camera before drawing
  // ------------------------------------------------------------ ambient occlusion
  // scene -> multisampled HDR target (with a depth texture) -> screen-space AO from depth -> depth-aware blur that is also the
  // final composite (AO x colour, then the usual tone mapping / sRGB). Off for night vision / thermal and with ?ao=0.
  const AO_FORCED_OFF = params.get("ao") === "0";
  const aoQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  aoQuad.frustumCulled = false;
  const aoScene = new THREE.Scene();
  aoScene.add(aoQuad);
  const aoCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const AO_VS = "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }";
  const aoMat = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, toneMapped: false,
    uniforms: { tDepth: { value: null }, uProj: { value: new THREE.Matrix4() }, uProjInv: { value: new THREE.Matrix4() }, uRes: { value: new THREE.Vector2(1, 1) }, uRadius: { value: 1.0 } },
    vertexShader: AO_VS,
    fragmentShader: `precision highp float; varying vec2 vUv; uniform sampler2D tDepth; uniform mat4 uProj, uProjInv; uniform vec2 uRes; uniform float uRadius;
vec3 vp(vec2 uv){ float d = texture2D(tDepth, uv).x; vec4 v = uProjInv * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0); return v.xyz / v.w; }
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
void main(){
  float d0 = texture2D(tDepth, vUv).x;
  if (d0 > 0.99999) { gl_FragColor = vec4(1.0); return; }
  vec2 t = 1.0 / uRes;
  vec3 p = vp(vUv), px = vp(vUv + vec2(t.x, 0.0)), nx = vp(vUv - vec2(t.x, 0.0)), py = vp(vUv + vec2(0.0, t.y)), ny = vp(vUv - vec2(0.0, t.y));
  vec3 dx = abs(px.z - p.z) < abs(p.z - nx.z) ? px - p : p - nx;
  vec3 dy = abs(py.z - p.z) < abs(p.z - ny.z) ? py - p : p - ny;
  vec3 n = normalize(cross(dx, dy));
  vec3 tg = normalize(abs(n.y) < 0.99 ? cross(n, vec3(0.0, 1.0, 0.0)) : cross(n, vec3(1.0, 0.0, 0.0)));
  vec3 bt = cross(n, tg);
  float rot = ign(gl_FragCoord.xy) * 6.2831853, occ = 0.0, cnt = 0.0;
  float rad = uRadius * clamp(-p.z * 0.06, 0.6, 2.2); // a little wider with distance so far AO still reads
  for (int i = 0; i < 14; i++) {
    float fi = float(i);
    float a = rot + fi * 2.39996, r = sqrt((fi + 0.5) / 14.0);
    vec3 dir = tg * (cos(a) * r) + bt * (sin(a) * r) + n * sqrt(max(0.0, 1.0 - r * r));
    vec3 sp = p + dir * rad * mix(0.25, 1.0, fi / 14.0);
    vec4 pr = uProj * vec4(sp, 1.0);
    vec2 suv = pr.xy / pr.w * 0.5 + 0.5;
    if (suv.x < 0.0 || suv.x > 1.0 || suv.y < 0.0 || suv.y > 1.0) continue;
    float sz = vp(suv).z;
    float diff = sz - sp.z;
    float range = smoothstep(0.0, 1.0, rad / max(abs(p.z - sz), 1e-3));
    occ += (diff > 0.025 * (1.0 + -p.z * 0.02) ? 1.0 : 0.0) * range;
    cnt += 1.0;
  }
  float ao = 1.0 - occ / max(cnt, 1.0);
  ao = mix(ao, 1.0, smoothstep(60.0, 150.0, -p.z)); // fades out with distance
  gl_FragColor = vec4(ao, ao, ao, 1.0);
}`
  });
  const aoComp = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false,
    uniforms: { tColor: { value: null }, tAO: { value: null }, tDepth: { value: null }, uRes: { value: new THREE.Vector2(1, 1) }, uNear: { value: 0.1 }, uFar: { value: 1600 }, uStrength: { value: 0.85 } },
    vertexShader: AO_VS,
    fragmentShader: `precision highp float; varying vec2 vUv; uniform sampler2D tColor, tAO, tDepth; uniform vec2 uRes; uniform float uNear, uFar, uStrength;
float lz(vec2 uv){ float d = texture2D(tDepth, uv).x; return (2.0 * uNear * uFar) / (uFar + uNear - (d * 2.0 - 1.0) * (uFar - uNear)); }
void main(){
  vec4 c = texture2D(tColor, vUv);
  float zc = lz(vUv), sum = 0.0, wsum = 0.0;
  vec2 t = 1.0 / uRes;
  for (int x = -2; x <= 2; x++) for (int y = -2; y <= 2; y++) {
    vec2 uv = vUv + vec2(float(x), float(y)) * t * 1.5;
    float w = exp(-abs(lz(uv) - zc) / (0.04 * zc + 0.05)) * (1.0 - 0.1 * float(abs(x) + abs(y)));
    sum += texture2D(tAO, uv).x * w; wsum += w;
  }
  float ao = sum / max(wsum, 1e-4);
  ao = mix(1.0, ao, uStrength);
  gl_FragColor = vec4(c.rgb * ao, c.a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`
  });
  let aoRT = null, aoRT2 = null, aoW = 0, aoH = 0;
  const _aoSz = new THREE.Vector2();
  function aoSetup(w, h) {
    if (aoRT) { aoRT.dispose(); aoRT2.dispose(); aoRT.depthTexture.dispose(); }
    aoRT = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 4 });
    aoRT.depthTexture = new THREE.DepthTexture(w, h);
    aoRT2 = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType });
    aoW = w; aoH = h;
  }
  function renderMain() {
    if (AO_FORCED_OFF || !gfx.ao || nvOn || heatOn) { renderer.render(scene, camera); return; }
    renderer.getDrawingBufferSize(_aoSz);
    if (_aoSz.x !== aoW || _aoSz.y !== aoH) aoSetup(_aoSz.x, _aoSz.y);
    renderer.setRenderTarget(aoRT);
    renderer.render(scene, camera);
    camera.updateMatrixWorld();
    aoMat.uniforms.tDepth.value = aoRT.depthTexture;
    aoMat.uniforms.uProj.value.copy(camera.projectionMatrix);
    aoMat.uniforms.uProjInv.value.copy(camera.projectionMatrixInverse);
    aoMat.uniforms.uRes.value.set(aoW, aoH);
    aoQuad.material = aoMat;
    renderer.setRenderTarget(aoRT2);
    renderer.render(aoScene, aoCam);
    aoComp.uniforms.tColor.value = aoRT.texture;
    aoComp.uniforms.tAO.value = aoRT2.texture;
    aoComp.uniforms.tDepth.value = aoRT.depthTexture;
    aoComp.uniforms.uRes.value.set(aoW, aoH);
    aoComp.uniforms.uNear.value = camera.near;
    aoComp.uniforms.uFar.value = camera.far;
    aoQuad.material = aoComp;
    renderer.setRenderTarget(null);
    renderer.render(aoScene, aoCam);
  }

  function renderFrame(dt, camHook) {
    if (G.mode === "playing") update(dt);
    else updateFx(dt);
    updateCamera(dt);
    if (camHook) camHook(camera);
    updateRain(dt);
    updateSnow(dt);
    syncFilter();
    if (G.piloting && pilot) {
      renderer.setRenderTarget(fishRT);
      renderer.render(scene, droneCam);
      renderer.setRenderTarget(null);
      renderer.render(fishScene, fishOrtho);
    } else renderMain();
    return canvas.style.filter || "";
  }

  function frame(now) {
    requestAnimationFrame(frame);
    if (captureMode) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    pollPad();
    if (G.mode === "playing") {
      update(dt);
      updateHud();
      drawMini();
    } else {
      updateFx(dt);
      seekerTone(0, 0);
      if (vAud.apc || vAud.enemy.size) stopVehicleAudio();
    }
    updateCamera(dt);
    updateRain(dt);
    updateSnow(dt);
    syncFilter();
    if (G.piloting && pilot) { // drone view: render wide, then warp into a round fish-bowl image
      renderer.setRenderTarget(fishRT);
      renderer.render(scene, droneCam);
      renderer.setRenderTarget(null);
      renderer.render(fishScene, fishOrtho);
    } else renderMain();
  }

  // -------------------------------------------------------------------- init
  const startIdx = params.has("level") ? clamp((parseInt(params.get("level"), 10) || 1) - 1, 0, LEVELS.length - 1) : firstUnbeaten();
  G.nextLevel = startIdx;
  let worldBuilt = false;
  player.model = addSoldierModel(PLAYER_LOOK);
  applyGfx();
  resize();
  if (params.has("auto")) { // straight into a level: build that one
    TH = THEMES[LEVELS[startIdx].theme];
    applyTheme(TH);
    buildWorld();
    worldBuilt = true;
  } else menuBackdrop(); // main menu: a random level, slowly panned over
  requestAnimationFrame(frame);
  $("loading").classList.add("hidden");
  openMenu("menu");
  if (params.has("level")) G.nextLevel = startIdx;
  if (params.has("auto")) {
    loadAudio();
    begin(startIdx);
  }

  window.__g = { turretFx, startTurretFire, damageUnit, vehs, CRATES, fallingBits, treeData, debris, breakCover, setCapture, renderFrame, begin, openMenu, menuBackdrop, togglePilot, toggleVehicle, launchStrike, LEVELS, keys, get renderer() { return renderer; }, surfaces, mouse, jav, missiles, groundY, setVision, toggleNV, nv: () => visionMode(), eDrones, launchEnemyDrone, covers, terrainY, step: (n, d = 0.05) => { for (let i = 0; i < n; i++) { pollPad(); update(d); } }, kit, grenades, mines, pad, WEAPONS, resupply, throwGrenade, placeMine, meleeSwing, setWeapon, get apc() { return apc; }, get pilot() { return pilot; }, strikeDrones, explode, killAll: () => { G.spawnQueue.length = 0; [...G.enemies].forEach((e) => killUnit(e)); }, G, player, camera, scene, setOrder, ENEMY_TYPES, spawnEnemy, spawnFriend, startWave, firstPerson: () => (firstPerson = !firstPerson) };
})();
