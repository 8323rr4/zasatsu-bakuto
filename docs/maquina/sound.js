// The sounds of the machine. They are files in sounds/, written and rendered
// for this project by "npm run sounds" (see scripts/sounds/): nothing is a
// recording of a real machine or of the series. This file decides what plays,
// how loud, and how to stay pleasant through a long day.
//
// The two things that keep it so:
//   * What repeats steps back. Every tool call spins the reels, so the more
//     spins in the last minute, the softer they are.
//   * What waits calms down. The heartbeat of a long リーチ fades to nothing
//     while the tests take their time.
(() => {
  'use strict';

  const DIR = 'sounds/';
  const NAMES = [
    'reels', 'ball-green', 'ball-red', 'ball-gold', 'ball-rainbow', 'door-green', 'door-red', 'door-gold', 'door-rainbow',
    'riichi', 'tension', 'cutin', 'swarm', 'consec-2', 'consec-3', 'consec-4', 'rewind', 'hit', 'miss', 'chime', 'done', 'feat',
    'kakutei', 'jackpot', 'shatter', 'bonus', 'heal', 'close', 'expand', 'mode-increased', 'mode-faster', 'mode-normal',
    ...[1, 2, 3, 4, 5, 6].flatMap((n) => [`stop-${n}`, `stop-bell-${n}`]),
  ];
  const SONG = `${DIR}round.ogg`; // the 4:11 round
  const SONG_LEVEL = 0.42; // under everything else
  const LOUD_S = 30; // then it goes to the background, so you can work
  const BACKGROUND = 0.5;
  const MINUTE = 60 * 1000;
  // Where the taps of a spin go: three notes that make a small tune.
  const TUNES = [[0, 2, 4], [2, 1, 4], [4, 2, 3], [1, 2, 5], [3, 1, 0], [2, 4, 3], [0, 1, 2], [4, 5, 2]];

  // `ownFile(name)`: the address of the person's own file for a sound, or
  // nothing (see "Your art and music" in the README).
  function create(ownFile) {
    const spins = []; // when the last ones were
    let taps = 0;
    let tune = TUNES[0];
    const lastAt = new Map();

    return {
      ctx: null,
      muted: false,
      volume: 0.6,
      // Every sound goes through one master volume, so muting silences what
      // is already playing too, not only what starts afterwards.
      master: null,
      buffers: new Map(), // name -> decoded sound, or the promise of one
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
          for (const name of NAMES) this.load(name);
        }
        if (this.ctx.state === 'suspended') this.ctx.resume();
      },
      load(name) {
        if (this.buffers.has(name)) return;
        const wait = fetch(`${DIR}${name}.ogg`)
          .then((res) => (res.ok ? res.arrayBuffer() : Promise.reject(new Error(res.status))))
          .then((bytes) => this.ctx.decodeAudioData(bytes))
          .then((buffer) => { this.buffers.set(name, buffer); return buffer; })
          .catch(() => { this.buffers.delete(name); return null; });
        this.buffers.set(name, wait);
      },
      ready() {
        if (this.muted) return false;
        this.unlock();
        return Boolean(this.ctx);
      },
      // Plays one of the machine's sounds. `rate` is speed and pitch together.
      play(name, { gain = 1, rate = 1, pan = 0 } = {}) {
        if (!this.ready()) return;
        // Two conversations at the same moment are one sound, not a louder one.
        const now = performance.now();
        if (now - (lastAt.get(name) ?? -Infinity) < 60) return;
        lastAt.set(name, now);
        this.load(name);
        const start = (buffer) => {
          if (!buffer || this.muted) return;
          const src = this.ctx.createBufferSource();
          const level = this.ctx.createGain();
          src.buffer = buffer;
          src.playbackRate.value = rate;
          level.gain.value = gain * this.volume;
          let node = src.connect(level);
          if (pan) {
            const side = this.ctx.createStereoPanner();
            side.pan.value = pan;
            node = node.connect(side);
          }
          node.connect(this.master);
          src.start();
        };
        const buffer = this.buffers.get(name);
        if (buffer instanceof Promise) {
          // Not decoded yet: play it only if it is still about now.
          buffer.then((b) => performance.now() - now < 400 && start(b));
        } else start(buffer);
      },
      // Your own file for this event, if there is one.
      file(name) {
        const url = ownFile(name);
        if (!url || this.muted) return false;
        const a = new Audio(url);
        a.volume = this.volume;
        this.files.add(a);
        a.addEventListener('ended', () => this.files.delete(a), { once: true });
        a.play().catch(() => {});
        return true;
      },
      // The machine's sound for an event, or yours.
      own(name, sound = name) {
        if (!this.file(name)) this.play(sound);
      },

      // ---- A spin ----
      // 1 on a quiet minute, down to about a third on a busy one.
      calm() {
        const now = Date.now();
        while (spins.length && now - spins[0] > MINUTE) spins.shift();
        return Math.max(0.35, 1 / (1 + spins.length * 0.06));
      },
      reels() {
        this.play('reels', { gain: this.calm() });
        spins.push(Date.now());
        taps = 0;
        tune = TUNES[Math.floor(Math.random() * TUNES.length)];
      },
      // A reel stops. Bells in 確変, brisker in 時短.
      stop(mode) {
        const note = tune[taps % 3] + 1;
        const side = [-0.35, 0, 0.35][taps % 3];
        taps += 1;
        this.play(mode === 'increased' ? `stop-bell-${note}` : `stop-${note}`, { gain: this.calm() * (0.9 + Math.random() * 0.2), rate: mode === 'faster' ? 1.122 : 1, pan: side });
      },
      hot(color) { return color === 'gold' || color === 'rainbow'; },
      // Shutter doors and reserve balls. Gold and rainbow bring the キュイン,
      // the pitch that shoots up, with them.
      door(color = 'green') { this.notice('door', color); },
      ball(color = 'green') { this.notice('ball', color); },
      notice(kind, color) {
        const mine = this.file(kind);
        const rise = this.hot(color) && this.file('kyuin');
        if (mine) return;
        const name = `${kind}-${rise ? 'red' : color}`;
        if (NAMES.includes(name)) this.play(name, { gain: this.hot(color) ? 1 : this.calm() });
      },
      modeIn(mode) { if (NAMES.includes(`mode-${mode}`)) this.play(`mode-${mode}`); },

      // ---- リーチ ----
      riichi() {
        this.file('kyuin');
        this.own('riichi');
      },
      // `beat`: how many there were. Full for ten seconds, then further away.
      tension(beat = 0) {
        const gain = beat < 9 ? 1 : 1 - (beat - 8) / 18;
        if (gain > 0) this.play('tension', { gain });
      },
      swarm() { this.play('swarm'); },
      cutin() { this.play('cutin'); },
      consec(n) { this.own('consec', `consec-${Math.min(4, Math.max(2, n))}`); },
      kakutei() { this.own('kakutei'); },
      jackpot() { this.own('jackpot'); },
      shatter() { this.own('shatter'); },
      miss() { this.own('miss'); },
      hit() { this.play('hit'); },
      rewind() { this.own('rewind'); },
      heal() { this.own('heal'); },
      bonus() { this.play('bonus'); },
      expand() { this.own('expand'); },
      close() { this.play('close'); },

      // ---- For you ----
      chime() { this.play('chime'); },
      done() { this.play('done'); },
      feat() { this.play('feat'); },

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
        u.rate = 1.1;
        u.pitch = 1.1;
        u.volume = Math.min(1, this.volume * 0.8);
        speechSynthesis.cancel();
        speechSynthesis.speak(u);
      },
    };
  }

  // The song of the round. It lasts exactly the 4:11, so it is played once,
  // from the second the round is in.
  function song() {
    let audio = null;
    let timer = null;
    let level = 0;
    const stop = () => {
      clearInterval(timer);
      timer = null;
      if (!audio) return;
      // Lets go in a third of a second: a song cut dead sounds like a fault.
      const a = audio;
      audio = null;
      const step = a.volume / 10;
      const fade = setInterval(() => {
        if (a.volume <= step + 0.001) {
          clearInterval(fade);
          a.pause();
          a.removeAttribute('src');
          a.load();
        } else a.volume -= step;
      }, 30);
    };
    return {
      start(volume, from = 0) {
        stop();
        const a = new Audio(SONG);
        audio = a;
        level = volume;
        const at = Date.now() - from * 1000;
        const follow = () => {
          const s = (Date.now() - at) / 1000;
          const back = Math.min(1, Math.max(0, (s - LOUD_S) / 6));
          a.volume = Math.min(1, level * SONG_LEVEL * (1 - (1 - BACKGROUND) * back));
        };
        follow();
        if (from > 1) a.addEventListener('loadedmetadata', () => { a.currentTime = Math.min(from, a.duration || from); }, { once: true });
        a.play().catch(() => {});
        timer = setInterval(follow, 200);
      },
      stop,
      setVolume(volume) { level = volume; },
      playing: () => Boolean(audio && !audio.ended),
    };
  }

  window.MachineSound = { create, song, NAMES };
})();
