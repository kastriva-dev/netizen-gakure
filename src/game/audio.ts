// AudioManager — seluruh audio dunia disintesis dengan Web Audio API
// (orisinal, tanpa aset eksternal): ambience angin/sungai/hujan/pasar,
// kicau burung siang, jangkrik malam, musik latar generatif bernuansa cozy,
// dan SFX (langkah per permukaan, UI, tanam/panen, kerja, pintu, chat).
// Audio hanya berjalan setelah gestur pengguna (sesuai kebijakan autoplay).

export type FootstepSurface = "grass" | "road" | "soil";

interface NoiseChannel {
  source: AudioBufferSourceNode;
  gain: GainNode;
}

export class AudioManager {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private ambienceBus: GainNode | null = null;
  private river: NoiseChannel | null = null;
  private rain: NoiseChannel | null = null;
  private wind: NoiseChannel | null = null;
  private market: NoiseChannel | null = null;
  private birdTimer: number | null = null;
  private cricketTimer: number | null = null;
  private musicTimer: number | null = null;
  private melodyTimer: number | null = null;
  private musicBar = 0;
  enabled = false;

  private volumes = { master: 0.6, music: 0.5, sfx: 0.8, ambience: 0.7 };

  get ready() { return this.context !== null; }

  /** Buat context saat pertama kali pengguna mengaktifkan suara. */
  private ensure(): boolean {
    if (this.context) return true;
    try {
      const context = new AudioContext();
      const master = context.createGain();
      master.gain.value = this.volumes.master;
      master.connect(context.destination);
      const musicBus = context.createGain(); musicBus.gain.value = this.volumes.music * 0.5; musicBus.connect(master);
      const sfxBus = context.createGain(); sfxBus.gain.value = this.volumes.sfx; sfxBus.connect(master);
      const ambienceBus = context.createGain(); ambienceBus.gain.value = this.volumes.ambience; ambienceBus.connect(master);
      this.context = context; this.master = master;
      this.musicBus = musicBus; this.sfxBus = sfxBus; this.ambienceBus = ambienceBus;

      const makeNoise = (cutoff: number, kind: BiquadFilterType, gainValue: number): NoiseChannel => {
        const buffer = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
        const samples = buffer.getChannelData(0);
        for (let i = 0; i < samples.length; i++) samples[i] = (Math.random() * 2 - 1) * 0.22;
        const source = context.createBufferSource();
        source.buffer = buffer; source.loop = true;
        const filter = context.createBiquadFilter();
        filter.type = kind; filter.frequency.value = cutoff;
        const gain = context.createGain(); gain.gain.value = gainValue;
        source.connect(filter).connect(gain).connect(ambienceBus);
        source.start();
        return { source, gain };
      };
      this.wind = makeNoise(380, "lowpass", 0.11);
      this.river = makeNoise(680, "bandpass", 0.0001);
      this.rain = makeNoise(1900, "highpass", 0.0001);
      this.market = makeNoise(300, "lowpass", 0.0001);
      return true;
    } catch (cause) {
      console.error("Audio dunia tidak dapat dibuat", cause);
      return false;
    }
  }

  async enable() {
    if (!this.ensure() || !this.context) return;
    this.master?.gain.setTargetAtTime(this.volumes.master, this.context.currentTime, 0.08);
    await this.context.resume();
    this.enabled = true;
    this.scheduleBird();
    this.scheduleCricket();
    this.startMusic();
  }

  async disable() {
    if (!this.context) return;
    this.enabled = false;
    this.stopSchedulers();
    await this.context.suspend();
  }

  private stopSchedulers() {
    for (const id of [this.birdTimer, this.cricketTimer, this.musicTimer, this.melodyTimer]) {
      if (id !== null) window.clearTimeout(id);
    }
    this.birdTimer = this.cricketTimer = this.musicTimer = this.melodyTimer = null;
  }

  async dispose() {
    this.enabled = false;
    this.stopSchedulers();
    if (this.context) {
      const context = this.context;
      this.context = null;
      await context.close().catch(() => undefined);
    }
  }

  setVolume(channel: "master" | "music" | "sfx" | "ambience", value: number) {
    this.volumes[channel] = value;
    if (!this.context) return;
    const now = this.context.currentTime;
    if (channel === "master") this.master?.gain.setTargetAtTime(value, now, 0.08);
    if (channel === "music") this.musicBus?.gain.setTargetAtTime(value * 0.5, now, 0.08);
    if (channel === "sfx") this.sfxBus?.gain.setTargetAtTime(value, now, 0.08);
    if (channel === "ambience") this.ambienceBus?.gain.setTargetAtTime(value, now, 0.08);
  }

  getVolume(channel: "master" | "music" | "sfx" | "ambience") { return this.volumes[channel]; }

  // ---- Ambience dinamis ----

  setRiverMix(amount: number) {
    if (!this.context || !this.river) return;
    const clamped = Math.max(0, Math.min(1, amount));
    this.river.gain.gain.setTargetAtTime(clamped * 0.18, this.context.currentTime, 0.4);
  }

  setRainMix(raining: boolean) {
    if (!this.context || !this.rain) return;
    this.rain.gain.gain.setTargetAtTime(raining ? 0.055 : 0.0001, this.context.currentTime, 0.8);
  }

  setMarketMix(amount: number) {
    if (!this.context || !this.market) return;
    const clamped = Math.max(0, Math.min(1, amount));
    this.market.gain.gain.setTargetAtTime(clamped * 0.12, this.context.currentTime, 0.5);
  }

  setWindCalm(foggy: boolean) {
    if (!this.context || !this.wind) return;
    this.wind.gain.gain.setTargetAtTime(foggy ? 0.05 : 0.11, this.context.currentTime, 0.8);
  }

  private scheduleBird() {
    if (this.birdTimer !== null) window.clearTimeout(this.birdTimer);
    this.birdTimer = window.setTimeout(() => {
      this.birdTimer = null;
      if (this.enabled && this.context?.state === "running") this.chirp(false);
      this.scheduleBird();
    }, 3800 + Math.random() * 4200);
  }

  private scheduleCricket() {
    if (this.cricketTimer !== null) window.clearTimeout(this.cricketTimer);
    this.cricketTimer = window.setTimeout(() => {
      this.cricketTimer = null;
      if (this.enabled && this.context?.state === "running") this.chirp(true);
      this.scheduleCricket();
    }, 1400 + Math.random() * 1600);
  }

  /** dayTime=true jika siang; burung hanya siang & tidak hujan, jangkrik hanya malam. */
  setDaytime(dayTime: boolean) { this.dayTime = dayTime; }
  setRaining(raining: boolean) { this.raining = raining; this.setRainMix(raining); }
  private dayTime = true;
  private raining = false;

  private chirp(cricket: boolean) {
    if (!this.context || !this.ambienceBus) return;
    if (cricket && this.dayTime) return;
    if (!cricket && (!this.dayTime || this.raining)) return;
    const now = this.context.currentTime;
    if (cricket) {
      // Jangkrik: deretan pulsa tinggi pendek.
      for (let pulse = 0; pulse < 4; pulse++) {
        const osc = this.context.createOscillator();
        const envelope = this.context.createGain();
        osc.type = "triangle";
        osc.frequency.value = 4200 + Math.random() * 500;
        const t = now + pulse * 0.09;
        envelope.gain.setValueAtTime(0.0001, t);
        envelope.gain.exponentialRampToValueAtTime(0.035, t + 0.015);
        envelope.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
        osc.connect(envelope).connect(this.ambienceBus);
        osc.start(t); osc.stop(t + 0.08);
      }
    } else {
      // Burung: dua nada meluncur turun.
      for (let note = 0; note < 2; note++) {
        const osc = this.context.createOscillator();
        const envelope = this.context.createGain();
        osc.type = "sine";
        const t = now + note * 0.16;
        osc.frequency.setValueAtTime(1800 + Math.random() * 450, t);
        osc.frequency.exponentialRampToValueAtTime(1250 + Math.random() * 300, t + 0.13);
        envelope.gain.setValueAtTime(0.0001, t);
        envelope.gain.exponentialRampToValueAtTime(0.1, t + 0.03);
        envelope.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
        osc.connect(envelope).connect(this.ambienceBus);
        osc.start(t); osc.stop(t + 0.34);
      }
    }
  }

  // ---- Musik latar generatif (cozy, pentatonik C) ----

  private startMusic() {
    if (!this.context || !this.musicBus || this.musicTimer !== null) return;
    const chords: number[][] = [
      [261.6, 329.6, 392.0],   // C
      [220.0, 261.6, 329.6],   // Am
      [174.6, 220.0, 261.6],   // F
      [196.0, 246.9, 293.7],   // G
    ];
    const melody = [523.3, 587.3, 659.3, 784.0, 880.0];
    const playBar = () => {
      if (!this.enabled || !this.context || !this.musicBus) { this.musicTimer = null; return; }
      const now = this.context.currentTime;
      const chord = chords[this.musicBar % chords.length];
      for (const freq of chord) {
        const osc = this.context.createOscillator();
        const envelope = this.context.createGain();
        osc.type = "sine"; osc.frequency.value = freq;
        envelope.gain.setValueAtTime(0.0001, now);
        envelope.gain.exponentialRampToValueAtTime(0.06, now + 0.6);
        envelope.gain.exponentialRampToValueAtTime(0.0001, now + 3.4);
        osc.connect(envelope).connect(this.musicBus);
        osc.start(now); osc.stop(now + 3.5);
      }
      this.musicBar += 1;
      this.musicTimer = window.setTimeout(playBar, 3400);
    };
    const playMelody = () => {
      if (!this.enabled || !this.context || !this.musicBus) { this.melodyTimer = null; return; }
      const now = this.context.currentTime;
      const freq = melody[Math.floor(Math.random() * melody.length)];
      const osc = this.context.createOscillator();
      const envelope = this.context.createGain();
      osc.type = "triangle"; osc.frequency.value = freq;
      envelope.gain.setValueAtTime(0.0001, now);
      envelope.gain.exponentialRampToValueAtTime(0.045, now + 0.05);
      envelope.gain.exponentialRampToValueAtTime(0.0001, now + 1.1);
      osc.connect(envelope).connect(this.musicBus);
      osc.start(now); osc.stop(now + 1.2);
      this.melodyTimer = window.setTimeout(playMelody, 900 + Math.random() * 1700);
    };
    playBar();
    this.melodyTimer = window.setTimeout(playMelody, 1200);
  }

  // ---- SFX ----

  private blip(bus: GainNode, from: number, to: number, duration: number, peak: number, type: OscillatorType = "sine") {
    if (!this.context || this.context.state !== "running") return;
    const now = this.context.currentTime;
    const osc = this.context.createOscillator();
    const envelope = this.context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, to), now + duration * 0.8);
    envelope.gain.setValueAtTime(0.0001, now);
    envelope.gain.exponentialRampToValueAtTime(peak, now + 0.02);
    envelope.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(envelope).connect(bus);
    osc.start(now); osc.stop(now + duration + 0.02);
  }

  private thud(bus: GainNode, cutoff: number, duration: number, peak: number) {
    if (!this.context || this.context.state !== "running") return;
    const { context } = this;
    const buffer = context.createBuffer(1, Math.ceil(context.sampleRate * duration), context.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = (Math.random() * 2 - 1) * (1 - i / samples.length);
    const source = context.createBufferSource();
    source.buffer = buffer;
    const filter = context.createBiquadFilter();
    filter.type = "lowpass"; filter.frequency.value = cutoff;
    const envelope = context.createGain();
    envelope.gain.setValueAtTime(peak, context.currentTime);
    envelope.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + duration);
    source.connect(filter).connect(envelope).connect(bus);
    source.start(); source.stop(context.currentTime + duration);
  }

  footstep(surface: FootstepSurface) {
    if (!this.sfxBus) return;
    if (surface === "road") this.thud(this.sfxBus, 900, 0.06, 0.1);
    else if (surface === "soil") this.thud(this.sfxBus, 420, 0.09, 0.12);
    else this.thud(this.sfxBus, 620, 0.075, 0.09);
  }

  uiTone() { if (this.sfxBus) this.blip(this.sfxBus, 720, 520, 0.22, 0.11); }
  chatPop() { if (this.sfxBus) this.blip(this.sfxBus, 980, 1240, 0.12, 0.07, "triangle"); }
  plant() { if (this.sfxBus) { this.thud(this.sfxBus, 380, 0.12, 0.14); this.blip(this.sfxBus, 420, 640, 0.2, 0.05, "triangle"); } }
  harvest() { if (this.sfxBus) { this.blip(this.sfxBus, 523, 784, 0.18, 0.09, "triangle"); this.blip(this.sfxBus, 784, 1046, 0.24, 0.07, "triangle"); } }
  work() { if (this.sfxBus) this.thud(this.sfxBus, 1100, 0.05, 0.12); }
  door() { if (this.sfxBus) { this.thud(this.sfxBus, 240, 0.16, 0.16); this.blip(this.sfxBus, 300, 190, 0.2, 0.05); } }
  reward() {
    if (!this.sfxBus) return;
    const bus = this.sfxBus;
    this.blip(bus, 659, 659, 0.14, 0.08, "triangle");
    window.setTimeout(() => this.blip(bus, 784, 784, 0.14, 0.08, "triangle"), 110);
    window.setTimeout(() => this.blip(bus, 1046, 1046, 0.2, 0.08, "triangle"), 220);
  }
}
