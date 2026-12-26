import 'aframe'
import '@fontsource/bagel-fat-one/latin-400.css'
import '@fontsource-variable/gabarito/wght.css'
import './styles.css'
import type { PerspectiveCamera, Scene, WebGLRenderer } from 'three'
import { canFullscreen } from './platform/fullscreen'
import { requestEverything } from './platform/start'
import { Sound } from './sound/sound'
import { warm } from './sound/waves'
import type { Place } from './stages/stage'
import { installStereo } from './stereo/cardboard-stereo'
import { preload } from './world/assets'
import { Director } from './world/director'

/** Links such as ?demo=labyrinth&seed=7 open a demo straight after the start screen. */
const DEMOS: Record<string, Place> = { cube: 'spinning-cube', train: 'train', labyrinth: 'labyrinth', robots: 'robots' }

const byId = <T extends HTMLElement>(id: string) => {
  const el = document.getElementById(id)
  if (!el) throw new Error(`index.html has no #${id}`)
  return el as T
}
const say = (row: string, state: string, on: boolean) => {
  const el = byId(row)
  el.querySelector('.state')!.textContent = state
  el.classList.toggle('on', on)
}

let director: Director | null = null
let sound = new Sound(null) // silent until the Start tap

AFRAME.registerComponent('stage-director', {
  tick(_time: number, delta: number) {
    director?.update(delta / 1000)
  },
})

const scene = document.querySelector('a-scene')!
const start = byId<HTMLButtonElement>('start')

// A-Frame 1.8 resets these to their defaults while it starts up, whatever index.html says, so they
// are turned off here: this page asks for motion itself and has no use for A-Frame's buttons.
scene.setAttribute('device-orientation-permission-ui', 'enabled: false')
scene.setAttribute('xr-mode-ui', 'enabled: false')
scene.setAttribute('keyboard-shortcuts', 'enterVR: false')

/** Swap the launch screen for the viewer. */
function enter(tracking: boolean): void {
  if (director) return
  const renderer = scene.renderer as unknown as WebGLRenderer
  const head = byId('head') as unknown as { object3D: { rotation: { y: number } } }
  // Added only now: on iOS, A-Frame 1.8 looks for the scene's permission component while the page
  // is still loading, fails, and never hears that motion was allowed. Without sensors, dragging a
  // finger is the only way left to look around. After a reload A-Frame takes a remembered "denied"
  // for a yes, and would point the view at the floor: tell it not to listen to sensors at all.
  byId('head').setAttribute('look-controls', `touchEnabled: ${!tracking}; magicWindowTrackingEnabled: ${tracking}`)
  if (tracking) scene.emit('deviceorientationpermissiongranted')
  const rig = byId('rig') as unknown as { object3D: Scene }
  director = new Director({
    renderer,
    scene: scene.object3D as unknown as Scene,
    camera: scene.camera as unknown as PerspectiveCamera,
    rig: rig.object3D,
    sound,
    tracking,
  }, head.object3D, installStereo(renderer), DEMOS[new URLSearchParams(location.search).get('demo') ?? ''] ?? 'hub')
  director.begin()
  byId('launch').remove()
  watchRotation()
}

/** iPhones cannot be locked to landscape from a web page, so ask for it instead. */
function watchRotation(): void {
  const portrait = matchMedia('(orientation: portrait) and (pointer: coarse)')
  const show = () => { byId('rotate').hidden = !portrait.matches }
  portrait.addEventListener('change', show)
  show()
}

start.addEventListener('click', async () => {
  start.disabled = true
  const { motion } = await requestEverything(document.documentElement, () => { sound = Sound.open() })
  if (motion === 'granted') enter(true)
  else {
    byId('intro').hidden = true
    byId('problem').hidden = false
    byId('reload').focus()
  }
})
byId('reload').addEventListener('click', () => location.reload())
byId('anyway').addEventListener('click', () => enter(false))

if (!canFullscreen(document.documentElement) && !matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches) {
  say('check-screen', 'Add this page to your Home Screen for full screen', false)
}

// Browsers only reveal a gamepad after a button press, so this doubles as a pairing test.
const pads = () => navigator.getGamepads?.().some(p => p?.connected) ?? false
const showPad = () => { if (!director) say('check-pad', pads() ? 'Connected' : 'Optional. Pair it, then press any button', pads()) }
window.addEventListener('gamepadconnected', showPad)
window.addEventListener('gamepaddisconnected', showPad)
showPad()

// Fetch the first room and make the sounds while the start screen is being read.
const prepare = () => {
  void preload('hub')
  warm()
}
if (document.readyState === 'complete') prepare()
else window.addEventListener('load', prepare)

if (scene.hasLoaded) start.disabled = false
else {
  start.disabled = true
  scene.addEventListener('loaded', () => { start.disabled = false })
}
