import {
  EquirectangularReflectionMapping, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, PMREMGenerator, RepeatWrapping,
  Texture, type Group, type WebGLRenderer,
} from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js'
import type { Kind } from '../robots/wander'

const FILES = {
  hub: ['hub-room.webp', 'hub-set.webp', 'hub.glb', 'hub.hdr', 'characters.glb', 'card.webp'],
  'spinning-cube': ['cube-room.webp', 'cube-set.webp', 'cube.glb', 'cube.hdr'],
  train: ['train-room.webp', 'train-track.webp', 'train-room.glb', 'train.glb', 'train.hdr'],
  labyrinth: ['labyrinth-room.webp', 'labyrinth-mat.webp', 'labyrinth.glb', 'labyrinth.hdr'],
  robots: ['robots-level.webp', 'robots-around.webp', 'robots-level.glb', 'robots.glb', 'robots.hdr'],
}

const cache = new Map<string, Promise<Blob>>()

/** Compressed bytes, kept for the session so going back and forth never hits the network. */
function file(name: string): Promise<Blob> {
  let blob = cache.get(name)
  if (!blob) {
    blob = fetch(`${import.meta.env.BASE_URL}world/${name}`).then(r => {
      if (!r.ok) throw new Error(`${name}: ${r.status}`)
      return r.blob()
    })
    blob.catch(() => cache.delete(name)) // let the next attempt try again
    cache.set(name, blob)
  }
  return blob
}

export async function preload(place: keyof typeof FILES): Promise<void> {
  await Promise.allSettled(FILES[place].map(file))
}

/** An image whose pixels are already what the screen should show. */
export async function picture(name: string, renderer: WebGLRenderer, mipmaps = false, anisotropy = 1): Promise<Texture> {
  const url = URL.createObjectURL(await file(name))
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    const texture = new Texture(image)
    texture.colorSpace = NoColorSpace
    texture.flipY = false
    texture.generateMipmaps = mipmaps // panoramas are shown about 1:1; pictures seen small need them
    texture.minFilter = mipmaps ? LinearMipmapLinearFilter : LinearFilter
    texture.anisotropy = anisotropy // for surfaces seen at a slant
    texture.wrapS = RepeatWrapping
    texture.needsUpdate = true
    renderer.initTexture(texture) // upload now, while the iris is shut
    return texture
  } finally {
    URL.revokeObjectURL(url)
  }
}

export async function model(name: string): Promise<Group> {
  const gltf = await new GLTFLoader().parseAsync(await (await file(name)).arrayBuffer(), '')
  return gltf.scene
}

let characters: Promise<Group> | null = null

/** The cast is in every place, so it is parsed once and shared. */
export function character(name: 'Cube' | 'Star' | 'Home' | 'Engine' | 'Wagon' | `Robot${Kind}`) {
  characters ??= model('characters.glb').catch(e => { characters = null; throw e })
  return characters.then(cast => {
    const found = cast.getObjectByName(name)
    if (!found) throw new Error(`characters.glb has no ${name}`)
    const copy = found.clone(true)
    copy.position.set(0, 0, 0)
    copy.rotation.set(0, 0, 0)
    return copy
  })
}

const lights = new Map<string, Texture>()

/** The room's own light, as an environment map for the live models. Small, so it is kept. */
export async function environment(name: string, renderer: WebGLRenderer): Promise<Texture> {
  const known = lights.get(name)
  if (known) return known
  const url = URL.createObjectURL(await file(name))
  try {
    const hdr = await new HDRLoader().loadAsync(url)
    hdr.mapping = EquirectangularReflectionMapping
    const pmrem = new PMREMGenerator(renderer)
    const { texture } = pmrem.fromEquirectangular(hdr)
    pmrem.dispose()
    hdr.dispose()
    lights.set(name, texture)
    return texture
  } finally {
    URL.revokeObjectURL(url)
  }
}
