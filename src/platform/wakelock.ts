let sentinel: WakeLockSentinel | null = null
let watching = false

async function acquire(): Promise<void> {
  try {
    sentinel = await navigator.wakeLock.request('screen')
  } catch {
    sentinel = null // unsupported or refused: the screen may dim, nothing else breaks
  }
}

/** Keep the screen on. Browsers drop the lock whenever the page is hidden, so take it again on return. */
export async function keepScreenAwake(): Promise<void> {
  if (typeof navigator === 'undefined' || !('wakeLock' in navigator)) return
  if (!watching) {
    watching = true
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && (!sentinel || sentinel.released)) void acquire()
    })
  }
  await acquire()
}
