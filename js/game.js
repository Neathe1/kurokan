(() => {
  const canvas = document.getElementById("view");
  const hud = document.getElementById("hud");
  const hudCtx = hud.getContext("2d");
  const titleEl = document.getElementById("overlay-title");
  const pauseEl = document.getElementById("overlay-pause");
  const endEl = document.getElementById("overlay-end");
  const btnStart = document.getElementById("btn-start");
  const btnRetry = document.getElementById("btn-retry");

  const MAX_HP = 100;

  const state = {
    mode: "title",
    hp: MAX_HP,
    score: 0,
    kills: 0,
    shots: 0,
    hits: 0,
    combo: 0,
    comboTimer: 0,
    roomIndex: 0,
    advancing: false,
    waitClear: false,
    invuln: 0,
    message: "",
    messageTimer: 0,
    shake: 0,
    flash: 0,
    hurt: 0,
    qte: null,
    cleared: false,
  };

  const mouse = { x: window.innerWidth / 2, y: window.innerHeight / 2, down: false };
  const keys = { pause: false };

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  renderer.shadowMap.enabled = false;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.62;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0a0807);
  scene.fog = new THREE.Fog(0x16110e, 14, 58);

  const camera = new THREE.PerspectiveCamera(68, 1, 0.08, 220);
  const flashlight = new THREE.SpotLight(0xffe2b8, 6.5, 32, Math.PI / 4.8, 0.32, 1);
  const flashFill = new THREE.PointLight(0xffc9a0, 1.1, 10);
  camera.add(flashlight);
  camera.add(flashlight.target);
  camera.add(flashFill);
  flashlight.position.set(0.12, -0.08, 0.1);
  flashlight.target.position.set(0, 0, -1);
  flashFill.position.set(0, 0, 0.2);
  scene.add(camera);

  const ambient = new THREE.AmbientLight(0x8a7460, 1.32);
  scene.add(ambient);
  scene.add(new THREE.HemisphereLight(0xa89078, 0x3a2418, 0.95));

  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const clock = new THREE.Clock();

  const mansion = new THREE.Group();
  scene.add(mansion);

  const enemies = [];
  const pickups = [];
  const particles = [];
  const decals = [];
  const tracers = [];
  const HOLE_LIFE = 4.5;
  const lights = [];

  let muzzleLight = new THREE.PointLight(0xffcc88, 0, 6);
  scene.add(muzzleLight);

  const audio = createAudio();

  const rooms = [
    {
      name: "玄関ホール",
      size: { w: 16, h: 6.2, d: 18 },
      enter: new THREE.Vector3(0, 1.62, 7.2),
      fight: new THREE.Vector3(0, 1.62, 2.4),
      exit: new THREE.Vector3(0, 1.62, -6.4),
      look: new THREE.Vector3(0, 1.15, -4),
      waves: [
        [{ type: "shambler", x: -2.4, z: -4.5 }, { type: "shambler", x: 2.6, z: -5.2 }],
        [{ type: "runner", x: -4.2, z: -2.2 }, { type: "shambler", x: 0.4, z: -6.4 }, { type: "crawler", x: 3.4, z: -3.1 }],
      ],
      pickups: [{ kind: "herb", x: -5.4, z: 1.2 }],
    },
    {
      name: "肖像の廊下",
      size: { w: 6.4, h: 4.6, d: 22 },
      enter: new THREE.Vector3(0, 1.62, 9.2),
      fight: new THREE.Vector3(0, 1.62, 3.6),
      exit: new THREE.Vector3(0, 1.62, -8.6),
      look: new THREE.Vector3(0, 1.1, -6),
      waves: [
        [{ type: "shambler", x: -1.4, z: -3.5 }, { type: "crawler", x: 1.5, z: -2.2 }],
        [{ type: "runner", x: 1.6, z: -6.5 }, { type: "runner", x: -1.5, z: -7.2 }, { type: "shambler", x: 0, z: -8.4 }],
        [{ type: "brute", x: 0.2, z: -7.8 }, { type: "crawler", x: -1.8, z: -4.4 }],
      ],
      pickups: [{ kind: "ammo", x: 2.1, z: 0.4 }],
    },
    {
      name: "血塗れの食堂",
      size: { w: 14, h: 5.4, d: 16 },
      enter: new THREE.Vector3(0, 1.62, 6.4),
      fight: new THREE.Vector3(0, 1.62, 1.8),
      exit: new THREE.Vector3(0, 1.62, -5.8),
      look: new THREE.Vector3(0, 1.05, -3),
      waves: [
        [{ type: "shambler", x: -3.5, z: -3.2 }, { type: "shambler", x: 3.2, z: -3.6 }, { type: "runner", x: 0, z: -5.4 }],
        [{ type: "brute", x: -2.2, z: -5.8 }, { type: "crawler", x: 2.8, z: -2.4 }, { type: "runner", x: 4.2, z: -4.8 }],
      ],
      pickups: [{ kind: "herb", x: 4.8, z: -1.4 }, { kind: "ammo", x: -4.6, z: -0.6 }],
    },
    {
      name: "地下実験室",
      size: { w: 13, h: 4.8, d: 17 },
      enter: new THREE.Vector3(0, 1.62, 6.8),
      fight: new THREE.Vector3(0, 1.62, 2.1),
      exit: new THREE.Vector3(0, 1.62, -6.2),
      look: new THREE.Vector3(0, 1.05, -3.5),
      waves: [
        [{ type: "runner", x: -3.2, z: -3 }, { type: "runner", x: 3.4, z: -3.4 }, { type: "crawler", x: 0.4, z: -2.2 }],
        [{ type: "brute", x: 2.6, z: -6.2 }, { type: "shambler", x: -3.8, z: -5.4 }, { type: "shambler", x: -1.2, z: -6.6 }],
        [{ type: "brute", x: -2.4, z: -6.8 }, { type: "runner", x: 3.6, z: -4.2 }, { type: "crawler", x: 1.1, z: -3.4 }],
      ],
      pickups: [{ kind: "herb", x: -4.4, z: 1.6 }],
    },
    {
      name: "館の主の間",
      size: { w: 18, h: 7.2, d: 20 },
      enter: new THREE.Vector3(0, 1.7, 8.2),
      fight: new THREE.Vector3(0, 1.7, 3.4),
      exit: new THREE.Vector3(0, 1.7, -6.8),
      look: new THREE.Vector3(0, 1.35, -4),
      waves: [
        [{ type: "shambler", x: -4.5, z: -4 }, { type: "shambler", x: 4.6, z: -4.2 }],
        [{ type: "boss", x: 0, z: -6.5 }],
      ],
      pickups: [{ kind: "ammo", x: -6.2, z: 1.2 }, { kind: "herb", x: 6.2, z: 1.2 }],
      boss: true,
    },
  ];

  const TYPES = {
    shambler: { hp: 3, speed: 1.05, damage: 14, score: 120, scale: 1, reach: 1.7 },
    runner: { hp: 2, speed: 2.15, damage: 11, score: 180, scale: 0.96, reach: 1.65 },
    crawler: { hp: 2, speed: 1.55, damage: 9, score: 150, scale: 0.92, reach: 1.45, crawl: true },
    brute: { hp: 9, speed: 0.72, damage: 24, score: 360, scale: 1.38, reach: 2.05 },
    boss: { hp: 48, speed: 0.55, damage: 28, score: 4000, scale: 2.55, reach: 2.8, boss: true },
  };

  let roomWave = 0;
  let lookTarget = new THREE.Vector3();
  let currentRoom = null;
  let bob = 0;
  let walkPath = [];
  let walkIndex = 0;
  let walkDist = 0;
  let walkDone = null;
  let stepTimer = 0;
  const WALK_SPEED = 2.35;
  const CORRIDOR_LEN = 8;
  const corridorGroups = [];

  let zFront = rooms[0].size.d / 2;
  rooms.forEach((room, i) => {
    room.originZ = zFront - room.size.d / 2;
    room.backZ = zFront - room.size.d;
    zFront = room.backZ;
    if (i < rooms.length - 1) {
      room.corridorEndZ = zFront - CORRIDOR_LEN;
      zFront = room.corridorEndZ;
    }
  });

  function worldPoint(room, vec) {
    return new THREE.Vector3(vec.x, vec.y, vec.z + room.originZ);
  }

  function createAudio() {
    let ctx = null;
    const ensure = () => {
      if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
      if (ctx.state === "suspended") ctx.resume();
      return ctx;
    };
    const envGain = (ac, t, a, d, v) => {
      const g = ac.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(v, t + a);
      g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
      g.connect(ac.destination);
      return g;
    };
    return {
      unlock: ensure,
      shot() {
        const ac = ensure();
        const t = ac.currentTime;
        const noise = ac.createBufferSource();
        const buffer = ac.createBuffer(1, ac.sampleRate * 0.18, ac.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
        noise.buffer = buffer;
        const filter = ac.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.value = 1800;
        noise.connect(filter);
        filter.connect(envGain(ac, t, 0.005, 0.16, 0.28));
        noise.start(t);
        const osc = ac.createOscillator();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(140, t);
        osc.frequency.exponentialRampToValueAtTime(50, t + 0.12);
        osc.connect(envGain(ac, t, 0.004, 0.12, 0.22));
        osc.start(t);
        osc.stop(t + 0.14);
      },
      dry() {
        const ac = ensure();
        const t = ac.currentTime;
        const osc = ac.createOscillator();
        osc.type = "square";
        osc.frequency.value = 220;
        osc.connect(envGain(ac, t, 0.002, 0.05, 0.06));
        osc.start(t);
        osc.stop(t + 0.06);
      },
      reload() {
        const ac = ensure();
        const t = ac.currentTime;
        [0, 0.18, 0.72].forEach((off, i) => {
          const osc = ac.createOscillator();
          osc.type = "square";
          osc.frequency.value = i === 2 ? 180 : 420;
          osc.connect(envGain(ac, t + off, 0.002, 0.06, 0.07));
          osc.start(t + off);
          osc.stop(t + off + 0.07);
        });
      },
      hit(head) {
        const ac = ensure();
        const t = ac.currentTime;
        const osc = ac.createOscillator();
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(head ? 180 : 90, t);
        osc.frequency.exponentialRampToValueAtTime(40, t + 0.12);
        osc.connect(envGain(ac, t, 0.004, 0.12, head ? 0.16 : 0.1));
        osc.start(t);
        osc.stop(t + 0.14);
      },
      groan() {
        const ac = ensure();
        const t = ac.currentTime;
        const osc = ac.createOscillator();
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(70 + Math.random() * 30, t);
        osc.frequency.linearRampToValueAtTime(48, t + 0.5);
        const filter = ac.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.value = 280;
        osc.connect(filter);
        filter.connect(envGain(ac, t, 0.05, 0.5, 0.05));
        osc.start(t);
        osc.stop(t + 0.55);
      },
      hurt() {
        const ac = ensure();
        const t = ac.currentTime;
        const osc = ac.createOscillator();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(90, t);
        osc.frequency.exponentialRampToValueAtTime(40, t + 0.25);
        osc.connect(envGain(ac, t, 0.01, 0.25, 0.18));
        osc.start(t);
        osc.stop(t + 0.28);
      },
      pickup() {
        const ac = ensure();
        const t = ac.currentTime;
        const osc = ac.createOscillator();
        osc.frequency.setValueAtTime(520, t);
        osc.frequency.exponentialRampToValueAtTime(880, t + 0.12);
        osc.connect(envGain(ac, t, 0.01, 0.14, 0.08));
        osc.start(t);
        osc.stop(t + 0.16);
      },
      footstep() {
        const ac = ensure();
        const t = ac.currentTime;
        const osc = ac.createOscillator();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(78, t);
        osc.frequency.exponentialRampToValueAtTime(42, t + 0.07);
        osc.connect(envGain(ac, t, 0.003, 0.07, 0.045));
        osc.start(t);
        osc.stop(t + 0.08);
      },
      door() {
        const ac = ensure();
        const t = ac.currentTime;
        const osc = ac.createOscillator();
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(90, t);
        osc.frequency.linearRampToValueAtTime(50, t + 0.35);
        const filter = ac.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.value = 240;
        osc.connect(filter);
        filter.connect(envGain(ac, t, 0.02, 0.35, 0.05));
        osc.start(t);
        osc.stop(t + 0.38);
      },
      wallHit() {
        const ac = ensure();
        const t = ac.currentTime;
        const noise = ac.createBufferSource();
        const buffer = ac.createBuffer(1, ac.sampleRate * 0.08, ac.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
        noise.buffer = buffer;
        const filter = ac.createBiquadFilter();
        filter.type = "bandpass";
        filter.frequency.value = 900;
        noise.connect(filter);
        filter.connect(envGain(ac, t, 0.002, 0.07, 0.12));
        noise.start(t);
      },
      droneStart() {
        const ac = ensure();
        if (this._drone) return;
        const g = ac.createGain();
        g.gain.value = 0.03;
        g.connect(ac.destination);
        const o1 = ac.createOscillator();
        const o2 = ac.createOscillator();
        o1.type = "sine";
        o2.type = "sine";
        o1.frequency.value = 46;
        o2.frequency.value = 49.5;
        o1.connect(g);
        o2.connect(g);
        o1.start();
        o2.start();
        this._drone = { g, o1, o2 };
      },
    };
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(1, Math.floor(rect.width) || window.innerWidth);
    const h = Math.max(1, Math.floor(rect.height) || window.innerHeight);
    renderer.setSize(w, h, false);
    hud.width = Math.floor(w * devicePixelRatio);
    hud.height = Math.floor(h * devicePixelRatio);
    hudCtx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  function mat(color, extras = {}) {
    return new THREE.MeshStandardMaterial({
      color,
      roughness: extras.roughness ?? 0.78,
      metalness: extras.metalness ?? 0.06,
      emissive: extras.emissive ?? 0x000000,
      emissiveIntensity: extras.emissiveIntensity ?? 0,
      map: extras.map ?? null,
    });
  }

  function makeTexture(draw, repeatX = 1, repeatY = 1) {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 256;
    draw(c.getContext("2d"), 256);
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }

  const TEX = {
    wood: makeTexture((ctx, s) => {
      ctx.fillStyle = "#4a3222";
      ctx.fillRect(0, 0, s, s);
      for (let y = 0; y < s; y += 28) {
        const tone = y % 56 === 0 ? "#5a3c28" : "#3f2a1c";
        ctx.fillStyle = tone;
        ctx.fillRect(0, y, s, 26);
        ctx.fillStyle = "rgba(18,10,6,0.45)";
        ctx.fillRect(0, y + 26, s, 2);
        for (let i = 0; i < 22; i++) {
          ctx.strokeStyle = `rgba(120,78,46,${0.1 + Math.random() * 0.16})`;
          ctx.beginPath();
          ctx.moveTo(Math.random() * s, y + 3);
          ctx.bezierCurveTo(Math.random() * s, y + 8, Math.random() * s, y + 16, Math.random() * s, y + 24);
          ctx.stroke();
        }
      }
    }, 5, 8),
    paper: makeTexture((ctx, s) => {
      ctx.fillStyle = "#6a4a3c";
      ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = "rgba(120,78,58,0.28)";
      for (let y = 0; y < s; y += 32) {
        for (let x = 0; x < s; x += 32) {
          ctx.beginPath();
          ctx.moveTo(x + 16, y + 4);
          ctx.lineTo(x + 28, y + 16);
          ctx.lineTo(x + 16, y + 28);
          ctx.lineTo(x + 4, y + 16);
          ctx.closePath();
          ctx.stroke();
        }
      }
      for (let i = 0; i < 50; i++) {
        ctx.fillStyle = `rgba(28,14,10,${0.05 + Math.random() * 0.1})`;
        ctx.beginPath();
        ctx.arc(Math.random() * s, Math.random() * s, 6 + Math.random() * 18, 0, Math.PI * 2);
        ctx.fill();
      }
    }, 3, 2),
    tile: makeTexture((ctx, s) => {
      ctx.fillStyle = "#31403c";
      ctx.fillRect(0, 0, s, s);
      for (let y = 0; y < s; y += 32) {
        for (let x = 0; x < s; x += 32) {
          ctx.fillStyle = (x + y) % 64 === 0 ? "#3a4a46" : "#2c3834";
          ctx.fillRect(x + 1, y + 1, 30, 30);
        }
      }
    }, 6, 6),
    carpet: makeTexture((ctx, s) => {
      ctx.fillStyle = "#5a1414";
      ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = "rgba(90,30,24,0.55)";
      for (let y = 0; y < s; y += 16) {
        for (let x = 0; x < s; x += 16) {
          ctx.strokeRect(x + 2, y + 2, 12, 12);
        }
      }
      ctx.fillStyle = "rgba(30,8,8,0.18)";
      for (let i = 0; i < 30; i++) ctx.fillRect(Math.random() * s, Math.random() * s, 18, 8);
    }, 2, 8),
    plaster: makeTexture((ctx, s) => {
      ctx.fillStyle = "#4a5854";
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 90; i++) {
        ctx.fillStyle = `rgba(24,32,30,${Math.random() * 0.14})`;
        ctx.fillRect(Math.random() * s, Math.random() * s, 10 + Math.random() * 18, 6 + Math.random() * 10);
      }
      ctx.strokeStyle = "rgba(20,28,26,0.18)";
      for (let y = 0; y < s; y += 64) ctx.strokeRect(0, y, s, 64);
    }, 3, 2),
  };

  function makeFaceTex(look, typeName) {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext("2d");
    const skin = "#" + look.skin.toString(16).padStart(6, "0");
    ctx.fillStyle = skin;
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = "rgba(40,24,16,0.16)";
    ctx.beginPath();
    ctx.ellipse(128, 188, 62, 42, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(255,230,200,0.08)";
    ctx.beginPath();
    ctx.ellipse(128, 78, 54, 28, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(20,10,8,0.5)";
    ctx.beginPath();
    ctx.ellipse(94, 112, 20, 13, 0, 0, Math.PI * 2);
    ctx.ellipse(162, 112, 20, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#efe6d4";
    ctx.beginPath();
    ctx.ellipse(94, 113, 11, 8, 0, 0, Math.PI * 2);
    ctx.ellipse(162, 113, 11, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = typeName === "crawler" ? "#c8b030" : "#d42818";
    ctx.beginPath();
    ctx.ellipse(94, 113, 6, 6, 0, 0, Math.PI * 2);
    ctx.ellipse(162, 113, 6, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#120808";
    ctx.beginPath();
    ctx.ellipse(94, 113, 2.6, 3.4, 0, 0, Math.PI * 2);
    ctx.ellipse(162, 113, 2.6, 3.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(30,16,12,0.55)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(78, 104);
    ctx.quadraticCurveTo(94, 98, 110, 104);
    ctx.moveTo(146, 104);
    ctx.quadraticCurveTo(162, 98, 178, 104);
    ctx.stroke();
    ctx.fillStyle = "rgba(30,16,12,0.4)";
    ctx.beginPath();
    ctx.moveTo(128, 118);
    ctx.lineTo(120, 146);
    ctx.lineTo(136, 146);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "rgba(20,10,8,0.45)";
    ctx.beginPath();
    ctx.ellipse(122, 148, 3, 2, 0, 0, Math.PI * 2);
    ctx.ellipse(134, 148, 3, 2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#3a1814";
    ctx.beginPath();
    ctx.ellipse(128, 176, 26, typeName === "runner" ? 16 : 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#6a3030";
    ctx.beginPath();
    ctx.ellipse(128, 170, 22, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#d8d0b8";
    for (let i = 0; i < 6; i++) ctx.fillRect(110 + i * 6.5, 172, 4.5, 7);
    ctx.strokeStyle = "rgba(70,28,20,0.45)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(76, 96);
    ctx.quadraticCurveTo(94, 92, 112, 98);
    ctx.moveTo(180, 96);
    ctx.quadraticCurveTo(162, 92, 144, 98);
    ctx.stroke();
    ctx.fillStyle = "rgba(50,24,18,0.18)";
    ctx.beginPath();
    ctx.ellipse(78, 140, 16, 12, 0, 0, Math.PI * 2);
    ctx.ellipse(178, 140, 16, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    if (typeName === "shambler" || typeName === "brute") {
      ctx.strokeStyle = "rgba(90,20,16,0.7)";
      ctx.beginPath();
      ctx.moveTo(150, 70);
      ctx.lineTo(168, 150);
      ctx.stroke();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }

  function makeClothTex(color) {
    const c = document.createElement("canvas");
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#" + color.toString(16).padStart(6, "0");
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = "rgba(0,0,0,0.22)";
    for (let y = 8; y < 128; y += 10) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(128, y + 2);
      ctx.stroke();
    }
    for (let i = 0; i < 18; i++) {
      ctx.fillStyle = `rgba(20,10,8,${0.08 + Math.random() * 0.12})`;
      ctx.fillRect(Math.random() * 128, Math.random() * 128, 10, 6);
    }
    for (let i = 0; i < 7; i++) {
      ctx.fillStyle = `rgba(90,16,16,${0.18 + Math.random() * 0.22})`;
      ctx.beginPath();
      ctx.ellipse(Math.random() * 128, Math.random() * 128, 6 + Math.random() * 10, 4 + Math.random() * 8, Math.random(), 0, Math.PI * 2);
      ctx.fill();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 2);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function addBox(parent, w, h, d, material, x, y, z, shadow = true) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    mesh.position.set(x, y, z);
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.userData.surface = true;
    parent.add(mesh);
    return mesh;
  }

  function addChar(parent, geo, material, x, y, z, part) {
    const mesh = new THREE.Mesh(geo, material);
    mesh.position.set(x, y, z);
    mesh.userData.part = part;
    parent.add(mesh);
    return mesh;
  }

  function addLimb(parent, material, x, y, z, radius, length, part) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(radius, length, 4, 8), material);
    mesh.position.y = -length * 0.5;
    mesh.userData.part = part;
    g.add(mesh);
    parent.add(g);
    return g;
  }

  function addJointLimb(parent, upperMat, lowerMat, x, y, z, rUpper, lenUpper, rLower, lenLower, part) {
    const root = new THREE.Group();
    root.position.set(x, y, z);
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(rUpper, lenUpper, 4, 8), upperMat);
    upper.position.y = -(lenUpper * 0.5 + rUpper * 0.15);
    upper.userData.part = part;
    root.add(upper);
    const joint = new THREE.Group();
    joint.position.y = -(lenUpper + rUpper * 0.85);
    const knuckle = new THREE.Mesh(new THREE.SphereGeometry(rLower * 1.05, 8, 6), lowerMat);
    knuckle.userData.part = part;
    joint.add(knuckle);
    const lower = new THREE.Mesh(new THREE.CapsuleGeometry(rLower, lenLower, 4, 8), lowerMat);
    lower.position.y = -(lenLower * 0.5 + rLower * 0.2);
    lower.userData.part = part;
    joint.add(lower);
    root.add(joint);
    parent.add(root);
    return { root, joint, reach: lenUpper + lenLower + rUpper + rLower };
  }

  function addHand(joint, material, radius, reach) {
    const palm = new THREE.Mesh(new THREE.SphereGeometry(radius * 1.15, 8, 6), material);
    palm.scale.set(1.15, 0.85, 0.7);
    palm.position.set(0, -reach + radius * 0.15, 0.02);
    palm.userData.part = "body";
    joint.add(palm);
    for (let i = 0; i < 4; i++) {
      const finger = new THREE.Group();
      finger.position.set((i - 1.5) * radius * 0.46, -reach - radius * 0.15, 0.04);
      const prox = new THREE.Mesh(new THREE.CapsuleGeometry(radius * 0.18, radius * 0.55, 3, 5), material);
      prox.position.y = -radius * 0.35;
      prox.userData.part = "body";
      finger.add(prox);
      const tip = new THREE.Mesh(new THREE.CapsuleGeometry(radius * 0.15, radius * 0.4, 3, 5), material);
      tip.position.set(0, -radius * 0.85, 0.04);
      tip.rotation.x = 0.45;
      tip.userData.part = "body";
      finger.add(tip);
      joint.add(finger);
    }
    const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(radius * 0.2, radius * 0.5, 3, 5), material);
    thumb.position.set(radius * 1.05, -reach + radius * 0.02, 0.05);
    thumb.rotation.z = 0.85;
    thumb.rotation.x = 0.25;
    thumb.userData.part = "body";
    joint.add(thumb);
  }

  function addHair(parent, material, headR, headY, headZ, style) {
    const cap = addChar(parent, new THREE.SphereGeometry(headR * 1.02, 12, 8), material, 0, headY + headR * 0.18, headZ - 0.02, "head");
    cap.scale.set(1.02, style === "short" ? 0.42 : 0.58, 1.02);
    const clumps = style === "short" ? 4 : 7;
    for (let i = 0; i < clumps; i++) {
      const a = (i / clumps) * Math.PI * 1.3 - 0.4;
      const clump = addChar(
        parent,
        new THREE.SphereGeometry(headR * (0.28 + (i % 3) * 0.05), 8, 6),
        material,
        Math.sin(a) * headR * 0.72,
        headY + headR * (0.22 + (i % 2) * 0.08),
        headZ - headR * 0.15 + Math.cos(a) * headR * 0.2,
        "head"
      );
      clump.scale.set(1, 0.7, 0.85);
    }
    if (style !== "short") {
      addChar(parent, new THREE.SphereGeometry(headR * 0.34, 8, 6), material, -headR * 0.78, headY - headR * 0.05, headZ - 0.02, "head").scale.set(0.7, 1.1, 0.7);
      addChar(parent, new THREE.SphereGeometry(headR * 0.34, 8, 6), material, headR * 0.78, headY - headR * 0.05, headZ - 0.02, "head").scale.set(0.7, 1.1, 0.7);
    }
  }

  function addSconce(parent, x, y, z, color, face) {
    const brass = mat(0x8a6a38, { metalness: 0.7, roughness: 0.35 });
    addBox(parent, 0.08, 0.28, 0.08, brass, x, y, z, false);
    const shade = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.14, 0.16, 10),
      mat(0x3a2418, { emissive: color, emissiveIntensity: 0.55, roughness: 0.6 })
    );
    shade.position.set(x + face * 0.12, y - 0.08, z);
    shade.userData.surface = true;
    parent.add(shade);
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.05, 10, 8),
      mat(0x22180e, { emissive: color, emissiveIntensity: 1.8 })
    );
    bulb.position.set(x + face * 0.12, y - 0.1, z);
    parent.add(bulb);
    const light = new THREE.PointLight(color, 3.7, 18, 1.25);
    light.position.copy(bulb.position);
    parent.add(light);
  }

  function buildRoom(def, index) {
    const { w, h, d } = def.size;
    const g = new THREE.Group();
    const lab = index === 3;
    const wall = mat(0xffffff, { map: lab ? TEX.plaster : TEX.paper, roughness: 0.9 });
    const floor = mat(0xffffff, { map: lab ? TEX.tile : TEX.wood, roughness: lab ? 0.45 : 0.7 });
    const ceil = mat(0x2c241c, { roughness: 0.92 });
    const trim = mat(0x6a4a32, { roughness: 0.55 });
    const dark = mat(0x2a1c14, { roughness: 0.6 });
    const wain = mat(lab ? 0x31403c : 0x3a281c, { roughness: 0.7 });

    addBox(g, w, 0.18, d, floor, 0, -0.09, 0);
    addBox(g, w, 0.16, d, ceil, 0, h, 0, false);
    addBox(g, 0.22, h, d, wall, -w / 2, h / 2, 0);
    addBox(g, 0.22, h, d, wall, w / 2, h / 2, 0);
    addBox(g, 0.08, 1.15, d - 0.3, wain, -w / 2 + 0.14, 0.58, 0, false);
    addBox(g, 0.08, 1.15, d - 0.3, wain, w / 2 - 0.14, 0.58, 0, false);
    addBox(g, 0.1, 0.12, d - 0.2, trim, -w / 2 + 0.16, 1.18, 0, false);
    addBox(g, 0.1, 0.12, d - 0.2, trim, w / 2 - 0.16, 1.18, 0, false);
    addBox(g, w - 0.3, 0.16, 0.12, trim, 0, h - 0.18, -d / 2 + 0.18, false);
    addBox(g, w - 0.3, 0.16, 0.12, trim, 0, h - 0.18, d / 2 - 0.18, false);

    const doorW = 2.35;
    const addEndChairRail = (z) => {
      const gap = doorW / 2 + 0.18;
      const railW = Math.max(0.2, w / 2 - gap - 0.08);
      const zOff = z < 0 ? z + 0.16 : z - 0.16;
      addBox(g, railW, 0.12, 0.1, trim, -(gap + railW / 2), 1.18, zOff, false);
      addBox(g, railW, 0.12, 0.1, trim, gap + railW / 2, 1.18, zOff, false);
    };
    addEndChairRail(-d / 2);
    addEndChairRail(d / 2);
    addBox(g, 0.08, 0.12, d - 0.2, trim, -w / 2 + 0.14, 0.06, 0, false);
    addBox(g, 0.08, 0.12, d - 0.2, trim, w / 2 - 0.14, 0.06, 0, false);
    const addEndBase = (z) => {
      const gap = doorW / 2 + 0.16;
      const railW = Math.max(0.2, w / 2 - gap - 0.08);
      const zOff = z < 0 ? z + 0.14 : z - 0.14;
      addBox(g, railW, 0.12, 0.08, trim, -(gap + railW / 2), 0.06, zOff, false);
      addBox(g, railW, 0.12, 0.08, trim, gap + railW / 2, 0.06, zOff, false);
      addBox(g, railW, 1.05, 0.06, wain, -(gap + railW / 2), 0.58, zOff, false);
      addBox(g, railW, 1.05, 0.06, wain, gap + railW / 2, 0.58, zOff, false);
    };
    addEndBase(-d / 2);
    addEndBase(d / 2);
    const addEndWall = (z, open) => {
      if (!open) {
        addBox(g, w, h, 0.22, wall, 0, h / 2, z);
        addBox(g, doorW + 0.28, 3.05, 0.1, trim, 0, 1.52, z + (z < 0 ? 0.16 : -0.16), false);
        const door = addBox(g, doorW, 2.85, 0.08, mat(0xffffff, { map: TEX.wood, roughness: 0.62 }), 0, 1.42, z + (z < 0 ? 0.2 : -0.2), false);
        addBox(g, doorW - 0.35, 1.05, 0.03, mat(0xffffff, { map: TEX.wood, roughness: 0.55 }), 0, 1.85, door.position.z + (z < 0 ? 0.05 : -0.05), false);
        addBox(g, doorW - 0.35, 0.9, 0.03, mat(0xffffff, { map: TEX.wood, roughness: 0.55 }), 0, 0.7, door.position.z + (z < 0 ? 0.05 : -0.05), false);
        const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.16, 8), mat(0x8a6a38, { metalness: 0.7, roughness: 0.3 }));
        handle.rotation.z = Math.PI / 2;
        handle.position.set(0.78, 1.35, door.position.z + (z < 0 ? 0.1 : -0.1));
        handle.userData.surface = true;
        g.add(handle);
        return null;
      }
      const side = (w - doorW) / 2;
      addBox(g, side, h, 0.22, wall, -(doorW / 2 + side / 2), h / 2, z);
      addBox(g, side, h, 0.22, wall, doorW / 2 + side / 2, h / 2, z);
      addBox(g, doorW, h - 2.95, 0.22, wall, 0, 2.95 + (h - 2.95) / 2, z);
      addBox(g, 0.14, 3.05, 0.3, trim, -doorW / 2, 1.52, z, false);
      addBox(g, 0.14, 3.05, 0.3, trim, doorW / 2, 1.52, z, false);
      addBox(g, doorW + 0.28, 0.14, 0.3, trim, 0, 3.02, z, false);
      const door = addBox(g, doorW - 0.08, 2.85, 0.08, mat(0xffffff, { map: TEX.wood, roughness: 0.62 }), 0, 1.42, z, false);
      const panelMat = mat(0xffffff, { map: TEX.wood, roughness: 0.55 });
      const upper = new THREE.Mesh(new THREE.BoxGeometry(doorW - 0.4, 1.05, 0.03), panelMat);
      const lower = new THREE.Mesh(new THREE.BoxGeometry(doorW - 0.4, 0.9, 0.03), panelMat);
      upper.position.set(0, 0.43, z < 0 ? 0.06 : -0.06);
      lower.position.set(0, -0.72, z < 0 ? 0.06 : -0.06);
      upper.userData.surface = true;
      lower.userData.surface = true;
      const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.16, 8), mat(0x8a6a38, { metalness: 0.7, roughness: 0.3 }));
      handle.rotation.z = Math.PI / 2;
      handle.position.set(0.78, -0.07, z < 0 ? 0.1 : -0.1);
      handle.userData.surface = true;
      door.add(upper, lower, handle);
      door.userData.closedX = 0;
      return door;
    };
    g.userData.backDoor = addEndWall(-d / 2, index < rooms.length - 1);
    g.userData.frontDoor = addEndWall(d / 2, index > 0);
    g.userData.doorOpen = 0;

    const addWindow = (x, z, face) => {
      addBox(g, 0.1, 1.85, 1.28, trim, x, 2.35, z, false);
      addBox(g, 0.04, 1.5, 0.98, mat(0x152028, { emissive: 0x1a3040, emissiveIntensity: 0.4, roughness: 0.18 }), x + face * 0.04, 2.35, z, false);
      addBox(g, 0.05, 1.5, 0.04, trim, x + face * 0.05, 2.35, z, false);
      addBox(g, 0.05, 0.04, 0.98, trim, x + face * 0.05, 2.35, z, false);
      addBox(g, 0.16, 0.08, 1.34, trim, x + face * 0.04, 1.42, z, false);
      addBox(g, 0.06, 1.7, 0.18, mat(0x4a1818, { roughness: 0.9 }), x + face * 0.08, 2.4, z - 0.62, false);
      addBox(g, 0.06, 1.7, 0.18, mat(0x4a1818, { roughness: 0.9 }), x + face * 0.08, 2.4, z + 0.62, false);
    };

    if (index === 0) {
      addBox(g, 2.6, 0.04, Math.min(d - 2, 12), mat(0xffffff, { map: TEX.carpet, roughness: 0.95 }), 0, 0.03, 0.4, false);
      for (let z = -6; z <= 6; z += 4) {
        addBox(g, 0.16, h - 0.4, 0.16, trim, -w / 2 + 0.2, (h - 0.4) / 2, z, false);
        addBox(g, 0.16, h - 0.4, 0.16, trim, w / 2 - 0.2, (h - 0.4) / 2, z, false);
      }
      addBox(g, 0.55, 2.3, 0.32, trim, 6.5, 1.15, 3.6);
      addBox(g, 0.38, 0.38, 0.04, mat(0xd8d0b8, { roughness: 0.4 }), 6.5, 1.85, 3.78, false);
      addBox(g, 0.02, 0.14, 0.02, dark, 6.5, 1.85, 3.81, false);
      addBox(g, 0.42, 0.7, 0.04, dark, 6.5, 0.85, 3.78, false);
      [[-5.2, 4.8], [5.4, -5.2], [-3.8, -6.6]].forEach(([x, z]) => {
        addBox(g, 0.28, 0.08, 0.18, dark, x, 0.05, z, false);
        addBox(g, 0.16, 0.05, 0.22, trim, x + 0.2, 0.04, z + 0.1, false);
      });
      const hallFillL = new THREE.PointLight(0xffc090, 1.3, 10, 1.4);
      hallFillL.position.set(-5.4, 2.2, -1.5);
      g.add(hallFillL);
      const hallFillR = new THREE.PointLight(0xffc090, 1.3, 10, 1.4);
      hallFillR.position.set(5.4, 2.2, -1.5);
      g.add(hallFillR);
      [-4.6, 4.6].forEach((x) => {
        addBox(g, 0.42, h - 0.3, 0.42, trim, x, (h - 0.3) / 2, -1.2);
        addBox(g, 0.58, 0.16, 0.58, trim, x, 0.08, -1.2, false);
        addBox(g, 0.58, 0.16, 0.58, trim, x, h - 0.28, -1.2, false);
      });
      [-6.2, 6.2].forEach((x) => {
        addBox(g, 1.7, 2.5, 0.46, trim, x, 1.25, -2.4);
        addBox(g, 0.72, 2.1, 0.04, dark, x - 0.4, 1.2, -2.14, false);
        addBox(g, 0.72, 2.1, 0.04, dark, x + 0.4, 1.2, -2.14, false);
        addBox(g, 0.05, 0.05, 0.05, mat(0x8a6a38, { metalness: 0.7, roughness: 0.3 }), x - 0.12, 1.2, -2.1, false);
        addBox(g, 0.05, 0.05, 0.05, mat(0x8a6a38, { metalness: 0.7, roughness: 0.3 }), x + 0.12, 1.2, -2.1, false);
        addBox(g, 1.78, 0.08, 0.5, trim, x, 2.54, -2.4, false);
      });
      addBox(g, 0.7, 1.8, 0.7, trim, -6.4, 0.9, 3.4);
      addBox(g, 0.18, 0.18, 0.18, mat(0xc4a060, { metalness: 0.5, roughness: 0.35, emissive: 0x6a4818, emissiveIntensity: 0.25 }), -6.4, 1.9, 3.4, false);
      const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.1, 6), mat(0x8a6a38, { metalness: 0.7, roughness: 0.3 }));
      chain.position.set(0, h - 0.7, 0.2);
      g.add(chain);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.035, 8, 16), mat(0xc4a060, { metalness: 0.65, roughness: 0.3, emissive: 0x6a4818, emissiveIntensity: 0.35 }));
      ring.rotation.x = Math.PI / 2;
      ring.position.set(0, h - 1.3, 0.2);
      g.add(ring);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const candle = new THREE.Mesh(
          new THREE.SphereGeometry(0.045, 8, 6),
          mat(0xffe0a0, { emissive: 0xffb060, emissiveIntensity: 1.6 })
        );
        candle.position.set(Math.cos(a) * 0.42, h - 1.22, 0.2 + Math.sin(a) * 0.42);
        g.add(candle);
      }
      addBox(g, w - 1.2, 0.14, 0.18, trim, 0, h - 0.22, -2.4, false);
      addBox(g, w - 1.2, 0.14, 0.18, trim, 0, h - 0.22, 2.2, false);
      addWindow(-w / 2 + 0.12, 2.4, 1);
      addWindow(w / 2 - 0.12, 2.4, -1);
    }
    if (index === 1) {
      addBox(g, 1.5, 0.03, d - 2.2, mat(0xffffff, { map: TEX.carpet, roughness: 0.95 }), 0, 0.03, 0, false);
      for (let z = -8; z <= 8; z += 4) {
        addBox(g, 0.08, 1.45, 1.1, trim, -w / 2 + 0.16, 2.35, z, false);
        addBox(g, 0.03, 1.22, 0.88, mat(0x3a2a22), -w / 2 + 0.21, 2.35, z, false);
        addBox(g, 0.02, 0.42, 0.28, mat(0x6a5a48), -w / 2 + 0.23, 2.48, z, false);
        addBox(g, 0.02, 0.28, 0.34, mat(0x2a221c), -w / 2 + 0.23, 2.12, z, false);
        addBox(g, 0.08, 1.45, 1.1, trim, w / 2 - 0.16, 2.35, z, false);
        addBox(g, 0.03, 1.22, 0.88, mat(0x32241c), w / 2 - 0.21, 2.35, z, false);
        addBox(g, 0.02, 0.42, 0.28, mat(0x5a4a3c), w / 2 - 0.23, 2.48, z, false);
        addBox(g, 0.02, 0.28, 0.34, mat(0x241c18), w / 2 - 0.23, 2.12, z, false);
      }
      addBox(g, 0.7, 0.9, 0.36, trim, -2.4, 0.45, 6.4);
      addBox(g, 0.7, 0.9, 0.36, trim, 2.4, 0.45, -6.2);
    }
    if (index === 2) {
      addBox(g, 4.8, 0.1, 1.9, mat(0x5a4030, { map: TEX.wood, roughness: 0.6 }), 0, 0.86, -1.2);
      addBox(g, 4.4, 0.03, 1.6, mat(0x6a2020, { roughness: 0.9 }), 0, 0.93, -1.2, false);
      [[-2.1, -0.5], [2.1, -0.5], [-2.1, -1.9], [2.1, -1.9]].forEach(([x, z]) => {
        addBox(g, 0.12, 0.82, 0.12, dark, x, 0.41, z);
      });
      [[-1.5, 0.3], [1.5, 0.3], [-1.5, -2.6], [1.5, -2.6]].forEach(([x, z]) => {
        addBox(g, 0.42, 0.08, 0.42, trim, x, 0.48, z);
        addBox(g, 0.08, 0.48, 0.08, dark, x, 0.24, z);
        addBox(g, 0.42, 0.5, 0.06, trim, x, 0.78, z + (z > -1 ? 0.18 : -0.18));
      });
      addWindow(-w / 2 + 0.12, -2.2, 1);
      addWindow(w / 2 - 0.12, -2.2, -1);
      [[-1.2, -1.2], [1.2, -1.2], [0, -0.7], [0, -1.7]].forEach(([x, z]) => {
        addBox(g, 0.22, 0.02, 0.22, mat(0xd8d0c0, { roughness: 0.4 }), x, 0.95, z, false);
      });
      addBox(g, 0.08, 0.28, 0.08, mat(0x3a1810, { roughness: 0.4 }), -0.6, 1.08, -1.2, false);
      addBox(g, 0.08, 0.28, 0.08, mat(0x3a1810, { roughness: 0.4 }), 0.6, 1.08, -1.2, false);
      addBox(g, 2.4, 1.1, 0.5, trim, 0, 0.55, -6.4);
      addBox(g, 2.2, 0.06, 0.42, dark, 0, 1.12, -6.4, false);
      const dineRing = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.03, 8, 16), mat(0xc4a060, { metalness: 0.6, roughness: 0.3, emissive: 0x6a4818, emissiveIntensity: 0.3 }));
      dineRing.rotation.x = Math.PI / 2;
      dineRing.position.set(0, h - 1.15, -1.2);
      g.add(dineRing);
      const dineChain = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.9, 6), mat(0x8a6a38, { metalness: 0.7, roughness: 0.3 }));
      dineChain.position.set(0, h - 0.6, -1.2);
      g.add(dineChain);
    }
    if (index === 3) {
      const metal = mat(0x6a7874, { metalness: 0.55, roughness: 0.35 });
      addBox(g, 2.3, 0.9, 0.85, metal, -3.5, 0.5, -2);
      addBox(g, 2.3, 0.9, 0.85, metal, 3.5, 0.5, -2);
      addBox(g, 1.15, 2.3, 0.7, metal, -4.4, 1.15, -5.4);
      addBox(g, 0.08, 0.08, 3.2, metal, 0, h - 0.45, -1.5, false);
      addBox(g, 0.1, 0.1, d - 2, metal, -w / 2 + 0.4, h - 0.35, 0, false);
      addBox(g, 0.1, 0.1, d - 2, metal, w / 2 - 0.4, h - 0.35, 0, false);
      addBox(g, 1.4, 0.08, 0.7, metal, 3.5, 1.0, -2, false);
      addBox(g, 0.7, 0.5, 0.08, mat(0x1a2824, { emissive: 0x226644, emissiveIntensity: 0.5 }), 3.5, 1.35, -1.62, false);
      const tank = new THREE.Mesh(
        new THREE.CylinderGeometry(0.38, 0.38, 1.5, 12),
        mat(0x88c8b0, { emissive: 0x226644, emissiveIntensity: 0.35, roughness: 0.2, metalness: 0.1 })
      );
      tank.position.set(4.3, 0.85, -4.6);
      tank.userData.surface = true;
      g.add(tank);
      addBox(g, 1.6, 1.8, 0.4, metal, -4.6, 1.0, 2.4);
      addBox(g, 1.4, 0.06, 0.32, dark, -4.6, 1.35, 2.4, false);
      addBox(g, 1.4, 0.06, 0.32, dark, -4.6, 0.75, 2.4, false);
    }
    if (index === 4) {
      addBox(g, 4.2, 0.08, 4.2, mat(0x4a1010, { roughness: 0.9 }), 0, 0.05, -5.2, false);
      [-6.2, 6.2].forEach((x) => {
        addBox(g, 0.7, 3.8, 0.7, trim, x, 1.9, -5.6);
        addBox(g, 0.9, 0.18, 0.9, trim, x, 0.1, -5.6, false);
      });
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.3, 0.04, 8, 24), mat(0x6a2020, { emissive: 0x401010, emissiveIntensity: 0.4 }));
      ring.rotation.x = Math.PI / 2;
      ring.position.set(0, 0.1, -5.2);
      g.add(ring);
      addBox(g, 1.6, 0.18, 1.4, trim, 0, 0.55, -7.4);
      addBox(g, 1.5, 1.5, 0.16, mat(0x3a1010, { roughness: 0.7 }), 0, 1.35, -8.05, false);
      addBox(g, 0.18, 1.1, 1.2, trim, -0.85, 1.05, -7.4);
      addBox(g, 0.18, 1.1, 1.2, trim, 0.85, 1.05, -7.4);
      [-5.4, 5.4].forEach((x) => {
        addBox(g, 0.08, 2.6, 0.9, mat(0x4a1010, { roughness: 0.85 }), x, 3.4, -8.6, false);
        addBox(g, 0.08, 0.7, 0.08, mat(0x8a6a38, { metalness: 0.6, roughness: 0.35 }), x, 1.3, -4.2, false);
        addBox(g, 0.22, 0.06, 0.22, mat(0xffe0a0, { emissive: 0xffb060, emissiveIntensity: 1.2 }), x, 1.68, -4.2, false);
      });
    }

    const lampColor = lab ? 0x88ffcc : 0xffb070;
    [[-w / 2 + 0.28, 2.5, -d / 4, 1], [w / 2 - 0.28, 2.5, -d / 4, -1], [-w / 2 + 0.28, 2.5, d / 4, 1], [w / 2 - 0.28, 2.5, d / 4, -1]].forEach((p) => {
      addSconce(g, p[0], p[1], p[2], lampColor, p[3]);
    });

    const fill = new THREE.PointLight(lab ? 0xb8ffe0 : 0xffd2a8, 1.85, 22, 1.2);
    fill.position.set(0, h * 0.55, 0);
    g.add(fill);

    g.position.z = def.originZ;
    g.visible = false;
    mansion.add(g);
    return g;
  }

  function buildCorridor(room) {
    const g = new THREE.Group();
    const fromZ = room.backZ;
    const toZ = room.corridorEndZ;
    const len = Math.abs(toZ - fromZ);
    const mid = (fromZ + toZ) / 2;
    const w = 3.3;
    const h = 3.8;
    const wall = mat(0xffffff, { map: TEX.paper, roughness: 0.9 });
    const floor = mat(0xffffff, { map: TEX.wood, roughness: 0.7 });
    const ceil = mat(0x241c16, { roughness: 0.92 });
    const trim = mat(0x6a4a32, { roughness: 0.55 });
    addBox(g, w, 0.16, len, floor, 0, -0.08, mid);
    addBox(g, 1.4, 0.03, len - 0.4, mat(0xffffff, { map: TEX.carpet, roughness: 0.95 }), 0, 0.02, mid, false);
    addBox(g, w, 0.14, len, ceil, 0, h, mid, false);
    addBox(g, 0.18, h, len, wall, -w / 2, h / 2, mid);
    addBox(g, 0.18, h, len, wall, w / 2, h / 2, mid);
    addBox(g, 0.08, 1.05, len - 0.2, mat(0x3a281c), -w / 2 + 0.12, 0.52, mid, false);
    addBox(g, 0.08, 1.05, len - 0.2, mat(0x3a281c), w / 2 - 0.12, 0.52, mid, false);
    addBox(g, 0.08, 0.1, len - 0.2, trim, -w / 2 + 0.12, 1.12, mid, false);
    addBox(g, 0.08, 0.1, len - 0.2, trim, w / 2 - 0.12, 1.12, mid, false);
    addBox(g, 0.08, 0.1, len - 0.2, trim, -w / 2 + 0.12, 0.06, mid, false);
    addBox(g, 0.08, 0.1, len - 0.2, trim, w / 2 - 0.12, 0.06, mid, false);
    addBox(g, w - 0.2, 0.1, 0.12, trim, 0, h - 0.16, mid, false);
    addSconce(g, -w / 2 + 0.22, 2.3, mid, 0xffb070, 1);
    addSconce(g, w / 2 - 0.22, 2.3, mid, 0xffb070, -1);
    g.visible = false;
    mansion.add(g);
    return g;
  }

  const roomGroups = rooms.map((r, i) => buildRoom(r, i));
  rooms.forEach((room, i) => {
    if (i < rooms.length - 1) corridorGroups.push(buildCorridor(room));
  });

  function makeZombie(typeName, x, z) {
    const spec = TYPES[typeName];
    const g = new THREE.Group();
    const looks = {
      shambler: { skin: 0x7d8a68, cloth: 0x3d2e24, pants: 0x2a221c, eye: 0xaa2200, headR: 0.145, torsoR: 0.2, torsoL: 0.38, armR: 0.058, upperArm: 0.26, lowerArm: 0.24, legR: 0.072, thigh: 0.34, shin: 0.32 },
      runner: { skin: 0xc2b8a0, cloth: 0x6a1c1c, pants: 0x2a1414, eye: 0xff4422, headR: 0.128, torsoR: 0.155, torsoL: 0.36, armR: 0.046, upperArm: 0.28, lowerArm: 0.28, legR: 0.056, thigh: 0.36, shin: 0.36 },
      crawler: { skin: 0x9a9458, cloth: 0x2c2818, pants: 0x242016, eye: 0xccaa22, headR: 0.132, torsoR: 0.17, torsoL: 0.4, armR: 0.05, upperArm: 0.22, lowerArm: 0.2, legR: 0.06, thigh: 0.18, shin: 0.16 },
      brute: { skin: 0x6e5c4c, cloth: 0x1c1816, pants: 0x141210, eye: 0xff2200, headR: 0.16, torsoR: 0.3, torsoL: 0.44, armR: 0.09, upperArm: 0.28, lowerArm: 0.26, legR: 0.1, thigh: 0.34, shin: 0.32 },
      boss: { skin: 0x4e3a34, cloth: 0x1a0c0c, pants: 0x100808, eye: 0xff2200, headR: 0.168, torsoR: 0.28, torsoL: 0.48, armR: 0.085, upperArm: 0.3, lowerArm: 0.28, legR: 0.1, thigh: 0.36, shin: 0.34 },
    };
    const look = looks[typeName] || looks.shambler;
    const skin = mat(look.skin, { roughness: 0.86, emissive: 0x1a140c, emissiveIntensity: 0.22 });
    const face = mat(0xffffff, { map: makeFaceTex(look, typeName), roughness: 0.78, emissive: 0x1a140c, emissiveIntensity: 0.2 });
    const cloth = mat(0xffffff, { map: makeClothTex(look.cloth), roughness: 0.78, emissive: 0x100c0a, emissiveIntensity: 0.14 });
    const pants = mat(0xffffff, { map: makeClothTex(look.pants), roughness: 0.82, emissive: 0x0c0a08, emissiveIntensity: 0.1 });
    const eye = mat(0x220000, { emissive: look.eye, emissiveIntensity: 2.1 });
    const hair = mat(0x1a1410, { roughness: 0.9 });
    const tooth = mat(0xd8d0b8, { roughness: 0.45 });
    const belt = mat(0x2a1c12, { roughness: 0.55, metalness: 0.15 });
    const crawl = !!spec.crawl;
    const bulky = typeName === "brute" || typeName === "boss";

    const hipY = crawl ? 0.42 : bulky ? 0.92 : 0.86;
    const torsoY = crawl ? 0.58 : bulky ? 1.28 : 1.2;
    const headY = crawl ? 1.08 : bulky ? 1.86 : typeName === "runner" ? 1.62 : 1.66;
    const headZ = crawl ? 0.42 : typeName === "runner" ? 0.12 : 0.04;

    const pelvis = addChar(g, new THREE.SphereGeometry(look.torsoR * 0.92, 10, 8), pants, 0, hipY, crawl ? -0.04 : 0, "body");
    pelvis.scale.set(1.15, 0.72, 0.85);
    const torso = addChar(
      g,
      new THREE.CapsuleGeometry(look.torsoR, look.torsoL, 5, 12),
      cloth,
      0,
      torsoY,
      crawl ? 0.06 : 0,
      "body"
    );
    torso.scale.set(1.22, 1, 0.72);
    if (crawl) torso.rotation.x = Math.PI / 2.15;
    else if (typeName === "shambler") torso.rotation.x = 0.14;
    else if (typeName === "runner") torso.rotation.x = 0.22;
    if (!crawl) {
      const belly = addChar(g, new THREE.SphereGeometry(look.torsoR * 0.72, 10, 8), cloth, 0, hipY + 0.16, 0.02, "body");
      belly.scale.set(1.02, 0.68, 0.74);
      addChar(g, new THREE.BoxGeometry(look.torsoR * 0.18, look.torsoL * 0.85, 0.02), cloth, 0, torsoY, look.torsoR * 0.72, "body");
      for (let i = 0; i < 4; i++) {
        addChar(g, new THREE.SphereGeometry(0.016, 6, 5), mat(0x8a7a58, { metalness: 0.4, roughness: 0.4 }), 0, torsoY + 0.16 - i * 0.1, look.torsoR * 0.76, "body");
      }
      addChar(g, new THREE.BoxGeometry(look.torsoR * 0.55, 0.08, 0.03), cloth, -look.torsoR * 0.28, torsoY + look.torsoL * 0.42, look.torsoR * 0.55, "body").rotation.z = 0.4;
      addChar(g, new THREE.BoxGeometry(look.torsoR * 0.55, 0.08, 0.03), cloth, look.torsoR * 0.28, torsoY + look.torsoL * 0.42, look.torsoR * 0.55, "body").rotation.z = -0.4;
    }

    addChar(g, new THREE.CylinderGeometry(look.headR * 0.38, look.headR * 0.46, 0.14, 8), skin, 0, headY - look.headR * 0.92, headZ - 0.02, "body");
    const head = addChar(g, new THREE.SphereGeometry(look.headR, 20, 16), face, 0, headY, headZ, "head");
    head.scale.set(0.9, 1.16, 0.94);
    head.rotation.y = -Math.PI / 2;

    const eyeY = headY + look.headR * 0.08;
    const eyeZ = headZ + look.headR * 0.74;
    const eyeSize = bulky ? 0.02 : 0.016;
    addChar(g, new THREE.SphereGeometry(eyeSize, 8, 6), eye, -look.headR * 0.26, eyeY, eyeZ, "head");
    addChar(g, new THREE.SphereGeometry(eyeSize, 8, 6), eye, look.headR * 0.26, eyeY, eyeZ, "head");
    addChar(g, new THREE.SphereGeometry(look.headR * 0.1, 8, 6), skin, 0, headY - 0.015, headZ + look.headR * 0.84, "head");
    const earL = addChar(g, new THREE.SphereGeometry(look.headR * 0.16, 8, 6), skin, -look.headR * 0.86, headY - 0.01, headZ, "head");
    const earR = addChar(g, new THREE.SphereGeometry(look.headR * 0.16, 8, 6), skin, look.headR * 0.86, headY - 0.01, headZ, "head");
    earL.scale.set(0.4, 1, 0.65);
    earR.scale.set(0.4, 1, 0.65);
    const jaw = addChar(g, new THREE.SphereGeometry(look.headR * 0.34, 8, 6), skin, 0, headY - look.headR * 0.58, headZ + look.headR * 0.18, "head");
    jaw.scale.set(0.98, 0.42, 0.78);
    addChar(g, new THREE.BoxGeometry(look.headR * 0.28, 0.018, 0.022), tooth, 0, headY - look.headR * 0.46, headZ + look.headR * 0.58, "head");

    if (!crawl) {
      addChar(g, new THREE.SphereGeometry(look.torsoR * 0.62, 8, 6), cloth, -look.torsoR * 1.22, torsoY + look.torsoL * 0.3, 0, "body");
      addChar(g, new THREE.SphereGeometry(look.torsoR * 0.62, 8, 6), cloth, look.torsoR * 1.22, torsoY + look.torsoL * 0.3, 0, "body");
      addChar(g, new THREE.TorusGeometry(look.torsoR * 0.62, 0.022, 6, 12), cloth, 0, torsoY + look.torsoL * 0.46, 0.02, "body").rotation.x = Math.PI / 2;
      addChar(g, new THREE.CylinderGeometry(look.torsoR * 1.05, look.torsoR * 1.08, 0.055, 12), belt, 0, hipY + 0.1, 0, "body");
      addChar(g, new THREE.BoxGeometry(0.05, 0.04, 0.03), mat(0x8a6a38, { metalness: 0.6, roughness: 0.35 }), 0, hipY + 0.1, look.torsoR * 0.95, "body");
    }

    if (typeName === "shambler") {
      addHair(g, hair, look.headR, headY, headZ, "messy");
      addChar(g, new THREE.BoxGeometry(look.torsoR * 1.7, look.torsoL * 0.95, 0.04), cloth, -look.torsoR * 0.85, torsoY - 0.02, 0.02, "body").rotation.y = 0.35;
      addChar(g, new THREE.BoxGeometry(look.torsoR * 1.7, look.torsoL * 0.95, 0.04), cloth, look.torsoR * 0.85, torsoY - 0.02, 0.02, "body").rotation.y = -0.35;
    } else if (typeName === "runner") {
      addHair(g, hair, look.headR, headY, headZ, "short");
    } else if (typeName === "crawler") {
      addHair(g, hair, look.headR, headY, headZ, "messy");
    } else if (typeName === "brute") {
      addHair(g, hair, look.headR, headY, headZ, "short");
      addChar(g, new THREE.BoxGeometry(look.headR * 1.5, 0.06, 0.1), skin, 0, headY + look.headR * 0.28, headZ + look.headR * 0.55, "head");
      addChar(g, new THREE.SphereGeometry(0.16, 8, 6), cloth, -0.34, torsoY + 0.22, 0, "body").scale.set(1.3, 0.7, 1);
      addChar(g, new THREE.SphereGeometry(0.16, 8, 6), cloth, 0.34, torsoY + 0.22, 0, "body").scale.set(1.3, 0.7, 1);
    } else if (typeName === "boss") {
      addHair(g, hair, look.headR, headY, headZ, "short");
      const hornL = addChar(g, new THREE.ConeGeometry(0.05, 0.34, 7), skin, -0.12, headY + 0.24, headZ - 0.02, "head");
      const hornR = addChar(g, new THREE.ConeGeometry(0.05, 0.34, 7), skin, 0.12, headY + 0.24, headZ - 0.02, "head");
      hornL.rotation.z = 0.45;
      hornR.rotation.z = -0.45;
      addChar(g, new THREE.SphereGeometry(0.18, 8, 6), cloth, -0.36, torsoY + 0.24, 0, "body").scale.set(1.35, 0.75, 1.05);
      addChar(g, new THREE.SphereGeometry(0.18, 8, 6), cloth, 0.36, torsoY + 0.24, 0, "body").scale.set(1.35, 0.75, 1.05);
      addChar(g, new THREE.TorusGeometry(0.2, 0.03, 8, 16), mat(0x6a2020, { emissive: 0x401010, emissiveIntensity: 0.5 }), 0, torsoY + 0.02, 0.18, "body");
    }

    const armY = crawl ? 0.58 : bulky ? 1.44 : 1.36;
    const armZ = crawl ? 0.34 : typeName === "shambler" ? 0.12 : 0.05;
    const armSpread = bulky ? 0.42 : 0.3;
    const sleeve = typeName === "brute" ? skin : cloth;
    const armLimbL = addJointLimb(g, sleeve, skin, -armSpread, armY, armZ, look.armR * 1.05, look.upperArm, look.armR * 0.88, look.lowerArm, "body");
    const armLimbR = addJointLimb(g, sleeve, skin, armSpread, armY, armZ, look.armR * 1.05, look.upperArm, look.armR * 0.88, look.lowerArm, "body");
    const armL = armLimbL.root;
    const armR = armLimbR.root;
    addHand(armLimbL.joint, skin, look.armR, look.lowerArm + look.armR);
    addHand(armLimbR.joint, skin, look.armR, look.lowerArm + look.armR);
    armLimbL.joint.rotation.x = crawl ? -0.55 : -0.28;
    armLimbR.joint.rotation.x = crawl ? -0.55 : -0.28;
    if (typeName === "shambler" || crawl) {
      armL.rotation.x = crawl ? -1.15 : -0.85;
      armR.rotation.x = crawl ? -1.15 : -0.85;
    } else if (typeName === "runner") {
      armL.rotation.x = -0.35;
      armR.rotation.x = -0.35;
    }

    const legSpread = bulky ? 0.16 : 0.11;
    const legY = crawl ? 0.34 : hipY;
    const legZ = crawl ? -0.28 : 0;
    const legLimbL = addJointLimb(g, pants, pants, -legSpread, legY, legZ, look.legR * 1.08, look.thigh, look.legR * 0.9, look.shin, "body");
    const legLimbR = addJointLimb(g, pants, pants, legSpread, legY, legZ, look.legR * 1.08, look.thigh, look.legR * 0.9, look.shin, "body");
    const legL = legLimbL.root;
    const legR = legLimbR.root;
    const shoeMat = mat(0x1a1410, { roughness: 0.62 });
    [legLimbL, legLimbR].forEach((leg) => {
      const shoe = new THREE.Mesh(new THREE.BoxGeometry(look.legR * 2.1, look.legR * 0.7, look.legR * 3.1), shoeMat);
      shoe.position.set(0, -(look.shin + look.legR * 1.15), look.legR * 0.55);
      shoe.userData.part = "body";
      leg.joint.add(shoe);
      leg.joint.rotation.x = crawl ? 0.35 : 0.08;
    });
    if (crawl) {
      legL.rotation.x = 0.85;
      legR.rotation.x = 0.85;
    }

    if (spec.boss) {
      const core = new THREE.Mesh(
        new THREE.SphereGeometry(0.15, 12, 10),
        mat(0x330000, { emissive: 0xff3300, emissiveIntensity: 2.6 })
      );
      core.position.set(0, 1.28, 0.24);
      core.userData.part = "weak";
      g.add(core);
      g.userData.core = core;
    }

    g.scale.setScalar(spec.scale);
    g.position.set(x, 0, z);
    g.userData = {
      ...g.userData,
      type: typeName,
      spec,
      hp: spec.hp,
      maxHp: spec.hp,
      dead: false,
      dying: 0,
      attackCd: 0,
      walk: Math.random() * 10,
      groan: 1 + Math.random() * 3,
      hitFlash: 0,
      armL,
      armR,
      legL,
      legR,
      elbowL: armLimbL.joint,
      elbowR: armLimbR.joint,
      kneeL: legLimbL.joint,
      kneeR: legLimbR.joint,
      head,
      skin,
      face,
      cloth,
      pants,
    };
    scene.add(g);
    enemies.push(g);
    return g;
  }

  function makePickup(kind, x, z) {
    const g = new THREE.Group();
    if (kind === "herb") {
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.02, 0.18, 6), mat(0x2a5a28, { roughness: 0.8 }));
      stem.position.y = -0.04;
      g.add(stem);
      for (let i = 0; i < 5; i++) {
        const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), mat(0x2f7a32, { emissive: 0x114411, emissiveIntensity: 0.55 }));
        const a = (i / 5) * Math.PI * 2;
        leaf.scale.set(1.3, 0.28, 0.7);
        leaf.position.set(Math.cos(a) * 0.08, 0.04, Math.sin(a) * 0.08);
        leaf.rotation.z = Math.cos(a) * 0.5;
        g.add(leaf);
      }
    } else {
      addBox(g, 0.3, 0.16, 0.2, mat(0x6a5428, { metalness: 0.35, roughness: 0.45 }), 0, 0, 0, false);
      addBox(g, 0.22, 0.04, 0.14, mat(0xc4a060, { metalness: 0.5, roughness: 0.35 }), 0, 0.1, 0, false);
    }
    g.position.set(x, 0.35, z);
    g.userData = { kind, taken: false };
    g.traverse((o) => {
      if (o.isMesh) o.userData.pickup = g;
    });
    scene.add(g);
    pickups.push(g);
  }

  function worldNormal(hit) {
    return hit.face.normal.clone().transformDirection(hit.object.matrixWorld).normalize();
  }

  function visibleSurfaces() {
    const list = [];
    mansion.traverse((obj) => {
      if (!obj.isMesh || !obj.userData.surface) return;
      let node = obj;
      while (node) {
        if (!node.visible) return;
        node = node.parent;
      }
      list.push(obj);
    });
    return list;
  }

  function muzzlePoint() {
    const origin = camera.position.clone();
    const dir = new THREE.Vector3();
    camera.getWorldDirection(dir);
    const right = new THREE.Vector3().crossVectors(dir, camera.up).normalize();
    origin.addScaledVector(dir, 0.45);
    origin.addScaledVector(right, 0.12);
    origin.y -= 0.08;
    return origin;
  }

  function addTracer(to) {
    const from = muzzlePoint();
    const geom = new THREE.BufferGeometry().setFromPoints([from, to.clone()]);
    const line = new THREE.Line(
      geom,
      new THREE.LineBasicMaterial({ color: 0xffe2a8, transparent: true, opacity: 0.95 })
    );
    scene.add(line);
    tracers.push({ line, life: 0.16 });

    const bolt = new THREE.Mesh(
      new THREE.SphereGeometry(0.035, 6, 6),
      new THREE.MeshBasicMaterial({ color: 0xfff1c2 })
    );
    bolt.position.copy(from);
    scene.add(bolt);
    tracers.push({
      line: bolt,
      life: 0.14,
      bolt: true,
      from: from.clone(),
      to: to.clone(),
      age: 0,
    });
  }

  function addBulletHole(hit) {
    const normal = worldNormal(hit);
    const canvasHole = document.createElement("canvas");
    canvasHole.width = 64;
    canvasHole.height = 64;
    const ctx = canvasHole.getContext("2d");
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 28);
    g.addColorStop(0, "rgba(12,8,6,0.95)");
    g.addColorStop(0.28, "rgba(28,18,12,0.9)");
    g.addColorStop(0.55, "rgba(70,52,38,0.55)");
    g.addColorStop(1, "rgba(70,52,38,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    ctx.strokeStyle = "rgba(20,12,8,0.7)";
    ctx.lineWidth = 2;
    for (let i = 0; i < 5; i++) {
      const a = (Math.PI * 2 * i) / 5 + Math.random();
      ctx.beginPath();
      ctx.moveTo(32, 32);
      ctx.lineTo(32 + Math.cos(a) * (16 + Math.random() * 10), 32 + Math.sin(a) * (16 + Math.random() * 10));
      ctx.stroke();
    }
    const tex = new THREE.CanvasTexture(canvasHole);
    const material = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      opacity: 1,
    });
    const hole = new THREE.Mesh(new THREE.CircleGeometry(0.13, 16), material);
    hole.position.copy(hit.point).addScaledVector(normal, 0.018);
    hole.lookAt(hole.position.clone().add(normal));
    scene.add(hole);

    const dent = new THREE.Mesh(
      new THREE.SphereGeometry(0.07, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0x1a120e, transparent: true, opacity: 0.85 })
    );
    dent.position.copy(hit.point).addScaledVector(normal, -0.02);
    dent.scale.set(1.3, 1.3, 0.45);
    dent.lookAt(dent.position.clone().add(normal));
    scene.add(dent);

    decals.push({ hole, dent, life: HOLE_LIFE, max: HOLE_LIFE });
    spawnBurst(hit.point, 0x8a7058, 7);
  }

  function clearShotMarks() {
    tracers.splice(0).forEach((t) => scene.remove(t.line));
    decals.splice(0).forEach((d) => {
      scene.remove(d.hole);
      scene.remove(d.dent);
    });
  }

  function spawnBurst(pos, color, n = 10) {
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(
        new THREE.SphereGeometry(0.035 + Math.random() * 0.03, 6, 6),
        new THREE.MeshBasicMaterial({ color })
      );
      m.position.copy(pos);
      scene.add(m);
      particles.push({
        mesh: m,
        vel: new THREE.Vector3((Math.random() - 0.5) * 2.4, Math.random() * 2.2, (Math.random() - 0.5) * 2.4),
        life: 0.35 + Math.random() * 0.3,
      });
    }
  }

  function setMessage(text, time = 2.2) {
    state.message = text;
    state.messageTimer = time;
  }

  function resetGame() {
    enemies.splice(0).forEach((e) => scene.remove(e));
    pickups.splice(0).forEach((p) => scene.remove(p));
    particles.splice(0).forEach((p) => scene.remove(p.mesh));
    clearShotMarks();
    document.body.classList.add("playing");
    Object.assign(state, {
      mode: "play",
      hp: MAX_HP,
      score: 0,
      kills: 0,
      shots: 0,
      hits: 0,
      combo: 0,
      comboTimer: 0,
      roomIndex: 0,
      advancing: true,
      waitClear: false,
      invuln: 0,
      shake: 0,
      flash: 0,
      hurt: 0,
      qte: null,
      cleared: false,
    });
    titleEl.classList.remove("visible");
    pauseEl.classList.remove("visible");
    endEl.classList.remove("visible");
    enterRoom(0);
    audio.droneStart();
    setMessage("マウスで照準　クリックで射撃", 2.8);
  }

  function refreshLights() {
    lights.length = 0;
    const collect = (group) => {
      if (!group.visible) return;
      group.traverse((obj) => {
        if (obj.isPointLight) {
          lights.push({ light: obj, base: obj.intensity, phase: Math.random() * 8, bulb: null });
        }
      });
    };
    roomGroups.forEach(collect);
    corridorGroups.forEach(collect);
  }

  function showSpan(index, withNext) {
    roomGroups.forEach((g, i) => {
      g.visible = i === index || i === index - 1 || (withNext && i === index + 1);
    });
    corridorGroups.forEach((g, i) => {
      g.visible = i === index || i === index - 1 || (withNext && i === index);
    });
    refreshLights();
  }

  function setDoorOpen(index, amount) {
    const group = roomGroups[index];
    if (!group) return;
    group.userData.doorOpen = amount;
    [group.userData.backDoor, group.userData.frontDoor].forEach((door) => {
      if (!door) return;
      door.position.y = 1.42 + amount * 2.7;
      door.visible = amount < 0.98;
    });
  }

  function startWalk(points, onDone) {
    walkPath = points.map((p) => p.clone());
    walkIndex = 0;
    walkDist = 0;
    walkDone = onDone;
    state.advancing = true;
    stepTimer = 0;
  }

  function beginRoomFight(index) {
    currentRoom = rooms[index];
    state.roomIndex = index;
    roomWave = 0;
    state.waitClear = true;
    state.advancing = false;
    lookTarget.copy(worldPoint(currentRoom, currentRoom.look));
    showSpan(index, false);
    setDoorOpen(index, 0);
    if (index > 0) setDoorOpen(index, 0);
    spawnWave();
    setMessage(currentRoom.name, 2.2);
  }

  function enterRoom(index) {
    enemies.splice(0).forEach((e) => scene.remove(e));
    pickups.splice(0).forEach((p) => scene.remove(p));
    currentRoom = rooms[index];
    state.roomIndex = index;
    state.waitClear = false;
    roomWave = 0;
    showSpan(index, false);
    setDoorOpen(index, 0);
    currentRoom.pickups.forEach((p) => makePickup(p.kind, p.x, p.z + currentRoom.originZ));
    const enter = worldPoint(currentRoom, currentRoom.enter);
    const fight = worldPoint(currentRoom, currentRoom.fight);
    camera.position.copy(enter);
    lookTarget.copy(worldPoint(currentRoom, currentRoom.look));
    camera.lookAt(lookTarget);
    startWalk([enter, fight], () => beginRoomFight(index));
    setMessage(currentRoom.name, 2.2);
  }

  function beginTransition() {
    const index = state.roomIndex;
    if (index >= rooms.length - 1) {
      setMessage("脱出", 1.4);
      startWalk([camera.position.clone(), worldPoint(currentRoom, currentRoom.exit)], () => endGame(true));
      return;
    }
    const next = rooms[index + 1];
    enemies.splice(0).forEach((e) => scene.remove(e));
    pickups.splice(0).forEach((p) => scene.remove(p));
    next.pickups.forEach((p) => makePickup(p.kind, p.x, p.z + next.originZ));
    showSpan(index, true);
    setDoorOpen(index, 1);
    setDoorOpen(index + 1, 1);
    audio.door();
    const exit = worldPoint(currentRoom, currentRoom.exit);
    const corridorMid = new THREE.Vector3(0, currentRoom.exit.y, (currentRoom.backZ + currentRoom.corridorEndZ) / 2);
    const nextEnter = worldPoint(next, next.enter);
    const nextFight = worldPoint(next, next.fight);
    lookTarget.copy(worldPoint(next, next.look));
    setMessage("進行", 1.4);
    startWalk([camera.position.clone(), exit, corridorMid, nextEnter, nextFight], () => {
      setDoorOpen(index, 0);
      beginRoomFight(index + 1);
    });
  }

  function spawnWave() {
    const wave = currentRoom.waves[roomWave];
    if (!wave) return;
    wave.forEach((e) => makeZombie(e.type, e.x, e.z + currentRoom.originZ));
    roomWave += 1;
    audio.groan();
    if (wave.some((e) => e.type === "boss")) setMessage("館の主", 2.4);
  }

  function livingEnemies() {
    return enemies.filter((e) => !e.userData.dead);
  }

  function canvasPoint(ev) {
    const r = canvas.getBoundingClientRect();
    return { x: ev.clientX - r.left, y: ev.clientY - r.top, inside: ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top && ev.clientY <= r.bottom };
  }

  function pointerNdc(ev) {
    const r = canvas.getBoundingClientRect();
    ndc.x = ((ev.clientX - r.left) / r.width) * 2 - 1;
    ndc.y = -((ev.clientY - r.top) / r.height) * 2 + 1;
  }

  function shoot(ev) {
    state.shots += 1;
    audio.shot();
    state.flash = 0.08;
    state.shake = Math.max(state.shake, 0.12);
    muzzleLight.intensity = 4;
    muzzleLight.position.copy(camera.position);

    pointerNdc(ev);
    raycaster.setFromCamera(ndc, camera);
    const enemyMeshes = [];
    livingEnemies().forEach((e) => e.traverse((o) => { if (o.isMesh) enemyMeshes.push(o); }));
    const pickupMeshes = [];
    pickups.filter((p) => !p.userData.taken).forEach((p) => p.traverse((o) => { if (o.isMesh) pickupMeshes.push(o); }));
    const hits = raycaster.intersectObjects([...enemyMeshes, ...pickupMeshes, ...visibleSurfaces()], false);
    const aimPoint = hits.length
      ? hits[0].point.clone()
      : raycaster.ray.origin.clone().addScaledVector(raycaster.ray.direction, 28);
    addTracer(aimPoint);

    if (!hits.length) {
      state.combo = 0;
      return;
    }

    const hit = hits[0];
    let obj = hit.object;
    let zombie = null;
    while (obj) {
      if (enemies.includes(obj)) {
        zombie = obj;
        break;
      }
      obj = obj.parent;
    }
    if (zombie && !zombie.userData.dead) {
      // resolved below
    } else if (hit.object.userData.pickup) {
      collectPickup(hit.object.userData.pickup);
      state.hits += 1;
      return;
    } else if (hit.object.userData.surface) {
      addBulletHole(hit);
      audio.wallHit();
      state.combo = 0;
      return;
    } else {
      return;
    }
    if (!zombie || zombie.userData.dead) return;

    state.hits += 1;
    const part = hit.object.userData.part;
    let dmg = 1;
    let head = false;
    if (part === "head") {
      dmg = zombie.userData.spec.boss ? 3 : 99;
      head = true;
    } else if (part === "weak") {
      dmg = 4;
      head = true;
    }
    zombie.userData.hp -= dmg;
    zombie.userData.hitFlash = 0.12;
    spawnBurst(hit.point, head ? 0xaa1111 : 0x661111, head ? 16 : 8);
    audio.hit(head);
    state.combo += 1;
    state.comboTimer = 2.2;
    const add = (head ? 80 : 30) + state.combo * 5;
    state.score += add;
    if (head) setMessage(part === "weak" ? "CORE HIT" : "HEADSHOT", 0.8);

    if (zombie.userData.hp <= 0) killZombie(zombie);
  }

  function collectPickup(p) {
    if (p.userData.taken) return;
    p.userData.taken = true;
    p.visible = false;
    audio.pickup();
    if (p.userData.kind === "herb") {
      state.hp = Math.min(MAX_HP, state.hp + 35);
      setMessage("薬草　体力回復", 1.4);
    } else {
      state.score += 150;
      setMessage("弾薬箱　スコア加算", 1.4);
    }
    state.score += 50;
  }

  function killZombie(z) {
    z.userData.dead = true;
    z.userData.dying = 0.9;
    state.kills += 1;
    state.score += z.userData.spec.score;
    spawnBurst(z.position.clone().add(new THREE.Vector3(0, 1, 0)), 0x550808, 18);
  }

  function damagePlayer(amount) {
    if (state.invuln > 0 || state.mode !== "play") return;
    state.hp -= amount;
    state.invuln = 0.7;
    state.hurt = 0.45;
    state.shake = 0.35;
    audio.hurt();
    if (state.hp <= 0) {
      state.hp = 0;
      endGame(false);
    }
  }

  function startQte(zombie) {
    if (state.qte) return;
    state.qte = { zombie, time: zombie.userData.spec.boss ? 1.5 : 1.15 };
    setMessage("振り払え　クリック", 1.15);
  }

  function resolveQte(success) {
    if (!state.qte) return;
    const z = state.qte.zombie;
    state.qte = null;
    if (success) {
      z.position.z -= 1.6;
      z.userData.attackCd = 1.4;
      state.score += 40;
      setMessage("振り払った", 0.8);
    } else {
      damagePlayer(z.userData.spec.damage);
      z.userData.attackCd = 1.1;
    }
  }

  function endGame(cleared) {
    state.mode = "end";
    state.cleared = cleared;
    const acc = state.shots ? Math.round((state.hits / state.shots) * 100) : 0;
    let rank = "D";
    if (cleared && state.score > 9000 && acc >= 70) rank = "S";
    else if (cleared && state.score > 7000) rank = "A";
    else if (cleared && state.score > 5000) rank = "B";
    else if (cleared) rank = "C";
    document.getElementById("end-eyebrow").textContent = cleared ? "MISSION CLEAR" : "YOU DIED";
    document.getElementById("end-title").textContent = cleared ? "生還" : "GAME OVER";
    document.getElementById("end-copy").textContent = cleared
      ? "黒館を撃ち抜けた。まだ館は、次の侵入者を待っている。"
      : "館の闇に呑まれた。照準を切らすな。";
    document.getElementById("end-score").textContent = String(state.score);
    document.getElementById("end-kills").textContent = String(state.kills);
    document.getElementById("end-acc").textContent = acc + "%";
    document.getElementById("end-rank").textContent = rank;
    endEl.classList.add("visible");
    document.body.classList.remove("playing");
  }

  function updateCamera(dt) {
    if (!currentRoom) return;
    if (state.advancing && walkPath.length > 1) {
      let remaining = WALK_SPEED * dt;
      while (remaining > 0 && walkIndex < walkPath.length - 1) {
        const a = walkPath[walkIndex];
        const b = walkPath[walkIndex + 1];
        const seg = Math.max(0.0001, a.distanceTo(b));
        const left = seg - walkDist;
        if (remaining < left) {
          walkDist += remaining;
          remaining = 0;
        } else {
          remaining -= left;
          walkIndex += 1;
          walkDist = 0;
        }
      }
      const done = walkIndex >= walkPath.length - 1;
      const a = walkPath[Math.min(walkIndex, walkPath.length - 2)];
      const b = walkPath[Math.min(walkIndex + 1, walkPath.length - 1)];
      const seg = Math.max(0.0001, a.distanceTo(b));
      const t = done ? 1 : Math.min(1, walkDist / seg);
      camera.position.lerpVectors(a, b, t);
      bob += dt * 8.5;
      camera.position.y += Math.sin(bob) * 0.05;
      camera.position.x += Math.sin(bob * 0.5) * 0.02;
      const ahead = camera.position.clone();
      ahead.z -= 4.5;
      ahead.y = lookTarget.y;
      lookTarget.lerp(ahead, 0.08);
      stepTimer -= dt;
      if (stepTimer <= 0) {
        audio.footstep();
        stepTimer = 0.42;
      }
      if (done) {
        state.advancing = false;
        const finish = walkDone;
        walkDone = null;
        if (finish) finish();
      }
    } else {
      camera.position.y = currentRoom.fight.y + Math.sin(performance.now() / 700) * 0.012;
      lookTarget.lerp(worldPoint(currentRoom, currentRoom.look), 0.08);
    }

    const look = lookTarget.clone();
    if (state.shake > 0) {
      camera.position.x += (Math.random() - 0.5) * state.shake * 0.15;
      camera.position.y += (Math.random() - 0.5) * state.shake * 0.12;
    }
    camera.lookAt(look);
  }

  function updateEnemies(dt) {
    for (const z of enemies) {
      const u = z.userData;
      if (u.dead) {
        u.dying -= dt;
        z.rotation.x = Math.min(Math.PI / 2, z.rotation.x + dt * 2.4);
        z.position.y = Math.max(-0.2, z.position.y - dt * 0.4);
        if (u.dying <= 0) z.visible = false;
        continue;
      }

      u.walk += dt * (u.spec.speed * 4.2);
      u.attackCd = Math.max(0, u.attackCd - dt);
      u.hitFlash = Math.max(0, u.hitFlash - dt);
      u.groan -= dt;
      if (u.groan <= 0) {
        u.groan = 2.5 + Math.random() * 3;
        if (z.position.distanceTo(camera.position) < 10) audio.groan();
      }

      if (u.hitFlash > 0) {
        u.skin.emissive.setRGB(0.7, 0.05, 0.05);
        if (u.face) u.face.emissive.setRGB(0.7, 0.05, 0.05);
        u.cloth.emissive.setRGB(0.35, 0.02, 0.02);
        if (u.pants) u.pants.emissive.setRGB(0.28, 0.02, 0.02);
      } else {
        u.skin.emissive.setRGB(0.1, 0.08, 0.05);
        if (u.face) u.face.emissive.setRGB(0.1, 0.08, 0.05);
        u.cloth.emissive.setRGB(0.06, 0.05, 0.04);
        if (u.pants) u.pants.emissive.setRGB(0.05, 0.04, 0.03);
      }

      const target = camera.position;
      const dx = target.x - z.position.x;
      const dz = target.z - z.position.z;
      const dist = Math.hypot(dx, dz);
      z.rotation.y = Math.atan2(dx, dz);

      const swinging = Math.sin(u.walk);
      const restArm = u.type === "crawler" ? -1.15 : u.type === "shambler" ? -0.85 : u.type === "runner" ? -0.35 : 0;
      const restLeg = u.type === "crawler" ? 0.85 : 0;
      const restElbow = u.type === "crawler" ? -0.55 : -0.28;
      const restKnee = u.type === "crawler" ? 0.35 : 0.08;
      u.armL.rotation.x = restArm + swinging * 0.42;
      u.armR.rotation.x = restArm - swinging * 0.42;
      u.legL.rotation.x = restLeg - swinging * 0.38;
      u.legR.rotation.x = restLeg + swinging * 0.38;
      if (u.elbowL) {
        u.elbowL.rotation.x = restElbow - Math.abs(swinging) * 0.18;
        u.elbowR.rotation.x = restElbow - Math.abs(swinging) * 0.18;
        u.kneeL.rotation.x = restKnee + Math.max(0, -swinging) * 0.5;
        u.kneeR.rotation.x = restKnee + Math.max(0, swinging) * 0.5;
      }
      if (u.core) u.core.scale.setScalar(1 + Math.sin(performance.now() / 180) * 0.12);

      if (state.qte && state.qte.zombie === z) continue;

      if (dist > u.spec.reach) {
        z.position.x += (dx / dist) * u.spec.speed * dt;
        z.position.z += (dz / dist) * u.spec.speed * dt;
      } else if (u.attackCd <= 0 && state.waitClear) {
        startQte(z);
      }
    }
  }

  function updateWorld(dt) {
    lights.forEach((L) => {
      L.phase += dt;
      const flicker = 0.82 + Math.sin(L.phase * 9.0) * 0.08 + (Math.random() < 0.02 ? -0.35 : 0);
      L.light.intensity = L.base * flicker;
    });

    pickups.forEach((p) => {
      if (!p.userData.taken) {
        p.rotation.y += dt * 1.4;
        p.position.y = 0.35 + Math.sin(performance.now() / 300 + p.position.x) * 0.06;
      }
    });

    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= dt;
      p.vel.y -= 4 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      if (p.life <= 0) {
        scene.remove(p.mesh);
        particles.splice(i, 1);
      }
    }

    for (let i = tracers.length - 1; i >= 0; i--) {
      const t = tracers[i];
      t.life -= dt;
      if (t.bolt) {
        t.age += dt;
        const u = Math.min(1, t.age / 0.14);
        t.line.position.lerpVectors(t.from, t.to, u);
      } else if (t.line.material) {
        t.line.material.opacity = Math.max(0, t.life / 0.16);
      }
      if (t.life <= 0) {
        scene.remove(t.line);
        tracers.splice(i, 1);
      }
    }

    for (let i = decals.length - 1; i >= 0; i--) {
      const d = decals[i];
      d.life -= dt;
      const fade = Math.max(0, Math.min(1, d.life / 1.4));
      d.hole.material.opacity = fade;
      d.dent.material.opacity = 0.85 * fade;
      const dentScale = 0.35 + 0.65 * fade;
      d.dent.scale.set(1.3 * dentScale, 1.3 * dentScale, 0.45 * dentScale);
      if (d.life <= 0) {
        scene.remove(d.hole);
        scene.remove(d.dent);
        decals.splice(i, 1);
      }
    }

    muzzleLight.intensity = Math.max(0, muzzleLight.intensity - dt * 28);
    state.flash = Math.max(0, state.flash - dt);
    state.hurt = Math.max(0, state.hurt - dt);
    state.shake = Math.max(0, state.shake - dt * 1.6);
    state.invuln = Math.max(0, state.invuln - dt);
    state.messageTimer = Math.max(0, state.messageTimer - dt);
    state.comboTimer = Math.max(0, state.comboTimer - dt);
    if (state.comboTimer <= 0) state.combo = 0;

    if (state.qte) {
      state.qte.time -= dt;
      if (state.qte.time <= 0) resolveQte(false);
    }

    if (state.waitClear && livingEnemies().length === 0 && !state.advancing) {
      if (roomWave < currentRoom.waves.length) {
        spawnWave();
      } else {
        state.waitClear = false;
        beginTransition();
      }
    }
  }

  function drawHud() {
    const w = hud.clientWidth;
    const h = hud.clientHeight;
    hudCtx.clearRect(0, 0, w, h);

    if (state.flash > 0) {
      hudCtx.fillStyle = `rgba(255, 220, 160, ${state.flash * 2.4})`;
      hudCtx.fillRect(0, 0, w, h);
    }
    if (state.hurt > 0) {
      hudCtx.fillStyle = `rgba(120, 0, 0, ${state.hurt * 0.7})`;
      hudCtx.fillRect(0, 0, w, h);
    }

    const vg = hudCtx.createRadialGradient(w / 2, h / 2, h * 0.2, w / 2, h / 2, h * 0.78);
    vg.addColorStop(0, "rgba(0,0,0,0)");
    vg.addColorStop(1, "rgba(0,0,0,0.55)");
    hudCtx.fillStyle = vg;
    hudCtx.fillRect(0, 0, w, h);

    if (state.mode === "title") {
      drawCrosshair(w, h, false, false);
      return;
    }

    hudCtx.fillStyle = "rgba(0,0,0,0.45)";
    hudCtx.fillRect(18, 16, 220, 54);
    hudCtx.fillStyle = "#c9b48a";
    hudCtx.font = "12px Yu Gothic, sans-serif";
    hudCtx.fillText("体力", 28, 34);
    hudCtx.fillStyle = "#2a1a14";
    hudCtx.fillRect(28, 42, 190, 14);
    const hpRatio = state.hp / MAX_HP;
    hudCtx.fillStyle = hpRatio > 0.5 ? "#3f8a3a" : hpRatio > 0.25 ? "#b08920" : "#a02020";
    hudCtx.fillRect(28, 42, 190 * hpRatio, 14);

    hudCtx.fillStyle = "rgba(0,0,0,0.45)";
    hudCtx.fillRect(w - 210, 16, 192, 54);
    hudCtx.fillStyle = "#c9b48a";
    hudCtx.fillText("SCORE", w - 198, 34);
    hudCtx.font = "22px Yu Gothic, sans-serif";
    hudCtx.fillStyle = "#f0e2c8";
    hudCtx.fillText(String(state.score).padStart(7, "0"), w - 198, 58);

    hudCtx.font = "13px Yu Gothic, sans-serif";
    hudCtx.fillStyle = "#c9b48a";
    hudCtx.fillText(currentRoom ? currentRoom.name : "", 20, h - 22);
    hudCtx.fillText("弾 ∞", w - 80, h - 22);
    if (state.combo > 1) {
      hudCtx.fillStyle = "#e8dcc4";
      hudCtx.fillText(`${state.combo} COMBO`, w / 2 - 36, 36);
    }

    if (state.messageTimer > 0) {
      hudCtx.font = "22px Yu Mincho, serif";
      hudCtx.fillStyle = `rgba(240,226,200,${Math.min(1, state.messageTimer)})`;
      hudCtx.textAlign = "center";
      hudCtx.fillText(state.message, w / 2, h * 0.18);
      hudCtx.textAlign = "left";
    }

    if (state.qte) {
      hudCtx.strokeStyle = "#e8dcc4";
      hudCtx.lineWidth = 3;
      hudCtx.beginPath();
      hudCtx.arc(w / 2, h / 2 + 70, 28, 0, Math.PI * 2);
      hudCtx.stroke();
      hudCtx.fillStyle = "#f0e2c8";
      hudCtx.font = "14px Yu Gothic, sans-serif";
      hudCtx.textAlign = "center";
      hudCtx.fillText("CLICK", w / 2, h / 2 + 75);
      hudCtx.textAlign = "left";
    }

    let onTarget = false;
    let weak = false;
    if (state.mode === "play") {
      pointerNdc({ clientX: mouse.x, clientY: mouse.y });
      raycaster.setFromCamera(ndc, camera);
      const meshes = [];
      livingEnemies().forEach((e) => e.traverse((o) => { if (o.isMesh) meshes.push(o); }));
      pickups.filter((p) => !p.userData.taken).forEach((p) => p.traverse((o) => { if (o.isMesh) meshes.push(o); }));
      const hits = raycaster.intersectObjects(meshes, false);
      if (hits.length) {
        onTarget = true;
        const part = hits[0].object.userData.part;
        weak = part === "head" || part === "weak";
      }
    }
    drawCrosshair(w, h, onTarget, weak);
  }

  function drawCrosshair(w, h, onTarget, weak) {
    const r = canvas.getBoundingClientRect();
    const cx = mouse.x - r.left;
    const cy = mouse.y - r.top;
    hudCtx.beginPath();
    hudCtx.strokeStyle = "#d8c39a";
    hudCtx.lineWidth = 3;
    hudCtx.arc(cx, cy, 18, 0, Math.PI * 2);
    hudCtx.stroke();
    hudCtx.strokeStyle = weak ? "#ffefb0" : onTarget ? "#f2f2f2" : "#d23a3a";
    hudCtx.lineWidth = 1.5;
    const s = weak ? 7 : 11;
    hudCtx.beginPath();
    hudCtx.moveTo(cx - s, cy);
    hudCtx.lineTo(cx - 3, cy);
    hudCtx.moveTo(cx + 3, cy);
    hudCtx.lineTo(cx + s, cy);
    hudCtx.moveTo(cx, cy - s);
    hudCtx.lineTo(cx, cy - 3);
    hudCtx.moveTo(cx, cy + 3);
    hudCtx.lineTo(cx, cy + s);
    hudCtx.stroke();
    hudCtx.fillStyle = weak ? "#ffe08a" : "#d23a3a";
    hudCtx.beginPath();
    hudCtx.arc(cx, cy, weak ? 1.6 : 2.1, 0, Math.PI * 2);
    hudCtx.fill();
  }

  function tick() {
    try {
      const dt = Math.min(0.2, clock.getDelta());
      if (state.mode === "play") {
        updateCamera(dt);
        updateEnemies(dt);
        updateWorld(dt);
      } else if (currentRoom) {
        camera.lookAt(lookTarget);
      }
      renderer.render(scene, camera);
      drawHud();
    } catch (err) {
      window.__kurokanError = String(err && err.stack ? err.stack : err);
    }
    requestAnimationFrame(tick);
  }

  function onPointer(ev) {
    mouse.x = ev.clientX;
    mouse.y = ev.clientY;
  }

  window.addEventListener("mousemove", onPointer);
  window.addEventListener("resize", resize);

  window.addEventListener("mousedown", (ev) => {
    audio.unlock();
    onPointer(ev);
    if (ev.button !== 0) return;

    if (state.mode === "title") return;
    if (state.mode === "end") return;
    if (state.mode === "pause") {
      state.mode = "play";
      pauseEl.classList.remove("visible");
      document.body.classList.add("playing");
      return;
    }

    if (state.qte) {
      resolveQte(true);
      return;
    }

    const p = canvasPoint(ev);
    if (!p.inside) return;
    shoot(ev);
  });

  window.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape" && state.mode === "play") {
      state.mode = "pause";
      pauseEl.classList.add("visible");
      document.body.classList.remove("playing");
    } else if (ev.key === "Escape" && state.mode === "pause") {
      state.mode = "play";
      pauseEl.classList.remove("visible");
      document.body.classList.add("playing");
    }
  });

  btnStart.addEventListener("click", (ev) => {
    ev.stopPropagation();
    audio.unlock();
    resetGame();
  });
  btnRetry.addEventListener("click", (ev) => {
    ev.stopPropagation();
    audio.unlock();
    resetGame();
  });

  resize();
  camera.position.set(0, 1.62, 8);
  camera.lookAt(0, 1.5, 0);
  roomGroups[0].visible = true;
  tick();
})();
