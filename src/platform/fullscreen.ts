type FullscreenElement = Element & { webkitRequestFullscreen?: () => void | Promise<void> }

const requestOf = (el: Element) => (el as FullscreenElement).requestFullscreen ?? (el as FullscreenElement).webkitRequestFullscreen

export const canFullscreen = (el: Element): boolean => typeof requestOf(el) === 'function'

export async function enterFullscreen(el: Element): Promise<boolean> {
  try {
    if (!canFullscreen(el)) return false
    await requestOf(el)!.call(el)
    return true
  } catch {
    return false
  }
}
