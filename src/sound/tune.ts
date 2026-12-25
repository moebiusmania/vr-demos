export interface Note { beat: number; length: number; midi: number }

const STEPS: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }
const BAR = 4 // beats
const GRID = 24 // places in a beat where a note can start

function pitch(name: string): number {
  const found = /^([A-G])(#?)(\d)$/.exec(name)
  if (!found) throw new Error(`${name} is not a note`)
  return 12 * (Number(found[3]) + 1) + STEPS[found[1]] + (found[2] ? 1 : 0)
}

/** Bars are split by |. F#6 lasts one beat, F#6:.5 half a beat, F#6:t a third; D6+F#5 is a chord and - a rest. */
export function parse(text: string): Note[] {
  return text.split('|').flatMap((bar, i) => {
    let beat = i * BAR
    const notes = bar.trim().split(/\s+/).flatMap(token => {
      const [names, time = '1'] = token.split(':')
      const length = time === 't' ? 1 / 3 : Number(time)
      const at = beat
      beat = Math.round((beat + length) * GRID) / GRID // three thirds have to land on the next beat exactly
      return names === '-' ? [] : names.split('+').map(name => ({ beat: at, length, midi: pitch(name) }))
    })
    if (Math.abs(beat - (i + 1) * BAR) > 1e-6) throw new Error(`Bar ${i + 1} is not ${BAR} beats long`)
    return notes
  })
}

// "Cute Tune" from 4 Music Box Tracks by Aureolus_Omicron, CC0.
// https://opengameart.org/content/4-music-box-tracks

const HALF = `
  A5 F#6 F#6 F#6 | F#6:.5 G6:.5 F#6:.5 E6 D6 C#6:.5 | F#5 D6 D6 F#6 | F#6:.5 G6:.5 F#6:.5 E6:2.5 |
  A5 F#6 F#6 F#6 | F#6:.5 G6:.5 F#6:.5 E6 D6 E6:.5 | A6 G6 F#6 E6 | D6:.5 E6:.5 D6:.5 C#6 B5 C#6:.5 |
  D6:1.5 C#6:.5 B5 G5 | C#6:1.5 B5:.5 A5 F#5 | B5 A5:t B5:t A5:t G5 E5 | F#5 A5 E5 G5 |
  D6+F#5:1.5 C#6:.5 B5 G5 | C#6:1.5 B5:.5 A5 F#5:t A5:t C#6:t | B5:1.5 A5:.5 G5 E5 | F#5 A5 E5:.5 F#5:.5 G5`

/** The melody comes twice; only the bass under it changes. */
export const MELODY = parse(`${HALF} | ${HALF}`)

export const BASS = parse(`
  D5:2 D4:2 | A4:2 A3:2 | D5:2 D4:2 | A4:2 A3:2 |
  D5:2 D4:2 | A4:2 A3:2 | F#3:2 G3:2 | A3 G4 F#4 E4 |
  D4 F#4 G4 B3 | C#4 E4 F#4 A3 | B3 D4 E4 G3 | A3 D4 A3 C#4 |
  D4 F#4 G4 B3 | C#4 E4 F#4 A3 | B3 D4 E4 G3 | A3 D4 A3 C#4 |
  D4 F#4 A4 D4 | A3 E4 A4 E4 | D4 F#4 A4 D4 | A3 E4 A4 E4 |
  D4 F#4 A4 D4 | A3 E4 A4 E4 | F#4 F#3 G4 G3 | A3:2 E4:2 |
  D4:2 G4:2 | C#4:2 F#4:2 | B3:2 E4:2 | A3:2 A4:2 |
  D4:2 G4:2 | C#4:2 F#4:2 | B3:2 E4:2 | A3:2 A4:2`)

export const TUNE_BEATS = 32 * BAR
