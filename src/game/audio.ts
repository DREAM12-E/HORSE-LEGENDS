/**
 * Son entièrement synthétisé (Web Audio) : effets et musiques adaptatives,
 * sans aucun fichier externe.
 */
export type Sfx =
  | "click" | "hover" | "confirm" | "error" | "coin" | "hit" | "crit" | "whoosh" | "cast" | "boom" | "bolt" | "ice" | "heal" | "ready" | "ko"
  | "break" | "charge" | "victory" | "defeat" | "riser" | "reveal" | "epic" | "legend" | "secret" | "levelup" | "evolve" | "gallop" | "neigh" | "chest";
export type Track = "menu" | "summon" | "battle" | "boss" | "none";

interface Song {
  bpm: number;
  root: number;
  /** Accords en demi-tons par rapport à la fondamentale. */
  chords: readonly (readonly number[])[];
  scale: readonly number[];
  drums: number;
  lead: number;
  arp: OscillatorType;
}

const SONGS: Record<Exclude<Track, "none">, Song> = {
  menu: { bpm: 88, root: 57, chords: [[0, 4, 7, 11], [-3, 0, 4, 9], [-7, -3, 0, 5], [-5, -1, 2, 7]], scale: [0, 2, 4, 7, 9, 12, 14], drums: 0.25, lead: 0.5, arp: "triangle" },
  summon: { bpm: 72, root: 52, chords: [[0, 3, 7, 10], [-4, 0, 3, 8], [-7, -4, 0, 5], [-5, -2, 2, 7]], scale: [0, 3, 5, 7, 10, 12, 15], drums: 0, lead: 0.35, arp: "sine" },
  battle: { bpm: 138, root: 50, chords: [[0, 3, 7], [-4, 0, 3], [-2, 2, 5], [-5, -1, 2]], scale: [0, 2, 3, 5, 7, 8, 10, 12], drums: 1, lead: 0.62, arp: "square" },
  boss: { bpm: 156, root: 45, chords: [[0, 3, 7], [1, 5, 8], [0, 3, 7], [-2, 1, 5]], scale: [0, 1, 3, 5, 7, 8, 10, 12], drums: 1.25, lead: 0.7, arp: "sawtooth" },
};

const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

class AudioDirector {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private sfxBus!: GainNode;
  private musicBus!: GainNode;
  private noise!: AudioBuffer;
  private track: Track = "none";
  private timer: ReturnType<typeof setInterval> | null = null;
  private step = 0;
  private next = 0;
  private melody: number[] = [];
  private last = new Map<Sfx, number>();
  sfxVolume = 0.7;
  musicVolume = 0.4;

  /** À appeler lors d'un geste utilisateur (politique d'autoplay des navigateurs). */
  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === "suspended") void this.ctx.resume();
      return;
    }
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    const ctx = new Ctor();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0.8;
    const comp = ctx.createDynamicsCompressor();
    this.master.connect(comp).connect(ctx.destination);
    this.sfxBus = ctx.createGain();
    this.musicBus = ctx.createGain();
    this.sfxBus.connect(this.master);
    this.musicBus.connect(this.master);
    this.setVolumes(this.sfxVolume, this.musicVolume);
    this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const wanted = this.track;
    this.track = "none";
    this.music(wanted);
    // Silence complet quand l'onglet passe en arrière-plan.
    document.addEventListener("visibilitychange", () => void (document.hidden ? ctx.suspend() : ctx.resume()));
  }

  setVolumes(sfx: number, music: number): void {
    this.sfxVolume = sfx;
    this.musicVolume = music;
    if (!this.ctx) return;
    this.sfxBus.gain.setTargetAtTime(sfx, this.ctx.currentTime, 0.05);
    this.musicBus.gain.setTargetAtTime(music * 0.5, this.ctx.currentTime, 0.2);
  }

  private tone(type: OscillatorType, f0: number, f1: number, dur: number, vol: number, delay = 0, bus: AudioNode = this.sfxBus, attack = 0.005): void {
    const ctx = this.ctx!;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(Math.max(20, f0), t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(bus);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  private hiss(filter: BiquadFilterType, f0: number, f1: number, dur: number, vol: number, delay = 0, q = 1, bus: AudioNode = this.sfxBus): void {
    const ctx = this.ctx!;
    const t = ctx.currentTime + delay;
    const s = ctx.createBufferSource();
    s.buffer = this.noise;
    s.loop = true;
    const b = ctx.createBiquadFilter();
    b.type = filter;
    b.Q.value = q;
    b.frequency.setValueAtTime(f0, t);
    b.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(b).connect(g).connect(bus);
    s.start(t, Math.random() * 0.8);
    s.stop(t + dur + 0.02);
  }

  private arpeggio(notes: readonly number[], gap: number, type: OscillatorType, vol: number, dur = 0.35): void {
    notes.forEach((n, i) => this.tone(type, hz(n), hz(n), dur, vol, i * gap));
  }

  play(name: Sfx): void {
    if (!this.ctx || this.sfxVolume <= 0.01) return;
    // Évite l'empilement d'un même son lors des attaques de groupe.
    const now = performance.now();
    if (now - (this.last.get(name) ?? 0) < (name === "hit" ? 45 : 30)) return;
    this.last.set(name, now);
    switch (name) {
      case "click": this.tone("square", 620, 940, 0.07, 0.12); break;
      case "hover": this.tone("sine", 900, 1000, 0.04, 0.05); break;
      case "confirm": this.arpeggio([76, 81, 88], 0.06, "square", 0.1, 0.18); break;
      case "error": this.tone("sawtooth", 200, 120, 0.2, 0.14); this.tone("square", 150, 90, 0.22, 0.08, 0.04); break;
      case "coin": this.arpeggio([88, 93], 0.06, "square", 0.09, 0.2); break;
      case "hit": this.hiss("lowpass", 2200, 300, 0.12, 0.4); this.tone("sine", 170, 60, 0.13, 0.4); break;
      case "crit": this.hiss("lowpass", 4200, 400, 0.18, 0.5); this.tone("sine", 220, 50, 0.2, 0.5); this.tone("square", 1200, 500, 0.12, 0.1); break;
      case "whoosh": this.hiss("bandpass", 500, 2600, 0.24, 0.26, 0, 1.4); break;
      case "cast": this.tone("sawtooth", 160, 640, 0.5, 0.09); this.arpeggio([64, 71, 76, 83], 0.08, "triangle", 0.12, 0.35); this.hiss("bandpass", 600, 4200, 0.5, 0.14, 0, 2); break;
      case "boom": this.tone("sine", 130, 32, 0.6, 0.75); this.hiss("lowpass", 1600, 90, 0.6, 0.6); break;
      case "bolt": this.hiss("highpass", 2600, 900, 0.26, 0.42); this.tone("sawtooth", 1500, 90, 0.16, 0.2); this.tone("sine", 90, 38, 0.3, 0.4, 0.03); break;
      case "ice": this.arpeggio([95, 100, 91, 103], 0.035, "sine", 0.12, 0.4); this.hiss("highpass", 5200, 7000, 0.22, 0.12); break;
      case "heal": this.arpeggio([72, 76, 79, 84, 88], 0.055, "sine", 0.14, 0.45); break;
      case "ready": this.arpeggio([84, 91], 0.07, "triangle", 0.13, 0.28); break;
      case "ko": this.tone("triangle", 420, 60, 0.5, 0.3); this.hiss("lowpass", 900, 100, 0.4, 0.2); break;
      case "break": this.hiss("highpass", 3200, 1200, 0.5, 0.5); this.arpeggio([96, 91, 87, 79], 0.04, "square", 0.12, 0.25); this.tone("sine", 160, 40, 0.5, 0.6); break;
      case "charge": this.tone("sawtooth", 60, 190, 1.2, 0.2); this.hiss("bandpass", 200, 1200, 1.2, 0.2, 0, 3); break;
      case "victory": this.arpeggio([64, 67, 72, 76, 79, 84], 0.11, "square", 0.13, 0.5); this.arpeggio([48, 55, 60], 0.2, "triangle", 0.25, 0.8); break;
      case "defeat": this.arpeggio([67, 63, 60, 55], 0.2, "triangle", 0.2, 0.6); break;
      case "riser": this.tone("sawtooth", 70, 900, 1.9, 0.12); this.hiss("bandpass", 200, 6000, 1.9, 0.26, 0, 2); break;
      case "reveal": this.arpeggio([72, 79, 84], 0.05, "triangle", 0.16, 0.4); this.hiss("highpass", 3000, 6000, 0.2, 0.14); break;
      case "epic": this.arpeggio([64, 71, 76, 80, 83, 88], 0.06, "triangle", 0.17, 0.7); this.tone("sine", 110, 40, 0.6, 0.5); break;
      case "legend": this.arpeggio([60, 64, 67, 72, 76, 79, 84, 88, 91], 0.07, "square", 0.11, 0.9); this.tone("sine", 98, 32, 1.1, 0.7); this.hiss("highpass", 2400, 8000, 0.9, 0.2); break;
      case "secret": this.arpeggio([48, 55, 58, 63, 67, 70, 75, 79, 82, 87, 94], 0.1, "sine", 0.17, 1.6); this.tone("sawtooth", 55, 27, 2.2, 0.35); this.hiss("bandpass", 300, 7000, 1.8, 0.24, 0, 3); break;
      case "levelup": this.arpeggio([72, 76, 79, 84], 0.05, "square", 0.1, 0.25); break;
      case "evolve": this.arpeggio([60, 67, 72, 76, 79, 84, 91], 0.08, "triangle", 0.17, 0.9); this.hiss("bandpass", 400, 7000, 1, 0.22, 0, 2); this.tone("sine", 80, 200, 0.9, 0.35); break;
      case "gallop": for (let i = 0; i < 9; i++) { const d = Math.floor(i / 3) * 0.32 + (i % 3) * 0.075; this.tone("sine", 120, 48, 0.08, 0.32, d); this.hiss("lowpass", 700, 200, 0.05, 0.2, d); } break;
      case "neigh": this.neigh(); break;
      case "chest": this.hiss("lowpass", 700, 200, 0.2, 0.4); this.arpeggio([76, 83, 88, 95], 0.07, "triangle", 0.14, 0.5); break;
    }
  }

  /** Hennissement : porteuse modulée passée dans deux formants. */
  private neigh(): void {
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const depth = ctx.createGain();
    const g = ctx.createGain();
    o.type = "sawtooth";
    o.frequency.setValueAtTime(520, t);
    o.frequency.linearRampToValueAtTime(1150, t + 0.16);
    o.frequency.linearRampToValueAtTime(820, t + 0.5);
    o.frequency.linearRampToValueAtTime(330, t + 1);
    lfo.frequency.setValueAtTime(13, t);
    lfo.frequency.linearRampToValueAtTime(8, t + 1);
    depth.gain.value = 130;
    lfo.connect(depth).connect(o.frequency);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.24, t + 0.07);
    g.gain.setValueAtTime(0.2, t + 0.55);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.05);
    for (const [f, q] of [[1100, 5], [2500, 7]]) {
      const b = ctx.createBiquadFilter();
      b.type = "bandpass";
      b.frequency.value = f;
      b.Q.value = q;
      o.connect(b).connect(g);
    }
    g.connect(this.sfxBus);
    o.start(t);
    lfo.start(t);
    o.stop(t + 1.1);
    lfo.stop(t + 1.1);
  }

  music(track: Track): void {
    if (track === this.track && this.timer) return;
    this.track = track;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    if (!this.ctx || track === "none") return;
    this.step = 0;
    this.next = this.ctx.currentTime + 0.12;
    const song = SONGS[track];
    // Mélodie de 32 pas, régénérée à chaque lecture mais toujours dans la gamme.
    let at = 3;
    this.melody = Array.from({ length: 32 }, (_, i) => {
      if (Math.random() > song.lead * (i % 4 === 0 ? 1.5 : i % 2 === 0 ? 0.9 : 0.35)) return -1;
      at = Math.max(0, Math.min(song.scale.length - 1, at + Math.round((Math.random() - 0.5) * 4)));
      return at;
    });
    this.timer = setInterval(() => this.schedule(), 40);
  }

  private schedule(): void {
    const ctx = this.ctx;
    if (!ctx || this.track === "none") return;
    if (this.next < ctx.currentTime - 0.5) this.next = ctx.currentTime + 0.05;
    const song = SONGS[this.track];
    const beat = 60 / song.bpm / 4;
    while (this.next < ctx.currentTime + 0.16) {
      const s = this.step;
      const delay = this.next - ctx.currentTime;
      const chord = song.chords[Math.floor(s / 16) % song.chords.length];
      const inBar = s % 16;
      const bus = this.musicBus;
      if (inBar === 0) for (const n of chord) this.tone("triangle", hz(song.root + n), hz(song.root + n), beat * 15, 0.055, delay, bus, 0.25);
      if (inBar % (song.drums > 0.5 ? 2 : 8) === 0) this.tone("triangle", hz(song.root - 12 + chord[0]), hz(song.root - 12 + chord[0]), beat * (song.drums > 0.5 ? 1.8 : 7), 0.2, delay, bus);
      if (inBar % 2 === 0) {
        const n = chord[(s / 2) % chord.length] + 12;
        this.tone(song.arp, hz(song.root + n), hz(song.root + n), beat * 1.7, song.arp === "sawtooth" ? 0.028 : 0.05, delay, bus);
      }
      const m = this.melody[s % 32];
      if (m >= 0) this.tone(song.drums > 0.5 ? "square" : "sine", hz(song.root + 24 + song.scale[m]), hz(song.root + 24 + song.scale[m]), beat * 3, song.drums > 0.5 ? 0.04 : 0.075, delay, bus, 0.012);
      if (song.drums > 0.5) {
        if (inBar % 8 === 0 || (inBar === 6 && song.drums > 1)) this.tone("sine", 140, 42, 0.16, 0.42 * song.drums, delay, bus);
        if (inBar % 8 === 4) this.hiss("bandpass", 1900, 1200, 0.12, 0.2 * song.drums, delay, 0.8, bus);
        if (inBar % 2 === 0) this.hiss("highpass", 7600, 8200, 0.035, 0.07 * song.drums, delay, 1, bus);
      } else if (song.drums > 0 && inBar % 4 === 2) this.hiss("highpass", 6500, 7000, 0.05, 0.022, delay, 1, bus);
      this.step += 1;
      this.next += beat;
    }
  }
}

export const audio = new AudioDirector();
