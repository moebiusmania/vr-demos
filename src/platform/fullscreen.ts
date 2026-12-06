type FullscreenElement = Element & {
  webkitRequestFullscreen?: () => void | Promise<void>
}

/** Enter element fullscreen where supported (incl. WebKit prefix). iPhone falls back to standalone PWA. */
export async function enterFullscreen(el: Element = document.documentElement): Promise<boolean> {
  const target = el as FullscreenElement
  const request = target.requestFullscreen ?? target.webkitRequestFullscreen
  if (typeof request !== 'function') return false
  try {
    await request.call(target)
    return true
  } catch {
    return false
  }
}
