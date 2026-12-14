import { processImage } from './pipeline'
import type { ProcessRequest, ProcessResponse } from '../types'

self.onmessage = (event: MessageEvent<ProcessRequest>) => {
  const { id, pixels, width, height, settings, palette } = event.data
  const result = processImage(new Uint8ClampedArray(pixels), width, height, settings, palette)
  const response: ProcessResponse = {
    id,
    pixels: result.data.buffer as ArrayBuffer,
    width: result.width,
    height: result.height,
  }
  self.postMessage(response, [result.data.buffer])
}
