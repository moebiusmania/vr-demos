import { Vector3 } from 'three'
import { FANFARE, JINGLE, type Due, type Score } from './music'
import type { Effect } from './waves'

export interface Hit {
  level?: number
  /** 2 is an octave up and twice as fast. */
  pitch?: number
  /** s from now */
  delay?: number
}

/** A point in the place that sounds come from. */
export interface Spot {
  move(at: Vector3): void
  play(name: Effect, how?: Hit): void
  note(note: Omit<Due, 'at'>): void
}

/** A sound without an end. hz: where its filter sits; higher is brighter. */
export interface Loop { set(level: number, hz: number): void }

/** What a place can do with sound. All of it ends when the visitor leaves. */
export interface Air {
  play(name: Effect, how?: Hit): void
  phrase(notes: Due[]): void
  /** reach: m within which it is at its full level. */
  spot(at: Vector3, reach: number): Spot
  loop(name: 'hiss' | 'hum', filter: 'lowpass' | 'bandpass'): Loop
  /** wait: s of silence first. */
  music(score: Score | null, wait?: number): void
}

/** Something that happens every so many metres. */
export class Every {
  private since = 0

  constructor(private readonly metres: number) {}

  /** How often it happened during this step. After a very long frame the rest is forgotten, not made up for. */
  count(step: number): number {
    this.since += step
    const times = Math.floor(this.since / this.metres)
    this.since -= times * this.metres
    return Math.min(times, 2)
  }
}

/** Something that happens again and again, after a random pause. */
class Sometimes {
  private left: number

  constructor(private readonly least: number, private readonly most: number) {
    this.left = this.pause()
  }

  private pause(): number {
    return this.least + Math.random() * (this.most - this.least)
  }

  due(dt: number): boolean {
    this.left -= dt
    if (this.left > 0) return false
    this.left = this.pause()
    return true
  }
}

/** No two knocks of a real toy are the same. */
const about = (value: number, by = 0.06) => value * (1 + by * (2 * Math.random() - 1))

export function hubSound(air: Air) {
  const little = air.spot(new Vector3(0, 0.5, -4.2), 3)
  const joint = new Every(1.9)
  let last = -1
  return {
    /** step: m the little train rolled, on the scale of the big one. */
    update(picked: number, train: Vector3, step: number): void {
      if (picked !== last && picked >= 0) air.play('tick', { level: 0.5 })
      last = picked
      little.move(train)
      if (joint.count(step)) {
        little.play('clack', { level: 0.9, pitch: about(2.1) })
        little.play('clack', { level: 0.65, pitch: about(2.3), delay: 0.11 })
      }
    },
    nothing(): void {
      air.play('rattle', { level: 0.35 })
    },
  }
}

const WINDOW = new Vector3(7, 4.9, -0.7) // where the desk's sun comes from

/** Birds behind a window: a short song, a pause, another song. */
function birds(window: Spot): (dt: number) => void {
  const song = new Sometimes(2, 6.5)
  return dt => {
    if (!song.due(dt)) return
    const tune = 0.8 + 0.45 * Math.random(), notes = 2 + Math.floor(4 * Math.random())
    let delay = 0
    for (let i = 0; i < notes; i++) {
      window.play('bird', { level: 0.13 + 0.09 * Math.random(), pitch: about(tune, 0.14), delay })
      delay += 0.13 + 0.12 * Math.random()
    }
  }
}

export function cubeSound(air: Air) {
  const sing = birds(air.spot(WINDOW, 4))
  return {
    update: sing,
    blink(): void {
      air.play('blink', { level: 0.2, pitch: about(1) })
    },
  }
}

const TOP_SPEED = 13 // m/s
const AXLES = 1.56 // m between the two axles of a car

export function rideSound(air: Air) {
  const rolling = air.loop('hiss', 'lowpass'), wind = air.loop('hiss', 'bandpass')
  const joint = new Every(2.4), tooth = new Every(0.42)
  return {
    depart(): void {
      air.play('whistle', { level: 0.13 })
      air.music('ride')
    },
    /** speed: m/s. climb: how steeply the track points up, -1 to 1. step: m since the last frame. */
    update({ speed, climb, step }: { speed: number; climb: number; step: number }): void {
      const pace = Math.min(1, speed / TOP_SPEED)
      rolling.set(0.22 * Math.sqrt(pace), 160 + 500 * pace)
      wind.set(0.3 * pace ** 2, 420 + 900 * pace)
      if (joint.count(step)) {
        const level = 0.12 + 0.14 * pace
        air.play('clack', { level, pitch: about(1) })
        air.play('clack', { level: 0.8 * level, pitch: about(1.12), delay: AXLES / Math.max(speed, 1) })
      }
      if (climb > 0.15 && tooth.count(step)) air.play('ratchet', { level: 0.13, pitch: about(1, 0.03) })
    },
    arrive(): void {
      air.phrase(FANFARE)
      air.music('hub', 5)
    },
  }
}

const SPARKLES = [86, 88, 90, 93, 95, 98] // D major without its half steps, high up

export function labyrinthSound(air: Air, star: Vector3, window: Vector3) {
  const goal = air.spot(star, 2.5), outside = air.spot(window, 10)
  const corner = air.spot(new Vector3(window.x, window.y, -window.z / 4), 7)
  const quiet = air.loop('hum', 'lowpass'), breeze = air.loop('hiss', 'lowpass')
  const twinkle = new Sometimes(0.25, 0.8), chirp = new Sometimes(0.6, 2.6), call = new Sometimes(14, 34)
  const foot = new Every(0.75)
  let left = false, clock = 0
  return {
    /** walked: m since the last frame. */
    update(dt: number, walked: number): void {
      // Two slow waves that never line up, so that the night does not repeat itself.
      clock += dt
      const tide = 0.5 + 0.3 * Math.sin(clock / 2.7) + 0.2 * Math.sin(clock / 4.3)
      const gust = 0.5 + 0.3 * Math.sin(clock / 3.9 + 2) + 0.2 * Math.sin(clock / 1.9)
      quiet.set(0.022 + 0.026 * tide, 320 + 520 * tide)
      breeze.set(0.014 + 0.04 * gust, 220 + 420 * gust)
      if (call.due(dt)) outside.play('owl', { level: 0.085, pitch: about(1, 0.03) })
      if (foot.count(walked)) {
        left = !left
        air.play('step', { level: 0.22, pitch: about(left ? 0.94 : 1.06, 0.04) })
      }
      if (twinkle.due(dt)) goal.note({ instrument: 'box', midi: SPARKLES[Math.floor(Math.random() * SPARKLES.length)], level: 0.11 + 0.09 * Math.random() })
      if (chirp.due(dt)) (Math.random() < 0.5 ? outside : corner).play('cricket', { level: 0.07 + 0.05 * Math.random(), pitch: about(1, 0.03) })
    },
    win(): void {
      air.phrase(JINGLE)
    },
  }
}

/** What there is to hear of a robot. walked: m since the last frame. */
export interface Heard { at: Vector3; walked: number; asleep: boolean; excited: boolean }

const TEETH = 0.3 // m a robot walks for one turn of its clockwork
const FUSS = 1.1 // m/s: how fast its clockwork runs when it hops on the spot
const NEAREST = 3 // robots that can be heard at a time

export function robotsSound(air: Air, window: Vector3) {
  const sing = birds(air.spot(window, 14))
  const near = Array.from({ length: NEAREST }, () => ({ spot: air.spot(new Vector3(), 2.5), turn: new Every(TEETH) }))
  const there = air.spot(new Vector3(), 3)
  const foot = new Every(0.75)
  let left = false
  const at = (place: Vector3, name: Effect, how: Hit) => {
    there.move(place)
    there.play(name, how)
  }
  return {
    /** walked: m you walked since the last frame. */
    update(dt: number, walked: number, eye: Vector3, robots: readonly Heard[]): void {
      sing(dt)
      if (foot.count(walked)) {
        left = !left
        air.play('step', { level: 0.2, pitch: about(left ? 0.94 : 1.06, 0.04) })
      }
      const awake = robots.filter(r => !r.asleep).sort((a, b) => a.at.distanceToSquared(eye) - b.at.distanceToSquared(eye))
      const alone = awake.length <= 2 // the last ones are hard to find
      near.forEach(({ spot, turn }, i) => {
        const robot = awake[i]
        if (!robot) return
        spot.move(robot.at)
        const run = robot.excited ? Math.max(robot.walked, FUSS * dt) : robot.walked
        if (turn.count(run)) spot.play('whirr', { level: robot.excited ? 0.8 : alone ? 0.55 : 0.32, pitch: about(robot.excited ? 1.25 : 1, 0.08) })
      })
    },
    shoot(): void { air.play('pop', { level: 0.3, pitch: about(1) }) },
    stick(place: Vector3): void { at(place, 'thup', { level: 0.5, pitch: about(1, 0.1) }) },
    sleep(place: Vector3): void { at(place, 'doze', { level: 0.6, pitch: about(1) }) },
    jump(): void { air.play('hop', { level: 0.2, pitch: about(1) }) },
    land(): void { air.play('step', { level: 0.3, pitch: about(0.8, 0.04) }) },
    door(): void { air.play('slide', { level: 0.32 }) },
    early(): void {
      air.play('clunk', { level: 0.3 })
      air.play('rattle', { level: 0.35, delay: 0.12 })
    },
    /** Everybody sleeps: the button lights up. */
    ready(): void { air.phrase(JINGLE) },
    win(): void {
      air.play('clunk', { level: 0.35 })
      air.phrase(FANFARE)
    },
  }
}
