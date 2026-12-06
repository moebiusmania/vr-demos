interface RendererState {
  getRenderTarget(): unknown
  xr: { isPresenting: boolean }
}

/**
 * True when a renderer.render call must bypass stereo: StereoEffect's own per-eye calls,
 * native WebXR presentation, or renders into a render target (screenshots, RTT, post-fx).
 */
export function shouldPassThrough(inEye: boolean, renderer: RendererState): boolean {
  return inEye || renderer.xr.isPresenting || renderer.getRenderTarget() !== null
}
