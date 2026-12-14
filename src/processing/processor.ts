import type { ProcessRequest, ProcessResponse, Settings } from '../types'

export interface BatchItem {
  id: string
  pixels: Uint8ClampedArray
  width: number
  height: number
}

export class Processor {
  private worker: Worker
  private sequence = 0
  private latest = 0
  private onResult: (result: ProcessResponse) => void
  private batchWorker: Worker | null = null
  private batchHandlers = new Map<number, (result: ProcessResponse) => void>()
  private batchSequence = 1000000

  constructor(onResult: (result: ProcessResponse) => void) {
    this.onResult = onResult
    this.worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
    this.worker.onmessage = (event: MessageEvent<ProcessResponse>) => {
      if (event.data.id === this.latest) this.onResult(event.data)
    }
  }

  process(
    pixels: Uint8ClampedArray,
    width: number,
    height: number,
    settings: Settings,
    palette: string[],
  ): void {
    const copy = new Uint8ClampedArray(pixels)
    const request: ProcessRequest = {
      id: ++this.sequence,
      pixels: copy.buffer,
      width,
      height,
      settings,
      palette,
    }
    this.latest = request.id
    this.worker.postMessage(request, [copy.buffer])
  }

  processBatch(
    items: BatchItem[],
    settings: Settings,
    palette: string[],
    onEach: (id: string, result: ProcessResponse) => void,
  ): Promise<void> {
    if (!items.length) return Promise.resolve()
    if (!this.batchWorker) {
      this.batchWorker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
      this.batchWorker.onmessage = (event: MessageEvent<ProcessResponse>) => {
        const handler = this.batchHandlers.get(event.data.id)
        if (handler) {
          this.batchHandlers.delete(event.data.id)
          handler(event.data)
        }
      }
    }
    return Promise.all(items.map((item) => new Promise<void>((resolve) => {
      const copy = new Uint8ClampedArray(item.pixels)
      const id = ++this.batchSequence
      const request: ProcessRequest = {
        id,
        pixels: copy.buffer as ArrayBuffer,
        width: item.width,
        height: item.height,
        settings,
        palette,
      }
      this.batchHandlers.set(id, (result) => {
        onEach(item.id, result)
        resolve()
      })
      this.batchWorker!.postMessage(request, [copy.buffer])
    }))).then(() => undefined)
  }

  dispose(): void {
    this.worker.terminate()
    this.batchWorker?.terminate()
  }
}
