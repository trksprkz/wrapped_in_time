import { unzipSync, strFromU8 } from 'fflate'
import type { ImportReport, ImportResult, Play, PlaySource } from './types'

export interface InputFile {
  name: string
  data: Uint8Array
}

const SENSITIVE_FIELDS = [
  'ip_addr',
  'ip_addr_decrypted',
  'username',
  'user_agent',
  'user_agent_decrypted',
  'platform',
  'conn_country',
]

interface Candidate {
  play: Play
  source: PlaySource
}

function baseName(path: string): string {
  return path.split('/').pop() ?? path
}

function isHidden(path: string): boolean {
  return path.includes('__MACOSX') || baseName(path).startsWith('.')
}

function classifyFile(path: string): PlaySource | 'ignore' | null {
  const name = baseName(path).toLowerCase()
  if (!name.endsWith('.json')) return null
  if (name.includes('podcast') || name.includes('video')) return 'ignore'
  if (/^streaming_history_audio.*\.json$/.test(name) || /^endsong.*\.json$/.test(name)) {
    return 'extended'
  }
  if (/^streaminghistory.*\.json$/.test(name)) return 'account'
  return null
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

function numberValue(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value))) {
    return Number(value)
  }
  return 0
}

function parseTimestamp(value: unknown, assumeUtcIfNoZone: boolean): number | null {
  if (typeof value !== 'string' || value.trim() === '') return null
  let raw = value.trim()
  if (assumeUtcIfNoZone && !/(z|[+-]\d{2}:?\d{2})$/i.test(raw)) {
    raw = raw.replace(' ', 'T') + 'Z'
  }
  const parsed = Date.parse(raw)
  return Number.isFinite(parsed) ? parsed : null
}

function detectRowsFormat(rows: unknown[]): PlaySource | null {
  for (const row of rows.slice(0, 25)) {
    const record = asRecord(row)
    if (!record) continue
    if ('master_metadata_track_name' in record || 'spotify_track_uri' in record || 'episode_name' in record) {
      return 'extended'
    }
    if ('endTime' in record && ('trackName' in record || 'episodeName' in record)) {
      return 'account'
    }
  }
  return null
}

interface RowOutcome {
  play?: Play
  nonMusic?: boolean
  invalid?: boolean
  sensitive?: boolean
}

function parseExtendedRow(record: Record<string, unknown>): RowOutcome {
  const sensitive = SENSITIVE_FIELDS.some((field) => field in record)
  const trackName = text(record.master_metadata_track_name)
  const episode = text(record.episode_name) || text(record.spotify_episode_uri)
  const audiobook = text(record.audiobook_title) || text(record.audiobook_uri) || text(record.audiobook_chapter_title)

  if (!trackName) {
    if (episode || audiobook) return { nonMusic: true, sensitive }
    return { invalid: true, sensitive }
  }

  const endedAt = parseTimestamp(record.ts, true)
  if (endedAt === null) return { invalid: true, sensitive }

  const uri = text(record.spotify_track_uri)
  const reasonEnd = text(record.reason_end)

  return {
    sensitive,
    play: {
      endedAt,
      msPlayed: Math.max(0, numberValue(record.ms_played)),
      trackName,
      artistName: text(record.master_metadata_album_artist_name) || 'Unknown artist',
      albumName: text(record.master_metadata_album_album_name),
      trackUri: uri.startsWith('spotify:track:') || uri.startsWith('spotify:local:') ? uri : uri || null,
      skipped: record.skipped === true || reasonEnd === 'fwdbtn',
      privateSession: record.incognito_mode === true,
      source: 'extended',
    },
  }
}

function parseAccountRow(record: Record<string, unknown>): RowOutcome {
  if (!('trackName' in record) && ('episodeName' in record || 'podcastName' in record)) {
    return { nonMusic: true }
  }
  const trackName = text(record.trackName)
  if (!trackName) return { invalid: true }
  const endedAt = parseTimestamp(record.endTime, true)
  if (endedAt === null) return { invalid: true }

  return {
    play: {
      endedAt,
      msPlayed: Math.max(0, numberValue(record.msPlayed)),
      trackName,
      artistName: text(record.artistName) || 'Unknown artist',
      albumName: '',
      trackUri: null,
      skipped: false,
      privateSession: false,
      source: 'account',
    },
  }
}

function duplicateKey(play: Play): string {
  const identity = play.trackUri || `${play.trackName.toLowerCase()}|${play.artistName.toLowerCase()}`
  return `${play.endedAt}|${identity}|${play.msPlayed}`
}

function collectInputs(files: InputFile[], report: ImportReport): { name: string; data: Uint8Array }[] {
  const jsonFiles: { name: string; data: Uint8Array }[] = []

  for (const file of files) {
    if (file.name.toLowerCase().endsWith('.zip')) {
      let entries: Record<string, Uint8Array>
      try {
        entries = unzipSync(file.data, {
          filter: (entry) => entry.name.toLowerCase().endsWith('.json') && !isHidden(entry.name),
        })
      } catch {
        throw new Error(`${baseName(file.name)} could not be opened as a ZIP file.`)
      }
      for (const [name, data] of Object.entries(entries)) {
        if (!isHidden(name)) jsonFiles.push({ name, data })
      }
      continue
    }
    if (file.name.toLowerCase().endsWith('.json')) {
      jsonFiles.push({ name: file.name, data: file.data })
      continue
    }
    report.filesIgnored.push(baseName(file.name))
  }

  return jsonFiles
}

export function parseHistoryFiles(files: InputFile[]): ImportResult {
  const report: ImportReport = {
    filesRead: [],
    filesIgnored: [],
    musicPlays: 0,
    nonMusicRows: 0,
    invalidRows: 0,
    duplicatesRemoved: 0,
    accountRowsSuperseded: 0,
    sensitiveFieldsDropped: false,
  }

  const candidates: Candidate[] = []
  const jsonFiles = collectInputs(files, report)
  const unreadable: string[] = []

  for (const file of jsonFiles) {
    const namedFormat = classifyFile(file.name)
    if (namedFormat === 'ignore') {
      report.filesIgnored.push(baseName(file.name))
      continue
    }

    let parsed: unknown
    try {
      parsed = JSON.parse(strFromU8(file.data).replace(/^\uFEFF/, ''))
    } catch {
      unreadable.push(baseName(file.name))
      continue
    }

    if (!Array.isArray(parsed)) {
      report.filesIgnored.push(baseName(file.name))
      continue
    }

    const format = namedFormat ?? detectRowsFormat(parsed)
    if (!format) {
      report.filesIgnored.push(baseName(file.name))
      continue
    }

    report.filesRead.push(baseName(file.name))
    for (const row of parsed) {
      const record = asRecord(row)
      if (!record) {
        report.invalidRows += 1
        continue
      }
      const outcome = format === 'extended' ? parseExtendedRow(record) : parseAccountRow(record)
      if (outcome.sensitive) report.sensitiveFieldsDropped = true
      if (outcome.nonMusic) {
        report.nonMusicRows += 1
      } else if (outcome.invalid || !outcome.play) {
        report.invalidRows += 1
      } else {
        candidates.push({ play: outcome.play, source: outcome.play.source })
      }
    }
  }

  if (report.filesRead.length === 0) {
    if (unreadable.length > 0) {
      throw new Error(`Could not read ${unreadable.join(', ')} as JSON.`)
    }
    throw new Error(
      'No Spotify streaming history was found. Upload the extended streaming history ZIP, or JSON files named Streaming_History_Audio_….json or StreamingHistory_music_….json.',
    )
  }

  const extended = candidates.filter((candidate) => candidate.source === 'extended').map((c) => c.play)
  let account = candidates.filter((candidate) => candidate.source === 'account').map((c) => c.play)

  if (extended.length > 0 && account.length > 0) {
    let start = Infinity
    let end = -Infinity
    for (const play of extended) {
      if (play.endedAt < start) start = play.endedAt
      if (play.endedAt > end) end = play.endedAt
    }
    const slack = 60_000
    const before = account.length
    account = account.filter((play) => play.endedAt < start - slack || play.endedAt > end + slack)
    report.accountRowsSuperseded = before - account.length
  }

  const seen = new Set<string>()
  const plays: Play[] = []
  for (const play of [...extended, ...account]) {
    const key = duplicateKey(play)
    if (seen.has(key)) {
      report.duplicatesRemoved += 1
      continue
    }
    seen.add(key)
    plays.push(play)
  }

  plays.sort((a, b) => a.endedAt - b.endedAt)
  report.musicPlays = plays.length

  return { plays, report }
}

export function mergePlays(existing: Play[], incoming: Play[]): { plays: Play[]; duplicatesRemoved: number } {
  const extended = [...existing, ...incoming].filter((play) => play.source === 'extended')
  let account = [...existing, ...incoming].filter((play) => play.source === 'account')

  if (extended.length > 0 && account.length > 0) {
    let start = Infinity
    let end = -Infinity
    for (const play of extended) {
      if (play.endedAt < start) start = play.endedAt
      if (play.endedAt > end) end = play.endedAt
    }
    account = account.filter((play) => play.endedAt < start - 60_000 || play.endedAt > end + 60_000)
  }

  const seen = new Set<string>()
  const plays: Play[] = []
  let duplicatesRemoved = 0
  for (const play of [...extended, ...account]) {
    const key = duplicateKey(play)
    if (seen.has(key)) {
      duplicatesRemoved += 1
      continue
    }
    seen.add(key)
    plays.push(play)
  }
  plays.sort((a, b) => a.endedAt - b.endedAt)
  return { plays, duplicatesRemoved }
}
