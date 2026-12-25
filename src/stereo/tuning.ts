export interface Tuning {
  /** Distance between the virtual eyes, in metres. */
  eyeSeparation: number
  /** Shift of each eye's image toward the screen centre, as a fraction of one eye's width. */
  lensOffset: number
  /** Barrel distortion coefficients; 0 and 0 turn the correction off. */
  k1: number
  k2: number
}

/** Confirmed to fuse on a real iPhone in a Cardboard viewer (tag baseline-stereo-v1). */
export const DEFAULTS: Readonly<Tuning> = { eyeSeparation: 0.064, lensOffset: 0.05, k1: 0.3, k2: 0.1 }

/** URL overrides such as ?lensOffset=0.08&k1=0.2, for tuning on the phone. */
export function readTuning(search: string): Tuning {
  const query = new URLSearchParams(search)
  const tuning = { ...DEFAULTS }
  for (const key of Object.keys(DEFAULTS) as (keyof Tuning)[]) {
    const raw = query.get(key)
    if (raw !== null && raw.trim() !== '' && Number.isFinite(Number(raw))) tuning[key] = Number(raw)
  }
  return tuning
}
