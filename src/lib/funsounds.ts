/**
 * Töne für den Spaßmodus. Alle entstehen per Web Audio im Browser, es gibt keine Audiodateien.
 * Ein Ton baut seine Klangerzeuger an `out` und gibt seine Länge in Sekunden zurück.
 */
type Build = (ctx: BaseAudioContext, out: AudioNode, t: number) => number;

/** Frequenzverlauf: [Sekunden ab Start, Hz]; der erste Punkt ist der Startwert. */
type Curve = [number, number][];

function ramp(p: AudioParam, t: number, curve: Curve) {
  curve.forEach(([at, v], i) => (i === 0 ? p.setValueAtTime(v, t + at) : p.linearRampToValueAtTime(v, t + at)));
}

/** Lautstärke-Hülle: kurz einblenden, halten, ausblenden (ohne Knacken). */
function envelope(ctx: BaseAudioContext, out: AudioNode, t: number, dur: number, peak: number, attack = 0.015, hold = 0.5) {
  const g = ctx.createGain();
  ramp(g.gain, t, [[0, 0], [attack, peak], [Math.max(attack, dur * hold), peak * 0.8], [dur, 0]]);
  g.connect(out);
  return g;
}

function osc(ctx: BaseAudioContext, out: AudioNode, t: number, dur: number, type: OscillatorType, curve: Curve) {
  const o = ctx.createOscillator();
  o.type = type;
  ramp(o.frequency, t, curve);
  o.connect(out);
  o.start(t);
  o.stop(t + dur);
  return o;
}

function filter(ctx: BaseAudioContext, out: AudioNode, type: BiquadFilterType, freq: number, q = 1) {
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  f.connect(out);
  return f;
}

function noise(ctx: BaseAudioContext, out: AudioNode, t: number, dur: number) {
  const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * dur), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.connect(out);
  src.start(t);
  src.stop(t + dur);
}

/** Vibrato auf der Tonhöhe eines Oszillators. */
function wobble(ctx: BaseAudioContext, target: OscillatorNode, t: number, dur: number, hz: number, depth: number) {
  const g = ctx.createGain();
  g.gain.value = depth;
  g.connect(target.frequency);
  osc(ctx, g, t, dur, "sine", [[0, hz]]);
}

export const SOUNDS = {
  /** Stöhnen: Stimmlippen-Schwingung mit Vokal-Formanten von „o“ zu „a“ und zurück, dazu etwas Atem */
  groan(ctx, out, t) {
    const dur = 1.15;
    const env = envelope(ctx, out, t, dur, 1.4, 0.14, 0.55);
    const breath = ctx.createGain();
    breath.gain.value = 0.12;
    noise(ctx, breath, t, dur);
    const bands = (
      [
        [[430, 720, 450], 1, 7],
        [[820, 1150, 800], 0.55, 9],
        [[2450, 2550, 2400], 0.14, 11],
      ] as [number[], number, number][]
    ).map(([f, gain, q]) => {
      const g = ctx.createGain();
      g.gain.value = gain;
      g.connect(env);
      const band = filter(ctx, g, "bandpass", f[0], q);
      ramp(band.frequency, t, [[0, f[0]], [0.4, f[1]], [dur, f[2]]]);
      breath.connect(band);
      return band;
    });
    const voice = osc(ctx, bands[0], t, dur, "sawtooth", [[0, 135], [0.3, 185], [dur, 98]]);
    bands.slice(1).forEach((b) => voice.connect(b));
    wobble(ctx, voice, t, dur, 5.5, 3.5);
    return dur;
  },
  /** Tusch: kurzer Auftakt, dann der Akkord */
  tada(ctx, out, t) {
    const chord = (at: number, dur: number, notes: number[]) => {
      const lp = filter(ctx, envelope(ctx, out, t + at, dur, 0.13, 0.02, 0.6), "lowpass", 2600);
      for (const n of notes) osc(ctx, lp, t + at, dur, "sawtooth", [[0, n]]);
    };
    chord(0, 0.14, [392, 493.9, 587.3]);
    chord(0.17, 0.85, [523.3, 659.3, 784, 1046.5]);
    return 1.02;
  },
  /** Registrierkasse */
  kaching(ctx, out, t) {
    noise(ctx, filter(ctx, envelope(ctx, out, t, 0.06, 0.5, 0.002), "highpass", 2500), t, 0.06);
    noise(ctx, filter(ctx, envelope(ctx, out, t + 0.09, 0.05, 0.5, 0.002), "highpass", 3500), t + 0.09, 0.05);
    for (const [n, g] of [[1975.5, 0.22], [2637, 0.2], [3951, 0.08]]) {
      osc(ctx, envelope(ctx, out, t + 0.14, 0.8, g, 0.004, 0.12), t + 0.14, 0.8, "sine", [[0, n]]);
    }
    return 0.94;
  },
  /** Drucklufthupe: drei Stöße */
  airhorn(ctx, out, t) {
    for (const [at, dur] of [[0, 0.13], [0.17, 0.13], [0.34, 0.65]]) {
      const lp = filter(ctx, envelope(ctx, out, t + at, dur, 0.13, 0.01, 0.8), "lowpass", 3200);
      for (const n of [466, 470, 587, 698]) osc(ctx, lp, t + at, dur, "sawtooth", [[0, n * 1.04], [0.05, n]]);
    }
    return 0.99;
  },
  /** Sprungfeder */
  boing(ctx, out, t) {
    const o = osc(ctx, envelope(ctx, out, t, 0.75, 0.42, 0.01, 0.2), t, 0.75, "triangle", [[0, 170], [0.1, 430], [0.75, 210]]);
    wobble(ctx, o, t, 0.75, 17, 75);
    return 0.75;
  },
  /** Traurige Posaune: wah, wah, wah, waaah */
  trombone(ctx, out, t) {
    [311, 293.7, 277.2, 261.6].forEach((n, i) => {
      const at = i * 0.3;
      const dur = i === 3 ? 0.95 : 0.27;
      const lp = filter(ctx, envelope(ctx, out, t + at, dur, 0.32, 0.04, 0.7), "lowpass", 500, 3);
      ramp(lp.frequency, t + at, [[0, 450], [dur * 0.4, 1300], [dur, 420]]);
      const o = osc(ctx, lp, t + at, dur, "sawtooth", [[0, n], [dur, i === 3 ? n * 0.93 : n]]);
      if (i === 3) wobble(ctx, o, t + at, dur, 6, 7);
    });
    return 1.85;
  },
  /** Pupskissen */
  fart(ctx, out, t) {
    const dur = 0.6 + Math.random() * 0.35;
    const lp = filter(ctx, envelope(ctx, out, t, dur, 0.5, 0.02, 0.7), "lowpass", 650, 2);
    const curve: Curve = [];
    for (let s = 0; s < dur; s += 0.045) curve.push([s, 105 - (s / dur) * 45 + (Math.random() - 0.5) * 42]);
    const o = osc(ctx, lp, t, dur, "sawtooth", curve);
    wobble(ctx, o, t, dur, 27, 16);
    return dur;
  },
  /** Quizshow-Buzzer */
  buzzer(ctx, out, t) {
    const lp = filter(ctx, envelope(ctx, out, t, 0.55, 0.2, 0.01, 0.85), "lowpass", 1500);
    for (const n of [116, 123]) osc(ctx, lp, t, 0.55, "square", [[0, n]]);
    return 0.55;
  },
  /** Ente: quak, quak */
  quack(ctx, out, t) {
    for (const at of [0, 0.2]) {
      const env = envelope(ctx, out, t + at, 0.16, 1.1, 0.012, 0.5);
      const a = filter(ctx, env, "bandpass", 1150, 4);
      const b = filter(ctx, env, "bandpass", 2300, 6);
      const o = osc(ctx, a, t + at, 0.16, "sawtooth", [[0, 330], [0.04, 390], [0.16, 235]]);
      o.connect(b);
    }
    return 0.36;
  },
  /** Gans: ein tiefes, empörtes HONK */
  honk(ctx, out, t) {
    const env = envelope(ctx, out, t, 0.42, 1, 0.02, 0.7);
    const a = filter(ctx, env, "bandpass", 700, 3);
    const b = filter(ctx, env, "bandpass", 1600, 5);
    const o = osc(ctx, a, t, 0.42, "sawtooth", [[0, 210], [0.07, 300], [0.3, 275], [0.42, 190]]);
    o.connect(b);
    return 0.42;
  },
  /** Lotusflöte: rauf und wieder runter */
  whistle(ctx, out, t) {
    const o = osc(ctx, envelope(ctx, out, t, 0.9, 0.2, 0.03, 0.8), t, 0.9, "sine", [[0, 480], [0.45, 1500], [0.9, 620]]);
    wobble(ctx, o, t, 0.9, 7, 18);
    return 0.9;
  },
  /** Glitzern: schnelle Töne nach oben */
  sparkle(ctx, out, t) {
    [1046.5, 1318.5, 1568, 2093, 2637, 3136].forEach((n, i) => {
      const at = t + i * 0.07;
      osc(ctx, envelope(ctx, out, at, 0.45, 0.14, 0.005, 0.1), at, 0.45, "sine", [[0, n]]);
    });
    return 0.8;
  },
  /** Kuh */
  moo(ctx, out, t) {
    const dur = 1.2;
    const lp = filter(ctx, envelope(ctx, out, t, dur, 0.4, 0.12, 0.7), "lowpass", 350, 3);
    ramp(lp.frequency, t, [[0, 260], [0.4, 800], [dur, 420]]);
    wobble(ctx, osc(ctx, lp, t, dur, "sawtooth", [[0, 120], [0.3, 158], [0.8, 150], [dur, 105]]), t, dur, 5, 3);
    return dur;
  },
} satisfies Record<string, Build>;

export type SoundName = keyof typeof SOUNDS;

let ctx: AudioContext | null = null;
let last: GainNode | null = null;

function context(): AudioContext | null {
  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  return (ctx ??= new Ctx());
}

/**
 * Schaltet den Ton frei; muss in einer Eingabe (Klick, Taste) laufen, weil Browser ihn sonst sperren. Nötig für
 * Bewertungen, die erst später eintreffen (KI-Bewertung).
 */
export function unlockAudio() {
  try {
    const c = context();
    if (c && c.state !== "running") void c.resume().catch(() => undefined);
  } catch {
    // ohne Ton weiter
  }
}

/** Spielt einen Ton; ein noch laufender wird ausgeblendet, damit sich bei schnellen Antworten nichts stapelt. */
export function playSound(name: SoundName) {
  try {
    unlockAudio();
    const c = context();
    if (!c) return;
    last?.gain.setTargetAtTime(0, c.currentTime, 0.02);
    const out = c.createGain();
    out.connect(c.destination);
    last = out;
    const dur = SOUNDS[name](c, out, c.currentTime + 0.02);
    setTimeout(() => out.disconnect(), (dur + 0.5) * 1000);
  } catch {
    // ohne Ton weiter
  }
}
