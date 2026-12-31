(() => {
  'use strict';

  const params = new URLSearchParams(location.search);
  const $ = (id) => document.getElementById(id);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const rand7 = () => 1 + Math.floor(Math.random() * 7);
  const i18n = window.DomainI18n;
  const lines = window.DomainLines;
  const stories = window.DomainScenes; // the four riichi stories (scenes.js)

  const machine = $('machine');
  const lcd = $('lcd');
  const banner = $('banner');
  const ticker = $('ticker');
  const intro = $('intro');
  const fever = $('fever');
  const doors = $('doors');
  const pop = $('pop');
  const reels = [...document.querySelectorAll('#lcd .reel')];
  const holdEls = [...document.querySelectorAll('.holds i')];
  const consecEls = [...document.querySelectorAll('.consec i')];

  // The seven characters of Private Pure Love Train decorate the numbers.
  // Canon (ch. 183): 3 = Yume Asagiri, 4 = Hiro Kato. The rest are ours.
  const CAST = {
    1: ['夕輝', 'Yuki Yamaguchi 山口夕輝'],
    2: ['雨矢', 'Aya Saito 斎藤雨矢'],
    3: ['夢', 'Yume Asagiri 朝霧夢'],
    4: ['空', 'Hiro Kato 加藤空'],
    5: ['小百合', 'Sayuri Amanokawa 天ノ川小百合'],
    6: ['涼香', 'Suzuka Shimizu 清水涼香'],
    7: ['紗夜花', 'Sayaka Yamaguchi 山口紗夜花'],
  };

  // 期待度 from the rule sheet: lit stars out of three.
  const STARS = { 1: '★☆☆', 2: '★★☆', 3: '★★★' };
  const MODE_KEYS = {
    normal: { badge: 'modeNormal', stage: 'stageNormal' },
    increased: { badge: 'modeIncreased', stage: 'stageIncreased' },
    faster: { badge: 'modeFaster', stage: 'stageFaster' },
  };
  // Until the server says otherwise (src/game.js ODDS).
  const DEFAULT_ODDS = { normal: 239, increased: 24, faster: 239 };
  const COLOR_CALL = { red: 'chance', gold: 'hot', rainbow: 'kakutei' };

  for (const row of document.querySelectorAll('.lamps')) {
    for (let n = 0; n < 18; n++) {
      const lamp = document.createElement('i');
      lamp.style.setProperty('--n', String(n));
      row.appendChild(lamp);
    }
  }

  // ---------- Settings (server config; URL parameters win, for OBS) ----------
  let cfg = {
    position: 'br', scale: 1, layout: 'normal', opacity: 1, intro: 'smart', jackpot: 'full', idleDim: true, muted: false,
    show: { crest: true, lamps: true, indicators: true, ticker: true, stats: true, day: true, usage: true },
    sound: { volume: 0.6, effects: true, music: true, voice: true },
    translation: 'auto',
    motion: 'auto',
  };

  // Discreet mode lays a quiet profile over the saved settings without
  // changing them, so switching it off brings everything back.
  // Quiet for a while does the same to the noise only, and ends by itself.
  function effective(c) {
    if (!c.discreet && c.quietUntil > Date.now()) {
      return { ...c, intro: c.intro === 'off' ? 'off' : 'compact', jackpot: c.jackpot === 'off' ? 'off' : 'compact', muted: true };
    }
    if (!c.discreet) return c;
    return {
      ...c,
      layout: 'mini',
      intro: 'off',
      jackpot: 'compact',
      muted: true,
      opacity: Math.min(c.opacity, 0.85),
      sound: { ...c.sound, voice: false, music: false },
    };
  }

  let asked = null; // the settings as saved, before discreet mode or quiet
  let quietTimer = null;
  function watchQuiet() {
    clearTimeout(quietTimer);
    const left = (asked.quietUntil || 0) - Date.now();
    $('quiet').hidden = left <= 0;
    if (left <= 0) return;
    const t = new Date(asked.quietUntil).toLocaleTimeString(i18n.lang() === 'pt' ? 'pt-BR' : [], { hour: '2-digit', minute: '2-digit' });
    i18n.put($('quiet'), 'quietUntil', { t });
    // Timers sleep with the computer, so look again every minute.
    quietTimer = setTimeout(() => (asked.quietUntil <= Date.now() ? applyConfig(asked) : watchQuiet()), Math.min(left + 200, 60000));
  }

  function applyConfig(next) {
    if (next) {
      asked = next;
      cfg = effective(next);
    }
    i18n.setLang(params.get('lang') || cfg.translation || 'auto');
    if (asked) watchQuiet();
    document.body.classList.toggle('no-tr', !i18n.lang());
    document.body.classList.toggle('reduce', reduced());
    const layout = params.get('layout') || cfg.layout || 'normal';
    for (const l of ['normal', 'compact', 'mini']) document.body.classList.toggle(`layout-${l}`, l === layout);
    // 1, 2 or 3 lines, or 'all': as many as fit on the screen.
    const lines = params.has('lines') ? params.get('lines') : cfg.lines;
    linesWanted = lines === 'all' || lines === undefined || Number(lines) > 3 ? Infinity : Math.max(0, Number(lines) || 0);
    renderSessions();
    translateStatic();
    if (lastUsage) renderUsage();
    const pos = params.get('pos') || cfg.position;
    machine.dataset.pos = ['br', 'bl', 'tr', 'tl'].includes(pos) ? pos : 'br';
    const root = document.documentElement.style;
    root.setProperty('--hud-opacity', String(Number(params.get('opacity')) || cfg.opacity));
    for (const part of Object.keys(cfg.show)) document.body.classList.toggle(`hide-${part}`, !cfg.show[part]);
    root.setProperty('--scale', String(fitScale()));
    if (!cfg.idleDim) machine.classList.remove('idle');
    sound.setMuted(cfg.muted || params.has('mute') || !cfg.sound.effects || cfg.sound.volume === 0);
    sound.volume = cfg.sound.volume;
    sound.voiceOn = cfg.sound.voice !== false && !params.has('novoice');
    if (!musicOn()) ['round', 'expand'].forEach((k) => custom.stop(k));
    else {
      custom.setVolume(cfg.sound.volume);
      // Sound back on (discreet mode off, unmuted) in the middle of a round:
      // the round song picks up again for the time that is left.
      if (roundEndsAt && roundEndsAt > Date.now() && !custom.playing('round')) playRoundSong(roundEndsAt);
    }
  }
  // The machine never takes more than ~60% of the screen height, so small
  // or scaled displays still have room to work.
  function fitScale() {
    const wanted = Number(params.get('scale')) || cfg.scale;
    // Conversation lines do not shrink the machine: they fill the space left.
    const natural = (machine.offsetHeight - $('conv-lines').offsetHeight) || 480;
    const width = machine.offsetWidth || 400;
    return Math.min(wanted, (innerHeight * 0.6) / natural, (innerWidth * 0.45) / width);
  }
  addEventListener('resize', () => {
    document.documentElement.style.setProperty('--scale', String(fitScale()));
    // More or less room: lines that did not fit may fit now, and the other way round.
    renderSessions();
  });

  // Less motion: chosen in Settings, or asked for by the system ("auto").
  const systemReduce = matchMedia('(prefers-reduced-motion: reduce)');
  const reduced = () => {
    const m = params.get('motion') || cfg.motion || 'auto';
    return m === 'reduced' || (m === 'auto' && systemReduce.matches);
  };
  systemReduce.addEventListener('change', () => document.body.classList.toggle('reduce', reduced()));
  const SMART_GAP_MS = 10 * 60 * 1000;
  let lastFullIntro = 0;
  // smart: full screen for the first expansion, or after 10 quiet minutes;
  // on the machine otherwise.
  function introMode() {
    let mode = params.get('intro') || cfg.intro;
    if (mode === 'smart') mode = Date.now() - lastFullIntro > SMART_GAP_MS ? 'full' : 'compact';
    if (mode === 'full' && reduced()) mode = 'compact';
    if (mode === 'full') lastFullIntro = Date.now();
    return mode;
  }
  function jackpotMode() {
    const mode = params.get('jackpot') || cfg.jackpot;
    return mode === 'full' && reduced() ? 'compact' : mode;
  }
  const musicOn = () => !cfg.muted && !params.has('mute') && cfg.sound.music && cfg.sound.volume > 0;

  if (params.has('preview')) {
    document.body.classList.add('preview');
    $('preview-bar').hidden = false;
    $('demo-btn').addEventListener('click', () => {
      sound.unlock();
      fetch('/demo', { method: 'POST' });
    });
  }

  // ---------- Sound ----------
  // Synthesised in the spirit of a pachinko hall: steel-ball clatter, the
  // rising "kyuin" of a hot effect, a brassy jackpot fanfare. Every event
  // can be replaced by your own file in the custom folder (see README).
  const sound = {
    ctx: null,
    muted: false,
    volume: 0.6,
    noise: null,
    // Every sound goes through one master volume, so muting silences what is
    // already scheduled too (a fanfare or ball clatter can be queued seconds
    // ahead), not only what starts afterwards.
    master: null,
    files: new Set(), // your own sound files that are playing
    setMuted(muted) {
      this.muted = muted;
      if (this.master) {
        const t = this.ctx.currentTime;
        this.master.gain.cancelScheduledValues(t);
        this.master.gain.setValueAtTime(muted ? 0 : 1, t);
      }
      if (!muted) return;
      for (const a of this.files) a.pause();
      this.files.clear();
      if ('speechSynthesis' in window) speechSynthesis.cancel();
    },
    unlock() {
      if (!this.ctx) {
        try { this.ctx = new AudioContext(); } catch { return; }
        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted ? 0 : 1;
        this.master.connect(this.ctx.destination);
        const len = this.ctx.sampleRate;
        this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const d = this.noise.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      }
      if (this.ctx.state === 'suspended') this.ctx.resume();
    },
    ready() {
      if (this.muted) return false;
      this.unlock();
      return Boolean(this.ctx);
    },
    out(vol) {
      const gain = this.ctx.createGain();
      gain.gain.value = vol * this.volume * 1.25;
      gain.connect(this.master);
      return gain;
    },
    tone(freq, dur, { type = 'square', vol = 0.04, at = 0, to, vibrato, filter } = {}) {
      if (!this.ready()) return;
      const t = this.ctx.currentTime + at;
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      if (to) osc.frequency.exponentialRampToValueAtTime(to, t + dur);
      if (vibrato) {
        const lfo = this.ctx.createOscillator();
        const depth = this.ctx.createGain();
        lfo.frequency.value = vibrato[0];
        depth.gain.value = vibrato[1];
        lfo.connect(depth).connect(osc.frequency);
        lfo.start(t);
        lfo.stop(t + dur + 0.05);
      }
      env.gain.setValueAtTime(0.0001, t);
      env.gain.exponentialRampToValueAtTime(1, t + 0.008);
      env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      let node = osc.connect(env);
      if (filter) {
        const f = this.ctx.createBiquadFilter();
        f.type = 'lowpass';
        f.frequency.value = filter;
        node = node.connect(f);
      }
      node.connect(this.out(vol));
      osc.start(t);
      osc.stop(t + dur + 0.05);
    },
    hiss(dur, { at = 0, vol = 0.05, type = 'bandpass', freq = 4000, q = 6 } = {}) {
      if (!this.ready()) return;
      const t = this.ctx.currentTime + at;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noise;
      const f = this.ctx.createBiquadFilter();
      f.type = type;
      f.frequency.value = freq;
      f.Q.value = q;
      const env = this.ctx.createGain();
      env.gain.setValueAtTime(1, t);
      env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(f).connect(env).connect(this.out(vol));
      src.start(t, Math.random() * 0.5);
      src.stop(t + dur + 0.02);
    },
    // Your own file for this event, if there is one.
    file(name) {
      const url = custom.sound(name);
      if (!url || this.muted) return false;
      const a = new Audio(url);
      a.volume = this.volume;
      this.files.add(a);
      a.addEventListener('ended', () => this.files.delete(a), { once: true });
      a.play().catch(() => {});
      return true;
    },

    // Steel balls rattling through the machine (じゃらじゃら).
    clatter(seconds, perSecond = 40, vol = 0.05) {
      const n = Math.round(seconds * perSecond);
      for (let i = 0; i < n; i++) {
        this.hiss(0.02 + Math.random() * 0.03, { at: Math.random() * seconds, vol: vol * (0.5 + Math.random()), freq: 3000 + Math.random() * 4000, q: 10 });
      }
    },
    // Each mode has its own sound, so you hear where the machine is: the
    // quiet station, bells climbing in 確変, wheels over the joints in 時短.
    spin(mode) {
      if (mode === 'increased') [1319, 1568, 1976].forEach((f, i) => this.tone(f, 0.12, { type: 'triangle', vol: 0.035, at: i * 0.055 }));
      else if (mode === 'faster') [0, 0.07, 0.24, 0.31].forEach((at) => this.hiss(0.05, { at, vol: 0.06, type: 'lowpass', freq: 520, q: 2 }));
    },
    modeIn(mode) {
      if (mode === 'increased') [659, 831, 988, 1319, 1661].forEach((f, i) => this.tone(f, i === 4 ? 0.7 : 0.14, { type: 'square', vol: 0.032, at: i * 0.09, filter: 4200 }));
      else if (mode === 'faster') [784, 988, 784, 988].forEach((f, i) => this.tone(f, 0.2, { type: 'sine', vol: 0.05, at: i * 0.2 }));
      else [659, 523, 392].forEach((f, i) => this.tone(f, 0.4, { type: 'sine', vol: 0.045, at: i * 0.22 }));
    },
    feat() { [1047, 1319, 1568, 2093].forEach((f, i) => this.tone(f, 0.3, { type: 'triangle', vol: 0.045, at: i * 0.08 })); },
    tick() { this.hiss(0.012, { vol: 0.03, type: 'highpass', freq: 5000, q: 1 }); },
    clack() {
      this.hiss(0.04, { vol: 0.12, freq: 1800, q: 3 });
      this.tone(160, 0.07, { type: 'triangle', vol: 0.1, to: 80 });
    },
    // The rising "kyuin" a machine makes for a hot notice.
    kyuin(level = 1) {
      if (this.file('kyuin')) return;
      const top = 2400 + level * 400;
      this.tone(700, 0.32, { type: 'square', vol: 0.035, to: top, vibrato: [28, 40], filter: 5000 });
      this.tone(1050, 0.32, { type: 'sine', vol: 0.03, to: top * 1.5, at: 0.02 });
      this.tone(top, 0.35, { type: 'sine', vol: 0.025, at: 0.3, vibrato: [8, 30] });
    },
    expand() {
      if (this.file('expand')) return;
      this.tone(55, 2.2, { type: 'sine', vol: 0.4, to: 40 });
      this.hiss(1.6, { vol: 0.05, type: 'lowpass', freq: 600, q: 0.7, at: 0.05 });
      [880, 1175, 1568].forEach((f, i) => this.tone(f, 0.6, { type: 'sine', vol: 0.04, at: 1.3 + i * 0.12 }));
      this.tone(40, 0.5, { type: 'square', vol: 0.12, at: 2.95, to: 30, filter: 400 });
    },
    // Shutter doors: a heavy sliding clank (ガシャン).
    door(color) {
      if (this.file('door')) return;
      this.hiss(0.25, { vol: 0.06, type: 'lowpass', freq: 900, q: 0.8 });
      this.hiss(0.08, { vol: 0.12, freq: 1300, q: 4, at: 0.26 });
      this.tone(70, 0.18, { type: 'square', vol: 0.08, at: 0.26, filter: 300 });
      if (color === 'gold' || color === 'rainbow') this.kyuin(color === 'rainbow' ? 3 : 2);
    },
    // Reserve ball: a bright "chin", higher for hotter colours.
    ball(color) {
      if (this.file('ball')) return;
      const f = { green: 2093, red: 2637, gold: 3136, rainbow: 3520 }[color] || 2093;
      this.tone(f, 0.18, { type: 'sine', vol: 0.05 });
      this.tone(f * 2.01, 0.12, { type: 'sine', vol: 0.02 });
      if (color === 'gold' || color === 'rainbow') this.kyuin(color === 'rainbow' ? 3 : 2);
    },
    consec(n) {
      if (this.file('consec')) return;
      for (let i = 0; i < n; i++) this.tone(660 + i * 165, 0.1, { type: 'square', vol: 0.035, at: i * 0.1, filter: 3500 });
      this.hiss(0.15, { vol: 0.05, type: 'highpass', freq: 3000, q: 0.7, at: n * 0.1 });
    },
    riichi() {
      if (this.file('riichi')) return;
      this.kyuin(1);
      this.tone(196, 0.35, { type: 'sawtooth', vol: 0.06, at: 0.32, filter: 1200 });
      this.tone(294, 0.35, { type: 'sawtooth', vol: 0.05, at: 0.32, filter: 1200 });
    },
    tension() {
      this.tone(70, 0.18, { type: 'sine', vol: 0.32 });
      this.tone(70, 0.18, { type: 'sine', vol: 0.24, at: 0.22 });
    },
    swarm() { this.clatter(1.2, 18, 0.04); this.tone(520, 1.1, { type: 'triangle', vol: 0.03, to: 880 }); },
    cutin() {
      this.hiss(0.3, { vol: 0.07, type: 'highpass', freq: 2000, q: 0.7 });
      this.tone(90, 0.25, { type: 'square', vol: 0.1, at: 0.15, filter: 400 });
    },
    // Jackpot fanfare.
    jackpot() {
      if (this.file('jackpot')) return;
      const brass = (f, at, dur) => this.tone(f, dur, { type: 'sawtooth', vol: 0.045, at, filter: 2600 });
      [[523, 659, 784], [587, 740, 880], [659, 831, 988]].forEach((chord, i) => chord.forEach((f) => brass(f, i * 0.16, 0.16)));
      [523, 659, 784, 1047].forEach((f) => brass(f, 0.5, 1.4));
      for (let i = 0; i < 8; i++) this.tone(2637, 0.15, { type: 'sine', vol: 0.03, at: 0.6 + i * 0.18 });
    },
    // The barrier breaking: a crack, then glassy shards.
    shatter() {
      if (this.file('shatter')) return;
      this.hiss(0.08, { vol: 0.16, type: 'highpass', freq: 1800, q: 0.7 });
      this.tone(90, 0.3, { type: 'square', vol: 0.1, filter: 500 });
      for (let i = 0; i < 14; i++) {
        this.tone(2400 + Math.random() * 3200, 0.12 + Math.random() * 0.2, { type: 'sine', vol: 0.025, at: 0.04 + Math.random() * 0.5 });
      }
      this.hiss(0.6, { vol: 0.05, type: 'highpass', freq: 5000, q: 0.5, at: 0.05 });
    },
    miss() {
      if (this.file('miss')) return;
      this.tone(520, 0.7, { type: 'sine', vol: 0.09, to: 140, vibrato: [7, 25] });
    },
    // A blow, then the tape running backwards.
    hit() {
      this.hiss(0.1, { vol: 0.14, type: 'lowpass', freq: 700, q: 0.8 });
      this.tone(110, 0.22, { type: 'square', vol: 0.09, to: 45, filter: 500 });
    },
    rewind() {
      if (this.file('rewind')) return;
      this.tone(300, 0.45, { type: 'sawtooth', vol: 0.04, to: 1500, vibrato: [34, 60], filter: 2600 });
      this.hiss(0.45, { vol: 0.05, type: 'bandpass', freq: 2200, q: 2 });
    },
    heal() {
      if (this.file('heal')) return;
      [523, 784, 1047, 1568].forEach((f, i) => this.tone(f, 0.25, { type: 'sine', vol: 0.05, at: i * 0.06 }));
      this.hiss(0.5, { vol: 0.03, type: 'highpass', freq: 6000, q: 0.7 });
    },
    bonus() { this.tone(988, 0.07, { vol: 0.04, filter: 4000 }); this.tone(1319, 0.3, { vol: 0.04, at: 0.07, filter: 4000 }); this.clatter(0.6, 30, 0.035); },
    kakutei() {
      if (this.file('kakutei')) return;
      this.kyuin(3);
      for (let i = 0; i < 6; i++) this.tone(1568 + i * 220, 0.1, { type: 'square', vol: 0.035, at: 0.35 + i * 0.05, filter: 5000 });
    },
    done() { this.tone(784, 0.16, { type: 'sine', vol: 0.05 }); this.tone(1175, 0.3, { type: 'sine', vol: 0.05, at: 0.12 }); },
    chime() { this.tone(988, 0.3, { type: 'sine', vol: 0.08 }); this.tone(1319, 0.5, { type: 'sine', vol: 0.08, at: 0.16 }); },
    close() { this.tone(196, 0.9, { type: 'triangle', vol: 0.08, to: 98 }); },

    // Optional announcer, using a Japanese voice installed on the computer.
    voiceOn: true,
    jaVoice: null,
    say(text) {
      if (this.muted || !this.voiceOn || !('speechSynthesis' in window)) return;
      if (!this.jaVoice) this.jaVoice = speechSynthesis.getVoices().find((v) => /^ja/i.test(v.lang)) || null;
      if (!this.jaVoice) return;
      const u = new SpeechSynthesisUtterance(text);
      u.voice = this.jaVoice;
      u.lang = this.jaVoice.lang;
      u.rate = 1.15;
      u.pitch = 1.3;
      u.volume = Math.min(1, this.volume * 1.2);
      speechSynthesis.cancel();
      speechSynthesis.speak(u);
    },
  };
  if ('speechSynthesis' in window) speechSynthesis.onvoiceschanged = () => { sound.jaVoice = null; };

  // ---------- Your own art and music (~/.zasatsu-bakuto/custom) ----------
  // The app ships no official assets. People who own them can drop files in
  // the custom folder; see README.
  const OWN_MUSIC = 0.5; // the machine's own music sits under everything else
  const AUDIO_EXT = /\.(mp3|ogg|wav|m4a)$/i;
  const custom = {
    images: new Map(), // base name -> url
    sounds: new Map(),
    audio: new Map(),
    async load() {
      try {
        const res = await fetch('/custom/manifest.json');
        const { files } = await res.json();
        for (const name of files) {
          const base = name.replace(/\.[^.]+$/, '').toLowerCase();
          const url = `/custom/${encodeURIComponent(name)}`;
          (AUDIO_EXT.test(name) ? this.sounds : this.images).set(base, url);
        }
      } catch {
        return;
      }
      const art = (id, key) => {
        const url = this.images.get(key);
        if (url) {
          $(id).style.backgroundImage = `url("${url}")`;
          $(id).classList.add('has');
        }
      };
      art('intro-art', 'intro');
      art('jackpot-art', 'jackpot');
      reels.forEach((r) => setSymbol(r, Number(r.dataset.s) || 7));
    },
    url(key) { return this.images.get(key); },
    sound(key) { return this.sounds.get(key); },
    // Music: the round song and the expansion theme.
    // `from`: seconds already played (picking a round back up mid-way).
    play(key, { until, from = 0 } = {}) {
      const url = this.sounds.get(key);
      if (!musicOn()) return;
      // Without a file of yours, the machine plays its own music (music.js).
      if (!url && key === 'round') return this.own(until, from);
      if (!url) return;
      this.stop(key);
      const a = new Audio(url);
      a.volume = cfg.sound.volume;
      // A song shorter than the round starts over, so the music lasts all 4:11.
      a.loop = Boolean(until);
      if (from > 0) {
        a.addEventListener('loadedmetadata', () => {
          a.currentTime = Number.isFinite(a.duration) && a.duration > 0 ? from % a.duration : from;
        }, { once: true });
      }
      a.play().catch(() => {});
      this.audio.set(key, a);
      // Only stop this very song: a later round may have started another one.
      if (until) setTimeout(() => this.audio.get(key) === a && this.stop(key), Math.max(0, until - Date.now()));
    },
    synth: null,
    own(until, from) {
      sound.unlock();
      if (!sound.ctx) return;
      if (!this.synth) this.synth = window.RoundMusic.create(sound.ctx, sound.ctx.destination);
      this.synth.start(cfg.sound.volume * OWN_MUSIC, from);
      clearTimeout(this.synthEnd);
      if (until) this.synthEnd = setTimeout(() => this.synth.stop(), Math.max(0, until - Date.now()));
    },
    playing(key) { return this.audio.has(key) || (key === 'round' && Boolean(this.synth && this.synth.playing())); },
    setVolume(v) {
      for (const a of this.audio.values()) a.volume = v;
      if (this.synth) this.synth.setVolume(v * OWN_MUSIC);
    },
    stop(key) {
      if (key === 'round' && this.synth) this.synth.stop();
      const a = this.audio.get(key);
      if (a) a.pause();
      this.audio.delete(key);
    },
  };

  // ---------- Sound log ----------
  // Every sound the machine plays is noted (what, when, and whether it was
  // muted at that moment) and sent to the app, which keeps the last ones in
  // ~/.zasatsu-bakuto/sound-log.json. If a sound ever plays while muted,
  // the log says exactly which one. Only while debugging: the app turns it
  // on with ZASATSU_SOUND_LOG=1 (sent in the hello message).
  let soundLogOn = false;
  const soundLog = [];
  const INTERNAL = new Set(['out', 'tone', 'hiss', 'ready', 'unlock', 'setMuted', 'tick']);
  for (const [name, fn] of Object.entries(sound)) {
    if (typeof fn !== 'function' || INTERNAL.has(name)) continue;
    sound[name] = function logged(...args) {
      soundLog.push({ at: Date.now(), what: name, muted: this.muted, master: this.master ? this.master.gain.value : null });
      return fn.apply(this, args);
    };
  }
  const customPlay = custom.play;
  custom.play = function logged(key, opts) {
    soundLog.push({ at: Date.now(), what: `music:${key}`, muted: sound.muted, music: musicOn() });
    return customPlay.call(this, key, opts);
  };
  setInterval(() => {
    if (!soundLog.length) return;
    const batch = soundLog.splice(0, soundLog.length);
    if (!soundLogOn) return;
    fetch('/sound-log', { method: 'POST', body: JSON.stringify(batch) }).catch(() => {});
  }, 2000);

  // ---------- Reels ----------
  function setSymbol(reel, s) {
    const art = custom.url(`reel-${s}`);
    reel.style.backgroundImage = art ? `url("${art}")` : '';
    reel.classList.toggle('has-art', Boolean(art));
    reel.dataset.s = String(s);
    reel.querySelector('.num').textContent = String(s);
    // Kanji name on the plate, romaji under it when translations are on.
    const who = reel.querySelector('.who');
    const romaji = CAST[s][1].split(' ')[0];
    who.innerHTML = '';
    const ja = document.createElement('span');
    ja.className = 'ja';
    ja.textContent = CAST[s][0];
    who.appendChild(ja);
    if (i18n.lang()) {
      const tr = document.createElement('span');
      tr.className = 'tr';
      tr.textContent = romaji;
      who.appendChild(tr);
    }
    reel.title = CAST[s][1];
  }
  reels.forEach((r) => setSymbol(r, 7));

  const spinners = new Map();
  function startSpin(reel, speed = 'fast') {
    stopTimer(reel);
    reel.classList.remove('land', 'spinning', 'slow', 'lit');
    reel.classList.add(speed === 'fast' ? 'spinning' : 'slow');
    const every = speed === 'fast' ? 55 : 170;
    spinners.set(reel, setInterval(() => {
      setSymbol(reel, rand7());
      if (speed === 'fast' && reel === reels[0]) sound.tick();
    }, every));
  }
  function stopTimer(reel) {
    clearInterval(spinners.get(reel));
    spinners.delete(reel);
  }
  function land(reel, s) {
    stopTimer(reel);
    reel.classList.remove('spinning', 'slow', 'land');
    setSymbol(reel, s);
    void reel.offsetWidth;
    reel.classList.add('land');
    sound.clack();
  }
  async function spinAll(symbols, { stopAt = 3 } = {}) {
    const faster = currentMode === 'faster';
    reels.forEach((r) => startSpin(r));
    await sleep(faster ? 220 : 420);
    for (let i = 0; i < stopAt; i++) {
      land(reels[i], symbols[i]);
      await sleep(faster ? 90 : 170);
    }
  }

  // ---------- Machine state ----------
  const MODES = ['riichi', 'hot', 'win', 'miss', 'attention', 'done', 'heal', 'expanding', 'hurt'];
  let cabinet = null;
  let currentMode = 'normal';
  let riichiOn = false;
  let tensionTimer = null;

  // text: an i18n key, '' to clear, or undefined to keep the banner.
  function setCabinet(next, text, vars) {
    machine.classList.remove(...MODES);
    void machine.offsetWidth;
    if (next) machine.classList.add(...next.split(' '));
    cabinet = next;
    if (text !== undefined) say(text, vars);
  }
  function say(key, vars) {
    if (!key) {
      banner.innerHTML = '';
      delete banner.dataset.key;
    } else {
      i18n.put(banner, key, vars);
    }
  }

  // Static labels; run again when the language changes.
  let lastMode = { mode: 'normal', jitanLeft: 0 };
  let lastDomain = 'closed';
  function translateStatic() {
    i18n.put($('stage-sign'), 'line');
    i18n.put($('lbl-hold'), 'hold');
    i18n.put($('lbl-consec'), 'consecLabel');
    i18n.put($('lbl-spins'), 'spins');
    i18n.put($('lbl-jackpots'), 'jackpots');
    i18n.put($('lbl-renchan'), 'renchan');
    i18n.put($('lbl-bestchain'), 'bestChain');
    renderBars();
    renderDay();
    i18n.put($('round-label'), 'unlimited');
    i18n.put($('intro-caption'), 'sureHit');
    $('intro-en').textContent = i18n.t('expandFull').tr;
    i18n.put($('fever-title'), 'jackpotWord');
    i18n.put($('cutin-title'), 'cutinTitle');
    i18n.put($('cutin-line'), 'cutinLine');
    i18n.put($('title-name'), 'titleName');
    i18n.put($('intro-ver'), 'introVer');
    i18n.put($('intro-odds'), 'odds');
    i18n.put($('sfx-do'), 'sfxDo');
    i18n.put($('sfx-don'), 'sfxDon');
    i18n.put($('sfx-card'), 'sfxDododo');
    document.querySelectorAll('.gogo').forEach((g) => i18n.put(g, 'sfxGogo'));
    i18n.put($('shutter-label'), 'shutter');
    i18n.put($('round-song'), 'roundSong');
    i18n.put($('lbl-best'), 'bestLabel');
    if (!ticker.dataset.live) i18n.put(ticker, 'tickerStart');
    i18n.put($('demo-btn'), 'previewDemo');
    i18n.put($('preview-note'), 'previewNote');
    i18n.put($('riichi-call'), 'riichiCall');
    i18n.put($('yume-tag'), 'yumeTag');
    i18n.put($('tate-tr'), 'expand');
    document.querySelectorAll('.reel').forEach((r) => setSymbol(r, Number(r.dataset.s) || 7));
    i18n.put($('demo-tag'), 'demo');
    $('rules').innerHTML = i18n.rulesHtml();
    const hint = (key) => { const { ja, tr } = i18n.t(key); return tr ? `${ja}\n${tr}` : ja; };
    document.querySelector('.holds').title = hint('holdHint');
    document.querySelector('.consec').title = hint('consecHint');
    $('best').title = hint('bestHint');
    document.querySelector('.title .cr').title = hint('crHint');
    if (banner.dataset.key) i18n.put(banner, banner.dataset.key, banner.dataset.vars ? JSON.parse(banner.dataset.vars) : undefined);
    applyMode(lastMode.mode, lastMode.jitanLeft, lastMode.odds);
    applyDomain(lastDomain);
    applyStage(lastStage);
    setWho();
    renderSessions(lastSessions);
  }

  function setScene(scene) {
    lcd.dataset.scene = scene;
    if (scene !== 'riichi') {
      lcd.classList.remove('playing', 'won', 'lost', 'yume');
      stories.stop();
      delete lcd.dataset.scenario;
      delete lcd.dataset.stars;
    }
  }

  let modeKnown = false; // no jingle for the mode the page opens in
  // The badge names the mode and the jackpot odds that come with it.
  function applyMode(mode, jitanLeft, odds = DEFAULT_ODDS[mode] || 239) {
    const before = currentMode;
    currentMode = mode || 'normal';
    if (modeKnown && before !== currentMode) sound.modeIn(currentMode);
    lastMode = { mode: currentMode, jitanLeft, odds };
    const keys = MODE_KEYS[currentMode] || MODE_KEYS.normal;
    const badge = $('mode');
    badge.dataset.mode = currentMode;
    if (currentMode === 'faster' && jitanLeft) i18n.put(badge, 'modeFasterLeft', { n: jitanLeft, odds });
    else i18n.put(badge, keys.badge, { odds });
    machine.dataset.mode = currentMode;
    lcd.dataset.mode = currentMode;
    i18n.put($('stage-sub'), keys.stage);
  }

  function applyDomain(domain) {
    lastDomain = domain;
    machine.dataset.domain = domain;
    i18n.put($('domain-state'), { open: 'domainOpen', round: 'domainRound', closed: 'domainClosed' }[domain] || 'domainClosed');
    if (lastSessions) renderSessions();
  }

  let lastStage = { holds: [], best: null, consecutive: 0, guaranteed: false };
  function applyStage(stage) {
    if (!stage) return;
    lastStage = stage;
    holdEls.forEach((el, i) => {
      const c = stage.holds[i];
      if (c && el.dataset.c !== c) {
        el.dataset.c = c;
        el.classList.remove('new');
        void el.offsetWidth;
        el.classList.add('new');
      } else if (!c) {
        delete el.dataset.c;
      }
    });
    // 疑似連: one redo shows x2, two x3, three x4 (confirmed).
    consecEls.forEach((el, i) => el.classList.toggle('on', i < stage.consecutive));
    // The ×N stamp in the corner of the screen, as in the chapter 187 panel.
    const stamp = $('xstamp');
    stamp.textContent = stage.consecutive ? `×${stage.consecutive + 1}` : '';
    stamp.classList.toggle('on', stage.consecutive > 0);
    stamp.classList.toggle('max', stage.consecutive >= 3);
    document.querySelector('.consec').classList.toggle('full', stage.consecutive >= 3);
    // Best effect so far this stage: what the chance looks like.
    const best = $('best');
    if (stage.guaranteed) {
      i18n.put(best, 'kakuteiShort');
      best.dataset.c = 'rainbow';
      best.classList.add('kakutei');
    } else {
      best.classList.remove('kakutei');
      const key = { green: 'colorGreen', red: 'colorRed', gold: 'colorGold', rainbow: 'colorRainbow' }[stage.best] || 'bestNone';
      i18n.put(best, key);
      if (stage.best) best.dataset.c = stage.best;
      else delete best.dataset.c;
    }
  }

  // As on the counter above a real machine: spins since the last jackpot,
  // jackpots, the streak and its record, then one bar per past jackpot.
  let lastStats = null;
  function updateStats(stats) {
    if (!stats) return;
    lastStats = stats;
    $('s-spins').textContent = String(stats.since === undefined ? stats.spins : stats.since).padStart(3, '0');
    $('s-jackpots').textContent = String(stats.jackpots);
    $('s-renchan').textContent = String(stats.renchan);
    $('s-best').textContent = String(stats.bestRenchan || 0);
    renderBars();
  }
  function renderBars() {
    const box = $('bars');
    const hits = (lastStats && lastStats.hits) || [];
    const sign = `${i18n.lang()}|${hits.map((h) => h.at).join()}`;
    if (box.dataset.sign === sign) return;
    box.dataset.sign = sign;
    const { ja, tr } = i18n.t(hits.length ? 'barsTip' : 'barsNone');
    box.title = [ja, tr].filter(Boolean).join(' · ');
    box.setAttribute('aria-label', `${tr || ja}${hits.length ? `: ${hits.map((h) => h.spins).join(', ')}` : ''}`);
    box.replaceChildren(...Array.from({ length: 10 }, (_, i) => {
      const bar = document.createElement('i');
      const h = hits[i - (10 - hits.length)];
      if (h) {
        // One block per 24 spins, ten at most, as the hall counters draw it.
        bar.style.setProperty('--h', String(Math.max(1, Math.min(10, Math.ceil(h.spins / 24)))));
        bar.dataset.k = h.odd ? 'kakuhen' : 'jitan';
        if (h.real) bar.classList.add('real');
      }
      return bar;
    }));
  }

  // ---------- The day, the week and the next goal ----------
  // While agents work, today's real results. When nothing is going on it
  // turns the page slowly: today, the week, the goal that is closest.
  let lastDay = null;
  let dayPage = 0;
  function dayParts(key, d) {
    const parts = [];
    if (d.testsGreen + d.testsRed) parts.push(['✓', d.testsGreen, 'dayGreen', 'pass'], ['✗', d.testsRed, 'dayRed', 'fail']);
    if (d.fixes) parts.push([null, d.fixes, 'dayFixes', '']);
    if (d.commits) parts.push([null, d.commits, 'dayCommits', '']);
    if (d.waits) parts.push([null, lines.elapsed(d.waitMs), 'dayWait', '']);
    return parts;
  }
  function renderDay() {
    const box = $('day');
    if (!lastDay) return void box.replaceChildren();
    const resting = !lastSessions || !lastSessions.list.some((s) => ACTIVE_STATES.has(s.state));
    const page = resting ? dayPage % 3 : 0;
    const head = document.createElement('b');
    const body = [];
    if (page === 2 && lastDay.next) {
      i18n.put(head, 'dayNext');
      const goal = document.createElement('span');
      const { ja, tr } = i18n.t(`feat_${lastDay.next.id}`);
      goal.textContent = `${tr || ja}${lastDay.next.target > 1 ? ` ${lastDay.next.have}/${lastDay.next.target}` : ''}`;
      body.push(goal);
    } else {
      const week = page === 1;
      i18n.put(head, week ? 'dayWeek' : 'dayToday');
      const parts = dayParts(week ? 'dayWeek' : 'dayToday', week ? lastDay.week : lastDay.today);
      for (const [mark, n, key, result] of parts) {
        const el = document.createElement('span');
        const { ja, tr } = i18n.t(key, { n });
        el.textContent = mark ? `${mark} ${n}` : tr || ja;
        if (result) el.dataset.result = result;
        if (mark) el.setAttribute('aria-label', `${n} ${tr || ja}`);
        body.push(el);
      }
      if (!parts.length) {
        const none = document.createElement('span');
        i18n.put(none, 'dayNone');
        none.className = 'none';
        body.push(none);
      }
    }
    box.replaceChildren(head, ...body);
    const { ja, tr } = i18n.t('openData');
    box.title = tr || ja;
  }
  setInterval(() => {
    dayPage += 1;
    renderDay();
  }, 9000);

  // A goal reached: a card at the foot of the machine, one at a time, that
  // never covers the reels nor who is waiting for you.
  const featQueue = [];
  let featOn = false;
  async function showFeats(ids) {
    featQueue.push(...ids);
    if (featOn) return;
    featOn = true;
    const box = $('feat');
    while (featQueue.length) {
      const id = featQueue.shift();
      const word = document.createElement('b');
      const what = document.createElement('span');
      i18n.put(word, 'featWord');
      i18n.put(what, `feat_${id}`);
      box.replaceChildren(word, what);
      box.classList.add('on');
      sound.feat();
      await sleep(4600);
      box.classList.remove('on');
      await sleep(400);
    }
    featOn = false;
  }

  // Plays a CSS animation from its start.
  function again(el, name) {
    el.classList.remove(name);
    void el.offsetWidth;
    el.classList.add(name);
  }
  // 出玉: steel balls pour over the screen.
  function pour(n) {
    if (reduced()) return;
    const box = $('pour');
    box.replaceChildren(...Array.from({ length: n }, () => {
      const ball = document.createElement('i');
      ball.style.setProperty('--x', String(Math.round(Math.random() * 96)));
      ball.style.setProperty('--d', String(Math.round(Math.random() * n * 26)));
      return ball;
    }));
    again(box, 'on');
    setTimeout(() => box.replaceChildren(), n * 26 + 1200);
  }

  function showPop(kind, key, vars) {
    pop.dataset.kind = kind;
    i18n.put(pop, key, vars);
    pop.classList.remove('show');
    void pop.offsetWidth;
    pop.classList.add('show');
  }

  // Idle: the screen dims and plays デモ画面 like a machine nobody is
  // sitting at, slowly showing the cast on the reels.
  let idleTimer;
  let attract = null;
  function stopAttract() {
    clearInterval(attract);
    attract = null;
    lcd.classList.remove('attract');
  }
  function startAttract() {
    if (attract || reduced() || riichiOn || lcd.dataset.scene !== 'stage') return;
    lcd.classList.add('attract');
    let n = 0;
    attract = setInterval(() => {
      n = (n % 7) + 1;
      reels.forEach((r, i) => setSymbol(r, ((n + i * 2) % 7) + 1));
    }, 2600);
  }
  function wake() {
    machine.classList.remove('idle');
    stopAttract();
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => {
      if (cfg.idleDim) machine.classList.add('idle');
      startAttract();
    }, 90000);
  }

  // ---------- The conversations ----------
  // One machine plays for every conversation. Each active one gets a line:
  // its colour, project, title, what it is doing and its last action, so the
  // list grows and shrinks with the conversations in progress (up to the
  // "lines" setting). One that finished stays a little while, faded. The
  // line of the conversation that just acted lights up. With no active
  // conversation (or 0 lines) a single line names the last one to act.
  let currentWho = null;
  let lastSessions = null;
  let linesWanted = Infinity;
  const RECENT_MS = 20 * 60 * 1000; // a finished conversation keeps its line this long, with what the agent said
  const ACTIVE_STATES = new Set(['working', 'riichi', 'waiting']);
  const WHY_KEYS = { permission: 'whyPermission', question: 'whyQuestion', plan: 'whyPlan', limit: 'whyLimit', login: 'whyLogin', resume: 'whyResume', error: 'whyError' };
  const STATE_KEYS = { error: 'stError', background: 'stBackground', idle: 'stIdle', working: 'stWorking', riichi: 'stRiichi', waiting: 'stWaiting', done: 'stDone', round: 'stRound', silent: 'stSilent' };

  function setWho(who) {
    if (who) currentWho = who;
    const w = currentWho;
    const dot = $('who-dot');
    if (!w) {
      dot.style.removeProperty('--c');
      $('who-label').textContent = '';
      i18n.put($('who-title'), 'whoNone');
    } else {
      dot.style.setProperty('--c', w.color);
      $('who-label').textContent = w.label;
      $('who-title').textContent = w.title ? `“${w.title}”` : '';
      machine.style.setProperty('--who', w.color);
    }
    markCurrent();
    whoChecks();
  }

  // With the lines off (or in Mini), the one line left still shows the real
  // results of the conversation it names.
  function whoChecks() {
    const box = $('who-checks');
    const s = currentWho && lastSessions && lastSessions.list.find((x) => x.id === currentWho.id);
    box.replaceChildren(...(s ? lines.chips(s).map(chipEl) : []));
  }

  function markCurrent() {
    for (const li of $('conv-lines').children) li.classList.toggle('now', Boolean(currentWho) && li.dataset.id === currentWho.id);
  }

  function renderSessions(msg) {
    if (msg) lastSessions = msg;
    const now = Date.now();
    const list = (lastSessions ? lastSessions.list : []).filter((s) => ACTIVE_STATES.has(s.state) || s.state === 'error' || now - s.lastAt < RECENT_MS);
    renderCalls();
    const box = $('conv-lines');
    const show = linesWanted > 0 && list.length > 0;
    if (pointerOver) setPointer(false);
    box.hidden = !show;
    $('who-row').hidden = show;
    box.innerHTML = '';
    if (!show) return;
    const inRound = machine.dataset.domain === 'round';
    for (const s of list.slice(0, linesWanted)) {
      const li = document.createElement('li');
      li.className = 'conv';
      li.dataset.id = s.id;
      let state = inRound && (s.state === 'working' || s.state === 'riichi') ? 'round' : s.state;
      if (s.silent) state = 'silent';
      if (s.state === 'done' && s.background) state = 'background';
      li.dataset.state = state;
      li.style.setProperty('--c', s.color);
      const dot = document.createElement('i');
      dot.className = 'dot';
      const name = document.createElement('b');
      name.className = 'name';
      name.textContent = s.label;
      const title = document.createElement('span');
      title.className = 'title';
      title.textContent = s.title ? `“${s.title}”` : '';
      if (s.model || s.cost) {
        const model = document.createElement('small');
        model.className = 'model';
        model.textContent = [s.model, s.cost ? `$${s.cost.toFixed(2)}` : ''].filter(Boolean).join(' ');
        title.append(model);
      }
      const chip = document.createElement('span');
      chip.className = 'st';
      i18n.put(chip, STATE_KEYS[state] || 'stIdle', state === 'silent' ? { m: lines.minutesSince(s.lastAt, now) } : state === 'background' ? { n: s.background } : undefined);
      const act = document.createElement('span');
      act.className = 'act';
      // How long this turn has run, then the last action.
      const busy = s.turnStartedAt && ACTIVE_STATES.has(s.state);
      act.textContent = [busy ? `⏱ ${lines.elapsed(now - s.turnStartedAt)}` : '', lines.words(s)].filter(Boolean).join(' · ');
      act.title = [act.textContent, s.model, s.cost ? `US$ ${s.cost.toFixed(2)}` : ''].filter(Boolean).join('\n');
      if (!s.asks && !s.said && s.failure) act.classList.add('bad');
      li.append(dot, name, title, chip);
      // Real results stay by the state; what changed goes with the action.
      const all = lines.chips(s);
      const results = all.filter((c) => c.result !== 'work');
      const work = all.filter((c) => c.result === 'work');
      const row = document.createElement('div');
      row.className = 'act-row';
      row.append(act, ...work.map(chipEl));
      li.append(row);
      if (results.length) {
        const checks = document.createElement('span');
        checks.className = 'checks';
        checks.append(...results.map(chipEl));
        li.append(checks);
      }
      if (s.link) {
        li.classList.add('linked');
        const { ja, tr } = i18n.t('openConv');
        li.title = tr ? `${ja} · ${tr}` : ja;
      }
      box.appendChild(li);
    }
    fitLines(list.length);
    markCurrent();
    whoChecks();
  }

  // Who needs you, always in sight: drawn from the conversations themselves,
  // so it shows at once (it waits for no animation, not even the jackpot)
  // and goes away the moment you answer.
  function renderCalls() {
    const box = $('calls');
    const waiting = (lastSessions ? lastSessions.list : []).filter((s) => s.state === 'waiting').sort((a, b) => (a.waitingSince || 0) - (b.waitingSince || 0));
    box.hidden = !waiting.length;
    if (!waiting.length) return;
    const s = waiting[0];
    i18n.put($('calls-title'), 'yourTurnFrom', { who: s.label });
    i18n.put($('calls-why'), WHY_KEYS[s.why] || 'whyQuestion');
    $('calls-what').textContent = (s.answer && s.answer.text) || s.asks || '';
    box.classList.toggle('answering', Boolean(s.answer));
    const answer = $('answer');
    if (answer.dataset.id !== ((s.answer && s.answer.id) || '')) {
      answer.dataset.id = (s.answer && s.answer.id) || '';
      answer.dataset.at = String(Date.now());
    }
    answer.hidden = !s.answer;
    if (s.answer) {
      i18n.put($('answer-yes'), 'answerYes');
      i18n.put($('answer-no'), 'answerNo');
    }
    const more = $('calls-more');
    if (waiting.length > 1) i18n.put(more, 'moreWaiting', { n: waiting.length - 1 });
    else more.textContent = '';
  }

  // A real-result chip (see lines.js): ✓ 12, ✗ 1/12, build ✓, ctx 82%.
  function chipEl({ result, text, key, more }) {
    const el = document.createElement('span');
    el.className = 'chk';
    el.dataset.result = result;
    el.textContent = text;
    const { ja, tr } = i18n.t(key);
    el.title = [tr ? `${ja} · ${tr}` : ja, more].filter(Boolean).join(': ');
    return el;
  }

  // Lines never push the machine off the screen: the last ones give way to
  // a "+N more" line.
  const SCREEN_MARGIN = 16;
  function fitLines(total) {
    const box = $('conv-lines');
    const fits = () => machine.getBoundingClientRect().height <= innerHeight - SCREEN_MARGIN * 2;
    let shown = box.children.length;
    if (shown >= total && fits()) return;
    const more = document.createElement('li');
    more.className = 'conv more';
    box.appendChild(more);
    i18n.put(more, 'moreConv', { n: total - shown });
    while (shown > 1 && !fits()) {
      box.removeChild(box.children[shown - 1]);
      shown -= 1;
      i18n.put(more, 'moreConv', { n: total - shown });
    }
  }

  // A line with a link opens its conversation in the Claude app. The desktop
  // overlay is click-through, so it asks to take clicks while the pointer is
  // over such a line.
  // Taking clicks is dangerous: the overlay covers the whole screen, so it
  // must let go as soon as the pointer is not on such a line. Every pointer
  // move anywhere re-checks; while over a line the request is renewed, and
  // the desktop app lets go by itself if renewals stop (see onPointer).
  const post = (url) => fetch(url, { method: 'POST' }).catch(() => {});
  const convLines = $('conv-lines');
  let pointerOver = false;
  let renewedAt = 0;
  function setPointer(over) {
    if (over && pointerOver && Date.now() - renewedAt < 300) return;
    if (!over && !pointerOver) return;
    pointerOver = over;
    renewedAt = Date.now();
    post(`/pointer?over=${over ? 1 : 0}`);
  }
  // During the full-screen jackpot only the answer can be clicked.
  const overLink = (target) => Boolean(target && target.closest && target.closest(document.body.classList.contains('fever-on') ? '#answer' : '.conv.linked, #day, #answer'));
  document.addEventListener('mousemove', (ev) => setPointer(overLink(ev.target)));
  document.addEventListener('mouseleave', () => setPointer(false));
  addEventListener('blur', () => setPointer(false));
  document.addEventListener('pointercancel', () => setPointer(false));
  document.addEventListener('visibilitychange', () => document.hidden && setPointer(false));

  // Something worth seeing: ask the desktop app to bring the machine to the
  // front (it does not keep pushing itself up on a timer).
  const RAISE_ON = new Set(['expand', 'riichi', 'jackpot', 'attention', 'call', 'round-end', 'miss']);
  let lastRaise = 0;
  function raiseFor(type) {
    if (!RAISE_ON.has(type) || Date.now() - lastRaise < 1500) return;
    lastRaise = Date.now();
    post('/raise');
  }
  convLines.addEventListener('click', (ev) => {
    const li = ev.target.closest('.conv.linked');
    if (!li) return;
    li.classList.add('opening');
    setTimeout(() => li.classList.remove('opening'), 600);
    post(`/open?session=${encodeURIComponent(li.dataset.id)}`);
  });

  // Your answer to a permission. A click in the first moments does not count:
  // the buttons may have appeared under a click meant for something else.
  const ANSWER_GUARD_MS = 700;
  $('answer').addEventListener('click', (ev) => {
    const button = ev.target.closest('button');
    const box = $('answer');
    if (!button || !box.dataset.id || Date.now() - Number(box.dataset.at) < ANSWER_GUARD_MS) return;
    post(`/answer?id=${encodeURIComponent(box.dataset.id)}&behavior=${button.dataset.v}`);
    box.hidden = true;
  });

  // The day line opens the data page: the app's window, or here a new tab.
  $('day').addEventListener('click', async () => {
    const r = await post('/window?name=data');
    if (!r || !r.ok) open('data.html', '_blank');
  });

  // Finished conversations leave the list after a while.
  setInterval(() => lastSessions && renderSessions(), 15000);

  // ---------- Plan usage ----------
  // How much of the plan's 5-hour session and of the week is used, as two
  // pies. The numbers come from Claude Code's status line; with no plan
  // limits (an API key, for example) the row stays hidden.
  let lastUsage = null;
  const USAGE_KEYS = { session: 'usageSession', week: 'usageWeek' };

  function resetText(resetsAt) {
    if (!resetsAt) return null;
    const ms = resetsAt * 1000 - Date.now();
    if (ms <= 0) return null;
    const min = Math.round(ms / 60000);
    if (min < 60 * 24) {
      const h = Math.floor(min / 60);
      return { key: 'usageResets', t: h ? `${h}h${String(min % 60).padStart(2, '0')}` : `${min} min` };
    }
    const lang = i18n.lang() || 'en';
    const when = new Intl.DateTimeFormat(lang === 'pt' ? 'pt-BR' : 'en', { weekday: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(resetsAt * 1000));
    return { key: 'usageResetsOn', t: when };
  }

  function renderUsage(usage) {
    if (usage !== undefined) lastUsage = usage;
    const box = $('usage');
    const windows = lastUsage || {};
    let any = false;
    for (const el of box.querySelectorAll('.use')) {
      const k = el.dataset.k;
      const w = windows[k];
      const live = w && (!w.resetsAt || w.resetsAt * 1000 > Date.now());
      el.hidden = !live;
      if (!live) continue;
      any = true;
      const used = Math.max(0, Math.min(100, w.used));
      el.style.setProperty('--p', used.toFixed(1));
      el.dataset.level = used >= 85 ? 'high' : used >= 60 ? 'mid' : 'low';
      el.querySelector('.pct').textContent = `${Math.round(w.used)}%`;
      i18n.put(el.querySelector('.lbl'), USAGE_KEYS[k]);
      const rs = resetText(w.resetsAt);
      const rsEl = el.querySelector('.rs');
      if (rs) i18n.put(rsEl, rs.key, { t: rs.t });
      else rsEl.textContent = '';
    }
    box.hidden = !any;
  }
  // Reset times count down; finished windows disappear.
  setInterval(() => lastUsage && renderUsage(), 30000);

  // ---------- Round countdown (4:11) ----------
  let roundEndsAt = null;
  // The round song, from where it would be now: the round lasts 4:11, so
  // time already gone = 4:11 minus what is left.
  const ROUND_SECONDS = 4 * 60 + 11;
  function playRoundSong(endsAt) {
    const gone = ROUND_SECONDS - Math.max(0, (endsAt - Date.now()) / 1000);
    custom.play('round', { until: endsAt, from: Math.max(0, gone) });
  }
  setInterval(() => {
    if (!roundEndsAt) return;
    const left = Math.max(0, roundEndsAt - Date.now());
    const s = Math.ceil(left / 1000);
    $('countdown').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }, 250);

  // ---------- 大当たり: the domain disappears ----------
  // Ch. 187: on a jackpot the domain disappears and the music starts. The
  // barrier breaks into shards; then cursed energy and music notes rise.
  function buildShards() {
    const box = $('shards');
    box.innerHTML = '';
    const n = 16;
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * Math.PI * 2;
      const a1 = ((i + 1) / n) * Math.PI * 2;
      const j = () => (Math.random() - 0.5) * 0.18;
      const pt = (a, r) => `${50 + Math.cos(a) * r}% ${50 + Math.sin(a) * r}%`;
      const shard = document.createElement('i');
      shard.style.clipPath = `polygon(${50 + j() * 40}% ${50 + j() * 40}%, ${pt(a0 + j(), 160)}, ${pt(a1 + j(), 160)})`;
      const mid = (a0 + a1) / 2;
      shard.style.setProperty('--dx', `${Math.cos(mid) * (40 + Math.random() * 30)}vmax`);
      shard.style.setProperty('--dy', `${Math.sin(mid) * (40 + Math.random() * 30)}vmax`);
      shard.style.setProperty('--rot', `${(Math.random() - 0.5) * 90}deg`);
      shard.style.setProperty('--delay', `${Math.random() * 0.12}s`);
      box.appendChild(shard);
    }
  }

  // Cursed energy: thin flame tongues rising from the bottom of the screen.
  function buildAura() {
    const box = $('aura');
    box.innerHTML = '';
    for (let i = 0; i < 22; i++) {
      const f = document.createElement('i');
      f.style.left = `${(i / 22) * 100 + (Math.random() - 0.5) * 4}%`;
      f.style.height = `${25 + Math.random() * 35}vh`;
      f.style.width = `${3 + Math.random() * 4}vw`;
      f.style.setProperty('--delay', `${-Math.random() * 1.6}s`);
      f.style.setProperty('--dur', `${1.2 + Math.random() * 0.9}s`);
      box.appendChild(f);
    }
  }

  function buildNotes() {
    const box = $('notes');
    box.innerHTML = '';
    const glyphs = ['♪', '♫', '♬', '♩'];
    for (let i = 0; i < 18; i++) {
      const note = document.createElement('i');
      note.textContent = glyphs[i % glyphs.length];
      note.style.left = `${4 + Math.random() * 92}%`;
      note.style.setProperty('--delay', `${Math.random() * 1.8}s`);
      note.style.setProperty('--sway', `${(Math.random() - 0.5) * 80}px`);
      note.style.fontSize = `${18 + Math.random() * 26}px`;
      box.appendChild(note);
    }
  }

  function feverText(e) {
    if (e.hiddenRevealed) return { key: 'feverHidden', cls: 'hidden' };
    if (e.odd) return { key: 'feverIncreased', cls: '' };
    return { key: 'feverFaster', cls: 'faster' };
  }

  const FEVER_MS = 6200;
  const SHATTER_AT = 2300;
  function showFever(e) {
    const s = e.reels[0];
    document.querySelectorAll('#fever-reels .reel').forEach((r) => setSymbol(r, s));
    const { key, cls } = feverText(e);
    const sub = $('fever-sub');
    sub.className = `sub ${cls}`.trim();
    i18n.put(sub, key);
    i18n.put($('fever-sub2'), 'feverRound');
    $('fever-song').textContent = `${e.guaranteed ? '確定 · ' : ''}♪ Admiring You ♪`;
    buildShards();
    buildAura();
    buildNotes();
    fever.classList.remove('on', 'broken');
    void fever.offsetWidth;
    fever.classList.add('on');
    document.body.classList.add('fever-on');
    setPointer(false);
    // The domain holds while the cards line up, then breaks.
    setTimeout(() => {
      fever.classList.add('broken');
      sound.shatter();
    }, SHATTER_AT);
    setTimeout(() => {
      fever.classList.remove('on', 'broken');
      document.body.classList.remove('fever-on');
    }, FEVER_MS);
  }

  // The reels give under an effect that hits them.
  const shot = $('shot');
  function strike(how) {
    lcd.classList.remove('struck', 'pressed');
    void lcd.offsetWidth;
    lcd.classList.add(how);
  }

  // ---------- Riichi helpers ----------
  function startTension() {
    clearInterval(tensionTimer);
    sound.tension();
    tensionTimer = setInterval(() => sound.tension(), 1100);
  }
  function stopTension() {
    clearInterval(tensionTimer);
    tensionTimer = null;
  }

  // 群予告: a swarm crosses the screen. Trains are normal; anything else
  // confirms the jackpot (rule sheet).
  async function groupNotice(kind) {
    const swarm = $('swarm');
    swarm.innerHTML = '';
    const glyph = kind === 'other' ? '💗' : '🚃';
    for (let i = 0; i < 14; i++) {
      const s = document.createElement('i');
      s.textContent = glyph;
      s.style.setProperty('--y', `${8 + Math.random() * 70}%`);
      s.style.setProperty('--d', `${Math.random() * 0.6}s`);
      swarm.appendChild(s);
    }
    swarm.classList.remove('go');
    void swarm.offsetWidth;
    swarm.classList.add('go');
    say('group');
    sound.swarm();
    await sleep(1500);
    if (kind === 'other') {
      showPop('kakutei', 'groupOther');
      sound.kakutei();
      sound.say('確定');
      await sleep(900);
    }
  }

  // 天ノ川カットイン: senpai joins the riichi.
  function cutIn() {
    const el = $('cutin');
    el.classList.remove('go');
    void el.offsetWidth;
    el.classList.add('go');
    sound.cutin();
  }

  async function resolveRiichi(e, won) {
    stopTension();
    const wasPlaying = riichiOn;
    riichiOn = false;
    if (!wasPlaying) {
      // Overlay joined mid-riichi: play a short version.
      await spinAll(e.reels, { stopAt: 2 });
      showRiichi(e);
      await sleep(1200);
    }
    lcd.classList.remove('playing');
    if (e.scenario.id === 'final') {
      // The train leaves and the platform looks empty; only then do we
      // learn where Yume is (ch. 183).
      stories.end($('story'), 'tease');
      i18n.put($('riichi-story'), 'finalTease');
      await sleep(1900);
    }
    lcd.classList.add(won ? 'won' : 'lost');
    stories.end($('story'), won ? 'win' : 'lose');
    i18n.put($('riichi-story'), `${e.scenario.id}${won ? 'Win' : 'Lose'}`);
    startSpin(reels[2], 'fast');
    await sleep(700);
    if (!won) {
      land(reels[2], e.reels[0]); // stop on the winning number for a heartbeat…
      await sleep(260);
    }
    land(reels[2], e.reels[2]); // …then slip one notch (or stay, on a win)
    if (won) reels.forEach((r) => r.classList.add('lit'));
    await sleep(500);
  }

  function showRiichi(e) {
    lcd.classList.remove('won', 'lost');
    lcd.classList.toggle('yume', Boolean(e.chanceUps && e.chanceUps.yume));
    lcd.dataset.scenario = e.scenario.id;
    lcd.dataset.stars = String(e.scenario.stars);
    i18n.put($('riichi-jp'), e.scenario.id);
    i18n.put($('riichi-stars'), 'expectationStars', { stars: STARS[e.scenario.stars] });
    stories.play($('story'), e.scenario.id, (key) => i18n.put($('riichi-story'), key));
    setScene('riichi');
    lcd.classList.add('playing');
  }

  async function expandCompact() {
    setCabinet('expanding', 'expand');
    showPop('expand', 'expandFull');
    sound.expand();
    await sleep(1600);
  }

  async function expandFull() {
    intro.classList.remove('on');
    void intro.offsetWidth;
    intro.classList.add('on');
    sound.expand();
    await sleep(3870);
  }

  // ---------- Event handlers ----------
  const handlers = {
    async expand(e) {
      applyMode(e.mode, e.jitanLeft, e.odds);
      const mode = introMode();
      if (mode === 'full') await expandFull();
      else if (mode === 'compact') await expandCompact();
      applyDomain('open');
      applyStage(e.stage);
      setScene('stage');
      setCabinet(null, 'expand');
      if (mode === 'full') {
        await sleep(350);
        intro.classList.remove('on');
      }
    },

    async spin(e) {
      applyMode(e.mode, e.jitanLeft, e.odds);
      if (riichiOn) return;
      again($('feed'), 'drop'); // a ball falls into the start pocket: that is what spins the reels
      const { kind, color } = e.indicator;
      setCabinet(null, e.stage.guaranteed ? 'kakuteiShort' : '');
      // 先読み: a hot effect lights the screen edge before anything else.
      if (color === 'gold' || color === 'rainbow') {
        lcd.dataset.hot = color;
        lcd.classList.remove('hotflash');
        void lcd.offsetWidth;
        lcd.classList.add('hotflash');
      }
      if (kind === 'door') {
        doors.dataset.color = color;
        doors.classList.remove('slam');
        void doors.offsetWidth;
        doors.classList.add('slam');
        strike('pressed');
        sound.door(color);
        await sleep(560);
      } else {
        // Effects are attacks (ch. 182): the ball flies in and bounces off.
        shot.dataset.color = color;
        shot.classList.remove('fly');
        void shot.offsetWidth;
        shot.classList.add('fly');
        strike('struck');
        sound.ball(color);
        await sleep(reduced() ? 0 : 420);
      }
      applyStage(e.stage);
      sound.spin(currentMode);
      await spinAll(e.reels);
      if (COLOR_CALL[color]) say(COLOR_CALL[color]);
      if (e.jitanEnded) showPop('close', 'jitanEnd');
    },

    // Something failed: the machine takes the blow, until the agent does it again.
    async damage() {
      if (riichiOn) return;
      setCabinet('hurt', 'damage');
      sound.hit();
      await sleep(700);
    },

    // 疑似連: the sequence runs backwards, the damage comes undone, and it
    // plays again (ch. 187). When the replay does not hold, only the ×N goes.
    async replay(e) {
      if (riichiOn) return;
      machine.classList.remove(...MODES);
      if (e.indicator.failed) {
        applyStage(e.stage);
        showPop('reset', 'consecFail');
        sound.miss();
        await sleep(900);
        return;
      }
      const x = e.stage.consecutive + 1;
      lcd.classList.remove('rewind');
      void lcd.offsetWidth;
      lcd.classList.add('rewind');
      sound.rewind();
      await sleep(520);
      lcd.classList.remove('rewind');
      applyStage(e.stage);
      showPop('consec', 'consec', { n: x });
      sound.consec(x);
      say('consecUndone');
      await spinAll(e.reels);
      if (e.stage.consecutive === 3) {
        showPop('kakutei', 'consec4');
        sound.kakutei();
        sound.say('確定');
        say('consec4Banner');
        await sleep(1000);
      }
    },

    // Tests that had no riichi on screen still say how they went.
    async result(e) {
      if (riichiOn) return;
      const { passed } = e.tests;
      setCabinet(passed === false ? 'miss' : null, e.cut ? 'testsCut' : passed ? 'testsGreen' : passed === false ? 'testsRedOnly' : 'testsUnknownOnly');
      if (passed) sound.done();
      await sleep(1500);
    },

    async hold(e) {
      applyStage(e.stage);
      if (e.indicator.kind === 'ball') sound.ball(e.indicator.color);
    },

    async riichi(e) {
      applyStage(e.stage);
      setCabinet(null, '');
      const ups = e.chanceUps || {};
      if (ups.group) await groupNotice(ups.group);
      await spinAll(e.reels, { stopAt: 2 });
      sound.riichi();
      showRiichi(e);
      startSpin(reels[2], 'slow');
      riichiOn = true;
      const hot = e.scenario.stars === 3 || ups.yume || ups.amanokawa;
      setCabinet(hot ? 'riichi hot' : 'riichi', e.riichiKind === 'lottery' ? 'riichiLottery' : e.riichiKind === 'check' ? 'riichiCheck' : 'riichi');
      sound.say('リーチ');
      startTension();
      if (ups.yume) showPop('yume', 'yume');
      if (ups.amanokawa) {
        await sleep(1400);
        if (riichiOn) cutIn();
      }
    },

    async jackpot(e) {
      await resolveRiichi(e, true);
      setCabinet('win', 'jackpot');
      applyMode(e.mode, e.jitanLeft, e.odds);
      applyDomain('round');
      applyStage(e.stage);
      sound.jackpot();
      sound.say('大当たり');
      updateStats(e.stats);
      custom.play('round', { until: e.roundEndsAt });
      const mode = jackpotMode();
      if (mode === 'full') {
        showFever(e);
        await sleep(1800);
      } else {
        showPop('kakutei', mode === 'compact' ? feverText(e).key : 'jackpot');
        await sleep(1400);
      }
      roundEndsAt = e.roundEndsAt;
      setScene('round');
      pour(70);
      if (mode === 'full') await sleep(FEVER_MS - 1800);
      // Ch. 187: Hakari calls for the music to start.
      showPop('kakutei', 'musicStart');
      await sleep(1300);
      if (e.stats && e.stats.renchan >= 2) {
        showPop('kakutei', 'renchan2', { n: e.stats.renchan });
        sound.kakutei();
        await sleep(1300);
      }
      setCabinet(null, 'unlimited');
    },

    async miss(e) {
      await resolveRiichi(e, false);
      sound.miss();
      // Green tests that lose the draw must never read as red tests.
      const reason = { 'tests-red': 'testsRed', 'tests-green': 'testsGreenMiss', unknown: e.riichiKind === 'check' ? 'checkUnknownMiss' : 'testsUnknown', expired: 'timeUp', cut: e.riichiKind === 'check' ? 'timeUp' : 'testsCut', lottery: 'missLottery', 'check-red': 'checkRed', 'check-green': 'checkGreenMiss' }[e.reason] || 'miss';
      setCabinet('miss', reason);
      await sleep(e.reason === 'lottery' ? 900 : 1600);
      setScene('stage');
      applyStage(e.stage);
      if (e.stage.carried) {
        // Confirmed means confirmed: the jackpot waits for green.
        showPop('kakutei', 'carried');
        sound.kakutei();
      } else showPop('reset', 'reset');
      await sleep(e.stage.carried ? 1600 : 700);
    },

    async heal(e) {
      const red = e.tests && e.tests.passed === false;
      setCabinet('heal', red ? 'healTestsRed' : 'healBanner');
      showPop('heal', 'heal');
      sound.heal();
      await sleep(red ? 2600 : 900);
      setCabinet(null, 'unlimited');
    },

    async bonus(e) {
      const green = e.tests && e.tests.passed;
      if (green) setCabinet(null, 'testsGreen');
      showPop('bonus', 'bonus');
      sound.bonus();
      pour(26);
      await sleep(green ? 2200 : 600);
      if (green) setCabinet(null, 'unlimited');
    },

    async 'round-end'(e) {
      roundEndsAt = null;
      custom.stop('round');
      applyMode(e.mode, e.jitanLeft, e.odds);
      applyDomain('closed');
      setScene('stage');
      setCabinet(null, 'roundEnd');
      showPop('close', 'roundEnd');
      sound.close();
      await sleep(900);
    },

    async collapse(e) {
      applyDomain('closed');
      applyStage(e.stage);
      setScene('stage');
      showPop('close', 'collapse');
      sound.close();
      setCabinet(null, 'collapse');
      await sleep(700);
    },

    // The call bar and the chime already played (see receive).
    async attention(e) {
      const who = e.who ? e.who.label : e.label;
      if (stillWaiting()) setCabinet('attention', who ? 'yourTurnFrom' : 'yourTurn', { who });
    },

    // Another conversation (not on screen) needs you.
    async call(e) {
      if (!stillWaiting()) return;
      setCabinet('attention', 'yourTurnFrom', { who: e.who ? e.who.label : '' });
      showPop('call', 'yourTurnFrom', { who: e.who ? e.who.label : '' });
      await sleep(1200);
    },

    // A turn ended by itself, by an error or a usage limit, or by you.
    async 'turn-end'(e) {
      const who = e.who ? e.who.label : e.label;
      if (e.how && e.how !== 'interrupted') {
        setCabinet('miss', { limit: 'errLimit', login: 'errLogin' }[e.how] || 'errApi', { who });
        sound.close();
        await sleep(2600);
        return;
      }
      if (cabinet === 'attention') return;
      const inRound = machine.dataset.domain === 'round';
      const others = Boolean(lastSessions && lastSessions.list.some((s) => ACTIVE_STATES.has(s.state)));
      if (e.background) setCabinet(inRound ? null : 'done', 'doneBackground', { who, n: e.background });
      else setCabinet(inRound ? null : 'done', e.how ? 'doneStopped' : others || inRound ? 'doneFrom' : 'done', { who });
      if (inRound || others) {
        sound.done();
        await sleep(1800);
        if (inRound) setCabinet(null, 'unlimited');
      }
    },
  };

  const calmDown = () => setCabinet(riichiOn ? 'riichi' : null, riichiOn ? 'riichi' : '');
  const stillWaiting = () => !lastSessions || !lastSessions.list.length || lastSessions.list.some((s) => s.state === 'waiting');

  // ---------- Queue ----------
  const queue = [];
  let busy = false;
  async function pump() {
    if (busy) return;
    busy = true;
    while (queue.length) {
      const e = queue.shift();
      try {
        await handlers[e.type](e);
      } catch (err) {
        console.error(err);
      }
      updateStats(e.stats);
    }
    busy = false;
  }

  function hello(e) {
    soundLogOn = Boolean(e.soundLog);
    applyConfig(e.config);
    if (e.who !== undefined) {
      currentWho = e.who;
      setWho(e.who);
    }
    if (e.sessions) renderSessions(e.sessions);
    if (e.usage !== undefined) renderUsage(e.usage);
    if (e.day) {
      lastDay = e.day;
      renderDay();
    }
    updateStats(e.stats);
    modeKnown = false;
    applyMode(e.mode, e.jitanLeft, e.odds);
    modeKnown = true;
    applyDomain(e.domain);
    applyStage(e.stage);
    if (e.domain === 'round' && e.roundEndsAt) {
      roundEndsAt = e.roundEndsAt;
      // Back on a conversation that is mid-round (or the page reloaded): the music goes on.
      if (!custom.playing('round')) playRoundSong(e.roundEndsAt);
      setScene('round');
      setCabinet(null, 'unlimited');
    } else {
      roundEndsAt = null;
      custom.stop('round');
      riichiOn = false;
      stopTension();
      setScene('stage');
      setCabinet(null, e.domain === 'open' ? 'expand' : 'ready');
    }
  }

  function receive(e) {
    if (e.type === 'hello') return hello(e);
    if (e.type === 'config') return applyConfig(e.config);
    raiseFor(e.type);
    if (e.type === 'sessions') {
      renderSessions(e);
      // Answered: the machine stops calling, whatever comes next.
      if (cabinet === 'attention' && !stillWaiting()) calmDown();
      return;
    }
    if (e.type === 'usage') return renderUsage(e.usage);
    if (e.type === 'day') {
      lastDay = e;
      return renderDay();
    }
    if (e.type === 'feat') return void showFeats(e.ids);
    wake();
    if (e.label) $('domain-state').title = e.label;
    if (e.who) setWho(e.who);
    // On a miss, what broke says more than the command that ran.
    const line = e.failure || e.detail;
    if (line) {
      ticker.dataset.live = '1';
      ticker.textContent = line;
      ticker.classList.toggle('bad', Boolean(e.failure));
    }
    if (e.type === 'status') {
      if (cabinet === 'done') calmDown();
      return;
    }
    if (!handlers[e.type]) return;
    // Being called cannot wait for the show to finish.
    if (e.type === 'attention' || e.type === 'call') sound.chime();
    if (e.type === 'spin') {
      // Under a burst of tool calls, drop queued plain green spins.
      for (let i = queue.length - 1; i >= 0; i--) {
        const q = queue[i];
        if (q.type === 'spin' && q.indicator.kind !== 'consecutive' && q.indicator.color === 'green') queue.splice(i, 1);
      }
    }
    queue.push(e);
    pump();
  }

  // ---------- Connection ----------
  const source = new EventSource('/stream');
  source.onmessage = (msg) => {
    try { receive(JSON.parse(msg.data)); } catch (err) { console.error(err); }
  };
  source.onerror = () => i18n.put($('domain-state'), 'reconnecting');
  applyConfig();
  applyMode('normal');
  applyDomain('closed');
  custom.load();
  wake();
})();
