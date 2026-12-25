import { describe, expect, test } from 'bun:test'
import { RIDE_TIME } from '../src/ride/timetable'
import { CHIME, FANFARE, JINGLE, Music, type Due, type Score } from '../src/sound/music'
import { BASS, MELODY, parse, TUNE_BEATS } from '../src/sound/tune'

describe('the tune', () => {
  test('reads lengths, thirds, chords and rests', () => {
    expect(parse('A5 F#6:.5 -:.5 D6+F#5:2 | C4:t D4:t E4:t C4:3')).toEqual([
      { beat: 0, length: 1, midi: 81 },
      { beat: 1, length: 0.5, midi: 90 },
      { beat: 2, length: 2, midi: 86 },
      { beat: 2, length: 2, midi: 78 },
      { beat: 4, length: 1 / 3, midi: 60 },
      { beat: 4 + 1 / 3, length: 1 / 3, midi: 62 },
      { beat: 4 + 2 / 3, length: 1 / 3, midi: 64 },
      { beat: 5, length: 3, midi: 60 },
    ])
  })
  test('refuses a bar that is not four beats, and a note that does not exist', () => {
    expect(() => parse('A5 A5 A5')).toThrow()
    expect(() => parse('H5 A5 A5 A5')).toThrow()
  })
  test('has every note of the original', () => {
    expect(MELODY).toHaveLength(152)
    expect(BASS).toHaveLength(96)
    expect(MELODY[0].midi).toBe(81)
    expect(Math.max(...MELODY.map(n => n.midi))).toBe(93)
    expect(Math.min(...BASS.map(n => n.midi))).toBe(54)
    for (const voice of [MELODY, BASS]) expect(Math.max(...voice.map(n => n.beat + n.length))).toBeCloseTo(TUNE_BEATS)
  })
})

/** Everything a score plays in this many seconds, asked for in steps like the app does. */
function hear(score: Score, seconds: number, step = 1 / 60, start = 0): Due[] {
  const music = new Music(score, start)
  const heard: Due[] = []
  for (let t = start; t < start + seconds; t += step) heard.push(...music.due(t))
  return heard
}

describe('music', () => {
  test('plays each note once and in order, however often it is asked', () => {
    const smooth = hear('hub', 60), jerky = hear('hub', 60, 0.7)
    const same = jerky.filter(n => n.at < 59)
    expect(smooth.filter(n => n.at < 59)).toEqual(same)
    for (let i = 1; i < smooth.length; i++) expect(smooth[i].at).toBeGreaterThanOrEqual(smooth[i - 1].at)
  })
  test('counts from its start', () => {
    expect(hear('hub', 5, 0.1, 100)[0].at).toBe(100)
  })
  test('ends with the ride, and stays quiet after it', () => {
    const ride = hear('ride', RIDE_TIME + 60, 0.25)
    expect(ride[ride.length - 1].at).toBeLessThan(RIDE_TIME)
    expect(ride[ride.length - 1].at).toBeGreaterThan(RIDE_TIME - 2)
  })
  test('the ride gathers more instruments after the first round', () => {
    const ride = hear('ride', RIDE_TIME, 0.25)
    const drums = ride.filter(n => n.instrument === 'shaker' || n.instrument === 'block')
    expect(drums.length).toBeGreaterThan(0)
    expect(drums[0].at).toBeGreaterThanOrEqual(RIDE_TIME / 3)
  })
  test('the hub takes a breath, then starts over', () => {
    const round = TUNE_BEATS * 60 / 100
    const hub = hear('hub', 2 * round)
    expect(hub.some(n => n.at > round && n.at < round + 5.9)).toBe(false)
    const again = hub.find(n => n.at > round)!
    expect(again.at).toBeCloseTo(round + 6)
    expect(again.midi).toBe(hub[0].midi)
  })
  test('the labyrinth is sparse and lower', () => {
    const perBeat = (score: Score, bpm: number) => hear(score, TUNE_BEATS * 60 / bpm, 0.25).length / TUNE_BEATS
    expect(perBeat('labyrinth', 56)).toBeLessThan(perBeat('hub', 100) / 2)
    const top = (score: Score) => Math.max(...hear(score, 60, 0.25).map(n => n.midi))
    expect(top('labyrinth')).toBeLessThanOrEqual(top('hub') - 12)
  })
  test('flourishes are short and start at once', () => {
    for (const phrase of [FANFARE, JINGLE, CHIME]) {
      expect(phrase[0].at).toBe(0)
      expect(Math.max(...phrase.map(n => n.at))).toBeLessThan(2.5)
    }
  })
})
