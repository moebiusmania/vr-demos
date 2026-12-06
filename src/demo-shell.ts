import 'aframe'
import './components/cardboard-stereo'
import './styles.css'
import { startExperience } from './platform/start'

/**
 * Wires a demo page's Start overlay: on tap, request gyro/fullscreen/landscape,
 * then tell A-Frame's look-controls that orientation permission was granted.
 */
export function mountDemo(): void {
  const overlay = document.querySelector<HTMLElement>('#start')
  const scene = document.querySelector('a-scene')
  if (!overlay || !scene) throw new Error('demo page needs #start overlay and <a-scene>')

  overlay.querySelector('button')?.addEventListener('click', async () => {
    const result = await startExperience(document.documentElement)
    if (result.orientation === 'granted') scene.emit('deviceorientationpermissiongranted')
    else showToast('Motion access denied: head tracking is off. Reload and allow it to look around.')
    overlay.hidden = true
  }, { once: true })
}

function showToast(text: string): void {
  const toast = document.createElement('p')
  toast.className = 'toast'
  toast.setAttribute('role', 'status')
  toast.textContent = text
  document.body.append(toast)
  setTimeout(() => toast.remove(), 6000)
}
