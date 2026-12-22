import { parseHistoryFiles, type InputFile } from '../lib/parse'
import type { ImportResult } from '../lib/types'

export interface ImportRequest {
  files: InputFile[]
}

export type ImportResponse =
  | { ok: true; result: ImportResult }
  | { ok: false; error: string }

self.onmessage = (event: MessageEvent<ImportRequest>) => {
  let response: ImportResponse
  try {
    response = { ok: true, result: parseHistoryFiles(event.data.files) }
  } catch (error) {
    response = {
      ok: false,
      error: error instanceof Error ? error.message : 'The files could not be read.',
    }
  }
  self.postMessage(response)
}
