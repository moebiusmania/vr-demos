interface RendererState {
  getRenderTarget(): unknown
  xr: { isPresenting: boolean }
}

/** True when a render call must skip stereo: our own per-eye passes, native WebXR, or off-screen renders. */
export function bypassStereo(insideEye: boolean, renderer: RendererState): boolean {
  return insideEye || renderer.xr.isPresenting || renderer.getRenderTarget() !== null
}
