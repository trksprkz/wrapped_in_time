import type { InputFile } from './parse'
import type { ImportResult } from './types'
import type { ImportResponse } from '../workers/import.worker'

export async function readInputFiles(files: File[]): Promise<InputFile[]> {
  return Promise.all(
    files.map(async (file) => ({
      name: file.name,
      data: new Uint8Array(await file.arrayBuffer()),
    })),
  )
}

export function parseInWorker(files: InputFile[]): Promise<ImportResult> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('../workers/import.worker.ts', import.meta.url), {
      type: 'module',
    })
    worker.onmessage = (event: MessageEvent<ImportResponse>) => {
      worker.terminate()
      if (event.data.ok) resolve(event.data.result)
      else reject(new Error(event.data.error))
    }
    worker.onerror = (event) => {
      worker.terminate()
      reject(new Error(event.message || 'The import stopped unexpectedly.'))
    }
    worker.postMessage(
      { files },
      files.map((file) => file.data.buffer),
    )
  })
}
