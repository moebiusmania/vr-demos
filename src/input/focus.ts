/**
 * Which toy is picked in the hub. Looking at one picks it. A flick of the stick moves the
 * pick sideways and holds it until the gaze lands on a different toy, so a gamepad alone is
 * enough when head tracking is off.
 */
export class Focus {
  private gazed = -1
  current = -1

  constructor(private readonly count: number) {}

  /** gazed: index of the toy being looked at, or -1. flick: -1 left, 1 right, 0 none. */
  update(gazed: number, flick: number): number {
    if (gazed !== this.gazed) {
      this.gazed = gazed
      this.current = gazed
    }
    if (flick) {
      this.current = this.current < 0
        ? (flick < 0 ? 0 : this.count - 1)
        : Math.max(0, Math.min(this.count - 1, this.current + flick))
    }
    return this.current
  }
}
