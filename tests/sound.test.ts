import { afterEach, describe, expect, test } from 'bun:test'
import { Matrix4, Vector3 } from 'three'
import { RIDE_TIME } from '../src/ride/timetable'
import { CHIME, FANFARE, JINGLE, Music, type Due, type Score } from '../src/sound/music'
import { cubeSound, Every, hubSound, labyrinthSound, rideSound, robotsSound, type Air, type Heard } from '../src/sound/places'
import { Sound } from '../src/sound/sound'
import { BASS, MELODY, parse, TUNE_BEATS } from '../src/sound/tune'
import { EFFECTS, note, RATE, room, wave } from '../src/sound/waves'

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
    const perBeat = (score: Score, bpm: number) => hear(score, TUNE_BEATS * 60 / bpm, 0.25).filter(n => n.level > 0.3).length / TUNE_BEATS
    expect(perBeat('labyrinth', 50)).toBeLessThan(perBeat('hub', 100) / 2)
    const top = (score: Score) => Math.max(...hear(score, 60, 0.25).map(n => n.midi))
    expect(top('labyrinth')).toBeLessThanOrEqual(top('hub') - 12)
  })
  test('in the labyrinth every note comes back softer, as from far away', () => {
    const notes = hear('labyrinth', 30, 0.25)
    const [first] = notes
    const answers = notes.filter(n => n.midi === first.midi && n.at > first.at && n.at < first.at + 2)
    expect(answers).toHaveLength(2)
    expect(answers[0].level).toBeLessThan(first.level / 2)
    expect(answers[1].level).toBeLessThan(answers[0].level / 2)
  })
  test('in the fort the tune is plucked low, over a wood block', () => {
    const round = TUNE_BEATS * 60 / 92
    const fort = hear('robots', round + 7.9, 0.25)
    expect(new Set(fort.map(n => n.instrument))).toEqual(new Set(['pluck', 'block']))
    expect(Math.max(...fort.map(n => n.midi))).toBe(93 - 12)
    expect(fort.some(n => n.at > round)).toBe(false) // a breath of 8 s
    const knocks = fort.filter(n => n.instrument === 'block').map(n => n.at * 92 / 60)
    expect(knocks.slice(0, 3)).toEqual([1, 3, 5].map(beat => expect.closeTo(beat)))
  })
  test('flourishes are short and start at once', () => {
    for (const phrase of [FANFARE, JINGLE, CHIME]) {
      expect(phrase[0].at).toBe(0)
      expect(Math.max(...phrase.map(n => n.at))).toBeLessThan(2.5)
    }
  })
})

const peak = (wave: Float32Array) => wave.reduce((most, v) => Math.max(most, Math.abs(v)), 0)

/** How much of one frequency is in a sound. */
function strength(wave: Float32Array, hz: number): number {
  const w = 2 * Math.PI * hz / RATE
  let re = 0, im = 0
  for (let i = 0; i < wave.length; i++) {
    re += wave[i] * Math.cos(w * i)
    im += wave[i] * Math.sin(w * i)
  }
  return Math.hypot(re, im)
}

describe('waves', () => {
  const instruments = ['box', 'glock', 'piano', 'pluck', 'shaker', 'block'] as const
  const all = new Map([
    ...EFFECTS.map(name => [name, wave(name)] as const),
    ...instruments.map(name => [name, note(name, 81).data] as const),
  ])
  for (const [name, data] of all) {
    test(`${name} is a clean, short sound`, () => {
      expect(data.every(Number.isFinite)).toBe(true)
      expect(peak(data)).toBeGreaterThan(0.2)
      expect(peak(data)).toBeLessThanOrEqual(1)
      if (name === 'hiss' || name === 'hum') return // these go round and round, see below
      expect(data.length / RATE).toBeLessThan(3)
      expect(Math.abs(data[0])).toBeLessThan(0.02) // or it would start or end with a click
      expect(Math.abs(data[data.length - 1])).toBeLessThan(0.02)
    })
  }
  test.each(['hiss', 'hum'] as const)('the %s has no seam', name => {
    const hiss = wave(name)
    const steps = hiss.map((v, i) => Math.abs(v - hiss[(i + 1) % hiss.length]))
    expect(steps[steps.length - 1]).toBeLessThanOrEqual(steps.slice(0, -1).reduce((a, b) => Math.max(a, b)))
    const power = (from: number) => Math.sqrt(hiss.slice(from, from + 4000).reduce((sum, v) => sum + v * v, 0) / 4000)
    expect(power(0) / power(hiss.length >> 1)).toBeGreaterThan(0.6) // and no dip where the ends were joined
  })
  test('notes are in tune, also between the computed ones', () => {
    for (const midi of [79, 81, 82]) {
      const { data, rate } = note('box', midi)
      const wanted = 440 * 2 ** ((midi - 69) / 12)
      let best = 0, most = 0
      for (let hz = 0.8 * wanted; hz < 7 * wanted; hz *= 1.004) {
        const found = strength(data.subarray(0, 8000), hz / rate)
        if (found > most) [best, most] = [hz, found]
      }
      expect(Math.abs(best / wanted - 1)).toBeLessThan(0.01)
    }
  })
  test('are made on first use, then kept', () => {
    expect(wave('tick') === wave('tick')).toBe(true)
    expect(note('box', 81).data === note('box', 81).data).toBe(true)
    expect(note('box', 81).data === note('box', 80).data).toBe(true) // the same sound, played faster
  })
  test('the room echoes differently in each ear, and dies away', () => {
    const [left, right] = room('near')
    expect(left.every((v, i) => v === right[i])).toBe(false)
    expect(peak(left.subarray(left.length - 1000))).toBeLessThan(0.02 * peak(left))
  })
  test('the room echoes for as long at any sample rate', () => {
    for (const rate of [24000, 48000, 96000]) {
      const [ear] = room('near', rate)
      expect(ear.length / rate).toBeCloseTo(room('near')[0].length / RATE, 3)
      expect(peak(ear.subarray(ear.length - 1000))).toBeLessThan(0.02 * peak(ear))
    }
  })
  test('the night echoes for much longer', () => {
    const lasting = (ear: Float32Array) => {
      const heard = 0.1 * peak(ear)
      return ear.findLastIndex(v => Math.abs(v) > heard)
    }
    expect(lasting(room('deep')[0])).toBeGreaterThan(2 * lasting(room('near')[0]))
  })
})

/** Writes down what a place asks for, in place of playing it. */
function listener() {
  const heard: string[] = []
  const hisses: { name: string; level: number }[] = []
  const air: Air = {
    play: name => { heard.push(name) },
    phrase: notes => { heard.push(notes === FANFARE ? 'fanfare' : notes === JINGLE ? 'jingle' : 'phrase') },
    spot: () => ({ move() {}, play: name => { heard.push(name) }, note: () => { heard.push('twinkle') } }),
    loop: name => {
      const hiss = { name: name as string, level: 0 }
      hisses.push(hiss)
      return { set: level => { hiss.level = level } }
    },
    music: score => { heard.push(`music:${score}`) },
  }
  const count = (name: string) => heard.filter(h => h === name).length
  return { air, heard, hisses, count }
}

describe('Every', () => {
  test('counts metres, not frames', () => {
    const count = (steps: number, step: number) => {
      const every = new Every(0.75)
      let n = 0
      for (let i = 0; i < steps; i++) n += every.count(step)
      return n
    }
    expect(count(1000, 0.0151)).toBe(20)
    expect(count(500, 0.0302)).toBe(20)
  })
  test('a frame that took ages does not set off a burst', () => {
    const every = new Every(0.5)
    expect(every.count(40)).toBeLessThanOrEqual(2)
    expect(every.count(0.01)).toBeLessThanOrEqual(1)
  })
})

describe('places', () => {
  test('the hub ticks when another toy is picked, and only then', () => {
    const { air, count } = listener()
    const hub = hubSound(air), train = new Vector3()
    for (const picked of [-1, -1, 0, 0, 0, 1, -1, -1, 1]) hub.update(picked, train, 0)
    expect(count('tick')).toBe(3)
  })
  test('the hub rattles when nothing was picked, and its train clicks as it rolls', () => {
    const { air, count } = listener()
    const hub = hubSound(air)
    hub.nothing()
    expect(count('rattle')).toBe(1)
    for (let i = 0; i < 600; i++) hub.update(-1, new Vector3(), 0)
    expect(count('clack')).toBe(0)
    for (let i = 0; i < 600; i++) hub.update(-1, new Vector3(), 0.05)
    expect(count('clack')).toBeGreaterThan(5)
  })
  test('birds sing now and then on the desk, and the cube blinks audibly', () => {
    const { air, count } = listener()
    const desk = cubeSound(air)
    desk.blink()
    expect(count('blink')).toBe(1)
    for (let i = 0; i < 60 * 60; i++) desk.update(1 / 60)
    expect(count('bird')).toBeGreaterThan(15)
    expect(count('bird')).toBeLessThan(150)
  })
  test('wind and rolling follow the speed, and stop with the train', () => {
    const { air, hisses } = listener()
    const ride = rideSound(air)
    const at = (speed: number) => {
      ride.update({ speed, climb: 0, step: speed / 60 })
      return hisses.map(h => h.level)
    }
    expect(hisses.length).toBe(2)
    expect(at(0)).toEqual([0, 0])
    const slow = at(1), fast = at(13)
    fast.forEach((level, i) => expect(level).toBeGreaterThan(slow[i]))
    expect(at(0)).toEqual([0, 0])
  })
  test('the ratchet is heard on a climb, while the train moves', () => {
    const { air, count } = listener()
    const ride = rideSound(air)
    const roll = (climb: number, step: number) => { for (let i = 0; i < 300; i++) ride.update({ speed: step * 60, climb, step }) }
    roll(0, 0.02)
    roll(-0.4, 0.02)
    roll(0.4, 0)
    expect(count('ratchet')).toBe(0)
    roll(0.4, 0.02)
    expect(count('ratchet')).toBeGreaterThan(5)
  })
  test('the ride sets off with a whistle and its own music, and comes back to a fanfare', () => {
    const { air, heard } = listener()
    const ride = rideSound(air)
    ride.depart()
    expect(heard).toEqual(['whistle', 'music:ride'])
    ride.arrive()
    expect(heard.slice(2)).toEqual(['fanfare', 'music:hub'])
  })
  test('footsteps in the labyrinth follow the distance walked', () => {
    const { air, count } = listener()
    const maze = labyrinthSound(air, new Vector3(19, 1.4, 19), new Vector3(26, 4, 26))
    for (let i = 0; i < 300; i++) maze.update(1 / 60, 0)
    expect(count('step')).toBe(0)
    expect(count('cricket')).toBeGreaterThan(1)
    expect(count('twinkle')).toBeGreaterThan(3)
    for (let i = 0; i < 300; i++) maze.update(1 / 60, 7.51 / 300)
    expect(count('step')).toBe(10)
    maze.win()
    expect(count('jingle')).toBe(1)
  })
  const fort = (robots: number) => {
    const { count, heard, air } = listener()
    const eye = new Vector3(0, 1.6, 0)
    const list: Heard[] = Array.from({ length: robots }, (_, i) => ({ at: new Vector3(0, 0.5, -3 - i), walked: 0, asleep: false, excited: false }))
    const sound = robotsSound(air, new Vector3(-20, 20, -10))
    const live = (seconds: number, robotStep = 0, ownStep = 0) => {
      for (const r of list) r.walked = robotStep
      for (let t = 0; t < seconds; t += 1 / 60) sound.update(1 / 60, ownStep, eye, list)
    }
    return { count, heard, list, sound, live }
  }
  test('robots whirr as they walk, and are silent when they stand or sleep', () => {
    const { count, list, live } = fort(1)
    live(10)
    expect(count('whirr')).toBe(0)
    live(10, 0.5 / 60)
    const walking = count('whirr')
    expect(walking).toBeGreaterThan(8)
    list[0].asleep = true
    live(10, 0.5 / 60)
    expect(count('whirr')).toBe(walking)
  })
  test('no more than the three nearest robots whirr', () => {
    const three = fort(3), ten = fort(10)
    three.live(20, 0.5 / 60)
    ten.live(20, 0.5 / 60)
    expect(ten.count('whirr')).toBe(three.count('whirr'))
  })
  test('excited robots whirr on the spot', () => {
    const { count, list, live } = fort(1)
    list[0].excited = true
    live(2)
    expect(count('whirr')).toBeGreaterThan(3)
  })
  test('the fort answers to what happens in it', () => {
    const { count, heard, sound, live } = fort(1), at = new Vector3()
    live(5, 0, 7.51 / 300)
    expect(count('step')).toBe(10)
    const said = (act: () => void) => {
      const before = heard.length
      act()
      return heard.slice(before)
    }
    expect(said(() => sound.shoot())).toEqual(['pop'])
    expect(said(() => sound.stick(at))).toEqual(['thup'])
    expect(said(() => sound.sleep(at))).toEqual(['doze'])
    expect(said(() => sound.jump())).toEqual(['hop'])
    expect(said(() => sound.land())).toEqual(['step'])
    expect(said(() => sound.door())).toEqual(['slide'])
    expect(said(() => sound.early())).toEqual(['clunk', 'rattle'])
    expect(said(() => sound.ready())).toEqual(['jingle'])
    expect(said(() => sound.win())).toEqual(['clunk', 'fanfare'])
  })
  test('birds sing outside the fort now and then', () => {
    const { count, live } = fort(0)
    live(120)
    expect(count('bird')).toBeGreaterThan(10)
  })
  test('the night in the labyrinth breathes, and an owl calls now and then', () => {
    const { air, count, hisses } = listener()
    const maze = labyrinthSound(air, new Vector3(19, 1.4, 19), new Vector3(26, 4, 26))
    expect(hisses.map(h => h.name).sort()).toEqual(['hiss', 'hum'])
    const levels: number[][] = [[], []]
    for (let i = 0; i < 240 * 30; i++) {
      maze.update(1 / 30, 0)
      hisses.forEach((h, k) => levels[k].push(h.level))
    }
    for (const heard of levels) {
      expect(Math.min(...heard)).toBeGreaterThan(0) // never a hole
      expect(Math.max(...heard) / Math.min(...heard)).toBeGreaterThan(1.5) // and never flat
    }
    expect(count('owl')).toBeGreaterThanOrEqual(4)
    expect(count('owl')).toBeLessThanOrEqual(20)
  })
})

const g = globalThis as Record<string, unknown>
const saved = { AudioContext: g.AudioContext, document: g.document }
afterEach(() => { Object.assign(g, saved) })

/** Enough of a browser's audio to build on. resume() can be told to fail. */
class FakeContext {
  static last: FakeContext
  static rate = 48000 // what an iPhone runs at
  sampleRate = FakeContext.rate
  state = 'suspended'
  currentTime = 0
  refuse = false
  resumed = 0
  started: unknown[] = []
  createBuffer = (_ears: number, length: number, sampleRate: number) => ({ length, sampleRate, getChannelData: () => ({ set() {} }) })
  createConvolver: () => object
  constructor() {
    FakeContext.last = this
    const node = (): unknown => new Proxy({} as Record<string, unknown>, {
      get: (own, key: string) => own[key] ??= key === 'connect' ? (to: unknown) => to
        : key === 'start' ? () => { this.started.push(own) }
        : key === 'getChannelData' ? () => ({ set() {} })
        : key === 'value' ? 0
        : /^(disconnect|stop|set|cancel|linear|copy)/.test(key) ? () => {} : node(),
      set: (own, key: string, value) => { own[key] = value; return true },
    })
    // Every other node plays a buffer of any rate, but browsers throw at this one.
    this.createConvolver = () => new Proxy(node() as object, {
      set: (own, key, value) => {
        if (key === 'buffer' && value.sampleRate !== this.sampleRate) throw new Error('NotSupportedError')
        return Reflect.set(own, key, value)
      },
    })
    return new Proxy(this, { get: (own, key) => key in own ? own[key as keyof this] : node })
  }
  async suspend() { this.state = 'suspended' }
  async resume() {
    this.resumed++
    if (this.refuse) throw new Error('interrupted')
    this.state = 'running'
  }
}

function useEverything(sound: Sound): void {
  sound.signal('shut')
  sound.signal('chime')
  sound.leave()
  sound.enter('hub')
  sound.play('tick', { level: 0.5, pitch: 2, delay: 0.1 })
  sound.phrase(FANFARE)
  const spot = sound.spot(new Vector3(1, 2, 3), 2)
  spot.move(new Vector3())
  spot.play('clack')
  spot.note({ instrument: 'box', midi: 81, level: 1 })
  sound.loop('hiss', 'lowpass').set(0.5, 400)
  sound.loop('hum', 'lowpass').set(0.5, 400)
  sound.enter('labyrinth')
  sound.music('ride', 1)
  sound.music(null)
  sound.update(new Matrix4())
  sound.leave()
  sound.wake()
}

describe('Sound', () => {
  const page = () => Object.assign(new EventTarget(), { visibilityState: 'visible' })
  test('without Web Audio everything stays silent and nothing breaks', () => {
    useEverything(new Sound(null))
    g.document = page()
    g.AudioContext = undefined
    useEverything(Sound.open())
    g.AudioContext = class { constructor() { throw new Error('no') } }
    useEverything(Sound.open())
  })
  test('plays once it is opened by a tap', () => {
    g.document = page()
    g.AudioContext = FakeContext
    useEverything(Sound.open())
    expect(FakeContext.last.state).toBe('running')
    expect(FakeContext.last.started.length).toBeGreaterThan(5)
  })
  test('plays at whatever rate the phone runs its sound', () => {
    g.document = page()
    g.AudioContext = FakeContext
    try {
      for (FakeContext.rate of [24000, 44100, 48000, 96000]) useEverything(Sound.open())
    } finally {
      FakeContext.rate = 48000
    }
  })
  test('sleeps while the page is hidden', () => {
    const doc = page()
    g.document = doc
    g.AudioContext = FakeContext
    Sound.open()
    const context = FakeContext.last
    doc.visibilityState = 'hidden'
    doc.dispatchEvent(new Event('visibilitychange'))
    expect(context.state).toBe('suspended')
    doc.visibilityState = 'visible'
    doc.dispatchEvent(new Event('visibilitychange'))
    expect(context.state).toBe('running')
  })
  test('tries again when iOS would not let it resume', async () => {
    g.document = page()
    g.AudioContext = FakeContext
    const sound = Sound.open()
    const context = FakeContext.last
    context.state = 'interrupted'
    context.refuse = true
    sound.wake()
    await Promise.resolve()
    expect(context.state).toBe('interrupted')
    context.refuse = false
    sound.wake()
    expect(context.state).toBe('running')
    const calls = context.resumed
    sound.wake()
    expect(context.resumed).toBe(calls) // nothing to do while it runs
  })
  test('a press brings the sound back', () => {
    const doc = page()
    g.document = doc
    g.AudioContext = FakeContext
    Sound.open()
    for (const press of ['pointerup', 'keydown']) {
      FakeContext.last.state = 'interrupted'
      doc.dispatchEvent(new Event(press))
      expect(FakeContext.last.state).toBe('running')
    }
  })
  test('does not catch up on music that was missed', () => {
    g.document = page()
    g.AudioContext = FakeContext
    const sound = Sound.open()
    sound.enter('hub')
    sound.update(new Matrix4())
    const before = FakeContext.last.started.length
    FakeContext.last.currentTime = 30
    sound.update(new Matrix4())
    expect(FakeContext.last.started.length - before).toBeLessThan(6)
  })
})
