import { mulberry32 } from '../maze/rng'
import { Wanderer, type Kind, type Robot, type Zone } from './wander'

export const KINDS: readonly Kind[] = ['Box', 'Drum', 'Egg']
/** The toy colours, but for yellow: that means "press me". */
export const COLOURS = ['#ff5b4a', '#2f7fd6', '#4cc38a', '#ff8fb0', '#8a63d2', '#12b5ae', '#ff8a2b']
const WHERE: Zone[] = ['corridor', 'corridor', 'big', 'big', 'big', 'big', 'pit', 'last', 'last', 'last']
/** m across for every m of height; the models in art/characters.py stay inside it. */
const GIRTH = 0.29

function shuffled<T>(list: readonly T[], random: () => number): T[] {
  const out = [...list]
  for (let i = out.length - 1; i > 0; i--) {
    const k = Math.floor(random() * (i + 1))
    ;[out[i], out[k]] = [out[k], out[i]]
  }
  return out
}

/** Ten robots: always a really small and a really tall one, and one of every kind. */
export function castRobots(seed: number): Robot[] {
  const random = mulberry32(seed)
  const sizes = shuffled(WHERE.map((_, i) => i === 0 ? 0.6 + 0.18 * random() : i === 1 ? 1.62 + 0.28 * random() : 0.78 + 0.82 * random()), random)
  const kinds = shuffled(WHERE.map((_, i) => KINDS[i < KINDS.length ? i : Math.floor(random() * KINDS.length)]), random)
  const colours = shuffled([...COLOURS, ...COLOURS], random)
  return WHERE.map((zone, i) => ({ kind: kinds[i], colour: colours[i], height: sizes[i], radius: GIRTH * sizes[i], zone }))
}

/** One round: everybody is awake at first, and the button ends it once everybody sleeps. */
export class Round {
  readonly robots: Wanderer[] = []
  doorOpen = false
  private over = false

  constructor(seed: number) {
    const random = mulberry32(seed ^ 0x70b07)
    for (const robot of castRobots(seed)) this.robots.push(new Wanderer(robot, random, this.robots))
  }

  get awake(): number {
    return this.robots.filter(r => !r.asleep).length
  }

  /** False when it slept already. */
  sleep(i: number): boolean {
    if (this.robots[i].asleep) return false
    return this.robots[i].asleep = true
  }

  press(): 'early' | 'won' | 'over' {
    if (this.over) return 'over'
    if (this.awake) return 'early'
    this.over = true
    return 'won'
  }
}
