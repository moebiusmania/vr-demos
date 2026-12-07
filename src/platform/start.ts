import { enterFullscreen } from './fullscreen'
import { keepScreenAwake } from './wakelock'
import { lockLandscape, requestOrientationPermission } from './orientation'

export interface StartResult {
  orientation: 'granted' | 'denied'
  fullscreen: boolean
  locked: boolean
}

/** Call from a user gesture (tap). Orientation permission first: iOS requires the gesture to be fresh. */
export async function startExperience(el?: Element): Promise<StartResult> {
  const orientation = await requestOrientationPermission()
  void keepScreenAwake()
  const fullscreen = await enterFullscreen(el)
  // Orientation lock generally requires fullscreen first.
  const locked = await lockLandscape()
  return { orientation, fullscreen, locked }
}
