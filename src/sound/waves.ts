import { mulberry32 } from '../maze/rng'
import { everyNote, type Instrument } from './music'

/** Samples per second. */
export const RATE = 44100

type Recipe = (out: Float32Array, random: () => number) => void

/** Add one ringing tone. It has faded away (by 60 dB) after so many seconds. */
function ring(out: Float32Array, hz: number, level: number, seconds: number, from = 0): void {
  const w = 2 * Math.PI * hz / RATE, r = 10 ** (-3 / (seconds * RATE))
  const a = 2 * r * Math.cos(w), b = r * r
  let last = 0, now = level * r * Math.sin(w)
  for (let i = Math.round(from * RATE); i < out.length; i++) {
    out[i] += last
    ;[last, now] = [now, a * now - b * last]
  }
}

/** Add noise, narrowed to around a frequency. hz and level follow the time since the start, in seconds. */
function rustle(out: Float32Array, random: () => number, hz: (t: number) => number, level: (t: number) => number, width = 1, from = 0): void {
  let low = 0, band = 0
  for (let i = Math.round(from * RATE); i < out.length; i++) {
    const t = i / RATE - from
    const f = 2 * Math.sin(Math.PI * Math.min(hz(t), RATE / 7) / RATE)
    low += f * band
    band += f * (random() * 2 - 1 - low - width * band)
    out[i] += band * level(t)
  }
}

/** Add a tone that glides. */
function sing(out: Float32Array, hz: (t: number) => number, level: (t: number) => number, from: number, seconds: number): void {
  let phase = 0
  const start = Math.round(from * RATE), end = Math.min(out.length, start + Math.round(seconds * RATE))
  for (let i = start; i < end; i++) {
    const t = (i - start) / RATE
    phase += 2 * Math.PI * hz(t) / RATE
    out[i] += Math.sin(phase) * level(t)
  }
}

const fade = (seconds: number) => (t: number) => Math.exp(-6.9 * t / seconds)
/** Up and down again, softly. */
const swell = (seconds: number) => (t: number) => t < seconds ? Math.sin(Math.PI * t / seconds) ** 2 : 0
const still = (value: number) => () => value

/** A piece of wood or tin being hit: a few tones that hardly ring. */
function knock(out: Float32Array, hz: number, seconds: number, level = 1, from = 0): void {
  for (const [ratio, part] of [[1, 1], [1.52, 0.55], [2.73, 0.3], [4.1, 0.12]]) ring(out, hz * ratio, level * part, seconds / ratio ** 0.7, from)
}

const HUM = 5.8 // s before the hum comes round again

const EFFECT_RECIPES = {
  /** A wooden toy is touched. */
  tick: [0.12, out => knock(out, 1180, 0.07)],
  /** A bead drops into its place. */
  press: [0.6, out => {
    knock(out, 620, 0.09)
    knock(out, 930, 0.1, 0.8, 0.065)
    ring(out, 1174.7, 0.3, 0.5, 0.065)
    ring(out, 2349.3, 0.1, 0.25, 0.065)
  }],
  /** The wooden token is put down. */
  home: [0.4, out => {
    knock(out, 660, 0.13)
    knock(out, 440, 0.16, 1, 0.11)
  }],
  /** A box of toys gets a nudge. */
  rattle: [0.55, (out, random) => {
    for (let i = 0; i < 9; i++) knock(out, 500 + 1100 * random(), 0.07, 0.4 + 0.6 * random(), 0.36 * (i + random()) / 9)
  }],
  /** The circle closes and opens: a cloth pulled over a table. */
  shut: [0.45, (out, random) => rustle(out, random, t => 2200 * 0.12 ** (t / 0.42), swell(0.42), 1.1)],
  open: [0.65, (out, random) => rustle(out, random, t => 300 * 6 ** (t / 0.6), swell(0.6), 1.1)],
  /** A wheel over the joint between two pieces of track. */
  clack: [0.14, (out, random) => {
    knock(out, 310, 0.08)
    rustle(out, random, still(1900), fade(0.03), 0.8)
  }],
  /** The catch that holds a train on a climb. */
  ratchet: [0.08, out => {
    knock(out, 1650, 0.035)
    knock(out, 620, 0.05, 0.5)
  }],
  /** Two toots on a wooden train whistle: three pipes, D, F sharp and A. */
  whistle: [1.25, (out, random) => {
    for (const [from, seconds] of [[0, 0.24], [0.36, 0.8]]) {
      const breath = (t: number) => t < seconds ? Math.min(1, t / 0.035, (seconds - t) / 0.09) : 0
      const lift = (t: number) => 1 - 0.05 * Math.exp(-t / 0.03) + 0.004 * Math.sin(38 * t)
      for (const hz of [587.3, 740, 880]) {
        sing(out, t => hz * lift(t), t => 0.3 * breath(t), from, seconds)
        sing(out, t => 2 * hz * lift(t), t => 0.05 * breath(t), from, seconds)
        sing(out, t => 3 * hz * lift(t), t => 0.03 * breath(t), from, seconds)
      }
      rustle(out, random, still(2400), t => 0.12 * breath(t), 0.7, from)
    }
  }],
  /** A small foot on a foam mat. */
  step: [0.2, (out, random) => {
    ring(out, 130, 0.7, 0.12)
    rustle(out, random, t => 260 + 620 * Math.exp(-t / 0.02), fade(0.13), 0.9)
  }],
  /** Two eyelids of tin. */
  blink: [0.24, out => {
    knock(out, 2300, 0.035, 0.7)
    knock(out, 1900, 0.04, 1, 0.13)
  }],
  /** A foam dart leaves: a puff of air and a small thump. */
  pop: [0.2, (out, random) => {
    sing(out, t => 120 + 190 * Math.exp(-t / 0.018), fade(0.11), 0, 0.2)
    rustle(out, random, t => 500 + 1500 * Math.exp(-t / 0.03), t => 0.8 * fade(0.09)(t), 1.1)
  }],
  /** Its soft tip on cardboard. */
  thup: [0.16, (out, random) => {
    ring(out, 205, 0.8, 0.08)
    ring(out, 335, 0.4, 0.05)
    rustle(out, random, still(800), t => 0.6 * fade(0.04)(t), 0.9)
  }],
  /** A clockwork runs down: the ticks come later and lower, over a tin yawn. */
  doze: [1.5, out => {
    let at = 0
    for (let i = 0; i < 12; i++) {
      knock(out, 1500 * 0.92 ** i, 0.045, 0.9 - 0.045 * i, at)
      at += 0.042 * 1.19 ** i
    }
    for (const [ratio, level] of [[1, 0.2], [2, 0.07], [3, 0.03]]) sing(out, t => ratio * (430 - 190 * t), t => level * swell(1.2)(t), 0.15, 1.2)
  }],
  /** A few teeth of a turning clockwork. */
  whirr: [0.34, (out, random) => {
    for (let i = 0; i < 6; i++) knock(out, 980 + 160 * (i % 2), 0.028, 0.6 + 0.4 * random(), 0.047 * i)
    rustle(out, random, still(1500), t => 0.16 * swell(0.3)(t), 0.7)
  }],
  /** Up you go: two feet push off. */
  hop: [0.24, (out, random) => {
    ring(out, 150, 0.5, 0.09)
    rustle(out, random, t => 420 + 2600 * t, swell(0.2), 1)
  }],
  /** A sheet of cardboard is pulled up between two rulers, and stops. */
  slide: [1.05, (out, random) => {
    rustle(out, random, t => 620 + 700 * t + 90 * Math.sin(46 * t), t => 0.9 * swell(0.92)(t), 0.8)
    knock(out, 230, 0.1, 0.5, 0.86)
  }],
  /** A big wooden button goes in. */
  clunk: [0.4, out => {
    knock(out, 260, 0.13)
    knock(out, 165, 0.2, 0.9, 0.075)
  }],
  cricket: [0.3, out => {
    for (let i = 0; i < 4; i++) sing(out, still(4350), swell(0.042), 0.066 * i, 0.042)
  }],
  /** One note of a bird; what it sings is put together in places.ts. */
  bird: [0.16, out => {
    sing(out, t => 3300 + 1300 * Math.sin(Math.PI * t / 0.19), swell(0.14), 0, 0.14)
    sing(out, t => 6600 + 2600 * Math.sin(Math.PI * t / 0.19), t => 0.12 * swell(0.14)(t), 0, 0.14)
  }],
  /** Far away, outside: hoo ... hoo-hoo, hooo. */
  owl: [2.3, (out, random) => {
    for (const [from, seconds] of [[0, 0.42], [0.86, 0.17], [1.1, 0.2], [1.42, 0.75]]) {
      const breath = (t: number) => t < seconds ? Math.min(1, t / 0.07, (seconds - t) / 0.16) : 0
      const hz = (t: number) => 370 * (1 + 0.035 * Math.sin(Math.PI * Math.min(1, t / seconds)))
      sing(out, hz, breath, from, seconds)
      sing(out, t => 2 * hz(t), t => 0.09 * breath(t), from, seconds)
      rustle(out, random, still(480), t => 0.1 * breath(t), 0.4, from)
    }
  }],
  /** The quiet of a big dark room: D and A, each a few tones that drift in and out of step. */
  hum: [HUM, (out, random) => {
    for (const [hz, level] of [[146.8, 1], [220, 0.7], [293.7, 0.45], [440, 0.28], [587.3, 0.12], [880, 0.06]]) {
      const turns = Math.round(hz * HUM) // only whole turns, so that the end runs into the start
      for (const [beside, part] of [[0, 1], [1, 0.5], [-2, 0.4]]) {
        const phase = 2 * Math.PI * random(), w = 2 * Math.PI * (turns + beside) / out.length
        for (let i = 0; i < out.length; i++) out[i] += level * part * Math.sin(w * i + phase)
      }
    }
  }],
  /** Wind and rolling, once it has been filtered. Its end runs into its start. */
  hiss: [2.9, (out, random) => {
    const seam = Math.round(0.4 * RATE)
    const long = new Float32Array(out.length + seam)
    let slow = 0
    for (let i = 0; i < long.length; i++) {
      const white = random() * 2 - 1
      slow += 0.04 * (white - slow)
      long[i] = 0.35 * white + 2.4 * slow // a little darker than plain noise
    }
    out.set(long.subarray(0, out.length))
    for (let i = 0; i < seam; i++) {
      const angle = Math.PI / 2 * i / seam // two different noises add up by their squares
      out[i] = long[i] * Math.sin(angle) + long[out.length + i] * Math.cos(angle)
    }
  }],
} satisfies Record<string, [seconds: number, recipe: Recipe]>

export type Effect = keyof typeof EFFECT_RECIPES
export const EFFECTS = Object.keys(EFFECT_RECIPES) as Effect[]

/** Lower notes ring longer. */
const lasting = (seconds: number, hz: number) => seconds * (880 / hz) ** 0.45

type Voicing = [seconds: number, tones: [ratio: number, level: number, seconds: number][]]
const VOICES: Record<Exclude<Instrument, 'shaker' | 'block'>, Voicing> = {
  /** A steel tooth, plucked: almost pure, with a glint at the start. The two close tones make it shimmer. */
  box: [2.6, [[1, 1, 1.7], [1.0017, 0.4, 1.7], [2, 0.12, 0.8], [3, 0.14, 0.5], [6.27, 0.12, 0.14]]],
  /** A small metal bar under a wooden beater. */
  glock: [1.4, [[1, 1, 0.8], [2.76, 0.3, 0.32], [5.4, 0.14, 0.12]]],
  /** Toy piano: a rod in a wooden box. */
  piano: [1.2, [[1, 1, 0.75], [2, 0.42, 0.5], [3.01, 0.26, 0.34], [4.1, 0.12, 0.2], [5.45, 0.1, 0.1]]],
  /** A soft plucked string. */
  pluck: [1.5, [[1, 1, 0.85], [2, 0.34, 0.45], [3, 0.14, 0.25], [4, 0.05, 0.12]]],
}

function voiced(instrument: keyof typeof VOICES, midi: number): Float32Array {
  const [seconds, tones] = VOICES[instrument]
  const hz = 440 * 2 ** ((midi - 69) / 12)
  return make(Math.min(2.9, lasting(seconds, hz)), (out, random) => {
    for (const [ratio, level, fading] of tones) ring(out, hz * ratio, level, lasting(fading, hz))
    rustle(out, random, still(Math.min(5000, 3 * hz)), t => 0.25 * fade(0.012)(t), 0.8) // the pluck itself
  })
}

const DRUMS: Record<'shaker' | 'block', [number, Recipe]> = {
  shaker: [0.12, (out, random) => rustle(out, random, still(6000), t => Math.min(1, t / 0.012) * fade(0.09)(t), 0.9)],
  block: [0.16, out => knock(out, 860, 0.09)],
}

function make(seconds: number, recipe: Recipe, seed = 1): Float32Array {
  const out = new Float32Array(Math.round(seconds * RATE))
  recipe(out, mulberry32(seed))
  const most = out.reduce((a, b) => Math.max(a, Math.abs(b)), 0)
  for (let i = 0; i < out.length; i++) out[i] *= 0.9 / most
  return out
}

/** Ease in and out, so that nothing starts or ends with a click. */
function trim(out: Float32Array): Float32Array {
  const head = Math.round(0.0008 * RATE), tail = Math.min(out.length >> 2, Math.round(0.03 * RATE))
  for (let i = 0; i < head; i++) out[i] *= i / head
  for (let i = 0; i < tail; i++) out[out.length - 1 - i] *= i / tail
  return out
}

const made = new Map<string, Float32Array>()
function keep(key: string, build: () => Float32Array): Float32Array {
  let found = made.get(key)
  if (!found) made.set(key, found = build())
  return found
}

export function wave(name: Effect): Float32Array {
  const [seconds, recipe] = EFFECT_RECIPES[name]
  return keep(name, () => name === 'hiss' || name === 'hum' ? make(seconds, recipe) : trim(make(seconds, recipe)))
}

const APART = 4 // semitones between two computed notes

/** A note, and how fast to play it: only every fourth one is computed, the rest are bent a little. */
export function note(instrument: Instrument, midi: number): { data: Float32Array; rate: number } {
  if (instrument === 'shaker' || instrument === 'block') {
    const [seconds, recipe] = DRUMS[instrument]
    return { data: keep(instrument, () => trim(make(seconds, recipe))), rate: 1 }
  }
  const base = Math.round(midi / APART) * APART
  return { data: keep(`${instrument}${base}`, () => trim(voiced(instrument, base))), rate: 2 ** ((midi - base) / 12) }
}

/**
 * How the bedroom answers a clap, for the left and the right ear. deep: at night, from the floor, it seems endless.
 * rate: samples per second. Browsers play a wave of any rate, but accept an echo only at their own.
 */
export function room(size: 'near' | 'deep', rate = RATE): [Float32Array, Float32Array] {
  const [wait, seconds, soak] = size === 'near' ? [0.007, 0.95, 0.35] : [0.03, 3.2, 1.1]
  const ear = (seed: number) => {
    const random = mulberry32(seed)
    const out = new Float32Array(Math.round(1.15 * seconds * rate))
    let soft = 0
    for (let i = Math.round(wait * rate); i < out.length; i++) {
      const t = i / rate
      const dull = 0.55 * Math.exp(-t / soak) + 0.06 // cloth and carpet swallow the high tones first
      soft += (1 - (1 - dull) ** (RATE / rate)) * ((random() * 2 - 1) * Math.exp(-6.9 * t / seconds) - soft)
      out[i] = soft
    }
    return out
  }
  return [ear(11), ear(12)]
}

/** Compute whatever is still missing, one sound at a time so that the page stays responsive. */
export function warm(): void {
  const jobs = [...EFFECTS.map(name => () => wave(name)), ...everyNote().map(n => () => note(n.instrument, n.midi))]
  const next = () => {
    const job = jobs.pop()
    if (!job) return
    job()
    setTimeout(next)
  }
  setTimeout(next)
}
