export type Permission = 'granted' | 'denied'

/** Ask for motion sensors. iOS wants this inside a fresh tap; elsewhere there is nothing to ask. */
export async function requestMotion(): Promise<Permission> {
  const api = (globalThis as { DeviceOrientationEvent?: { requestPermission?: () => Promise<string> } }).DeviceOrientationEvent
  if (typeof api?.requestPermission !== 'function') return 'granted'
  try {
    return (await api.requestPermission()) === 'granted' ? 'granted' : 'denied'
  } catch {
    return 'denied'
  }
}

/** Lock to landscape where the browser can. iPhone Safari cannot, so the page also shows a hint. */
export async function lockLandscape(): Promise<boolean> {
  const orientation = (globalThis as { screen?: { orientation?: { lock?: (to: string) => Promise<void> } } }).screen?.orientation
  if (typeof orientation?.lock !== 'function') return false
  try {
    await orientation.lock('landscape')
    return true
  } catch {
    return false
  }
}
