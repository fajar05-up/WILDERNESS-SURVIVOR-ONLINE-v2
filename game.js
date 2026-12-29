/* =========================================================================
   WILDERNESS: THE LAST SURVIVOR — Online Three.js PBR Edition
   Real Shadows, Instanced Grass, Realistic Trees/Rocks, GLTFLoader Character Hook
   ========================================================================= */

import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

function clamp(v, min, max) { return v < min ? min : v > max ? max : v; }
function lerp(a, b, t) { return a + (b - a) * t; }

function hash2(x, z) {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}
function valueNoise(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  return lerp(lerp(hash2(ix, iz), hash2(ix + 1, iz), ux), lerp(hash2(ix, iz + 1), hash2(ix + 1, iz + 1), ux), uz);
}
function fbm(x, z, octaves = 4) {
  let val = 0, amp = 0.5, freq = 1;
  for (let i = 0; i < octaves; i++) {
    val += amp * valueNoise(x * freq, z * freq);
    freq *= 2.02;
    amp *= 0.5;
  }
  return val;
}

const ITEM_DEFS = {
  wood:        { id: "wood", name: "Wood", cat: "Wood", color: "#9c6d44", short: "WD", desc: "Kayu solid untuk crafting dan membangun." },
  stone:       { id: "stone", name: "Stone", cat: "Stone", color: "#8c9396", short: "ST", desc: "Batu keras untuk peralatan dan api unggun." },
  fiber:       { id: "fiber", name: "Fiber", cat: "Fiber", color: "#7f9e5e", short: "FB", desc: "Serat tanaman liar untuk tali dan perban." },
  berry:       { id: "berry", name: "Wild Berry", cat: "Food", color: "#b84a5b", short: "BR", desc: "Buah hutan segar. +18 Hunger, +8 Thirst.", hunger: 18, thirst: 8 },
  meat:        { id: "meat", name: "Raw Meat", cat: "Food", color: "#c25b52", short: "MT", desc: "Daging hasil berburu. +30 Hunger.", hunger: 30, hp: 5 },
  water_flask: { id: "water_flask", name: "Water Container", cat: "Water", color: "#529bb5", short: "WT", desc: "Wadah air bersih. +45 Thirst.", thirst: 45 },
  bandage:     { id: "bandage", name: "Bandage", cat: "Medical", color: "#dfd8c8", short: "BD", desc: "Membalut luka. +35 Health.", hp: 35 },
  stone_axe:   { id: "stone_axe", name: "Stone Axe", cat: "Tools", color: "#b58b5c", short: "AX", desc: "Kapak batu. Mempercepat tebang & 22 damage.", damage: 22 },
  wooden_spear:{ id: "wooden_spear", name: "Wooden Spear", cat: "Weapons", color: "#c99f68", short: "SP", desc: "Tombak kayu jangkauan sedang. 28 damage.", damage: 28 },
  torch:       { id: "torch", name: "Torch", cat: "Tools", color: "#e3963e", short: "TR", desc: "Obor penghangat & penerang malam.", damage: 12 }
};

const CRAFT_RECIPES = [
  { id: "stone_axe", name: "Stone Axe", out: "stone_axe", qty: 1, time: 1.5, req: { wood: 3, stone: 2, fiber: 2 } },
  { id: "wooden_spear", name: "Wooden Spear", out: "wooden_spear", qty: 1, time: 1.5, req: { wood: 3, fiber: 2 } },
  { id: "bandage", name: "Bandage", out: "bandage", qty: 1, time: 1.0, req: { fiber: 3 } },
  { id: "water_flask", name: "Water Container", out: "water_flask", qty: 1, time: 1.2, req: { fiber: 2, wood: 2 } },
  { id: "torch", name: "Torch", out: "torch", qty: 1, time: 1.0, req: { wood: 2, fiber: 2 } }
];

const BUILD_DEFS = [
  { id: "foundation", name: "Wooden Foundation", req: { wood: 6 }, sx: 4.0, sy: 0.45, sz: 4.0, color: 0x7c5534 },
  { id: "wall",       name: "Wooden Wall",       req: { wood: 5 }, sx: 4.0, sy: 2.8,  sz: 0.32, color: 0x6c482b },
  { id: "roof",       name: "Wooden Roof",       req: { wood: 5 }, sx: 4.4, sy: 0.32, sz: 4.4, color: 0x583a22 },
  { id: "campfire",   name: "Campfire",          req: { wood: 4, stone: 2 }, sx: 1.1, sy: 0.35, sz: 1.1, color: 0x4b4642, isFire: true },
  { id: "bed",        name: "Simple Bed",        req: { wood: 4, fiber: 3 }, sx: 1.5, sy: 0.55, sz: 2.4, color: 0x9e927f, isBed: true }
];

function makeProceduralTexture(baseHex, speckHex, repeat = 4) {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const ctx = c.getContext("2d");
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2400; i++) {
    ctx.fillStyle = speckHex;
    ctx.globalAlpha = 0.06 + Math.random() * 0.14;
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 1 + Math.random() * 3, 1 + Math.random() * 3);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

class AudioSystem {
  constructor() {
    this.ctx = null; this.master = null; this.volume = 0.6; this.unlocked = false;
    this.rainGain = null; this.stepTimer = 0;
  }
  unlock() {
    if (this.unlocked) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.volume;
    this.master.connect(this.ctx.destination);
    this.unlocked = true;
    const buf = this.ctx.createBuffer(1, this.ctx.sampleRate * 2, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const wind = this.ctx.createBufferSource(); wind.buffer = buf; wind.loop = true;
    const wf = this.ctx.createBiquadFilter(); wf.type = "lowpass"; wf.frequency.value = 360;
    const wg = this.ctx.createGain(); wg.gain.value = 0.045;
    wind.connect(wf).connect(wg).connect(this.master); wind.start();

    const rain = this.ctx.createBufferSource(); rain.buffer = buf; rain.loop = true;
    const rf = this.ctx.createBiquadFilter(); rf.type = "bandpass"; rf.frequency.value = 1800;
    this.rainGain = this.ctx.createGain(); this.rainGain.gain.value = 0;
    rain.connect(rf).connect(this.rainGain).connect(this.master); rain.start();
  }
  setVolume(v) { this.volume = clamp(v, 0, 1); if (this.master) this.master.gain.value = this.volume; }
  updateEnv(rain, heavy) {
    if (this.rainGain) this.rainGain.gain.setTargetAtTime(heavy ? 0.14 : rain ? 0.07 : 0, this.ctx.currentTime, 0.4);
  }
  tone(f1, f2, dur, type = "sine", vol = 0.14) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f1, now); o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), now + dur);
    g.gain.setValueAtTime(vol, now); g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    o.connect(g).connect(this.master); o.start(now); o.stop(now + dur);
  }
  click() { this.tone(520, 280, 0.06, "triangle", 0.08); }
  gather() { this.tone(220, 440, 0.12, "triangle", 0.12); }
  attack() { this.tone(180, 60, 0.16, "sawtooth", 0.14); }
  jump() { this.tone(160, 320, 0.14, "sine", 0.1); }
  damage() { this.tone(120, 48, 0.22, "sawtooth", 0.2); }
  build() { this.tone(150, 95, 0.18, "square", 0.12); }
  step() { this.tone(90 + Math.random() * 25, 50, 0.05, "triangle", 0.05); }
}

class Terrain {
  constructor(size = 200) {
    this.size = size;
    this.waterLevel = 0.0;
  }
  getHeight(x, z) {
    const r = Math.hypot(x, z);
    const island = clamp(1.0 - Math.pow(r / (this.size * 0.56), 2.4), -0.6, 1.0);
    const n = fbm(x * 0.022 + 11.3, z * 0.022 - 4.7, 4);
    const m = fbm(x * 0.011 - 3.1, z * 0.011 + 8.9, 3);
    const riverCenter = Math.sin(z * 0.045) * 14 + 10;
    const riverDist = Math.abs(x - riverCenter);
    const riverCarve = riverDist < 8 ? (1 - riverDist / 8) * 3.4 : 0;
    let h = (n * 11.0 - 2.2) * Math.max(0.2, island) + (m > 0.62 ? (m - 0.62) * 28.0 : 0) - riverCarve;
    if (island < 0) h += island * 8.0;
    return h;
  }
  getBiome(x, z) {
    const h = this.getHeight(x, z);
    if (h < this.waterLevel + 0.35) return "RIVER / SHORE";
    if (h < 1.8) return "BEACH";
    if (h > 10.5) return "MOUNTAIN";
    if (x < -28 && z < -20) return "DEEP FOREST";
    if (Math.hypot(x - 18, z + 18) < 14) return "ABANDONED CAMP";
    return "DENSE FOREST";
  }
  createMesh() {
    const seg = 96;
    const geo = new THREE.PlaneGeometry(this.size, this.size, seg, seg);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      const y = this.getHeight(x, z);
      pos.setY(i, y);
      let c = [0.24, 0.39, 0.21];
      if (y < this.waterLevel + 0.4) c = [0.56, 0.50, 0.36];
      else if (y < 1.9) c = [0.74, 0.66, 0.48];
      else if (y > 9.5) c = [0.45, 0.46, 0.44];
      else if (x < -28 && z < -20) c = [0.14, 0.24, 0.14];
      else if (y > 6.5) c = [0.32, 0.38, 0.24];
      colors[i * 3] = c[0]; colors[i * 3 + 1] = c[1]; colors[i * 3 + 2] = c[2];
    }
    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: makeProceduralTexture("#d6d2c4", "#5c6654", 24),
      roughness: 0.92,
      metalness: 0.02
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    return mesh;
  }
}

class Inventory {
  constructor(cap = 20) { this.cap = cap; this.slots = []; this.selectedSlot = 0; }
  add(id, qty = 1) {
    const ex = this.slots.find(s => s.id === id);
    if (ex) { ex.qty += qty; return true; }
    if (this.slots.length >= this.cap) return false;
    this.slots.push({ id, qty }); return true;
  }
  remove(id, qty = 1) {
    const i = this.slots.findIndex(s => s.id === id);
    if (i === -1 || this.slots[i].qty < qty) return false;
    this.slots[i].qty -= qty;
    if (this.slots[i].qty <= 0) this.slots.splice(i, 1);
    return true;
  }
  count(id) { const s = this.slots.find(x => x.id === id); return s ? s.qty : 0; }
  has(req) { return Object.entries(req).every(([k, v]) => this.count(k) >= v); }
  consume(req) { if (!this.has(req)) return false; Object.entries(req).forEach(([k, v]) => this.remove(k, v)); return true; }
  getQuickSlot(i) { return this.slots[i] || null; }
}

class SurvivalSystem {
  constructor() { this.reset(); }
  reset() {
    this.hp = 100; this.hunger = 100; this.thirst = 100; this.stamina = 100;
    this.temp = 36.6; this.survivalSeconds = 0; this.status = "NORMAL";
  }
  update(dt, { isSprinting, isSwimming, isNight, isRaining, nearFire }) {
    this.survivalSeconds += dt;
    this.hunger = Math.max(0, this.hunger - dt * 0.42);
    this.thirst = Math.max(0, this.thirst - dt * 0.58);
    this.stamina = (isSprinting || isSwimming)
      ? Math.max(0, this.stamina - dt * (isSwimming ? 10 : 16))
      : Math.min(100, this.stamina + dt * 11);

    let targetTemp = 36.6 + (isNight ? -1.6 : 0) + (isRaining ? -1.2 : 0);
    if (nearFire) targetTemp = 37.0;
    this.temp = lerp(this.temp, targetTemp, dt * 0.15);

    let dmg = 0; this.status = "NORMAL";
    if (this.hunger <= 0) { dmg += 2.8; this.status = "STARVING"; }
    if (this.thirst <= 0) { dmg += 3.5; this.status = "DEHYDRATED"; }
    if (this.temp < 35.1) { dmg += 1.6; this.status = "FREEZING"; }
    if (nearFire) this.status = "WARMING";
    if (dmg > 0) this.hp = Math.max(0, this.hp - dmg * dt);
  }
}

class DayNightSystem {
  constructor() { this.day = 1; this.time = 8.0; this.dayDurationSec = 1200; }
  update(dt) {
    this.time += (24 / this.dayDurationSec) * dt;
    if (this.time >= 24) { this.time -= 24; this.day += 1; }
  }
  get isNight() { return this.time < 5.5 || this.time > 19.2; }
  formatTime() {
    const h = Math.floor(this.time), m = Math.floor((this.time - h) * 60);
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
  }
}

class WeatherSystem {
  constructor() { this.state = "SUNNY"; this.timer = 90; }
  update(dt) {
    this.timer -= dt;
    if (this.timer <= 0) {
      const pool = ["SUNNY", "SUNNY", "CLOUDY", "RAIN", "FOGGY", "HEAVY RAIN"];
      this.state = pool[Math.floor(Math.random() * pool.length)];
      this.timer = 55 + Math.random() * 65;
    }
  }
  get isRaining() { return this.state === "RAIN" || this.state === "HEAVY RAIN"; }
  get isHeavy() { return this.state === "HEAVY RAIN"; }
  get fogDensity() {
    if (this.state === "FOGGY") return 0.018;
    if (this.state === "HEAVY RAIN") return 0.014;
    if (this.state === "RAIN") return 0.011;
    return 0.007;
  }
}

class QuestSystem {
  constructor() { this.reset(); }
  reset() {
    this.quests = [
      { id: "q1", label: "Kumpulkan 5 Wood", target: 5, progress: 0, done: false },
      { id: "q2", label: "Kumpulkan 3 Stone", target: 3, progress: 0, done: false },
      { id: "q3", label: "Buat Stone Axe", target: 1, progress: 0, done: false },
      { id: "q4", label: "Bangun Campfire", target: 1, progress: 0, done: false },
      { id: "q5", label: "Minum Air Sungai", target: 1, progress: 0, done: false },
      { id: "q6", label: "Bangun Shelter (Wall/Foundation)", target: 1, progress: 0, done: false }
    ];
    this.victoryShown = false;
  }
  track(id, amount = 1) {
    const q = this.quests.find(x => x.id === id);
    if (!q || q.done) return false;
    q.progress = Math.min(q.target, q.progress + amount);
    if (q.progress >= q.target) { q.done = true; return true; }
    return false;
  }
  get allDone() { return this.quests.every(q => q.done); }
}

class SaveSystem {
  constructor() { this.key = "wilderness_threejs_v1"; }
  hasSave() { return !!localStorage.getItem(this.key); }
  save(data) {
    try { localStorage.setItem(this.key, JSON.stringify({ version: 1, ts: Date.now(), ...data })); return true; }
    catch (e) { return false; }
  }
  load() {
    try {
      const p = JSON.parse(localStorage.getItem(this.key) || "null");
      return p && p.version === 1 ? p : null;
    } catch (e) { return null; }
  }
}

class Game {
  constructor() {
    this.settings = { preset: "medium", renderDistance: 110, shadowQuality: 1, particles: "medium", resScale: 100, sensitivity: 1.0, volume: 60 };
    this.mode = "menu";
    this.buildMode = false; this.buildIndex = 0; this.buildYaw = 0;

    this.audio = new AudioSystem();
    this.saveSystem = new SaveSystem();
    this.terrain = new Terrain(200);
    this.inventory = new Inventory(20);
    this.survival = new SurvivalSystem();
    this.dayNight = new DayNightSystem();
    this.weather = new WeatherSystem();
    this.quests = new QuestSystem();

    this.initThree();
    this.buildPlayerCharacter();
    this.setupWorld();
    this.setupInput();
    this.bindUI();

    this.lastTime = performance.now();
    this.elapsed = 0; this.fpsAcc = 0; this.fpsFrames = 0;
    this.autoSaveTimer = 30; this.shakeTime = 0; this.hitstop = 0;
    this.craftingJob = null;

    document.getElementById("btn-continue").disabled = !this.saveSystem.hasSave();
    requestAnimationFrame(t => this.loop(t));
  }

  initThree() {
    const container = document.getElementById("scene-container");
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x88a8c4);
    this.scene.fog = new THREE.FogExp2(0x88a8c4, 0.007);

    this.camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.2, 320);

    // Lighting
    this.hemiLight = new THREE.HemisphereLight(0xdbe8f4, 0x4b583e, 0.65);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff1d6, 2.2);
    this.sunLight.position.set(45, 75, 30);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 5;
    this.sunLight.shadow.camera.far = 210;
    const d = 65;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.fireLight = new THREE.PointLight(0xff8c3b, 0, 20);
    this.scene.add(this.fireLight);

    // Terrain & Realistic Water
    this.terrainMesh = this.terrain.createMesh();
    this.scene.add(this.terrainMesh);

    const waterGeo = new THREE.PlaneGeometry(320, 320, 32, 32);
    waterGeo.rotateX(-Math.PI / 2);
    const waterMat = new THREE.MeshStandardMaterial({
      color: 0x1e5c6e,
      roughness: 0.16,
      metalness: 0.35,
      transparent: true,
      opacity: 0.78
    });
    this.waterMesh = new THREE.Mesh(waterGeo, waterMat);
    this.waterMesh.receiveShadow = true;
    this.scene.add(this.waterMesh);

    // Ghost preview for building
    this.ghostMesh = new THREE.Mesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshBasicMaterial({ color: 0x57d672, transparent: true, opacity: 0.45 })
    );
    this.ghostMesh.visible = false;
    this.scene.add(this.ghostMesh);

    window.addEventListener("resize", () => this.resize());
  }

  buildPlayerCharacter() {
    this.player = {
      x: 0, y: this.terrain.getHeight(0, 0), z: 0,
      vy: 0, yaw: 0, pitch: 0.25, camDist: 6.5,
      onGround: true, isSwimming: false, isCrouching: false, isSprinting: false,
      animTime: 0, attackTimer: 0, damageFlash: 0,
      group: new THREE.Group(),
      mixer: null,
      actions: {},
      parts: {}
    };

    // Detailed GTA-style human silhouette fallback (PBR materials)
    const fallback = new THREE.Group();
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xd9a784, roughness: 0.65 });
    const jacketMat = new THREE.MeshStandardMaterial({ color: 0x3b473a, map: makeProceduralTexture("#556654", "#2b332a", 2), roughness: 0.85 });
    const jeansMat = new THREE.MeshStandardMaterial({ color: 0x243447, map: makeProceduralTexture("#2f435c", "#192433", 2), roughness: 0.88 });
    const bootMat = new THREE.MeshStandardMaterial({ color: 0x211914, roughness: 0.75 });
    const hairMat = new THREE.MeshStandardMaterial({ color: 0x1e1713, roughness: 0.8 });
    const packMat = new THREE.MeshStandardMaterial({ color: 0x6b563c, roughness: 0.9 });

    const makeLimb = (rTop, rBot, h, mat) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, 12), mat);
      m.castShadow = true;
      return m;
    };

    const legL = new THREE.Group(); legL.position.set(-0.14, 0.82, 0);
    const legLMesh = makeLimb(0.11, 0.085, 0.74, jeansMat); legLMesh.position.y = -0.37;
    const bootL = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.14, 0.28), bootMat); bootL.position.set(0, -0.75, 0.04); bootL.castShadow = true;
    legL.add(legLMesh, bootL);

    const legR = new THREE.Group(); legR.position.set(0.14, 0.82, 0);
    const legRMesh = makeLimb(0.11, 0.085, 0.74, jeansMat); legRMesh.position.y = -0.37;
    const bootR = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.14, 0.28), bootMat); bootR.position.set(0, -0.75, 0.04); bootR.castShadow = true;
    legR.add(legRMesh, bootR);

    const torso = makeLimb(0.24, 0.20, 0.66, jacketMat);
    torso.scale.set(1.15, 1, 0.72);
    torso.position.y = 1.16;

    const backpack = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.46, 0.18), packMat);
    backpack.position.set(0, 1.20, -0.20); backpack.castShadow = true;

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 16), skinMat);
    head.scale.set(0.92, 1.12, 0.96);
    head.position.y = 1.66; head.castShadow = true;

    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.168, 16, 14, 0, Math.PI * 2, 0, Math.PI * 0.58), hairMat);
    hair.position.set(0, 1.69, -0.02);

    const armL = new THREE.Group(); armL.position.set(-0.31, 1.44, 0);
    const armLMesh = makeLimb(0.085, 0.068, 0.56, jacketMat); armLMesh.position.y = -0.26;
    const handL = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 10), skinMat); handL.position.y = -0.56;
    armL.add(armLMesh, handL);

    const armR = new THREE.Group(); armR.position.set(0.31, 1.44, 0);
    const armRMesh = makeLimb(0.085, 0.068, 0.56, jacketMat); armRMesh.position.y = -0.26;
    const handR = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 10), skinMat); handR.position.y = -0.56;
    armR.add(armRMesh, handR);

    fallback.add(legL, legR, torso, backpack, head, hair, armL, armR);
    this.player.group.add(fallback);
    this.player.parts = { fallback, legL, legR, armL, armR, torso, head };
    this.scene.add(this.player.group);

    // Optional external GTA-style GLB hook: assets/character.glb
    const loader = new GLTFLoader();
    loader.load(
      "assets/character.glb",
      gltf => {
        this.player.group.remove(fallback);
        const model = gltf.scene;
        model.traverse(c => { if (c.isMesh) { c.castShadow = true; c.receiveShadow = true; } });
        this.player.group.add(model);
        if (gltf.animations && gltf.animations.length) {
          this.player.mixer = new THREE.AnimationMixer(model);
          gltf.animations.forEach(clip => {
            this.player.actions[clip.name.toLowerCase()] = this.player.mixer.clipAction(clip);
          });
          const first = Object.values(this.player.actions)[0];
          if (first) first.play();
        }
        this.toast("Model karakter eksternal assets/character.glb dimuat!");
      },
      undefined,
      () => { /* Fallback realistic procedural survivor active */ }
    );
  }

  setupWorld() {
    if (this.worldGroup) this.scene.remove(this.worldGroup);
    this.worldGroup = new THREE.Group();
    this.scene.add(this.worldGroup);

    this.resources = [];
    this.buildings = [];
    this.animals = [];
    this.particles = [];
    this.score = 0;

    const barkMat = new THREE.MeshStandardMaterial({ map: makeProceduralTexture("#5c4028", "#2e1e11", 3), roughness: 0.95 });
    const leafMat1 = new THREE.MeshStandardMaterial({ map: makeProceduralTexture("#2f522b", "#182e16", 3), roughness: 0.85 });
    const leafMat2 = new THREE.MeshStandardMaterial({ map: makeProceduralTexture("#3c6635", "#203b1c", 3), roughness: 0.82 });
    const rockMat = new THREE.MeshStandardMaterial({ map: makeProceduralTexture("#7a7e80", "#45484a", 2), roughness: 0.9, flatShading: true });
    const berryMat = new THREE.MeshStandardMaterial({ color: 0xb82e3d, roughness: 0.4 });
    const fiberMat = new THREE.MeshStandardMaterial({ color: 0x6f8c3e, roughness: 0.9 });
    const crateMat = new THREE.MeshStandardMaterial({ map: makeProceduralTexture("#8c6239", "#4f351c", 2), roughness: 0.85 });

    // Realistic Trees, Rocks, Bushes
    for (let i = 0; i < 160; i++) {
      const x = (Math.random() - 0.5) * 165;
      const z = (Math.random() - 0.5) * 165;
      const y = this.terrain.getHeight(x, z);
      if (y < this.terrain.waterLevel + 0.45) continue;

      const r = Math.random();
      const s = 0.85 + Math.random() * 0.65;
      const g = new THREE.Group();
      g.position.set(x, y, z);

      let type = "tree";
      if (r > 0.72) type = "rock";
      else if (r > 0.56) type = "berry";
      else if (r > 0.44) type = "fiber";

      if (type === "tree") {
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18 * s, 0.36 * s, 4.2 * s, 10), barkMat);
        trunk.position.y = 2.1 * s; trunk.castShadow = true; trunk.receiveShadow = true;
        const c1 = new THREE.Mesh(new THREE.ConeGeometry(1.9 * s, 2.5 * s, 11), leafMat1);
        c1.position.y = 3.6 * s; c1.castShadow = true;
        const c2 = new THREE.Mesh(new THREE.ConeGeometry(1.5 * s, 2.2 * s, 11), leafMat2);
        c2.position.y = 4.9 * s; c2.castShadow = true;
        const c3 = new THREE.Mesh(new THREE.ConeGeometry(1.0 * s, 1.8 * s, 11), leafMat2);
        c3.position.y = 6.0 * s; c3.castShadow = true;
        g.add(trunk, c1, c2, c3);
      } else if (type === "rock") {
        const mainGeo = new THREE.IcosahedronGeometry(0.85 * s, 1);
        const pos = mainGeo.attributes.position;
        for (let k = 0; k < pos.count; k++) {
          const vx = pos.getX(k), vy = pos.getY(k), vz = pos.getZ(k);
          const d = 0.85 + 0.25 * Math.sin(vx * 4 + vy * 3 + i);
          pos.setXYZ(k, vx * d * 1.2, vy * d * 0.78, vz * d);
        }
        mainGeo.computeVertexNormals();
        const rock = new THREE.Mesh(mainGeo, rockMat);
        rock.position.y = 0.42 * s; rock.rotation.y = i; rock.castShadow = true; rock.receiveShadow = true;
        g.add(rock);
      } else if (type === "berry") {
        const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.65, 1), leafMat2);
        bush.position.y = 0.45; bush.castShadow = true;
        const b1 = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), berryMat);
        b1.position.set(0.35, 0.65, 0.3);
        g.add(bush, b1);
      } else {
        const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.85, 7), fiberMat);
        tuft.position.y = 0.42; tuft.castShadow = true;
        g.add(tuft);
      }

      this.worldGroup.add(g);
      this.resources.push({ id: i, type, x, y, z, scale: s, stock: type === "tree" ? 3 : 2, alive: true, mesh: g });
    }

    // Instanced Real Grass Blades (1,600 tufts)
    const grassGeo = new THREE.ConeGeometry(0.08, 0.65, 4);
    grassGeo.translate(0, 0.32, 0);
    const grassMat = new THREE.MeshStandardMaterial({ color: 0x4b7532, roughness: 0.85 });
    const grassCount = 1600;
    this.grassInstanced = new THREE.InstancedMesh(grassGeo, grassMat, grassCount);
    const dummy = new THREE.Object3D();
    let placed = 0;
    for (let i = 0; i < grassCount * 2 && placed < grassCount; i++) {
      const gx = (Math.random() - 0.5) * 155;
      const gz = (Math.random() - 0.5) * 155;
      const gy = this.terrain.getHeight(gx, gz);
      if (gy < this.terrain.waterLevel + 1.4 || gy > 9.2) continue;
      dummy.position.set(gx, gy, gz);
      dummy.rotation.set((Math.random() - 0.5) * 0.25, Math.random() * Math.PI * 2, (Math.random() - 0.5) * 0.25);
      const sc = 0.7 + Math.random() * 0.95;
      dummy.scale.set(sc, sc, sc);
      dummy.updateMatrix();
      this.grassInstanced.setMatrixAt(placed++, dummy.matrix);
    }
    this.grassInstanced.count = placed;
    this.worldGroup.add(this.grassInstanced);

    // Abandoned Camp crates
    [[18, -18], [21, -16], [15, -20]].forEach(([x, z], idx) => {
      const y = this.terrain.getHeight(x, z);
      const crate = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.0, 1.1), crateMat);
      crate.position.set(x, y + 0.5, z); crate.castShadow = true; crate.receiveShadow = true;
      this.worldGroup.add(crate);
      this.resources.push({ id: 500 + idx, type: "crate", x, y, z, scale: 1, stock: 1, alive: true, mesh: crate });
    });

    // Wildlife AI
    const cfgs = [
      { type: "deer", hp: 40, speed: 4.2, dmg: 0, count: 6, color: 0x9c6f47, sz: 1.0 },
      { type: "rabbit", hp: 18, speed: 5.5, dmg: 0, count: 6, color: 0xc4bdb3, sz: 0.52 },
      { type: "wolf", hp: 55, speed: 4.8, dmg: 12, count: 5, color: 0x565b61, sz: 0.95 },
      { type: "bear", hp: 110, speed: 3.4, dmg: 22, count: 2, color: 0x422d21, sz: 1.5 }
    ];
    cfgs.forEach(cfg => {
      for (let i = 0; i < cfg.count; i++) {
        const x = (Math.random() - 0.5) * 130;
        const z = (Math.random() - 0.5) * 130;
        const y = this.terrain.getHeight(x, z);
        if (y < this.terrain.waterLevel + 0.5) continue;
        const ag = new THREE.Group();
        const mat = new THREE.MeshStandardMaterial({ color: cfg.color, roughness: 0.85 });
        const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.32 * cfg.sz, 0.7 * cfg.sz, 6, 10), mat);
        body.rotation.x = Math.PI / 2; body.position.y = 0.58 * cfg.sz; body.castShadow = true;
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.24 * cfg.sz, 10, 10), mat);
        head.position.set(0, 0.86 * cfg.sz, 0.55 * cfg.sz); head.castShadow = true;
        ag.add(body, head);
        ag.position.set(x, y, z);
        this.worldGroup.add(ag);
        this.animals.push({
          ...cfg, maxHp: cfg.hp, x, y, z, yaw: Math.random() * Math.PI * 2,
          state: "patrol", timer: 2 + Math.random() * 4, atkCd: 0, alive: true, mesh: ag, mat
        });
      }
    });
  }

  startNewGame() {
    this.audio.unlock(); this.audio.click();
    this.inventory = new Inventory(20);
    this.inventory.add("berry", 2);
    this.inventory.add("water_flask", 1);
    this.survival.reset();
    this.dayNight = new DayNightSystem();
    this.weather = new WeatherSystem();
    this.quests.reset();
    this.player.x = 0; this.player.z = 0; this.player.y = this.terrain.getHeight(0, 0);
    this.setupWorld();
    this.buildMode = false;
    this.setMode("playing");
    this.toast("Terdampar di pulau liar. Cari Wood, Stone, dan sumber air.");
  }

  loadSavedGame() {
    const data = this.saveSystem.load();
    if (!data) return this.toast("Tidak ada data save valid.");
    this.audio.unlock();
    this.player.x = data.player.x; this.player.y = data.player.y; this.player.z = data.player.z;
    Object.assign(this.survival, data.survival);
    this.inventory.slots = data.inventory || [];
    this.dayNight.day = data.day || 1; this.dayNight.time = data.time || 8;
    this.weather.state = data.weather || "SUNNY";
    this.quests.quests = data.quests || this.quests.quests;
    this.score = data.score || 0;
    this.setMode("playing");
    this.toast("Progress berhasil dimuat.");
  }

  saveCurrentGame(silent = false) {
    const ok = this.saveSystem.save({
      player: { x: this.player.x, y: this.player.y, z: this.player.z },
      survival: this.survival,
      inventory: this.inventory.slots,
      day: this.dayNight.day,
      time: this.dayNight.time,
      weather: this.weather.state,
      quests: this.quests.quests,
      score: this.score
    });
    document.getElementById("btn-continue").disabled = !ok;
    if (!silent && ok) this.toast("Game disimpan ke LocalStorage.");
  }

  setMode(m) {
    this.mode = m;
    document.getElementById("main-menu").classList.toggle("hidden", m !== "menu");
    document.getElementById("hud").classList.toggle("hidden", m === "menu");
    document.getElementById("pause-modal").classList.toggle("hidden", m !== "paused");
    document.getElementById("inventory-modal").classList.toggle("hidden", m !== "inventory");
    document.getElementById("crafting-modal").classList.toggle("hidden", m !== "crafting");
    document.getElementById("gameover-modal").classList.toggle("hidden", m !== "gameover");
    if (m !== "playing" && document.pointerLockElement) document.exitPointerLock();
    if (m === "inventory") this.renderInventoryUI();
    if (m === "crafting") this.renderCraftingUI();
    this.updateHUD();
  }

  setupInput() {
    this.keys = {};
    window.addEventListener("keydown", e => {
      const k = e.key.toLowerCase();
      if (["arrowup", "arrowdown", "arrowleft", "arrowright"].includes(k)) e.preventDefault();
      this.keys[k] = true;
      if (k === "tab" || k === "i") {
        if (k === "tab") e.preventDefault();
        if (this.mode === "playing") this.setMode("inventory");
        else if (this.mode === "inventory") this.setMode("playing");
      }
      if (k === "c") {
        if (this.mode === "playing") this.setMode("crafting");
        else if (this.mode === "crafting") this.setMode("playing");
      }
      if (k === "b" && this.mode === "playing") {
        this.buildMode = !this.buildMode;
        this.ghostMesh.visible = this.buildMode;
        this.audio.click();
        document.getElementById("build-banner").classList.toggle("hidden", !this.buildMode);
        this.updateBuildBanner();
      }
      if (k === "r" && this.buildMode) this.buildYaw += Math.PI / 2;
      if (k === "e" && this.mode === "playing") this.interact();
      if (k === "escape") {
        if (this.buildMode) { this.buildMode = false; this.ghostMesh.visible = false; document.getElementById("build-banner").classList.add("hidden"); }
        else if (this.mode === "playing") this.setMode("paused");
        else if (["paused", "inventory", "crafting"].includes(this.mode)) this.setMode("playing");
      }
      if (["1", "2", "3", "4", "5"].includes(k)) {
        const idx = parseInt(k, 10) - 1;
        if (this.buildMode) { this.buildIndex = idx; this.updateBuildBanner(); }
        else { this.inventory.selectedSlot = idx; this.renderQuickbar(); }
      }
    });
    window.addEventListener("keyup", e => { this.keys[e.key.toLowerCase()] = false; });

    this.renderer.domElement.addEventListener("mousedown", e => {
      this.audio.unlock();
      if (this.mode !== "playing") return;
      if (e.button === 0) {
        if (document.pointerLockElement !== this.renderer.domElement && this.renderer.domElement.requestPointerLock) {
          try { this.renderer.domElement.requestPointerLock(); } catch (err) {}
        }
        if (this.buildMode) this.placeBuilding();
        else this.performAttack();
      }
    });
    window.addEventListener("mousemove", e => {
      if (this.mode !== "playing") return;
      if (document.pointerLockElement === this.renderer.domElement || e.buttons === 2) {
        const sens = 0.0028 * this.settings.sensitivity;
        this.player.yaw -= e.movementX * sens;
        this.player.pitch = clamp(this.player.pitch + e.movementY * sens, -0.35, 1.15);
      }
    });
    this.renderer.domElement.addEventListener("wheel", e => {
      if (this.mode === "playing") this.player.camDist = clamp(this.player.camDist + e.deltaY * 0.005, 3.5, 14.0);
    });
  }

  bindUI() {
    const $ = id => document.getElementById(id);
    $("btn-new-game").onclick = () => this.startNewGame();
    $("btn-continue").onclick = () => this.loadSavedGame();
    $("btn-credits").onclick = () => $("credits-modal").classList.remove("hidden");
    $("btn-close-credits").onclick = () => $("credits-modal").classList.add("hidden");
    $("btn-exit").onclick = () => this.toast("Tutup tab browser untuk keluar.");

    const openSettings = () => $("settings-modal").classList.remove("hidden");
    $("btn-settings").onclick = openSettings;
    $("btn-pause-settings").onclick = openSettings;
    $("btn-close-settings").onclick = () => $("settings-modal").classList.add("hidden");
    $("opt-distance").oninput = e => $("val-distance").textContent = e.target.value;
    $("opt-res").oninput = e => $("val-res").textContent = e.target.value;
    $("opt-sens").oninput = e => $("val-sens").textContent = e.target.value;
    $("opt-vol").oninput = e => $("val-vol").textContent = e.target.value;
    $("btn-save-settings").onclick = () => {
      this.settings.preset = $("opt-preset").value;
      this.settings.renderDistance = parseInt($("opt-distance").value, 10);
      this.settings.shadowQuality = parseInt($("opt-shadow").value, 10);
      this.settings.particles = $("opt-particles").value;
      this.settings.resScale = parseInt($("opt-res").value, 10);
      this.settings.sensitivity = parseFloat($("opt-sens").value);
      this.settings.volume = parseInt($("opt-vol").value, 10);
      this.sunLight.castShadow = this.settings.shadowQuality > 0;
      this.audio.setVolume(this.settings.volume / 100);
      this.resize();
      $("settings-modal").classList.add("hidden");
      this.toast("Pengaturan grafis & audio diterapkan.");
    };

    $("btn-resume").onclick = () => this.setMode("playing");
    $("btn-save-game").onclick = () => this.saveCurrentGame(false);
    $("btn-load-game").onclick = () => this.loadSavedGame();
    $("btn-main-menu").onclick = () => this.setMode("menu");
    $("btn-close-inv").onclick = () => this.setMode("playing");
    $("btn-close-craft").onclick = () => this.setMode("playing");
    $("btn-restart").onclick = () => this.startNewGame();
    $("btn-go-menu").onclick = () => this.setMode("menu");
    $("btn-continue-explore").onclick = () => { $("victory-modal").classList.add("hidden"); this.setMode("playing"); };
  }

  resize() {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2) * (this.settings.resScale / 100));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }

  toast(msg) {
    const el = document.createElement("div");
    el.className = "toast"; el.textContent = msg;
    document.getElementById("toast-container").appendChild(el);
    setTimeout(() => el.remove(), 3400);
  }

  getNearestInteractable() {
    const p = this.player;
    let best = null, bestD = 3.8;
    for (const r of this.resources) {
      if (!r.alive) continue;
      const d = Math.hypot(r.x - p.x, r.z - p.z);
      if (d < bestD) { bestD = d; best = { kind: "res", obj: r, label: `Tekan E untuk mengambil ${r.type}` }; }
    }
    for (const b of this.buildings) {
      if (b.isBed) {
        const d = Math.hypot(b.x - p.x, b.z - p.z);
        if (d < 3.2 && d < bestD) { bestD = d; best = { kind: "bed", obj: b, label: "Tekan E untuk tidur (+Stamina, +6 jam)" }; }
      }
    }
    if (!best && p.y <= this.terrain.waterLevel + 0.9) return { kind: "water", label: "Tekan E untuk minum air sungai" };
    return best;
  }

  interact() {
    const target = this.getNearestInteractable();
    if (!target) return;
    if (target.kind === "water") {
      this.survival.thirst = Math.min(100, this.survival.thirst + 35);
      this.audio.gather(); this.toast("+35 Thirst dari air sungai.");
      if (this.quests.track("q5", 1)) this.toast("Misi selesai: Temukan sumber air!");
      this.checkVictory(); return;
    }
    if (target.kind === "bed") {
      this.survival.stamina = 100; this.dayNight.time = (this.dayNight.time + 6) % 24;
      this.toast("Beristirahat nyenyak. Waktu maju 6 jam."); return;
    }
    if (target.kind === "res") {
      const r = target.obj;
      this.audio.gather();
      if (r.type === "tree") { this.inventory.add("wood", 2); if (this.quests.track("q1", 2)) this.toast("Misi selesai: Kumpulkan 5 Wood!"); this.toast("+2 Wood"); }
      else if (r.type === "rock") { this.inventory.add("stone", 2); if (this.quests.track("q2", 2)) this.toast("Misi selesai: Kumpulkan 3 Stone!"); this.toast("+2 Stone"); }
      else if (r.type === "berry") { this.inventory.add("berry", 2); this.toast("+2 Wild Berry"); }
      else if (r.type === "fiber") { this.inventory.add("fiber", 2); this.toast("+2 Fiber"); }
      else if (r.type === "crate") { this.inventory.add("bandage", 1); this.inventory.add("wood", 3); this.inventory.add("stone", 2); this.toast("Loot ditemukan!"); }
      this.score += 10; r.stock -= 1;
      if (r.stock <= 0) { r.alive = false; r.mesh.visible = false; }
      this.renderQuickbar(); this.checkVictory();
    }
  }

  performAttack() {
    if (this.player.attackTimer > 0) return;
    this.player.attackTimer = 0.38;
    this.audio.attack();
    const held = this.inventory.getQuickSlot(this.inventory.selectedSlot);
    const dmg = held && ITEM_DEFS[held.id]?.damage ? ITEM_DEFS[held.id].damage : 12;
    const fx = Math.sin(this.player.yaw), fz = Math.cos(this.player.yaw);

    for (const a of this.animals) {
      if (!a.alive) continue;
      const dx = a.x - this.player.x, dz = a.z - this.player.z, d = Math.hypot(dx, dz);
      if (d < 4.0 && (dx * fx + dz * fz) / (d || 1) > -0.2) {
        a.hp -= dmg;
        a.mat.emissive.setHex(0x881111);
        setTimeout(() => { if (a.mat) a.mat.emissive.setHex(0x000000); }, 180);
        a.state = a.dmg > 0 ? "chase" : "flee";
        this.hitstop = 0.04; this.shakeTime = 0.14;
        if (a.hp <= 0) {
          a.alive = false; a.mesh.visible = false;
          this.inventory.add("meat", 2); this.score += 50;
          this.toast(`Berhasil berburu ${a.type}! +2 Raw Meat`);
          this.renderQuickbar();
        }
        break;
      }
    }
  }

  placeBuilding() {
    const def = BUILD_DEFS[this.buildIndex];
    if (!def || !this.inventory.has(def.req)) return this.toast("Bahan tidak cukup!");
    const px = this.player.x + Math.sin(this.player.yaw) * 4.5;
    const pz = this.player.z + Math.cos(this.player.yaw) * 4.5;
    const py = this.terrain.getHeight(px, pz) + def.sy * 0.5;
    this.inventory.consume(def.req);
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(def.sx, def.sy, def.sz),
      new THREE.MeshStandardMaterial({ color: def.color, roughness: 0.85 })
    );
    mesh.position.set(px, py, pz); mesh.rotation.y = this.buildYaw;
    mesh.castShadow = true; mesh.receiveShadow = true;
    this.worldGroup.add(mesh);
    this.buildings.push({ ...def, x: px, y: py, z: pz, yaw: this.buildYaw, mesh });
    this.audio.build(); this.score += 35;
    if (def.isFire && this.quests.track("q4", 1)) this.toast("Misi selesai: Bangun Campfire!");
    if ((def.id === "wall" || def.id === "foundation") && this.quests.track("q6", 1)) this.toast("Misi selesai: Bangun Shelter!");
    this.toast(def.name + " dibangun.");
    this.checkVictory();
  }

  checkVictory() {
    if (this.quests.allDone && !this.quests.victoryShown) {
      this.quests.victoryShown = true;
      document.getElementById("victory-modal").classList.remove("hidden");
      if (document.pointerLockElement) document.exitPointerLock();
    }
  }

  updateBuildBanner() {
    const def = BUILD_DEFS[this.buildIndex];
    if (def) document.getElementById("build-selected-name").textContent = `${def.name} (${Object.entries(def.req).map(([k, v]) => `${v} ${k}`).join(", ")})`;
  }

  loop(now) {
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(rawDt, 0.05);
    this.elapsed += dt;

    this.fpsAcc += rawDt; this.fpsFrames += 1;
    if (this.fpsAcc >= 0.5) {
      document.getElementById("hud-fps").textContent = `FPS: ${Math.round(this.fpsFrames / this.fpsAcc)}`;
      this.fpsAcc = 0; this.fpsFrames = 0;
    }

    if (this.hitstop > 0) this.hitstop -= dt;
    else if (this.mode === "playing") this.updateGameplay(dt);
    else if (this.mode === "menu") this.player.yaw += dt * 0.16;

    this.updateCameraAndLighting();
    this.renderer.render(this.scene, this.camera);
    requestAnimationFrame(t => this.loop(t));
  }

  updateGameplay(dt) {
    this.dayNight.update(dt);
    this.weather.update(dt);
    this.audio.updateEnv(this.weather.isRaining, this.weather.isHeavy);
    document.getElementById("rain-overlay").style.opacity = this.weather.isHeavy ? "0.95" : this.weather.isRaining ? "0.55" : "0";

    if (this.craftingJob) {
      this.craftingJob.elapsed += dt;
      document.getElementById("craft-progress-bar").style.width = `${clamp((this.craftingJob.elapsed / this.craftingJob.recipe.time) * 100, 0, 100)}%`;
      if (this.craftingJob.elapsed >= this.craftingJob.recipe.time) {
        const r = this.craftingJob.recipe;
        this.inventory.add(r.out, r.qty); this.score += 25;
        if (r.out === "stone_axe" && this.quests.track("q3", 1)) this.toast("Misi selesai: Buat Stone Axe!");
        this.toast(`${r.name} berhasil dibuat!`);
        this.craftingJob = null;
        document.getElementById("craft-progress-wrap").classList.add("hidden");
        this.renderCraftingUI(); this.renderQuickbar(); this.checkVictory();
      }
    }

    const p = this.player;
    if (p.attackTimer > 0) p.attackTimer -= dt;
    if (p.damageFlash > 0) p.damageFlash -= dt;
    if (this.shakeTime > 0) this.shakeTime -= dt;

    let mx = 0, mz = 0;
    if (this.keys["w"] || this.keys["arrowup"]) mz += 1;
    if (this.keys["s"] || this.keys["arrowdown"]) mz -= 1;
    if (this.keys["a"] || this.keys["arrowleft"]) mx -= 1;
    if (this.keys["d"] || this.keys["arrowright"]) mx += 1;

    const moving = mx !== 0 || mz !== 0;
    p.isCrouching = !!this.keys["control"];
    p.isSprinting = moving && !!this.keys["shift"] && this.survival.stamina > 4 && !p.isCrouching;

    const speed = p.isSwimming ? 3.8 : p.isCrouching ? 3.0 : p.isSprinting ? 8.4 : 5.2;
    if (moving) {
      const len = Math.hypot(mx, mz); mx /= len; mz /= len;
      const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw);
      const rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw);
      p.x += (fx * mz - rx * mx) * speed * dt;
      p.z += (fz * mz - rz * mx) * speed * dt;
      p.animTime += dt * (p.isSprinting ? 14 : 9);
      this.audio.stepTimer -= dt;
      if (this.audio.stepTimer <= 0 && p.onGround) { this.audio.step(); this.audio.stepTimer = p.isSprinting ? 0.28 : 0.42; }
    } else {
      p.animTime = 0;
    }

    p.x = clamp(p.x, -92, 92); p.z = clamp(p.z, -92, 92);
    const groundY = this.terrain.getHeight(p.x, p.z);
    p.isSwimming = groundY < this.terrain.waterLevel - 0.5;
    const floor = p.isSwimming ? this.terrain.waterLevel - 0.4 : groundY;

    if (this.keys[" "] && (p.onGround || p.isSwimming)) {
      p.vy = p.isSwimming ? 4.5 : 7.8; p.onGround = false; this.audio.jump();
    }
    p.vy -= 20.0 * dt; p.y += p.vy * dt;
    if (p.y <= floor) {
      if (!p.onGround && p.vy < -13) { this.survival.hp = Math.max(0, this.survival.hp - Math.abs(p.vy + 12) * 3.5); this.audio.damage(); }
      p.y = floor; p.vy = 0; p.onGround = true;
    }

    // Animate survivor character
    p.group.position.set(p.x, p.y + (p.isCrouching ? -0.28 : 0), p.z);
    p.group.rotation.y = p.yaw;
    if (p.mixer) p.mixer.update(dt);
    else if (p.parts.legL) {
      const sw = Math.sin(p.animTime) * (p.isSprinting ? 0.85 : 0.52);
      const atk = p.attackTimer > 0 ? Math.sin(p.attackTimer * 14) * 1.4 : 0;
      p.parts.legL.rotation.x = sw;
      p.parts.legR.rotation.x = -sw;
      p.parts.armL.rotation.x = -sw;
      p.parts.armR.rotation.x = sw - atk;
    }

    // Ghost preview
    if (this.buildMode) {
      const def = BUILD_DEFS[this.buildIndex];
      const gx = p.x + Math.sin(p.yaw) * 4.5, gz = p.z + Math.cos(p.yaw) * 4.5;
      const gy = this.terrain.getHeight(gx, gz) + def.sy * 0.5;
      this.ghostMesh.scale.set(def.sx, def.sy, def.sz);
      this.ghostMesh.position.set(gx, gy, gz);
      this.ghostMesh.rotation.y = this.buildYaw;
      this.ghostMesh.material.color.setHex(this.inventory.has(def.req) ? 0x57d672 : 0xe34a42);
    }

    const nearFire = this.buildings.some(b => b.isFire && Math.hypot(b.x - p.x, b.z - p.z) < 7.5);
    this.survival.update(dt, { isSprinting: p.isSprinting, isSwimming: p.isSwimming, isNight: this.dayNight.isNight, isRaining: this.weather.isRaining, nearFire });

    for (const a of this.animals) {
      if (!a.alive) continue;
      if (a.atkCd > 0) a.atkCd -= dt;
      const dx = p.x - a.x, dz = p.z - a.z, d = Math.hypot(dx, dz);
      if (a.dmg > 0) a.state = d < 15 ? "chase" : d > 24 ? "patrol" : a.state;
      else a.state = d < 10 ? "flee" : d > 16 ? "patrol" : a.state;

      if (a.state === "patrol") {
        a.timer -= dt;
        if (a.timer <= 0) { a.yaw = Math.random() * Math.PI * 2; a.timer = 2.5 + Math.random() * 4; }
        a.x += Math.sin(a.yaw) * a.speed * 0.35 * dt; a.z += Math.cos(a.yaw) * a.speed * 0.35 * dt;
      } else if (a.state === "flee") {
        a.yaw = Math.atan2(-dx, -dz);
        a.x += Math.sin(a.yaw) * a.speed * dt; a.z += Math.cos(a.yaw) * a.speed * dt;
      } else if (a.state === "chase") {
        a.yaw = Math.atan2(dx, dz);
        if (d > 2.1) { a.x += Math.sin(a.yaw) * a.speed * 0.85 * dt; a.z += Math.cos(a.yaw) * a.speed * 0.85 * dt; }
        else if (a.atkCd <= 0) {
          this.survival.hp = Math.max(0, this.survival.hp - a.dmg);
          p.damageFlash = 0.35; this.shakeTime = 0.22; this.audio.damage(); a.atkCd = 1.4;
          this.toast(`Diserang ${a.type}! -${a.dmg} HP`);
        }
      }
      a.x = clamp(a.x, -86, 86); a.z = clamp(a.z, -86, 86);
      a.y = this.terrain.getHeight(a.x, a.z);
      a.mesh.position.set(a.x, a.y, a.z);
      a.mesh.rotation.y = a.yaw;
    }

    this.autoSaveTimer -= dt;
    if (this.autoSaveTimer <= 0) { this.saveCurrentGame(true); this.autoSaveTimer = 30; }

    if (this.survival.hp <= 0) {
      document.getElementById("go-days").textContent = this.dayNight.day;
      const sec = Math.floor(this.survival.survivalSeconds);
      document.getElementById("go-time").textContent = `${String(Math.floor(sec / 60)).padStart(2, "0")}:${String(sec % 60).padStart(2, "0")}`;
      document.getElementById("go-score").textContent = this.score;
      this.setMode("gameover");
      return;
    }

    this.updateHUD();
  }

  updateCameraAndLighting() {
    const p = this.player;
    const angle = ((this.dayNight.time - 6) / 24) * Math.PI * 2;
    const sunY = Math.sin(angle), sunX = Math.cos(angle);
    const dayF = clamp((sunY + 0.18) / 0.65, 0, 1);

    const skyColor = new THREE.Color().setHSL(0.57, 0.32, lerp(0.06, 0.62, dayF));
    this.scene.background.copy(skyColor);
    this.scene.fog.color.copy(skyColor);
    this.scene.fog.density = this.weather.fogDensity;

    this.sunLight.position.set(p.x + sunX * 60, Math.max(12, Math.abs(sunY) * 80), p.z + 25);
    this.sunLight.target.position.set(p.x, p.y, p.z);
    this.sunLight.intensity = lerp(0.35, 2.3, dayF);
    this.hemiLight.intensity = lerp(0.22, 0.72, dayF);

    const fire = this.buildings.find(b => b.isFire);
    if (fire) {
      this.fireLight.position.set(fire.x, fire.y + 1.2, fire.z);
      this.fireLight.intensity = 3.2 + Math.sin(this.elapsed * 15) * 0.5;
    } else {
      this.fireLight.intensity = 0;
    }

    this.waterMesh.position.y = Math.sin(this.elapsed * 1.5) * 0.06;

    const shakeX = this.shakeTime > 0 ? (Math.random() - 0.5) * 0.22 : 0;
    const shakeY = this.shakeTime > 0 ? (Math.random() - 0.5) * 0.22 : 0;
    const cx = p.x - Math.sin(p.yaw) * Math.cos(p.pitch) * p.camDist + shakeX;
    const cz = p.z - Math.cos(p.yaw) * Math.cos(p.pitch) * p.camDist;
    const cy = Math.max(this.terrain.getHeight(cx, cz) + 1.1, p.y + 1.9 + Math.sin(p.pitch) * p.camDist) + shakeY;

    this.camera.position.set(cx, cy, cz);
    this.camera.lookAt(p.x, p.y + 1.45, p.z);
  }

  updateHUD() {
    const s = this.survival;
    const setBar = (id, vid, val) => {
      const v = Math.round(clamp(val, 0, 100));
      document.getElementById(id).style.width = `${v}%`;
      document.getElementById(vid).textContent = v;
    };
    setBar("bar-hp", "val-hp", s.hp);
    setBar("bar-hunger", "val-hunger", s.hunger);
    setBar("bar-thirst", "val-thirst", s.thirst);
    setBar("bar-stamina", "val-stamina", s.stamina);
    document.getElementById("hud-temp").textContent = `${s.temp.toFixed(1)}°C`;
    document.getElementById("hud-status").textContent = s.status;
    document.getElementById("hud-day").textContent = `DAY ${this.dayNight.day}`;
    document.getElementById("hud-time").textContent = this.dayNight.formatTime();
    document.getElementById("hud-weather").textContent = this.weather.state;
    document.getElementById("hud-biome").textContent = this.terrain.getBiome(this.player.x, this.player.z);
    document.getElementById("hud-coords").textContent = `${Math.round(this.player.x)}, ${Math.round(this.player.z)}`;
    document.getElementById("damage-vignette").style.opacity = this.player.damageFlash > 0 ? "0.85" : "0";

    const inter = this.getNearestInteractable();
    const prompt = document.getElementById("interact-prompt");
    if (inter && this.mode === "playing") { prompt.classList.remove("hidden"); prompt.innerHTML = inter.label.replace(" E ", " <span>E</span> "); }
    else prompt.classList.add("hidden");

    document.getElementById("quest-list").innerHTML = this.quests.quests.map(q =>
      `<div class="quest-item ${q.done ? "done" : ""}"><span>${q.label}</span><span>${q.progress}/${q.target}</span></div>`
    ).join("");
    this.renderQuickbar();
  }

  renderQuickbar() {
    const bar = document.getElementById("quickbar");
    bar.innerHTML = "";
    for (let i = 0; i < 5; i++) {
      const s = this.inventory.getQuickSlot(i);
      const def = s ? ITEM_DEFS[s.id] : null;
      const div = document.createElement("div");
      div.className = "quick-slot" + (i === this.inventory.selectedSlot ? " active" : "");
      div.innerHTML = `<span class="key">${i + 1}</span>` + (def ? `<div class="item-icon" style="background:${def.color}">${def.short}</div><span class="qty">${s.qty}</span>` : "");
      bar.appendChild(div);
    }
  }

  renderInventoryUI() {
    const grid = document.getElementById("inv-grid");
    document.getElementById("inv-count").textContent = this.inventory.slots.length;
    grid.innerHTML = "";
    this.inventory.slots.forEach(s => {
      const def = ITEM_DEFS[s.id];
      if (!def) return;
      const slot = document.createElement("div");
      slot.className = "inv-slot";
      slot.innerHTML = `<div class="item-icon" style="background:${def.color}">${def.short}</div><span class="qty">${s.qty}</span>`;
      slot.onclick = () => {
        document.getElementById("inv-detail-name").textContent = def.name;
        document.getElementById("inv-detail-cat").textContent = def.cat;
        document.getElementById("inv-detail-desc").textContent = def.desc;
        document.getElementById("inv-detail-qty").textContent = `Jumlah: ${s.qty}`;
        const btnUse = document.getElementById("btn-use-item");
        const btnDrop = document.getElementById("btn-drop-item");
        btnUse.disabled = !(def.hunger || def.thirst || def.hp);
        btnDrop.disabled = false;
        btnUse.onclick = () => {
          if (def.hunger) this.survival.hunger = Math.min(100, this.survival.hunger + def.hunger);
          if (def.thirst) this.survival.thirst = Math.min(100, this.survival.thirst + def.thirst);
          if (def.hp) this.survival.hp = Math.min(100, this.survival.hp + def.hp);
          this.inventory.remove(s.id, 1); this.audio.gather();
          this.toast(`Menggunakan ${def.name}`); this.renderInventoryUI();
        };
        btnDrop.onclick = () => { this.inventory.remove(s.id, 1); this.renderInventoryUI(); };
      };
      grid.appendChild(slot);
    });
  }

  renderCraftingUI() {
    const list = document.getElementById("craft-list");
    list.innerHTML = "";
    CRAFT_RECIPES.forEach(r => {
      const can = this.inventory.has(r.req) && !this.craftingJob;
      const reqHtml = Object.entries(r.req).map(([k, v]) => `<span class="${this.inventory.count(k) >= v ? "ok" : "no"}">${k} ${this.inventory.count(k)}/${v}</span>`).join(" • ");
      const row = document.createElement("div");
      row.className = "craft-row";
      row.innerHTML = `<div><div class="craft-name">${r.name}</div><div class="craft-req">${reqHtml}</div></div>`;
      const btn = document.createElement("button");
      btn.className = "btn btn-primary btn-small"; btn.textContent = "Craft"; btn.disabled = !can;
      btn.onclick = () => {
        if (!this.inventory.consume(r.req)) return;
        this.craftingJob = { recipe: r, elapsed: 0 };
        document.getElementById("craft-progress-wrap").classList.remove("hidden");
        document.getElementById("craft-progress-name").textContent = r.name;
        this.audio.click(); this.renderCraftingUI();
      };
      row.appendChild(btn); list.appendChild(row);
    });
  }
}

window.addEventListener("DOMContentLoaded", () => { window.game = new Game(); });
