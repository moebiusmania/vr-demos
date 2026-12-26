import { BASS, MELODY, TUNE_BEATS } from './tune'

export type Instrument = 'box' | 'glock' | 'piano' | 'pluck' | 'shaker' | 'block'
export type Score = 'hub' | 'cube' | 'ride' | 'labyrinth' | 'robots'

/** A note to play. at: s, on the clock the music was started with. */
export interface Due { instrument: Instrument; midi: number; level: number; at: number }

interface Hit { beat: number; instrument: Instrument; midi: number; level: number; /** First round it is heard in. */ from: number }
interface Arrangement { bpm: number; rounds: number; /** s of silence between rounds */ rest: number; hits: Hit[] }

const onBeat = (every: number) => (n: { beat: number }) => n.beat % every === 0
/** The first note of a bar leans a little. */
const lean = (beat: number) => beat % 4 === 0 ? 1 : 0.84

function voice(notes: typeof MELODY, instrument: Instrument, level: number, shift = 0): Hit[] {
  return notes.map(n => ({ beat: n.beat, instrument, midi: n.midi + shift, level: level * lean(n.beat), from: 0 }))
}

/** Every note comes back twice, softer each time, as if the dark answered. */
const answered = (hits: Hit[]) => [[0, 1], [0.75, 0.38], [1.5, 0.15]]
  .flatMap(([later, part]) => hits.map(h => ({ ...h, beat: h.beat + later, level: h.level * part })))

/** The same knock every so many beats, from the second round on unless told otherwise. */
function drum(instrument: Instrument, first: number, every: number, level: number, from = 1): Hit[] {
  return Array.from({ length: TUNE_BEATS / every }, (_, i) => ({ beat: first + i * every, instrument, midi: 60, level, from }))
}

/** One tune, played another way in every place. */
const SCORES: Record<Score, Arrangement> = {
  hub: { bpm: 100, rounds: Infinity, rest: 6, hits: [...voice(MELODY, 'box', 0.8), ...voice(BASS, 'box', 0.5)] },
  cube: { bpm: 112, rounds: Infinity, rest: 8, hits: [...voice(MELODY, 'glock', 0.6), ...voice(BASS, 'pluck', 0.6)] },
  // Three rounds of 128 beats at 128 a minute are exactly the three minutes of the ride.
  ride: {
    bpm: 128, rounds: 3, rest: 0,
    hits: [
      ...voice(MELODY, 'piano', 0.48), ...voice(BASS, 'pluck', 0.48),
      ...drum('block', 1, 2, 0.2), ...drum('shaker', 0, 1, 0.12), ...drum('shaker', 0.5, 1, 0.2),
    ],
  },
  labyrinth: {
    bpm: 50, rounds: Infinity, rest: 12,
    hits: [...answered(voice(MELODY.filter(onBeat(2)), 'box', 0.7, -12)), ...voice(BASS.filter(onBeat(4)), 'pluck', 0.45)],
  },
  // On tiptoe: everything plucked, with a knock on every other beat.
  robots: {
    bpm: 92, rounds: Infinity, rest: 8,
    hits: [...voice(MELODY, 'pluck', 0.62, -12), ...voice(BASS, 'pluck', 0.5), ...drum('block', 1, 2, 0.17, 0)],
  },
}
for (const { hits } of Object.values(SCORES)) hits.sort((a, b) => a.beat - b.beat)

/** Hands out the notes of a score as their time comes. */
export class Music {
  private readonly score: Arrangement
  private round = 0
  private next = 0

  constructor(score: Score, private readonly start: number) {
    this.score = SCORES[score]
  }

  /** Every note up to this moment that has not been handed out yet. */
  due(until: number): Due[] {
    const { bpm, rounds, rest, hits } = this.score
    const found: Due[] = []
    while (this.round < rounds) {
      const { beat, from, ...note } = hits[this.next]
      const at = this.start + this.round * (TUNE_BEATS * 60 / bpm + rest) + beat * 60 / bpm
      if (at > until) break
      if (this.round >= from) found.push({ ...note, at })
      if (++this.next === hits.length) {
        this.next = 0
        this.round++
      }
    }
    return found
  }
}

const phrase = (instrument: Instrument, level: number, notes: [at: number, midi: number][]): Due[] =>
  notes.map(([at, midi]) => ({ instrument, midi, level, at }))

/** Three pick-ups and up the chord: the train is back. */
export const FANFARE = [
  ...phrase('piano', 0.5, [[0, 81], [0.14, 81], [0.28, 81], [0.42, 86], [0.7, 90], [0.98, 86], [1.12, 93]]),
  ...phrase('glock', 0.3, [[0.42, 90], [1.12, 86], [1.12, 90]]),
  ...phrase('pluck', 0.45, [[0.42, 62], [0.7, 69], [1.12, 62], [1.12, 74]]),
].sort((a, b) => a.at - b.at)

/** The star is found. */
export const JINGLE = phrase('box', 0.35, [[0, 74], [0.09, 78], [0.18, 81], [0.27, 86], [0.36, 90], [0.45, 93], [0.75, 86], [0.75, 98]])

/** Somebody pressed: here we go. */
export const CHIME = phrase('box', 0.8, [[0, 81], [0.13, 86], [0.26, 90]])

/** Every note that can come up, so that they can be made ahead of time. */
export const everyNote = (): { instrument: Instrument; midi: number }[] =>
  [...Object.values(SCORES).flatMap(s => s.hits), ...FANFARE, ...JINGLE, ...CHIME]
