import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import type { ImportReport, Play } from './types'

export interface StoredHistory {
  plays: Play[]
  isDemo: boolean
  importedAt: number | null
  report: ImportReport | null
  includePrivateSessions: boolean
}

interface HistoryDB extends DBSchema {
  chunks: {
    key: number
    value: Play[]
  }
  meta: {
    key: string
    value: unknown
  }
}

const DB_NAME = 'years-in-music'
const CHUNK_SIZE = 5000

let dbPromise: Promise<IDBPDatabase<HistoryDB>> | null = null

function getDb() {
  dbPromise ??= openDB<HistoryDB>(DB_NAME, 1, {
    upgrade(db) {
      db.createObjectStore('chunks')
      db.createObjectStore('meta')
    },
  })
  return dbPromise
}

export const emptyHistory = (): StoredHistory => ({
  plays: [],
  isDemo: false,
  importedAt: null,
  report: null,
  includePrivateSessions: true,
})

export async function loadHistory(): Promise<StoredHistory> {
  const db = await getDb()
  const keys = await db.getAllKeys('chunks')
  const chunks = await db.getAll('chunks')
  const plays = keys
    .map((key, index) => ({ key, chunk: chunks[index] }))
    .sort((a, b) => a.key - b.key)
    .flatMap((entry) => entry.chunk)

  const includePrivate = await db.get('meta', 'includePrivateSessions')

  return {
    plays,
    isDemo: (await db.get('meta', 'isDemo')) === true,
    importedAt: typeof (await db.get('meta', 'importedAt')) === 'number'
      ? ((await db.get('meta', 'importedAt')) as number)
      : null,
    report: ((await db.get('meta', 'report')) as ImportReport | undefined) ?? null,
    includePrivateSessions: includePrivate !== false,
  }
}

export async function saveHistory(history: Omit<StoredHistory, 'includePrivateSessions'>): Promise<void> {
  const db = await getDb()
  const tx = db.transaction(['chunks', 'meta'], 'readwrite')
  const chunks = tx.objectStore('chunks')
  await chunks.clear()
  for (let index = 0, key = 0; index < history.plays.length; index += CHUNK_SIZE, key += 1) {
    await chunks.put(history.plays.slice(index, index + CHUNK_SIZE), key)
  }
  const meta = tx.objectStore('meta')
  await meta.put(history.isDemo, 'isDemo')
  await meta.put(history.importedAt, 'importedAt')
  await meta.put(history.report, 'report')
  await tx.done
}

export async function saveIncludePrivateSessions(include: boolean): Promise<void> {
  const db = await getDb()
  await db.put('meta', include, 'includePrivateSessions')
}

export async function clearHistory(): Promise<void> {
  const db = await getDb()
  const tx = db.transaction(['chunks', 'meta'], 'readwrite')
  await tx.objectStore('chunks').clear()
  const meta = tx.objectStore('meta')
  await meta.delete('isDemo')
  await meta.delete('importedAt')
  await meta.delete('report')
  await tx.done
}
