(() => {
  'use strict';

  // Gökdeniz'in belirlediği birebir oyun kuralları
  const RULES = {
    MAX_HP: 25,
    SLAP_DMG: 1,
    KICK_DMG: 3,
    TORNADO_DMG: 15,
    TORNADO_INTERVAL: 11.0, // 11 saniyede bir gelir
    DEFEND_INTERVAL: 5.0, // Savunma 5 saniyede bir gelir
    DEFEND_DURATION: 1.25, // Kalkan 1.25 saniye tüm hasarı bloklar
  };

  const ROSTER = [
    { id: 'tiri', name: 'Tırı', skinLabel: 'Kıllı Karateci Maymun' },
    { id: 'hirs', name: 'Hırs', skinLabel: 'Komando Fil', sprite: 'hirs_', icon: '🐘' },
    { id: 'keko', name: 'Keko', skinLabel: 'Matrix Kedisi', sprite: 'keko_', icon: '🐈‍⬛' },
    { id: 'peki', name: 'Peki', skinLabel: 'Boksör Istakoz', sprite: 'peki_', icon: '🦞' },
    { id: 'teki', name: 'Teki', skinLabel: 'Maceracı Kertenkele', sprite: 'teki_', icon: '🦎' },
    { id: 'keki', name: 'Keki', skinLabel: 'Ajan Zebra', sprite: 'keki_', icon: '🦓' },
    { id: 'goko', name: 'Göko', skinLabel: 'Turuncu Karateci', sprite: 'goko_' },
    { id: 'barney', name: 'Barney İTİ', skinLabel: 'Kapüşonlu Dövüşçü', sprite: 'barney_', icon: '🐶' },
  ];

  const STAGE = {
    W: 800,
    H: 440,
    GROUND_Y: 394,
    GRAVITY: 1800,
    LEFT_WALL: 62,
    RIGHT_WALL: 738,
  };

  // Görsel Varlık Yükleyici
  const ASSET_PATHS = {
    bg: './assets/desert_bg.jpg',
    portrait: './apple-touch-icon.png',
    idle: './assets/monkey_idle.png',
    slap: './assets/monkey_slap.png',
    kick: './assets/monkey_kick.png',
    hurt: './assets/monkey_hurt.png',
    jump: './assets/monkey_jump.png',
    tornado: './assets/tornado.png',
    ...Object.fromEntries(
      ROSTER.filter((f) => f.sprite).flatMap((f) =>
        ['idle', 'slap', 'kick', 'jump', 'hurt', 'portrait'].map((pose) => {
          const key = f.sprite + pose;
          return [key, './assets/' + key + '.png'];
        })
      )
    ),
    ...window.EMBEDDED_ASSETS,
  };

  // Yeni kare sprite'larda görünen çizimin sınırları (şeffaf kenar boşluğunu hesaba kat).
  const SPRITE_BOUNDS = {
    hirs_idle: [57, 20, 382, 454],
    hirs_slap: [22, 31, 465, 438],
    hirs_kick: [23, 26, 462, 447],
    hirs_jump: [56, 22, 377, 392],
    hirs_hurt: [23, 22, 452, 469],
    keko_idle: [42, 12, 376, 473],
    keko_slap: [24, 20, 451, 465],
    keko_kick: [34, 29, 446, 456],
    keko_jump: [60, 11, 340, 410],
    keko_hurt: [9, 37, 448, 455],
    peki_idle: [75, 6, 343, 466],
    peki_slap: [22, 6, 482, 464],
    peki_kick: [32, 10, 461, 464],
    peki_jump: [56, 11, 374, 394],
    peki_hurt: [10, 10, 450, 488],
    teki_idle: [58, 8, 373, 469],
    teki_slap: [28, 10, 459, 464],
    teki_kick: [41, 8, 448, 468],
    teki_jump: [59, 14, 356, 388],
    teki_hurt: [52, 22, 401, 468],
    keki_idle: [68, 7, 365, 490],
    keki_slap: [24, 11, 447, 487],
    keki_kick: [47, 14, 434, 484],
    keki_jump: [79, 14, 337, 427],
    keki_hurt: [44, 14, 400, 492],
  };

  const IMAGES = {};
  Object.entries(ASSET_PATHS).forEach(([key, src]) => {
    const img = new Image();
    img.src = src;
    IMAGES[key] = img;
  });

  function isLoaded(img) {
    return Boolean(img && img.complete && img.naturalWidth > 0);
  }

  // Ses Efektleri (Web Audio API - harici dosya gerektirmez, iPhone Safari uyumlu)
  class ArcadeAudio {
    constructor() {
      this.ctx = null;
      this.muted = false;
    }

    unlock() {
      if (this.muted) return;
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) this.ctx = new AudioCtx();
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    }

    toggleMute() {
      this.muted = !this.muted;
      if (!this.muted) this.unlock();
      return this.muted;
    }

    play(type) {
      if (this.muted) return;
      this.unlock();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;

      if (type === 'slap') {
        this.noiseBurst(now, 0.07, 1400, 0.35);
        this.tone(now, 320, 140, 0.06, 'triangle', 0.25);
      } else if (type === 'kick') {
        this.noiseBurst(now, 0.11, 700, 0.45);
        this.tone(now, 190, 58, 0.13, 'sawtooth', 0.38);
      } else if (type === 'tornado') {
        this.noiseBurst(now, 0.65, 520, 0.42);
        this.tone(now, 140, 420, 0.32, 'sine', 0.22);
        this.tone(now + 0.25, 420, 160, 0.38, 'triangle', 0.22);
      } else if (type === 'tornadoHit') {
        this.noiseBurst(now, 0.22, 420, 0.55);
        this.tone(now, 240, 45, 0.28, 'sawtooth', 0.45);
      } else if (type === 'jump') {
        this.tone(now, 180, 390, 0.11, 'sine', 0.18);
      } else if (type === 'shield') {
        // Enerji kalkanı açılış tınısı
        this.tone(now, 360, 720, 0.14, 'sine', 0.20);
        this.tone(now + 0.04, 540, 960, 0.14, 'triangle', 0.16);
      } else if (type === 'block') {
        // Saldırıyı bloklama / parry sesi
        this.tone(now, 920, 560, 0.11, 'triangle', 0.30);
        this.tone(now, 1380, 1100, 0.09, 'sine', 0.22);
        this.noiseBurst(now, 0.06, 1800, 0.25);
      } else if (type === 'ready') {
        this.tone(now, 523.25, 659.25, 0.09, 'triangle', 0.2);
        this.tone(now + 0.09, 659.25, 783.99, 0.14, 'triangle', 0.22);
      } else if (type === 'win') {
        [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
          this.tone(now + idx * 0.1, freq, freq * 1.01, 0.14, 'triangle', 0.24);
        });
      } else if (type === 'lose') {
        [330, 277, 220].forEach((freq, idx) => {
          this.tone(now + idx * 0.14, freq, freq * 0.92, 0.18, 'sawtooth', 0.2);
        });
      }
    }

    tone(start, f1, f2, dur, wave, gainVal) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = wave;
      osc.frequency.setValueAtTime(f1, start);
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, f2), start + dur);
      gain.gain.setValueAtTime(gainVal, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + dur);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(start);
      osc.stop(start + dur + 0.02);
    }

    noiseBurst(start, dur, filterFreq, gainVal) {
      const sampleCount = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
      const buffer = this.ctx.createBuffer(1, sampleCount, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < sampleCount; i++) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / sampleCount);
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(filterFreq, start);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(gainVal, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + dur);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      src.start(start);
    }
  }

  const sfx = new ArcadeAudio();

  // Savaşçı Sprite Çizici
  function drawFighterSprite(ctx, opts) {
    const {
      x,
      y,
      face = 1,
      animTime = 0,
      action = 'idle', // idle | walk | jump | slap | kick | tornado | hurt | ko
      actionProgress = 0,
      hurtFlash = 0,
    } = opts;

    let spriteKey = 'idle';
    let targetH = 148;
    let offsetX = 0;
    let offsetY = 0;
    let squashX = 1;
    let squashY = 1;
    let tilt = 0;

    if (action === 'slap') {
      spriteKey = 'slap';
      offsetX = 10 * Math.sin(actionProgress * Math.PI);
    } else if (action === 'kick') {
      spriteKey = 'kick';
      offsetX = 16 * Math.sin(actionProgress * Math.PI);
    } else if (action === 'jump') {
      spriteKey = 'jump';
      targetH = 128;
    } else if (action === 'hurt') {
      spriteKey = 'hurt';
      targetH = 146;
      tilt = -0.08;
    } else if (action === 'ko') {
      spriteKey = 'hurt';
      targetH = 144;
    } else if (action === 'tornado') {
      spriteKey = 'kick';
    } else if (action === 'walk') {
      spriteKey = 'idle';
      const cycle = Math.sin(animTime * 16);
      offsetY = -Math.abs(cycle) * 7;
      tilt = cycle * 0.06;
      squashX = 1 + cycle * 0.03;
      squashY = 1 - Math.abs(cycle) * 0.02;
    } else {
      // Canlı karate nefes alma salınımı
      const breath = Math.sin(animTime * 4.5);
      squashX = 1 - breath * 0.018;
      squashY = 1 + breath * 0.022;
    }

    const assetKey = (opts.sprite || '') + spriteKey;
    const img = IMAGES[assetKey];

    ctx.save();
    ctx.translate(x, y);

    // Zemin gölgesi
    const groundDist = Math.max(0, STAGE.GROUND_Y - y);
    const shadowScale = Math.max(0.35, 1 - groundDist / 260);
    ctx.fillStyle = 'rgba(28, 14, 4, 0.34)';
    ctx.beginPath();
    ctx.ellipse(0, groundDist - 3, 44 * shadowScale, 10 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();

    if (action === 'ko') {
      ctx.translate(0, -18);
      ctx.rotate(-face * 1.48);
    } else if (action === 'tornado') {
      const spinFlip = Math.cos(animTime * 30);
      ctx.scale(spinFlip >= 0 ? Math.max(0.3, spinFlip) : Math.min(-0.3, spinFlip), 1);
    } else {
      ctx.scale(face, 1);
    }

    ctx.translate(offsetX, offsetY);
    if (tilt !== 0) ctx.rotate(tilt);
    ctx.scale(squashX, squashY);

    if (isLoaded(img)) {
      const bounds = img.naturalWidth === 512 && img.naturalHeight === 512
        ? SPRITE_BOUNDS[assetKey]
        : undefined;
      const [sx, sy, sw, sh] = bounds || [0, 0, img.naturalWidth, img.naturalHeight];
      const aspect = sw / sh;
      const drawH = targetH;
      const drawW = drawH * aspect;

      if (hurtFlash > 0) {
        ctx.filter = 'brightness(1.85) contrast(1.1)';
      }
      ctx.drawImage(img, sx, sy, sw, sh, -drawW / 2, -drawH + 4, drawW, drawH);
      ctx.filter = 'none';

      // Tokat & Tekme vuruş efekti yayları
      if (action === 'slap' && actionProgress > 0.2 && actionProgress < 0.85) {
        ctx.strokeStyle = 'rgba(255, 232, 145, 0.9)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(drawW * 0.36, -drawH * 0.56, 22, -0.75, 0.85);
        ctx.stroke();
      } else if (action === 'kick' && actionProgress > 0.2 && actionProgress < 0.85) {
        ctx.strokeStyle = 'rgba(255, 146, 52, 0.92)';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(drawW * 0.42, -drawH * 0.46, 26, -0.65, 0.75);
        ctx.stroke();
      }
    }

    ctx.restore();

    // KO durumunda baş üstünde dönen yıldızlar
    if (action === 'ko') {
      ctx.save();
      for (let i = 0; i < 3; i++) {
        const ang = animTime * 5 + (i * Math.PI * 2) / 3;
        const sx = x - face * 45 + Math.cos(ang) * 22;
        const sy = y - 46 + Math.sin(ang) * 7;
        ctx.font = '15px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('⭐', sx, sy);
      }
      ctx.restore();
    }
  }

  // Enerji Kalkanı (Savunma - 5 sn'de bir) Görsel Efekti
  function drawShieldAura(ctx, f, animTime) {
    const cx = f.x;
    const cy = f.y - 74;
    const rx = 56;
    const ry = 82;
    const fade = Math.min(1, f.defendActiveTimer / 0.25);
    const pulse = 1 + Math.sin(animTime * 16) * 0.035;
    const flash = f.blockFlash > 0 ? Math.min(1, f.blockFlash / 0.18) : 0;

    ctx.save();
    ctx.globalAlpha = fade;
    ctx.translate(cx, cy);
    ctx.scale(pulse, pulse);

    // İç saydam enerji kubbesi
    const grad = ctx.createRadialGradient(0, -10, 12, 0, 0, ry);
    if (flash > 0) {
      grad.addColorStop(0, `rgba(220, 253, 255, ${0.42 + flash * 0.35})`);
      grad.addColorStop(0.7, `rgba(72, 224, 255, ${0.38 + flash * 0.3})`);
      grad.addColorStop(1, 'rgba(18, 175, 230, 0.72)');
    } else {
      grad.addColorStop(0, 'rgba(120, 240, 255, 0.10)');
      grad.addColorStop(0.72, 'rgba(56, 217, 255, 0.24)');
      grad.addColorStop(1, 'rgba(34, 196, 245, 0.58)');
    }
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();

    // Dış parlak çerçeve
    ctx.strokeStyle = flash > 0 ? '#ffffff' : 'rgba(130, 245, 255, 0.92)';
    ctx.lineWidth = flash > 0 ? 4.5 : 2.8;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Dönen enerji yayları
    ctx.strokeStyle = 'rgba(215, 252, 255, 0.75)';
    ctx.lineWidth = 2.5;
    for (let i = 0; i < 2; i++) {
      const a0 = animTime * 4.2 + i * Math.PI;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx + 5, ry + 4, 0, a0, a0 + 0.95);
      ctx.stroke();
    }

    // Rakip yönündeki parlak kalkan kavisi
    const crestDir = f.face;
    ctx.strokeStyle = flash > 0 ? '#ffffff' : 'rgba(185, 250, 255, 0.95)';
    ctx.lineWidth = flash > 0 ? 6 : 4;
    ctx.beginPath();
    if (crestDir >= 0) {
      ctx.ellipse(4, 0, rx - 3, ry - 12, 0, -0.78, 0.78);
    } else {
      ctx.ellipse(-4, 0, rx - 3, ry - 12, 0, Math.PI - 0.78, Math.PI + 0.78);
    }
    ctx.stroke();

    ctx.restore();
  }

  // Dövüşçü Sınıfı
  class Fighter {
    constructor(info, x, face, isPlayer) {
      this.info = info;
      this.isPlayer = isPlayer;
      this.x = x;
      this.y = STAGE.GROUND_Y;
      this.vx = 0;
      this.vy = 0;
      this.face = face;
      this.hp = RULES.MAX_HP;

      // Kasırga 11 saniyede bir gelir
      this.tornadoTimer = RULES.TORNADO_INTERVAL;
      this.tornadoReadyNotified = false;

      // Savunma kalkanı 5 saniyede bir gelir (oyuncu maç başında hazır başlar)
      this.defendTimer = isPlayer ? 0 : 3.0;
      this.defendActiveTimer = 0;
      this.defendReadyNotified = isPlayer;
      this.blockFlash = 0;

      this.action = 'idle';
      this.actionTime = 0;
      this.actionDuration = 0;
      this.didHitCurrentAttack = false;
      this.hurtFlash = 0;
      this.tornadoWarn = 0;
    }

    get tornadoReady() {
      return this.tornadoTimer <= 0;
    }

    get defendReady() {
      return this.defendTimer <= 0;
    }

    get isDefending() {
      return this.defendActiveTimer > 0 && this.hp > 0;
    }

    get onGround() {
      return this.y >= STAGE.GROUND_Y - 0.5;
    }

    canAct() {
      return (
        this.hp > 0 &&
        this.action !== 'slap' &&
        this.action !== 'kick' &&
        this.action !== 'tornado' &&
        this.action !== 'hurt' &&
        this.action !== 'ko'
      );
    }

    startSlap() {
      if (!this.canAct()) return false;
      this.action = 'slap';
      this.actionTime = 0;
      this.actionDuration = 0.17; // Seri ve sonsuz tokat!
      this.didHitCurrentAttack = false;
      sfx.play('slap');
      return true;
    }

    startKick() {
      if (!this.canAct()) return false;
      this.action = 'kick';
      this.actionTime = 0;
      this.actionDuration = 0.28; // Güçlü ve sonsuz tekme!
      this.didHitCurrentAttack = false;
      sfx.play('kick');
      return true;
    }

    startDefend() {
      if (this.hp <= 0 || this.action === 'ko' || !this.defendReady) return false;
      this.defendActiveTimer = RULES.DEFEND_DURATION;
      this.defendTimer = RULES.DEFEND_INTERVAL;
      this.defendReadyNotified = false;
      sfx.play('shield');
      return true;
    }

    startTornado(spawnTornadoFn) {
      if (!this.canAct() || !this.tornadoReady) return false;
      this.action = 'tornado';
      this.actionTime = 0;
      this.actionDuration = 0.55;
      this.didHitCurrentAttack = true;
      this.tornadoTimer = RULES.TORNADO_INTERVAL;
      this.tornadoReadyNotified = false;
      sfx.play('tornado');
      spawnTornadoFn(this);
      return true;
    }

    takeDamage(amount, knockDir, launchY = -180) {
      if (this.hp <= 0) return;
      this.hp = Math.max(0, this.hp - amount);
      this.hurtFlash = 0.16;
      this.vx = knockDir * (amount >= 15 ? 350 : amount >= 3 ? 220 : 120);
      if (amount >= 3 || !this.onGround) {
        this.vy = launchY;
      }
      if (this.hp <= 0) {
        this.action = 'ko';
        this.actionTime = 0;
        this.actionDuration = 99;
        this.vy = -330;
      } else {
        this.action = 'hurt';
        this.actionTime = 0;
        this.actionDuration = amount >= 15 ? 0.38 : 0.16;
      }
    }

    update(dt) {
      if (this.hp > 0 && this.tornadoTimer > 0) {
        this.tornadoTimer = Math.max(0, this.tornadoTimer - dt);
        if (this.tornadoTimer === 0 && !this.tornadoReadyNotified) {
          this.tornadoReadyNotified = true;
          if (this.isPlayer) sfx.play('ready');
        }
      }

      if (this.hp > 0 && this.defendTimer > 0) {
        this.defendTimer = Math.max(0, this.defendTimer - dt);
        if (this.defendTimer === 0 && !this.defendReadyNotified) {
          this.defendReadyNotified = true;
        }
      }

      if (this.defendActiveTimer > 0) {
        this.defendActiveTimer = Math.max(0, this.defendActiveTimer - dt);
      }

      if (this.blockFlash > 0) this.blockFlash = Math.max(0, this.blockFlash - dt);
      if (this.hurtFlash > 0) this.hurtFlash = Math.max(0, this.hurtFlash - dt);
      if (this.tornadoWarn > 0) this.tornadoWarn = Math.max(0, this.tornadoWarn - dt);

      if (this.actionDuration > 0 && this.action !== 'ko') {
        this.actionTime += dt;
        if (this.actionTime >= this.actionDuration) {
          this.action = this.onGround ? 'idle' : 'jump';
          this.actionTime = 0;
          this.actionDuration = 0;
        }
      }

      this.x += this.vx * dt;
      this.y += this.vy * dt;

      if (!this.onGround || this.vy < 0) {
        this.vy += STAGE.GRAVITY * dt;
      }

      if (this.y >= STAGE.GROUND_Y) {
        this.y = STAGE.GROUND_Y;
        this.vy = 0;
        if (this.action === 'jump') this.action = 'idle';
      }

      if (this.action === 'hurt' || this.action === 'ko' || this.action === 'tornado') {
        this.vx *= Math.pow(0.04, dt);
      }

      this.x = Math.max(STAGE.LEFT_WALL, Math.min(STAGE.RIGHT_WALL, this.x));
    }
  }

  // DOM Elemanları
  const canvas = document.getElementById('game-canvas');
  const ctx = canvas.getContext('2d');
  const selectOverlay = document.getElementById('select-overlay');
  const resultOverlay = document.getElementById('result-overlay');
  const iosOverlay = document.getElementById('ios-overlay');

  const fighterGridEl = document.getElementById('fighter-grid');
  const enemyPickerWrap = document.getElementById('enemy-picker-wrap');
  const enemyRowEl = document.getElementById('enemy-row');
  const modeTourneyBtn = document.getElementById('mode-tourney');
  const modeSingleBtn = document.getElementById('mode-single');
  const startFightBtn = document.getElementById('start-fight-btn');
  const modeTagEl = document.getElementById('mode-tag');

  const tornadoBtn = document.getElementById('btn-tornado');
  const tornadoRingEl = document.getElementById('tornado-ring');
  const tornadoDmgLabel = document.getElementById('tornado-dmg-label');
  const RING_CIRC = 2 * Math.PI * 32;

  const defendBtn = document.getElementById('btn-defend');
  const defendRingEl = document.getElementById('defend-ring');
  const defendLabelEl = document.getElementById('defend-label');
  const DEFEND_RING_CIRC = 2 * Math.PI * 26;

  // Oyun Durumu
  const state = {
    mode: 'tourney',
    selectedP1: 0,
    selectedP2: 2,
    tourneyQueue: [],
    tourneyIndex: 0,
    running: false,
    matchOver: false,
    animClock: 0,
    shakeTime: 0,
    shakeMag: 0,
    bannerText: '',
    bannerTimer: 0,
    player: null,
    enemy: null,
    tornadoes: [],
    popups: [],
    particles: [],
    ambientSand: [],
    aiThinkTimer: 0,
    resultTimerId: null,
  };

  for (let i = 0; i < 34; i++) {
    state.ambientSand.push({
      x: Math.random() * STAGE.W,
      y: 80 + Math.random() * (STAGE.H - 95),
      speed: 38 + Math.random() * 68,
      size: 1.3 + Math.random() * 2.2,
    });
  }

  const input = {
    left: false,
    right: false,
    jumpQueued: false,
    slapQueued: false,
    kickQueued: false,
    tornadoQueued: false,
    defendQueued: false,
  };

  function renderCharacterSelect() {
    fighterGridEl.innerHTML = '';
    ROSTER.forEach((f, idx) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.id = `pick-p1-${f.id}`;
      card.className = `fighter-card${state.selectedP1 === idx ? ' selected-p1' : ''}`;

      const portraitImg = document.createElement('img');
      portraitImg.src = ASSET_PATHS[(f.sprite || '') + 'portrait'];
      portraitImg.alt = `${f.name} - ${f.skinLabel}`;
      portraitImg.className = 'fighter-portrait';

      const nameEl = document.createElement('span');
      nameEl.className = 'fighter-name';
      nameEl.textContent = f.name;

      const skinEl = document.createElement('span');
      skinEl.className = 'fighter-skin';
      skinEl.textContent = f.skinLabel;

      card.append(portraitImg, nameEl, skinEl);
      card.addEventListener('click', () => {
        sfx.unlock();
        state.selectedP1 = idx;
        if (state.mode === 'single' && state.selectedP2 === idx) {
          state.selectedP2 = (idx + 1) % ROSTER.length;
        }
        renderCharacterSelect();
      });
      fighterGridEl.appendChild(card);
    });

    enemyPickerWrap.style.display = state.mode === 'single' ? 'block' : 'none';
    enemyRowEl.innerHTML = '';
    ROSTER.forEach((f, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.id = `pick-p2-${f.id}`;
      btn.className = `enemy-pill${state.selectedP2 === idx ? ' selected' : ''}`;
      btn.textContent = `${f.icon || (f.sprite ? '🥋' : '🐒')} ${f.name}`;
      btn.addEventListener('click', () => {
        sfx.unlock();
        state.selectedP2 = idx;
        renderCharacterSelect();
      });
      enemyRowEl.appendChild(btn);
    });

    modeTourneyBtn.classList.toggle('active', state.mode === 'tourney');
    modeSingleBtn.classList.toggle('active', state.mode === 'single');
  }

  modeTourneyBtn.addEventListener('click', () => {
    state.mode = 'tourney';
    renderCharacterSelect();
  });

  modeSingleBtn.addEventListener('click', () => {
    state.mode = 'single';
    renderCharacterSelect();
  });

  function clearResultTimer() {
    if (state.resultTimerId !== null) {
      clearTimeout(state.resultTimerId);
      state.resultTimerId = null;
    }
  }

  function startCampaign() {
    clearResultTimer();
    sfx.unlock();
    selectOverlay.classList.add('hidden');
    resultOverlay.classList.add('hidden');

    if (state.mode === 'tourney') {
      state.tourneyQueue = ROSTER.map((_, i) => i).filter((i) => i !== state.selectedP1);
      state.tourneyIndex = 0;
      launchMatch(state.selectedP1, state.tourneyQueue[0]);
    } else {
      launchMatch(state.selectedP1, state.selectedP2);
    }
  }

  function launchMatch(p1Idx, p2Idx) {
    clearResultTimer();
    syncStageViewport();
    const center = STAGE.W * 0.5;
    const spawnOffset = Math.min(205, Math.max(145, STAGE.W * 0.24));
    const p1X = Math.max(STAGE.LEFT_WALL + 20, center - spawnOffset);
    const p2X = Math.min(STAGE.RIGHT_WALL - 20, center + spawnOffset);
    state.player = new Fighter(ROSTER[p1Idx], p1X, 1, true);
    state.enemy = new Fighter(ROSTER[p2Idx], p2X, -1, false);
    state.tornadoes = [];
    state.popups = [];
    state.particles = [];
    state.matchOver = false;
    state.running = true;
    state.aiThinkTimer = 0.35;

    if (state.mode === 'tourney') {
      const roundNo = state.tourneyIndex + 1;
      const total = state.tourneyQueue.length;
      modeTagEl.textContent = `Çöl Turnuvası ${roundNo}/${total}`;
      showBanner(`MAÇ ${roundNo}: ${ROSTER[p1Idx].name} vs ${ROSTER[p2Idx].name}!`, 1.7);
    } else {
      modeTagEl.textContent = 'Tek Maç';
      showBanner(`${ROSTER[p1Idx].name} vs ${ROSTER[p2Idx].name} — DÖVÜŞ!`, 1.6);
    }
  }

  function showBanner(text, duration = 1.4) {
    state.bannerText = text;
    state.bannerTimer = duration;
  }

  function addPopup(x, y, text, color, big = false) {
    state.popups.push({
      x,
      y,
      vy: big ? -55 : -44,
      text,
      color,
      big,
      life: big ? 1.05 : 0.75,
      maxLife: big ? 1.05 : 0.75,
    });
  }

  function spawnSandBurst(x, y, count, color = '#e6b46c') {
    for (let i = 0; i < count; i++) {
      const angle = -Math.PI * Math.random();
      const speed = 65 + Math.random() * 195;
      state.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed * (Math.random() < 0.5 ? -1 : 1),
        vy: Math.sin(angle) * speed - 30,
        size: 2.5 + Math.random() * 4,
        color,
        life: 0.35 + Math.random() * 0.3,
      });
    }
  }

  // Çöl Kum Kasırgası (15 Hasar!) Oluşturucu
  function spawnDesertTornado(owner) {
    state.shakeTime = 0.25;
    state.shakeMag = 5;
    state.tornadoes.push({
      owner,
      x: owner.x + owner.face * 54,
      y: STAGE.GROUND_Y + 4,
      vx: owner.face * 355,
      face: owner.face,
      radius: 46,
      height: 170,
      life: 1.5,
      hasHit: false,
      spin: 0,
    });
    addPopup(owner.x, owner.y - 148, '🌪️ KASIRGA!', '#ffd166', true);
    spawnSandBurst(owner.x + owner.face * 36, STAGE.GROUND_Y, 18, '#d99b4e');
  }

  // Yakın Dövüş İsabet Kontrolü (Tokat = 1, Tekme = 3, Kalkan aktifse = 0)
  function checkMeleeHit(attacker, defender) {
    if (attacker.didHitCurrentAttack || defender.hp <= 0) return;

    const progress = attacker.actionTime / Math.max(0.01, attacker.actionDuration);
    if (progress < 0.24 || progress > 0.82) return;

    const isSlap = attacker.action === 'slap';
    const isKick = attacker.action === 'kick';
    if (!isSlap && !isKick) return;

    const reach = isKick ? 114 : 92;
    const dx = (defender.x - attacker.x) * attacker.face;
    const dy = Math.abs(defender.y - attacker.y);

    if (dx >= -18 && dx <= reach && dy < 88) {
      attacker.didHitCurrentAttack = true;
      const hitX = attacker.x + attacker.face * (reach * 0.65);
      const hitY = defender.y - 72;

      if (defender.isDefending) {
        defender.blockFlash = 0.18;
        attacker.vx = -attacker.face * 155;
        defender.vx = attacker.face * 55;
        sfx.play('block');
        spawnSandBurst(hitX, hitY, 12, '#66ebff');
        addPopup(defender.x, defender.y - 134, '🛡️ BLOK!', '#74e8ff', false);
        return;
      }

      const dmg = isKick ? RULES.KICK_DMG : RULES.SLAP_DMG;
      defender.takeDamage(dmg, attacker.face, isKick ? -225 : -95);
      spawnSandBurst(hitX, hitY, isKick ? 15 : 8, isKick ? '#ff9f43' : '#ffeaa7');

      if (isKick) {
        state.shakeTime = 0.12;
        state.shakeMag = 4.5;
        addPopup(defender.x, defender.y - 134, `ÇAT! -${dmg}`, '#ff9f43', false);
      } else {
        addPopup(defender.x, defender.y - 128, `ŞLAK! -${dmg}`, '#fff3b0', false);
      }

      checkMatchEnd();
    }
  }

  // Yapay Zeka Rakip (Aynı kurallar: 25 Can, Tokat 1, Tekme 3, Savunma 5sn, Kasırga 15 / 11sn)
  function updateEnemyAI(dt) {
    const e = state.enemy;
    const p = state.player;
    if (!e || !p || e.hp <= 0 || p.hp <= 0 || state.matchOver) return;

    if (e.canAct()) {
      e.face = p.x >= e.x ? 1 : -1;
    }

    if (e.tornadoWarn > 0) {
      e.vx = 0;
      if (e.tornadoWarn <= 0.04 && e.canAct() && e.tornadoReady) {
        e.tornadoWarn = 0;
        e.startTornado(spawnDesertTornado);
      }
      return;
    }

    state.aiThinkTimer -= dt;
    const dist = Math.abs(p.x - e.x);

    if (e.canAct()) {
      const incomingTornado = state.tornadoes.find(
        (t) => t.owner === p && !t.hasHit && Math.abs(t.x - e.x) < 135
      );
      if (incomingTornado) {
        if (e.onGround && Math.random() < 0.55) {
          e.vy = -650;
          e.action = 'jump';
          sfx.play('jump');
          return;
        }
        if (e.defendReady && !e.isDefending && Math.random() < 0.40) {
          e.startDefend();
          addPopup(e.x, e.y - 142, '🛡️ KALKAN!', '#66ebff', false);
          return;
        }
      }

      if (e.tornadoReady && dist < 380 && e.onGround) {
        e.tornadoWarn = 0.48;
        addPopup(e.x, e.y - 148, '⚠️ KASIRGA GELİYOR!', '#ff7675', false);
        return;
      }

      if (dist > 92) {
        e.vx = e.face * 195;
        if (e.onGround) e.action = 'walk';
      } else if (dist < 56) {
        e.vx = -e.face * 115;
        if (e.onGround) e.action = 'walk';
      } else {
        e.vx = 0;
        if (e.onGround && e.action === 'walk') e.action = 'idle';
      }

      if (state.aiThinkTimer <= 0) {
        const difficultyBoost = state.mode === 'tourney' ? state.tourneyIndex * 0.02 : 0.03;
        state.aiThinkTimer = Math.max(0.22, 0.46 - difficultyBoost + Math.random() * 0.25);

        if (
          e.defendReady &&
          !e.isDefending &&
          dist <= 105 &&
          (p.action === 'slap' || p.action === 'kick') &&
          Math.random() < 0.35
        ) {
          e.startDefend();
          addPopup(e.x, e.y - 142, '🛡️ KALKAN!', '#66ebff', false);
        } else if (dist <= 104) {
          if (Math.random() < 0.56) {
            e.startSlap();
          } else {
            e.startKick();
          }
        } else if (dist < 185 && e.onGround && Math.random() < 0.22) {
          e.vy = -630;
          e.action = 'jump';
        }
      }
    }
  }

  function checkMatchEnd() {
    if (state.matchOver) return;
    const pDead = state.player.hp <= 0;
    const eDead = state.enemy.hp <= 0;
    if (!pDead && !eDead) return;

    state.matchOver = true;
    const playerWon = eDead && !pDead;
    const endedPlayer = state.player;

    clearResultTimer();
    state.resultTimerId = setTimeout(() => {
      state.resultTimerId = null;
      if (!state.running || !state.matchOver || state.player !== endedPlayer) return;
      showResultModal(playerWon);
    }, 950);
  }

  function showResultModal(playerWon) {
    const eyebrow = document.getElementById('result-eyebrow');
    const title = document.getElementById('result-title');
    const desc = document.getElementById('result-desc');
    const nextBtn = document.getElementById('result-next-btn');

    if (playerWon) {
      sfx.play('win');
      if (state.mode === 'tourney') {
        const hasMore = state.tourneyIndex + 1 < state.tourneyQueue.length;
        if (hasMore) {
          const nextEnemy = ROSTER[state.tourneyQueue[state.tourneyIndex + 1]];
          eyebrow.textContent = `MAÇ ${state.tourneyIndex + 1} KAZANILDI!`;
          title.textContent = `🏆 ${state.player.info.name} Galip!`;
          desc.textContent = `${state.enemy.info.name} çölde nakavt oldu! Sıradaki rakip: ${nextEnemy.name}.`;
          nextBtn.textContent = `Sıradaki Maç: ${nextEnemy.name} ➡️`;
          nextBtn.onclick = () => {
            sfx.unlock();
            resultOverlay.classList.add('hidden');
            state.tourneyIndex += 1;
            launchMatch(state.selectedP1, state.tourneyQueue[state.tourneyIndex]);
          };
        } else {
          eyebrow.textContent = 'ÇÖL TURNUVASI ŞAMPİYONU!';
          title.textContent = `👑 EFSANE ${state.player.info.name.toUpperCase()}!`;
          desc.textContent = 'Çöldeki tüm rakiplerini yendin! Gökdeniz Kupası senin!';
          nextBtn.textContent = 'Turnuvayı Tekrar Oyna 🔄';
          nextBtn.onclick = () => startCampaign();
        }
      } else {
        eyebrow.textContent = 'NAKAVT!';
        title.textContent = `🏆 ${state.player.info.name} Kazandı!`;
        desc.textContent = `${state.enemy.info.name} çöl kumlarına serildi! Kalan Can: ${state.player.hp}/${RULES.MAX_HP}.`;
        nextBtn.textContent = 'Tekrar Dövüş 🥋';
        nextBtn.onclick = () => startCampaign();
      }
    } else {
      sfx.play('lose');
      eyebrow.textContent = 'MAÇ BİTTİ';
      title.textContent = `💥 ${state.enemy.info.name} Kazandı!`;
      desc.textContent = `${state.player.info.name} düştü ama rövanş zamanı! 5 sn'de bir gelen Savunma kalkanıyla kasırgayı bile bloklayabilirsin.`;
      nextBtn.textContent = 'Rövanş Yap! 🔥';
      nextBtn.onclick = () => {
        sfx.unlock();
        resultOverlay.classList.add('hidden');
        if (state.mode === 'tourney') {
          launchMatch(state.selectedP1, state.tourneyQueue[state.tourneyIndex]);
        } else {
          launchMatch(state.selectedP1, state.selectedP2);
        }
      };
    }

    resultOverlay.classList.remove('hidden');
  }

  function syncTornadoButtonUI() {
    if (!state.player) return;
    const rem = state.player.tornadoTimer;
    if (rem <= 0) {
      tornadoBtn.classList.remove('on-cooldown');
      if (tornadoRingEl) tornadoRingEl.style.strokeDashoffset = '0';
      tornadoDmgLabel.textContent = 'HAZIR';
    } else {
      tornadoBtn.classList.add('on-cooldown');
      const frac = (RULES.TORNADO_INTERVAL - rem) / RULES.TORNADO_INTERVAL;
      if (tornadoRingEl) {
        tornadoRingEl.style.strokeDashoffset = String((RING_CIRC * (1 - frac)).toFixed(1));
      }
      tornadoDmgLabel.textContent = `${rem.toFixed(1)}s`;
    }
  }

  function syncDefendButtonUI() {
    if (!state.player || !defendBtn || !defendLabelEl) return;
    const p = state.player;
    if (p.isDefending) {
      defendBtn.classList.add('is-active');
      defendBtn.classList.remove('on-cooldown');
      if (defendRingEl) {
        const activeFrac = p.defendActiveTimer / RULES.DEFEND_DURATION;
        defendRingEl.style.strokeDashoffset = String((DEFEND_RING_CIRC * (1 - activeFrac)).toFixed(1));
      }
      defendLabelEl.textContent = 'AKTİF';
    } else if (p.defendTimer <= 0) {
      defendBtn.classList.remove('is-active', 'on-cooldown');
      if (defendRingEl) defendRingEl.style.strokeDashoffset = '0';
      defendLabelEl.textContent = 'KALKAN';
    } else {
      defendBtn.classList.remove('is-active');
      defendBtn.classList.add('on-cooldown');
      const frac = (RULES.DEFEND_INTERVAL - p.defendTimer) / RULES.DEFEND_INTERVAL;
      if (defendRingEl) {
        defendRingEl.style.strokeDashoffset = String((DEFEND_RING_CIRC * (1 - frac)).toFixed(1));
      }
      defendLabelEl.textContent = `${p.defendTimer.toFixed(1)}s`;
    }
  }

  function update(dt) {
    state.animClock += dt;

    for (const s of state.ambientSand) {
      s.x += s.speed * dt;
      s.y += Math.sin(state.animClock * 2 + s.y) * 6 * dt;
      if (s.x > STAGE.W + 10) s.x = -10;
    }

    if (!state.running || !state.player || !state.enemy) return;

    const p = state.player;
    const e = state.enemy;

    if (state.shakeTime > 0) state.shakeTime = Math.max(0, state.shakeTime - dt);
    if (state.bannerTimer > 0) state.bannerTimer = Math.max(0, state.bannerTimer - dt);

    // Acil Savunma Kalkanı: saldırı veya zıplama sırasında bile anında açılır
    if (!state.matchOver && p.hp > 0 && p.action !== 'ko' && input.defendQueued) {
      if (p.defendReady) {
        p.startDefend();
        addPopup(p.x, p.y - 142, '🛡️ KALKAN!', '#66ebff', false);
      } else {
        addPopup(p.x, p.y - 142, `🛡️ ${p.defendTimer.toFixed(1)} sn!`, '#99e9f2', false);
      }
    }

    if (!state.matchOver && p.canAct()) {
      const moveDir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
      p.vx = moveDir * 255;
      if (moveDir !== 0) {
        p.face = moveDir;
        if (p.onGround) p.action = 'walk';
      } else {
        p.face = e.x >= p.x ? 1 : -1;
        if (p.onGround) p.action = 'idle';
      }

      if (input.jumpQueued && p.onGround) {
        p.vy = -660;
        p.action = 'jump';
        sfx.play('jump');
        spawnSandBurst(p.x, STAGE.GROUND_Y, 6, '#d9ab6c');
      }

      if (input.tornadoQueued) {
        if (p.tornadoReady) {
          p.face = e.x >= p.x ? 1 : -1;
          p.vx = 0;
          p.startTornado(spawnDesertTornado);
        } else {
          addPopup(
            p.x,
            p.y - 142,
            `🌪️ ${p.tornadoTimer.toFixed(1)} sn!`,
            '#f5cd79',
            false
          );
        }
      } else if (input.kickQueued) {
        p.face = e.x >= p.x ? 1 : -1;
        if (p.onGround) p.vx = p.face * 50;
        p.startKick();
      } else if (input.slapQueued) {
        p.face = e.x >= p.x ? 1 : -1;
        if (p.onGround) p.vx = p.face * 28;
        p.startSlap();
      }
    }

    input.jumpQueued = false;
    input.slapQueued = false;
    input.kickQueued = false;
    input.tornadoQueued = false;
    input.defendQueued = false;

    updateEnemyAI(dt);

    p.update(dt);
    e.update(dt);

    checkMeleeHit(p, e);
    checkMeleeHit(e, p);

    // Dövüşçüler üst üste binmesin
    if (p.hp > 0 && e.hp > 0 && Math.abs(p.y - e.y) < 75) {
      const minSep = 54;
      const dist = e.x - p.x;
      if (Math.abs(dist) < minSep) {
        const push = (minSep - Math.abs(dist)) * 0.5;
        const sign = dist >= 0 ? 1 : -1;
        p.x = Math.max(STAGE.LEFT_WALL, p.x - sign * push);
        e.x = Math.min(STAGE.RIGHT_WALL, e.x + sign * push);
      }
    }

    // Kasırga (15 Hasar, Kalkan aktifse = 0!) hareket & çarpışma
    for (let i = state.tornadoes.length - 1; i >= 0; i--) {
      const t = state.tornadoes[i];
      t.x += t.vx * dt;
      t.life -= dt;
      t.spin += dt * 16;

      if (Math.random() < 0.7) {
        state.particles.push({
          x: t.x + (Math.random() * 56 - 28),
          y: STAGE.GROUND_Y - Math.random() * t.height * 0.85,
          vx: (Math.random() - 0.5) * 110,
          vy: -45 - Math.random() * 90,
          size: 3 + Math.random() * 3.5,
          color: '#e5b567',
          life: 0.3,
        });
      }

      const target = t.owner === p ? e : p;
      if (!t.hasHit && target.hp > 0) {
        const hitX = Math.abs(target.x - t.x) < t.radius + 16;
        // Yüksek zıplayan karakter kasırganın alt gövdesinden sıyrılabilir!
        const hitY = target.y > STAGE.GROUND_Y - 108;
        if (hitX && hitY) {
          t.hasHit = true;
          if (target.isDefending) {
            target.blockFlash = 0.26;
            target.vx = t.face * 130;
            t.life = Math.min(t.life, 0.10);
            state.shakeTime = 0.20;
            state.shakeMag = 5;
            sfx.play('block');
            spawnSandBurst(target.x, target.y - 65, 24, '#66ebff');
            addPopup(target.x, target.y - 150, '🛡️ SAVUNMA! (0)', '#5ce1ff', true);
          } else {
            sfx.play('tornadoHit');
            target.takeDamage(RULES.TORNADO_DMG, t.face, -380);
            state.shakeTime = 0.36;
            state.shakeMag = 9;
            spawnSandBurst(target.x, target.y - 60, 28, '#f39c12');
            addPopup(
              target.x,
              target.y - 150,
              `🌪️ KASIRGA! -${RULES.TORNADO_DMG}`,
              '#ff6b35',
              true
            );
            checkMatchEnd();
          }
        }
      }

      if (t.life <= 0 || t.x < -80 || t.x > STAGE.W + 80) {
        state.tornadoes.splice(i, 1);
      }
    }

    for (let i = state.particles.length - 1; i >= 0; i--) {
      const pt = state.particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += 430 * dt;
      pt.life -= dt;
      if (pt.life <= 0) state.particles.splice(i, 1);
    }

    for (let i = state.popups.length - 1; i >= 0; i--) {
      const pop = state.popups[i];
      pop.y += pop.vy * dt;
      pop.life -= dt;
      if (pop.life <= 0) state.popups.splice(i, 1);
    }

    syncTornadoButtonUI();
    syncDefendButtonUI();
  }

  // Widescreen Landscape / Portrait Dinamik Sahne Boyutlandırma
  function syncStageViewport() {
    const stageEl = document.querySelector('.arena-stage');
    if (!stageEl) return;
    const rect = stageEl.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;

    const oldW = STAGE.W;
    const oldGround = STAGE.GROUND_Y;
    let newW = 800;
    let newH = 440;
    let newGround = 394;
    let sideMargin = 62;

    if (rect.width > rect.height && rect.height <= 540) {
      newH = rect.height <= 315 ? 356 : 384;
      newGround = newH - 38;
      const aspect = Math.min(3.15, Math.max(1.5, rect.width / rect.height));
      newW = Math.round(newH * aspect);
      sideMargin = Math.max(85, Math.round(newW * 0.12));
    } else if (rect.height > rect.width && rect.width <= 500) {
      newW = 720;
      newH = 450;
      newGround = 404;
      sideMargin = 58;
    }

    const changed = newW !== STAGE.W || newH !== STAGE.H || canvas.width !== newW || canvas.height !== newH;
    STAGE.W = newW;
    STAGE.H = newH;
    STAGE.GROUND_Y = newGround;
    STAGE.LEFT_WALL = sideMargin;
    STAGE.RIGHT_WALL = newW - sideMargin;

    if (changed) {
      canvas.width = newW;
      canvas.height = newH;
      const dx = (newW - oldW) * 0.5;
      if (state.player) {
        state.player.x = Math.max(STAGE.LEFT_WALL, Math.min(STAGE.RIGHT_WALL, state.player.x + dx));
        if (state.player.y >= oldGround - 1.5 || state.player.y > newGround) state.player.y = newGround;
      }
      if (state.enemy) {
        state.enemy.x = Math.max(STAGE.LEFT_WALL, Math.min(STAGE.RIGHT_WALL, state.enemy.x + dx));
        if (state.enemy.y >= oldGround - 1.5 || state.enemy.y > newGround) state.enemy.y = newGround;
      }
      for (const t of state.tornadoes) {
        t.x += dx;
        t.y = newGround + 4;
      }
      for (const s of state.ambientSand) {
        if (s.x > STAGE.W) s.x = Math.random() * STAGE.W;
        if (s.y > STAGE.H) s.y = 60 + Math.random() * (STAGE.H - 70);
      }
    }
  }

  // Nano Banana Çöl Dojosu Arka Planı Çizimi (oran bozulmadan, taş zemine hizalı cover)
  function drawDesertArena() {
    if (isLoaded(IMAGES.bg)) {
      const imgW = IMAGES.bg.naturalWidth;
      const imgH = IMAGES.bg.naturalHeight;
      const scale = Math.max(STAGE.W / imgW, STAGE.H / imgH);
      const drawW = imgW * scale;
      const drawH = imgH * scale;
      const drawX = (STAGE.W - drawW) * 0.5;
      let drawY = STAGE.GROUND_Y - drawH * 0.895;
      drawY = Math.min(0, Math.max(STAGE.H - drawH, drawY));
      ctx.drawImage(IMAGES.bg, drawX, drawY, drawW, drawH);
    } else {
      const sky = ctx.createLinearGradient(0, 0, 0, STAGE.H);
      sky.addColorStop(0, '#e58e3c');
      sky.addColorStop(1, '#c9853b');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, STAGE.W, STAGE.H);
    }

    // Rüzgarda uçuşan canlı çöl kum taneleri
    ctx.fillStyle = 'rgba(255, 238, 198, 0.52)';
    for (const s of state.ambientSand) {
      ctx.fillRect(s.x, s.y, s.size * 1.9, s.size);
    }
  }

  // Nano Banana Çöl Kasırgası Sprite Çizimi
  function drawTornado(t) {
    ctx.save();
    ctx.translate(t.x, t.y);

    // Gölge
    ctx.fillStyle = 'rgba(35, 18, 5, 0.34)';
    ctx.beginPath();
    ctx.ellipse(0, -2, 38, 9, 0, 0, Math.PI * 2);
    ctx.fill();

    if (isLoaded(IMAGES.tornado)) {
      const flip = Math.floor(t.spin * 1.8) % 2 === 0 ? 1 : -1;
      const pulse = 1 + Math.sin(t.spin * 1.5) * 0.06;
      const aspect = IMAGES.tornado.naturalWidth / IMAGES.tornado.naturalHeight;
      const drawH = t.height * pulse;
      const drawW = drawH * aspect;
      ctx.scale(flip, 1);
      ctx.drawImage(IMAGES.tornado, -drawW / 2, -drawH + 6, drawW, drawH);
    }

    ctx.restore();
  }

  // Baş Üstü İsim Etiketi
  function drawFighterTag(f, label, bgColor) {
    const tagY = f.y - 154;
    ctx.save();
    ctx.font = '800 12px -apple-system, BlinkMacSystemFont, sans-serif';
    const textWidth = ctx.measureText(label).width;
    const boxW = textWidth + 16;

    ctx.fillStyle = bgColor;
    ctx.beginPath();
    ctx.roundRect(f.x - boxW / 2, tagY - 18, boxW, 19, 6);
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(f.x - 5, tagY + 1);
    ctx.lineTo(f.x + 5, tagY + 1);
    ctx.lineTo(f.x, tagY + 7);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, f.x, tagY - 8);
    ctx.restore();
  }

  // Üst Can Barları (25 Bölmeli Net Can Göstergesi + 11sn Kasırga Durumu)
  function drawHUD() {
    if (!state.player || !state.enemy) return;

    const isWide = STAGE.H < 420;
    const topY = isWide ? 8 : 12;
    const hudMarginX = isWide ? Math.max(118, Math.round(STAGE.W * 0.135)) : 20;
    const maxBarW = isWide ? 300 : 314;
    const barW = Math.max(150, Math.min(maxBarW, Math.floor((STAGE.W - hudMarginX * 2 - 68) * 0.5)));

    // Üst HUD arkasında hafif okunabilirlik bandı
    const topFade = ctx.createLinearGradient(0, 0, 0, isWide ? 72 : 86);
    topFade.addColorStop(0, 'rgba(22, 13, 6, 0.56)');
    topFade.addColorStop(1, 'rgba(22, 13, 6, 0)');
    ctx.fillStyle = topFade;
    ctx.fillRect(0, 0, STAGE.W, isWide ? 72 : 86);

    drawHealthBar(hudMarginX, topY, barW, state.player, true);
    drawHealthBar(STAGE.W - hudMarginX - barW, topY, barW, state.enemy, false);

    const vsY = isWide ? 28 : 34;
    ctx.save();
    ctx.fillStyle = '#2b1d12';
    ctx.strokeStyle = '#f0a830';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(STAGE.W / 2, vsY, isWide ? 19 : 21, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#f0a830';
    ctx.font = `900 ${isWide ? 13 : 14}px -apple-system, BlinkMacSystemFont, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('VS', STAGE.W / 2, vsY + 1);
    ctx.restore();
  }

  function drawHealthBar(x, y, w, fighter, alignLeft) {
    ctx.save();
    const isNarrow = w < 210;
    ctx.font = `900 ${isNarrow ? 12 : 14.5}px -apple-system, BlinkMacSystemFont, sans-serif`;
    const title = `${fighter.isPlayer ? 'SEN' : 'RAKİP'}: ${fighter.info.name.toUpperCase()}`;
    const hpText = isNarrow ? `${fighter.hp}/${RULES.MAX_HP}` : `${fighter.hp} / ${RULES.MAX_HP} CAN`;

    ctx.strokeStyle = 'rgba(20, 10, 4, 0.85)';
    ctx.lineWidth = 3.5;

    ctx.textAlign = alignLeft ? 'left' : 'right';
    ctx.strokeText(title, alignLeft ? x : x + w, y + 11);
    ctx.fillStyle = '#fff5e4';
    ctx.fillText(title, alignLeft ? x : x + w, y + 11);

    ctx.textAlign = alignLeft ? 'right' : 'left';
    ctx.strokeText(hpText, alignLeft ? x + w : x, y + 11);
    ctx.fillStyle = '#ffd27d';
    ctx.fillText(hpText, alignLeft ? x + w : x, y + 11);

    const barY = y + 18;
    const barH = 16;
    ctx.fillStyle = 'rgba(24, 14, 7, 0.88)';
    ctx.beginPath();
    ctx.roundRect(x, barY, w, barH, 6);
    ctx.fill();

    const ratio = fighter.hp / RULES.MAX_HP;
    const fillW = Math.max(0, (w - 4) * ratio);
    if (fillW > 0) {
      ctx.fillStyle = fighter.isPlayer ? '#45b85c' : '#df4738';
      const fx = alignLeft ? x + 2 : x + w - 2 - fillW;
      ctx.beginPath();
      ctx.roundRect(fx, barY + 2, fillW, barH - 4, 4);
      ctx.fill();
    }

    ctx.strokeStyle = 'rgba(18, 10, 4, 0.38)';
    ctx.lineWidth = 1;
    const step = (w - 4) / RULES.MAX_HP;
    for (let i = 1; i < RULES.MAX_HP; i++) {
      const lx = x + 2 + i * step;
      ctx.beginPath();
      ctx.moveTo(lx, barY + 2);
      ctx.lineTo(lx, barY + barH - 2);
      ctx.stroke();
    }

    ctx.strokeStyle = '#f0a830';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(x, barY, w, barH, 6);
    ctx.stroke();

    const pillGap = 6;
    const pillW = Math.min(132, Math.floor((w - pillGap) / 2));
    const pillY = barY + barH + 5;
    const tReady = fighter.tornadoReady;
    const tText = tReady
      ? (pillW < 105 ? 'KASIRGA!' : 'KASIRGA HAZIR')
      : `Kasırga: ${fighter.tornadoTimer.toFixed(1)}s`;

    const dActive = fighter.isDefending;
    const dReady = fighter.defendReady;
    const dText = dActive
      ? 'Kalkan: AKTİF'
      : dReady
        ? (pillW < 105 ? 'KALKAN!' : 'Kalkan: HAZIR')
        : `Kalkan: ${fighter.defendTimer.toFixed(1)}s`;

    const tPillX = alignLeft ? x : x + w - pillW;
    const dPillX = alignLeft ? x + pillW + pillGap : x + w - pillW * 2 - pillGap;

    ctx.font = `800 ${pillW < 105 ? 9.5 : 10}px -apple-system, BlinkMacSystemFont, sans-serif`;
    ctx.textAlign = 'center';

    ctx.fillStyle = tReady ? '#b5341b' : 'rgba(34, 22, 13, 0.82)';
    ctx.beginPath();
    ctx.roundRect(tPillX, pillY, pillW, 17, 5);
    ctx.fill();
    ctx.fillStyle = tReady ? '#ffe6a3' : '#e6ccb2';
    ctx.fillText(tText, tPillX + pillW / 2, pillY + 12);

    ctx.fillStyle = dActive ? '#1298be' : dReady ? '#146d8c' : 'rgba(34, 22, 13, 0.82)';
    ctx.beginPath();
    ctx.roundRect(dPillX, pillY, pillW, 17, 5);
    ctx.fill();
    ctx.fillStyle = dActive ? '#ffffff' : dReady ? '#a6f4ff' : '#9ad9e8';
    ctx.fillText(dText, dPillX + pillW / 2, pillY + 12);

    ctx.restore();
  }

  function render() {
    ctx.save();
    if (state.shakeTime > 0) {
      const dx = (Math.random() * 2 - 1) * state.shakeMag;
      const dy = (Math.random() * 2 - 1) * state.shakeMag;
      ctx.translate(dx, dy);
    }

    drawDesertArena();

    if (state.player && state.enemy) {
      const fighters = [state.enemy, state.player];
      for (const f of fighters) {
        const progress =
          f.actionDuration > 0 ? Math.min(1, f.actionTime / f.actionDuration) : 0;
        drawFighterSprite(ctx, {
          sprite: f.info.sprite,
          x: f.x,
          y: f.y,
          face: f.face,
          animTime: state.animClock,
          action: f.action,
          actionProgress: progress,
          hurtFlash: f.hurtFlash,
        });
        if (f.isDefending) {
          drawShieldAura(ctx, f, state.animClock);
        }
      }

      drawFighterTag(
        state.player,
        `SEN • ${state.player.info.name}`,
        'rgba(45, 138, 66, 0.92)'
      );
      drawFighterTag(
        state.enemy,
        state.enemy.tornadoWarn > 0
          ? `⚠️ ${state.enemy.info.name} KASIRGA!`
          : `${state.enemy.info.name}`,
        'rgba(196, 56, 41, 0.92)'
      );
    } else {
      const center = STAGE.W * 0.5;
      drawFighterSprite(ctx, {
        sprite: ROSTER[state.selectedP1].sprite,
        x: center - 165,
        y: STAGE.GROUND_Y,
        face: 1,
        animTime: state.animClock,
        action: 'idle',
      });
      const previewEnemy = state.selectedP2 === state.selectedP1
        ? (state.selectedP1 + 1) % ROSTER.length
        : state.selectedP2;
      drawFighterSprite(ctx, {
        sprite: ROSTER[previewEnemy].sprite,
        x: center + 165,
        y: STAGE.GROUND_Y,
        face: -1,
        animTime: state.animClock + 1.1,
        action: 'idle',
      });
    }

    for (const t of state.tornadoes) {
      drawTornado(t);
    }

    for (const pt of state.particles) {
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const pop of state.popups) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, pop.life / pop.maxLife);
      ctx.font = pop.big
        ? '900 22px -apple-system, BlinkMacSystemFont, sans-serif'
        : '900 16px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.textAlign = 'center';
      ctx.strokeStyle = '#241205';
      ctx.lineWidth = 4;
      ctx.strokeText(pop.text, pop.x, pop.y);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pop.x, pop.y);
      ctx.restore();
    }

    drawHUD();

    if (state.bannerTimer > 0) {
      const bannerH = STAGE.H < 420 ? 46 : 54;
      const bannerY = Math.round(STAGE.H * 0.28);
      ctx.save();
      ctx.fillStyle = 'rgba(22, 13, 6, 0.84)';
      ctx.fillRect(0, bannerY, STAGE.W, bannerH);
      ctx.strokeStyle = '#f0a830';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, bannerY);
      ctx.lineTo(STAGE.W, bannerY);
      ctx.moveTo(0, bannerY + bannerH);
      ctx.lineTo(STAGE.W, bannerY + bannerH);
      ctx.stroke();

      ctx.fillStyle = '#fff5e0';
      ctx.font = `900 ${STAGE.H < 420 ? 21 : 23}px -apple-system, BlinkMacSystemFont, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(state.bannerText, STAGE.W / 2, bannerY + bannerH / 2 + 1);
      ctx.restore();
    }

    ctx.restore();
  }

  function setupControls() {
    // Sol Yatay Hareket Kapsülü (#move-pad: yalnızca Sol/Sağ, kaydırarak anında geçiş)
    const movePad = document.getElementById('move-pad');
    const btnLeft = document.getElementById('btn-left');
    const btnRight = document.getElementById('btn-right');
    const padTouchIds = new Set();

    function applyMoveState(leftOn, rightOn) {
      input.left = leftOn;
      input.right = rightOn;
      if (btnLeft) btnLeft.classList.toggle('pressed', leftOn);
      if (btnRight) btnRight.classList.toggle('pressed', rightOn);
    }

    function evaluateMoveTouches(touchList) {
      if (!movePad) return;
      const rect = movePad.getBoundingClientRect();
      const midX = rect.left + rect.width * 0.5;
      let leftOn = false;
      let rightOn = false;
      const activeIds = new Set();

      for (let i = 0; i < touchList.length; i++) {
        const t = touchList[i];
        activeIds.add(t.identifier);
        if (!padTouchIds.has(t.identifier)) continue;
        if (t.clientX < midX - 2) leftOn = true;
        else if (t.clientX > midX + 2) rightOn = true;
      }

      for (const id of padTouchIds) {
        if (!activeIds.has(id)) padTouchIds.delete(id);
      }

      applyMoveState(leftOn, rightOn);
    }

    if (movePad) {
      movePad.addEventListener(
        'touchstart',
        (ev) => {
          ev.preventDefault();
          sfx.unlock();
          for (let i = 0; i < ev.changedTouches.length; i++) {
            padTouchIds.add(ev.changedTouches[i].identifier);
          }
          evaluateMoveTouches(ev.touches);
        },
        { passive: false }
      );

      movePad.addEventListener(
        'touchmove',
        (ev) => {
          ev.preventDefault();
          evaluateMoveTouches(ev.touches);
        },
        { passive: false }
      );

      const handleMoveEnd = (ev) => {
        ev.preventDefault();
        for (let i = 0; i < ev.changedTouches.length; i++) {
          padTouchIds.delete(ev.changedTouches[i].identifier);
        }
        evaluateMoveTouches(ev.touches);
      };

      movePad.addEventListener('touchend', handleMoveEnd, { passive: false });
      movePad.addEventListener('touchcancel', handleMoveEnd, { passive: false });
    }

    // Masaüstü fare desteği (Sol / Sağ)
    [
      { el: btnLeft, isLeft: true },
      { el: btnRight, isLeft: false },
    ].forEach(({ el, isLeft }) => {
      if (!el) return;
      el.addEventListener('mousedown', (ev) => {
        ev.preventDefault();
        sfx.unlock();
        applyMoveState(isLeft, !isLeft);
      });
      const release = () => {
        if (isLeft && input.left) applyMoveState(false, input.right);
        if (!isLeft && input.right) applyMoveState(input.left, false);
      };
      el.addEventListener('mouseup', release);
      el.addEventListener('mouseleave', release);
    });

    window.addEventListener('blur', () => {
      padTouchIds.clear();
      applyMoveState(false, false);
    });

    // 5 Dairesel Aksiyon Butonu (Savunma, Tokat, Zıpla, Tekme, Kasırga — anında çoklu dokunmatik)
    const tapActions = [
      { id: 'btn-defend', queueProp: 'defendQueued' },
      { id: 'btn-slap', queueProp: 'slapQueued' },
      { id: 'btn-jump', queueProp: 'jumpQueued' },
      { id: 'btn-kick', queueProp: 'kickQueued' },
      { id: 'btn-tornado', queueProp: 'tornadoQueued' },
    ];

    tapActions.forEach(({ id, queueProp }) => {
      const el = document.getElementById(id);
      if (!el) return;
      const fire = (ev) => {
        ev.preventDefault();
        sfx.unlock();
        input[queueProp] = true;
        el.classList.add('pressed');
        setTimeout(() => el.classList.remove('pressed'), 95);
      };
      el.addEventListener('touchstart', fire, { passive: false });
      el.addEventListener('mousedown', fire);
    });

    window.addEventListener('keydown', (ev) => {
      if (ev.repeat) return;
      const k = ev.key.toLowerCase();
      if (k === 'arrowleft' || k === 'a') input.left = true;
      if (k === 'arrowright' || k === 'd') input.right = true;
      if (k === 'arrowup' || k === 'w') input.jumpQueued = true;
      if (k === 'arrowdown' || k === 's' || k === '4') input.defendQueued = true;
      if (k === 'j' || k === '1') input.slapQueued = true;
      if (k === 'k' || k === '2') input.kickQueued = true;
      if (k === 'l' || k === '3' || k === ' ') input.tornadoQueued = true;
    });

    window.addEventListener('keyup', (ev) => {
      const k = ev.key.toLowerCase();
      if (k === 'arrowleft' || k === 'a') input.left = false;
      if (k === 'arrowright' || k === 'd') input.right = false;
    });

    const controlsDeckEl = document.querySelector('.controls-deck');
    if (controlsDeckEl) {
      controlsDeckEl.addEventListener('contextmenu', (ev) => ev.preventDefault());
    }
  }

  document.getElementById('btn-fighters').addEventListener('click', () => {
    clearResultTimer();
    sfx.unlock();
    state.running = false;
    resultOverlay.classList.add('hidden');
    selectOverlay.classList.remove('hidden');
  });

  document.getElementById('result-change-btn').addEventListener('click', () => {
    clearResultTimer();
    sfx.unlock();
    state.running = false;
    resultOverlay.classList.add('hidden');
    selectOverlay.classList.remove('hidden');
  });

  const SOUND_ON_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M15.5 8.5a5 5 0 0 1 0 7"></path><path d="M18.8 5.2a9.5 9.5 0 0 1 0 13.6"></path></svg>';
  const SOUND_OFF_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><line x1="22" y1="9" x2="16" y2="15"></line><line x1="16" y1="9" x2="22" y2="15"></line></svg>';

  document.getElementById('btn-sound').addEventListener('click', (ev) => {
    const muted = sfx.toggleMute();
    ev.currentTarget.dataset.muted = String(muted);
    ev.currentTarget.innerHTML = muted ? SOUND_OFF_SVG : SOUND_ON_SVG;
  });

  document.getElementById('btn-ios-help').addEventListener('click', () => {
    iosOverlay.classList.remove('hidden');
  });

  document.getElementById('close-ios-btn').addEventListener('click', () => {
    iosOverlay.classList.add('hidden');
  });

  startFightBtn.addEventListener('click', startCampaign);

  window.addEventListener('resize', syncStageViewport);
  window.addEventListener('orientationchange', () => {
    setTimeout(syncStageViewport, 120);
  });
  if (window.ResizeObserver) {
    const stageEl = document.querySelector('.arena-stage');
    if (stageEl) {
      new ResizeObserver(syncStageViewport).observe(stageEl);
    }
  }

  renderCharacterSelect();
  setupControls();
  syncStageViewport();

  let lastTs = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
    lastTs = now;
    update(dt);
    render();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
