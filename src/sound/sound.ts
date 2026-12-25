import { Matrix4, Vector3 } from 'three'
import { CHIME, Music, type Due, type Score } from './music'
import type { Air, Hiss, Hit, Spot } from './places'
import { note, RATE, room, wave, type Effect } from './waves'

const FADE_IN = 0.75, FADE_OUT = 0.4 // s, as the circle opens and closes
const AHEAD = 0.5 // s of notes handed over early, so that a slow frame cannot delay one
const SWITCH = 0.15 // s to let go of one piece of music for the next
const SETTLE = 0.1 // s between two changes of a hiss
const MUSIC = 0.14, PHRASE = 0.28, ECHO = 0.22 // levels
const SPREAD = 1.2 // how fast sounds get quieter with distance

interface Placed { panner: PannerNode; at: Vector3 }

/** Glide to a value. Earlier changes are cleared, because some browsers keep and re-read all of them. */
function glide(param: AudioParam, value: number, now: number, seconds: number): void {
  const from = param.value
  param.cancelScheduledValues(0)
  param.setValueAtTime(from, now)
  param.linearRampToValueAtTime(value, now + seconds)
}

/**
 * Plays what the places ask for. Everything of a place goes through one volume that opens and closes
 * with the iris, so leaving silences all of it. Without Web Audio every call does nothing.
 */
export class Sound implements Air {
  private readonly buffers = new Map<Float32Array, AudioBuffer>()
  /** The way out for everything, and the room that answers it. */
  private readonly out: { limiter: AudioNode; echo: AudioNode } | null = null
  private place: GainNode | null = null
  private placed: Placed[] = []
  private hisses: AudioBufferSourceNode[] = []
  private tune: { music: Music; volume: GainNode } | null = null
  private left: { place: GainNode; at: number }[] = []
  private readonly view = new Matrix4()
  private readonly local = new Vector3()

  constructor(private readonly context: BaseAudioContext | null) {
    if (!context) return
    const limiter = context.createDynamicsCompressor()
    limiter.threshold.value = -9
    limiter.knee.value = 6
    limiter.ratio.value = 12
    limiter.attack.value = 0.002
    limiter.release.value = 0.15
    limiter.connect(context.destination)
    const echo = context.createConvolver()
    const answer = room()
    const buffer = context.createBuffer(2, answer[0].length, RATE)
    answer.forEach((ear, i) => buffer.getChannelData(i).set(ear))
    echo.buffer = buffer
    const amount = context.createGain()
    amount.gain.value = ECHO
    amount.connect(echo).connect(limiter)
    this.out = { limiter, echo: amount }
    this.place = this.newPlace()
  }

  /** Call this inside a tap: browsers allow no sound before one. */
  static open(): Sound {
    try {
      const sound = new Sound(new AudioContext())
      sound.wake()
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') sound.sleep()
        else sound.wake()
      })
      return sound
    } catch {
      return new Sound(null)
    }
  }

  /** iOS stops the sound for a call or another app, and may refuse to go on until the next press. */
  wake(): void {
    const { context } = this
    if (context && context.state !== 'running' && 'resume' in context) (context as AudioContext).resume().catch(() => {})
  }

  private sleep(): void {
    (this.context as AudioContext).suspend().catch(() => {})
  }

  private newPlace(): GainNode {
    const place = this.context!.createGain()
    place.gain.value = 0
    place.connect(this.out!.limiter)
    place.connect(this.out!.echo)
    return place
  }

  /** The place is ready: let it be heard, and start its music. */
  enter(score: Score | null): void {
    if (!this.context || !this.place) return
    glide(this.place.gain, 1, this.context.currentTime, FADE_IN)
    this.music(score, FADE_IN / 2)
  }

  /** Fade out all that the place started. What the next one starts waits for enter(). */
  leave(): void {
    if (!this.context || !this.place) return
    const now = this.context.currentTime
    glide(this.place.gain, 0, now, FADE_OUT)
    for (const hiss of this.hisses) hiss.stop(now + FADE_OUT)
    this.left.push({ place: this.place, at: now + FADE_OUT })
    this.place = this.newPlace()
    this.placed = []
    this.hisses = []
    this.tune = null
  }

  /** Once per frame. view: the camera's inverse world matrix. */
  update(view: Matrix4): void {
    if (!this.context) return
    const now = this.context.currentTime
    this.view.copy(view)
    this.placed.forEach(p => this.aim(p))
    for (const due of this.tune?.music.due(now + AHEAD) ?? []) {
      if (due.at > now - 0.05) this.sing(due, due.at, this.tune!.volume)
    }
    this.left = this.left.filter(({ place, at }) => {
      if (at > now) return true
      place.disconnect()
      return false
    })
  }

  /** Something the app says itself, heard while places change. */
  signal(name: Effect | 'chime', level = 1): void {
    if (!this.context || !this.out) return
    const { context, out } = this
    const volume = context.createGain()
    volume.gain.value = level
    volume.connect(out.limiter)
    volume.connect(out.echo)
    if (name === 'chime') for (const n of CHIME) this.sing(n, context.currentTime + n.at, volume)
    else this.start(wave(name), 1, 1, context.currentTime, volume)
  }

  play(name: Effect, how: Hit = {}): void {
    if (this.place) this.strike(name, how, this.place)
  }

  phrase(notes: Due[]): void {
    if (!this.context || !this.place) return
    for (const n of notes) this.sing({ ...n, level: PHRASE * n.level }, this.context.currentTime + n.at, this.place)
  }

  music(score: Score | null, wait = 0): void {
    if (!this.context || !this.place) return
    const now = this.context.currentTime
    if (this.tune) glide(this.tune.volume.gain, 0, now, SWITCH)
    this.tune = null
    if (!score) return
    const volume = this.context.createGain()
    volume.gain.value = MUSIC
    volume.connect(this.place)
    this.tune = { music: new Music(score, now + wait), volume }
  }

  hiss(kind: 'lowpass' | 'bandpass'): Hiss {
    if (!this.context || !this.place) return { set() {} }
    const { context } = this
    const source = context.createBufferSource(), filter = context.createBiquadFilter(), volume = context.createGain()
    source.buffer = this.buffer(wave('hiss'))
    source.loop = true
    filter.type = kind
    volume.gain.value = 0
    source.connect(filter).connect(volume).connect(this.place)
    source.start()
    this.hisses.push(source)
    let next = 0
    return {
      set: (level, hz) => {
        const now = context.currentTime
        if (now < next) return
        next = now + SETTLE
        glide(volume.gain, level, now, SETTLE)
        glide(filter.frequency, hz, now, SETTLE)
      },
    }
  }

  spot(at: Vector3, reach: number): Spot {
    if (!this.context || !this.place) return { move() {}, play() {}, note() {} }
    const { context } = this
    const panner = context.createPanner()
    panner.panningModel = 'HRTF'
    panner.distanceModel = 'inverse'
    panner.refDistance = reach
    panner.rolloffFactor = SPREAD
    panner.connect(this.place)
    const placed = { panner, at: at.clone() }
    this.placed.push(placed)
    this.aim(placed)
    return {
      move: to => { placed.at.copy(to) },
      play: (name, how = {}) => this.strike(name, how, panner),
      note: n => this.sing(n, context.currentTime, panner),
    }
  }

  /** The ears stay where Web Audio puts them; the sounds are moved around them instead. */
  private aim({ panner, at }: Placed): void {
    const { x, y, z } = this.local.copy(at).applyMatrix4(this.view)
    panner.positionX.value = x
    panner.positionY.value = y
    panner.positionZ.value = z
  }

  private strike(name: Effect, { level = 1, pitch = 1, delay = 0 }: Hit, to: AudioNode): void {
    this.start(wave(name), pitch, level, this.context!.currentTime + delay, to)
  }

  private sing({ instrument, midi, level }: Omit<Due, 'at'>, at: number, to: AudioNode): void {
    const { data, rate } = note(instrument, midi)
    this.start(data, rate, level, at, to)
  }

  private start(data: Float32Array, rate: number, level: number, at: number, to: AudioNode): void {
    const source = this.context!.createBufferSource(), volume = this.context!.createGain()
    source.buffer = this.buffer(data)
    source.playbackRate.value = rate
    volume.gain.value = level
    source.connect(volume).connect(to)
    source.start(Math.max(at, this.context!.currentTime))
  }

  private buffer(data: Float32Array): AudioBuffer {
    let buffer = this.buffers.get(data)
    if (!buffer) {
      buffer = this.context!.createBuffer(1, data.length, RATE)
      buffer.getChannelData(0).set(data)
      this.buffers.set(data, buffer)
    }
    return buffer
  }
}
