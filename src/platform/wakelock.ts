/**
 * Keep the screen awake (no dimming/auto-lock) where the Screen Wake Lock API exists
 * (iOS 16.4+). The browser drops the lock whenever the page is hidden, so re-acquire on
 * return. Failures are swallowed: unsupported or denied just means the screen may dim.
 */
let sentinel: WakeLockSentinel | null = null
let listening = false

async function acquire(): Promise<void> {
  try {
    sentinel = (await navigator.wakeLock?.request('screen')) ?? null
  } catch {
    sentinel = null
  }
}

/** Call from a user gesture. */
export async function keepScreenAwake(): Promise<void> {
  if (typeof navigator === 'undefined' || !('wakeLock' in navigator)) return
  if (!listening && typeof document !== 'undefined') {
    listening = true
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && (!sentinel || sentinel.released)) void acquire()
    })
  }
  await acquire()
}
