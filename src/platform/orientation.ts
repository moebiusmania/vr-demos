type PermissionResult = 'granted' | 'denied'

interface IOSDeviceOrientationEvent {
  requestPermission?: () => Promise<PermissionState | PermissionResult>
}

/** Ask for gyroscope access. iOS needs this inside a user gesture; elsewhere it's implicit. */
export async function requestOrientationPermission(): Promise<PermissionResult> {
  const DOE = (globalThis as { DeviceOrientationEvent?: IOSDeviceOrientationEvent }).DeviceOrientationEvent
  if (typeof DOE?.requestPermission !== 'function') return 'granted'
  try {
    return (await DOE.requestPermission()) === 'granted' ? 'granted' : 'denied'
  } catch {
    return 'denied'
  }
}

/** Lock to landscape where the Screen Orientation API allows it (not iPhone Safari today). */
export async function lockLandscape(): Promise<boolean> {
  const orientation = (globalThis as { screen?: { orientation?: { lock?: (o: string) => Promise<void> } } })
    .screen?.orientation
  if (typeof orientation?.lock !== 'function') return false
  try {
    await orientation.lock('landscape')
    return true
  } catch {
    return false
  }
}
