import { useAuth } from "./auth";

/**
 * Insider der Lerngruppe: Bei Adrian (und nur bei Adrian) stöhnt die App, wenn eine Frage richtig beantwortet ist.
 * Der Ton entsteht per Web Audio aus einer Stimmlippen-Schwingung mit Vokal-Formanten, ohne Audiodatei.
 */

const SECONDS = 1.15;

/** Vokal-Formanten: von „o“ zu „a“ und zurück (Hz am Anfang, in der Mitte, am Ende), Lautstärke und Güte. */
const FORMANTS = [
  { f: [430, 720, 450], gain: 1, q: 7 },
  { f: [820, 1150, 800], gain: 0.55, q: 9 },
  { f: [2450, 2550, 2400], gain: 0.14, q: 11 },
];

/** Gilt der Anzeigename als Adrian? „Adrian“, „adrian k.“ ja, „Adriana“ nein. */
export function isAdrian(name: string | undefined): boolean {
  return /^adrian(?!\p{L})/iu.test((name ?? "").trim());
}

/** Baut den Ton in `ctx` ab Zeitpunkt `t`; die zurückgegebene Funktion blendet ihn vorzeitig aus. */
export function buildGroan(ctx: BaseAudioContext, t: number): () => void {
  const end = t + SECONDS;
  const out = ctx.createGain();
  out.gain.setValueAtTime(0.0001, t);
  out.gain.exponentialRampToValueAtTime(1.4, t + 0.14);
  out.gain.linearRampToValueAtTime(1.1, t + 0.65);
  out.gain.linearRampToValueAtTime(0, end);
  out.connect(ctx.destination);

  // Stimme: steigt kurz an und sackt dann ab
  const voice = ctx.createOscillator();
  voice.type = "sawtooth";
  voice.frequency.setValueAtTime(135, t);
  voice.frequency.exponentialRampToValueAtTime(185, t + 0.3);
  voice.frequency.exponentialRampToValueAtTime(98, end);

  const vibrato = ctx.createOscillator();
  const depth = ctx.createGain();
  vibrato.frequency.value = 5.5;
  depth.gain.value = 3.5;
  vibrato.connect(depth).connect(voice.frequency);

  // etwas Atemgeräusch, sonst klingt es nach Synthesizer
  const breath = ctx.createBufferSource();
  const noise = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * SECONDS), ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  breath.buffer = noise;
  const breathGain = ctx.createGain();
  breathGain.gain.value = 0.12;
  breath.connect(breathGain);

  for (const { f, gain, q } of FORMANTS) {
    const band = ctx.createBiquadFilter();
    const g = ctx.createGain();
    band.type = "bandpass";
    band.Q.value = q;
    band.frequency.setValueAtTime(f[0], t);
    band.frequency.linearRampToValueAtTime(f[1], t + 0.4);
    band.frequency.linearRampToValueAtTime(f[2], end);
    g.gain.value = gain;
    voice.connect(band);
    breathGain.connect(band);
    band.connect(g).connect(out);
  }

  const sources = [voice, vibrato, breath];
  for (const s of sources) {
    s.start(t);
    s.stop(end);
  }
  return () => {
    const now = ctx.currentTime;
    if (now >= end) return;
    out.gain.cancelScheduledValues(now);
    out.gain.setTargetAtTime(0, now, 0.02);
    for (const s of sources) s.stop(now + 0.1);
  };
}

let ctx: AudioContext | null = null;
let stopLast: (() => void) | null = null;

function context(): AudioContext | null {
  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  ctx ??= new Ctx();
  return ctx;
}

const enabled = () => isAdrian(useAuth.getState().session?.name);

/** Nach einer richtig beantworteten Frage aufrufen; bei allen außer Adrian passiert nichts. */
export function groanIfAdrian(): void {
  if (!enabled()) return;
  try {
    const c = context();
    if (!c) return;
    void c.resume().catch(() => undefined);
    // bei schnellen Antworten (Blitz) löst der neue Ton den alten ab
    stopLast?.();
    stopLast = buildGroan(c, c.currentTime + 0.02);
  } catch {
    // ohne Ton weiter
  }
}

/**
 * Browser geben Ton erst nach einer Eingabe frei. Kommt die Bewertung später (KI-Bewertung), wäre das zu spät,
 * deshalb wird der Ton schon beim Tippen oder Klicken freigeschaltet.
 */
export function startGroanUnlock(): () => void {
  const unlock = () => {
    if (!enabled()) return;
    try {
      const c = context();
      if (c && c.state !== "running") void c.resume().catch(() => undefined);
    } catch {
      // ohne Ton weiter
    }
  };
  window.addEventListener("pointerup", unlock);
  window.addEventListener("keydown", unlock);
  return () => {
    window.removeEventListener("pointerup", unlock);
    window.removeEventListener("keydown", unlock);
  };
}
