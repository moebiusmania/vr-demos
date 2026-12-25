import { enterFullscreen } from './fullscreen'
import { lockLandscape, requestMotion, type Permission } from './orientation'
import { keepScreenAwake } from './wakelock'

export interface StartResult { motion: Permission; fullscreen: boolean; landscape: boolean }

/**
 * Everything the browser has to be asked for, from one tap. Motion goes first because iOS
 * only accepts it while the tap is fresh; the landscape lock usually needs fullscreen first.
 * openSound runs before the tap is over, which is the only moment browsers allow it.
 */
export async function requestEverything(el: Element, openSound: () => void = () => {}): Promise<StartResult> {
  const asked = requestMotion()
  openSound()
  const motion = await asked
  void keepScreenAwake()
  const fullscreen = await enterFullscreen(el)
  const landscape = await lockLandscape()
  return { motion, fullscreen, landscape }
}
