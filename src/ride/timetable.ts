import { Color, Vector3 } from 'three'

/** One ride, from the press to the stop. */
export const RIDE_TIME = 180 // s
const SET_OFF = 3, PULL_UP = 4 // s spent getting up to speed and braking

/** The path as art/ride.py writes it into train.glb: evenly spaced samples round a closed loop. */
export interface RideData {
  length: number
  /** The light that a full vertex colour stands for. */
  brightest: number
  /** x, y, z, pace (m/s), bank (rad, right side down), light on the track (r, g, b), direct sun. */
  frames: number[][]
}

export interface Pose {
  at: Vector3
  ahead: Vector3
  /** The speed the path asks for here, m/s. */
  pace: number
  bank: number
  glow: Color
  sun: number
}

/** Where the train is at any moment of the ride, and what the track is like there. */
export class Timetable {
  readonly length: number
  private readonly frames: number[][]
  private readonly step: number
  /** Time at which each sample is reached, at the paces the path asks for. */
  private readonly clock: number[] = [0]

  constructor(data: RideData, private readonly duration = RIDE_TIME) {
    this.length = data.length
    this.frames = data.frames
    this.step = data.length / data.frames.length
    data.frames.forEach((f, i) => {
      const next = data.frames[(i + 1) % data.frames.length]
      this.clock.push(this.clock[i] + (2 * this.step) / (f[3] + next[3]))
    })
  }

  /** Metres travelled, this many seconds after setting off. */
  distance(time: number): number {
    if (time <= 0) return 0
    if (time >= this.duration) return this.length
    // Time runs slow while the train sets off and pulls up; the rest is stretched to fit the duration.
    const left = this.duration - time
    const steady = this.duration - (SET_OFF + PULL_UP) / 2
    const spent = time < SET_OFF ? time ** 2 / (2 * SET_OFF)
      : left < PULL_UP ? steady - left ** 2 / (2 * PULL_UP)
      : time - SET_OFF / 2
    const at = (spent / steady) * this.clock[this.clock.length - 1]
    let lo = 0, hi = this.clock.length - 1
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1
      if (this.clock[mid] <= at) lo = mid
      else hi = mid
    }
    // Between two samples the pace changes evenly.
    const a = this.frames[lo][3], b = this.frames[(lo + 1) % this.frames.length][3]
    const t = at - this.clock[lo], span = this.clock[lo + 1] - this.clock[lo]
    return lo * this.step + a * t + ((b - a) * t * t) / (2 * span)
  }

  /** The track at a distance; it goes round and round, so any number will do. */
  pose(distance: number): Pose {
    const n = this.frames.length
    const k = distance / this.step
    const i = Math.floor(k), t = k - i
    const [p, a, b, q] = [i - 1, i, i + 1, i + 2].map(j => this.frames[((j % n) + n) % n])
    const mix = (c: number) => a[c] + (b[c] - a[c]) * t
    // Catmull-Rom, so that direction as well as position changes smoothly from sample to sample.
    const curve = (c: number) => a[c] + 0.5 * t * (b[c] - p[c] + t * (2 * p[c] - 5 * a[c] + 4 * b[c] - q[c] + t * (3 * (a[c] - b[c]) + q[c] - p[c])))
    const slope = (c: number) => b[c] - p[c] + t * (2 * (2 * p[c] - 5 * a[c] + 4 * b[c] - q[c]) + 3 * t * (3 * (a[c] - b[c]) + q[c] - p[c]))
    return {
      at: new Vector3(curve(0), curve(1), curve(2)),
      ahead: new Vector3(slope(0), slope(1), slope(2)).normalize(),
      pace: mix(3),
      bank: mix(4),
      glow: new Color(mix(5), mix(6), mix(7)),
      sun: mix(8),
    }
  }
}
