import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { disableArtwork } from '../lib/artwork'
import { createDemoPlays } from '../lib/demo'
import { parseInWorker, readInputFiles } from '../lib/importClient'
import { mergePlays } from '../lib/parse'
import { filterPlays, summarizeYears } from '../lib/stats'
import {
  clearHistory,
  emptyHistory,
  loadHistory,
  saveHistory,
  saveIncludePrivateSessions,
  type StoredHistory,
} from '../lib/storage'
import type { ImportReport, YearSummary } from '../lib/types'

interface HistoryContextValue {
  ready: boolean
  storageError: string | null
  history: StoredHistory
  plays: StoredHistory['plays']
  years: YearSummary[]
  allYears: number[]
  importing: boolean
  importError: string | null
  lastImport: ImportReport | null
  importFiles: (files: File[]) => Promise<boolean>
  loadDemo: () => Promise<void>
  removeData: () => Promise<void>
  setIncludePrivateSessions: (include: boolean) => void
  dismissImportError: () => void
}

const HistoryContext = createContext<HistoryContextValue | null>(null)

export function HistoryProvider({ children }: { children: ReactNode }) {
  const [history, setHistory] = useState<StoredHistory>(emptyHistory)
  const [ready, setReady] = useState(false)
  const [storageError, setStorageError] = useState<string | null>(null)
  const [importing, setImporting] = useState(false)
  const [importError, setImportError] = useState<string | null>(null)
  const [lastImport, setLastImport] = useState<ImportReport | null>(null)

  useEffect(() => {
    let cancelled = false
    loadHistory()
      .then((stored) => {
        if (!cancelled) setHistory(stored)
      })
      .catch(() => {
        if (!cancelled) {
          setStorageError('This browser could not open local storage, so imported data will last only until you close the tab.')
        }
      })
      .finally(() => {
        if (!cancelled) setReady(true)
      })
    return () => {
      cancelled = true
    }
  }, [])

  const persist = useCallback(async (next: Omit<StoredHistory, 'includePrivateSessions'>) => {
    try {
      await saveHistory(next)
    } catch {
      setStorageError('Imported data could not be saved in this browser, so it will last only until you close the tab.')
    }
  }, [])

  const importFiles = useCallback(
    async (files: File[]) => {
      if (files.length === 0) return false
      setImporting(true)
      setImportError(null)
      try {
        const inputs = await readInputFiles(files)
        const result = await parseInWorker(inputs)
        if (result.plays.length === 0) {
          throw new Error('The files were read, but they contained no music streams.')
        }

        const base = history.isDemo ? [] : history.plays
        const merged = mergePlays(base, result.plays)
        const report: ImportReport = {
          ...result.report,
          duplicatesRemoved: result.report.duplicatesRemoved + merged.duplicatesRemoved,
          musicPlays: merged.plays.length,
        }
        const next = {
          plays: merged.plays,
          isDemo: false,
          importedAt: Date.now(),
          report,
        }
        setHistory((current) => ({ ...current, ...next }))
        setLastImport(report)
        await persist(next)
        return true
      } catch (error) {
        setImportError(error instanceof Error ? error.message : 'The files could not be imported.')
        return false
      } finally {
        setImporting(false)
      }
    },
    [history.isDemo, history.plays, persist],
  )

  const loadDemo = useCallback(async () => {
    const next = {
      plays: createDemoPlays(),
      isDemo: true,
      importedAt: Date.now(),
      report: null,
    }
    setHistory((current) => ({ ...current, ...next }))
    setImportError(null)
    setLastImport(null)
    await persist(next)
  }, [persist])

  const removeData = useCallback(async () => {
    setHistory((current) => ({ ...emptyHistory(), includePrivateSessions: current.includePrivateSessions }))
    setLastImport(null)
    setImportError(null)
    disableArtwork()
    try {
      await clearHistory()
    } catch {
      setStorageError('Saved data could not be removed from this browser.')
    }
  }, [])

  const setIncludePrivateSessions = useCallback((include: boolean) => {
    setHistory((current) => ({ ...current, includePrivateSessions: include }))
    saveIncludePrivateSessions(include).catch(() => {
      setStorageError('This preference could not be saved in this browser.')
    })
  }, [])

  const plays = useMemo(
    () => filterPlays(history.plays, history.includePrivateSessions),
    [history.plays, history.includePrivateSessions],
  )

  const years = useMemo(() => summarizeYears(plays), [plays])
  const allYears = useMemo(() => years.map((year) => year.year), [years])

  const value = useMemo<HistoryContextValue>(
    () => ({
      ready,
      storageError,
      history,
      plays,
      years,
      allYears,
      importing,
      importError,
      lastImport,
      importFiles,
      loadDemo,
      removeData,
      setIncludePrivateSessions,
      dismissImportError: () => setImportError(null),
    }),
    [
      ready,
      storageError,
      history,
      plays,
      years,
      allYears,
      importing,
      importError,
      lastImport,
      importFiles,
      loadDemo,
      removeData,
      setIncludePrivateSessions,
    ],
  )

  return <HistoryContext.Provider value={value}>{children}</HistoryContext.Provider>
}

export function useHistory() {
  const context = useContext(HistoryContext)
  if (!context) throw new Error('useHistory must be used inside HistoryProvider')
  return context
}
