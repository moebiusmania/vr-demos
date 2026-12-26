import { DPAD, readMove, type Move, type PadLike } from './move'

export interface Input {
  move: Move
  /** A finger is resting on the screen, or the viewer's button is held down. */
  hold: boolean
  /** A stick, directional pad or arrow key just went left (-1) or right (1). */
  flick: number
  /** Pressed this frame: any other gamepad button, Enter or Space; or a touch or click that just ended. */
  select: boolean
  /** Pressed this frame: B, the menu button, Escape or Backspace. */
  back: boolean
  /** For places that tell the buttons apart; each of these sets select as well.
   *  trigger: the right trigger or shoulder button, or Enter. action: A, or Space. */
  trigger: boolean
  action: boolean
  /** A touch or click that just ended without a drag: up to TAP long, or longer. */
  tap: 'quick' | 'slow' | null
  /** s that a finger has rested on the screen, or the viewer's button has been down. */
  resting: number
}

const BACK_BUTTONS = [1, 9] // B or circle, and menu
const TRIGGER_BUTTONS = [5, 7] // right shoulder and right trigger
const ACTION_BUTTON = 0 // A or cross
/** s: where a place tells a tap from a hold. */
export const TAP = 0.35
const DIRECTIONS = Object.values(DPAD)
const NO_KEYS: ReadonlySet<string> = new Set()
const HOLD_MS = 220 // a touch longer than this also counts as holding
const DRAG_PX = 14 // a touch that moves further than this is looking around, not pressing

const nothing = (): Pick<Input, 'select' | 'back' | 'flick' | 'trigger' | 'action' | 'tap'> =>
  ({ select: false, back: false, flick: 0, trigger: false, action: false, tap: null })

/** Folds keyboard, gamepad and touch into one per-frame reading. */
export class Controls {
  private readonly keys = new Set<string>()
  private readonly held = new Set<number>()
  private touch: { x: number; y: number; at: number; dragged: boolean } | null = null
  /** Presses since the last frame, so that even the shortest one counts. */
  private pending = nothing()
  private leaning = 0

  constructor(surface: HTMLElement) {
    window.addEventListener('keydown', e => {
      if (!e.repeat) {
        if (e.code === 'Enter') this.pending.select = this.pending.trigger = true
        if (e.code === 'Space') this.pending.select = this.pending.action = true
        if (e.code === 'Escape' || e.code === 'Backspace') this.pending.back = true
        if (e.code === 'ArrowLeft' || e.code === 'KeyA') this.pending.flick = -1
        if (e.code === 'ArrowRight' || e.code === 'KeyD') this.pending.flick = 1
      }
      this.keys.add(e.code)
    })
    window.addEventListener('keyup', e => this.keys.delete(e.code))
    window.addEventListener('blur', () => {
      this.keys.clear()
      this.touch = null
    })
    surface.addEventListener('pointerdown', e => {
      if (e.isPrimary) this.touch = { x: e.clientX, y: e.clientY, at: performance.now(), dragged: false }
    })
    window.addEventListener('pointermove', e => {
      const t = this.touch
      if (t && e.isPrimary && Math.hypot(e.clientX - t.x, e.clientY - t.y) > DRAG_PX) t.dragged = true
    })
    window.addEventListener('pointerup', e => {
      if (!e.isPrimary) return
      const t = this.touch
      if (t && !t.dragged) {
        this.pending.select = true // however long: a viewer's button is slow
        this.pending.tap = performance.now() - t.at <= 1000 * TAP ? 'quick' : 'slow'
      }
      this.touch = null
    })
    window.addEventListener('pointercancel', () => { this.touch = null })
    // A long press must walk, not open the browser's callout menu.
    surface.addEventListener('contextmenu', e => e.preventDefault())
  }

  /** Call once per frame. */
  read(pads: readonly (PadLike | null)[] = navigator.getGamepads?.() ?? []): Input {
    const pad = pads.find(p => p?.connected)
    let { select, back, flick, trigger, action, tap } = this.pending
    this.pending = nothing()
    pad?.buttons.forEach((button, i) => {
      if (button.pressed && !this.held.has(i)) {
        if (TRIGGER_BUTTONS.includes(i)) trigger = true
        if (i === ACTION_BUTTON) action = true
        if (BACK_BUTTONS.includes(i)) back = true
        else if (!DIRECTIONS.includes(i)) select = true
      }
      if (button.pressed) this.held.add(i)
      else this.held.delete(i)
    })

    const t = this.touch
    const resting = t && !t.dragged ? (performance.now() - t.at) / 1000 : 0
    const hold = resting >= HOLD_MS / 1000
    const { strafe } = readMove(NO_KEYS, pads)
    const lean = Math.abs(strafe) > 0.5 ? Math.sign(strafe) : 0
    if (lean && lean !== this.leaning) flick = lean
    this.leaning = lean
    return { move: readMove(this.keys, pads), hold, flick, select, back, trigger, action, tap, resting }
  }
}
