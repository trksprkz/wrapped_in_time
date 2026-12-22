export type PlaySource = 'extended' | 'account'

export interface Play {
  /** Stream end time in milliseconds since the Unix epoch. */
  endedAt: number
  msPlayed: number
  trackName: string
  artistName: string
  albumName: string
  trackUri: string | null
  skipped: boolean
  privateSession: boolean
  source: PlaySource
}

export interface ImportReport {
  filesRead: string[]
  filesIgnored: string[]
  musicPlays: number
  nonMusicRows: number
  invalidRows: number
  duplicatesRemoved: number
  accountRowsSuperseded: number
  sensitiveFieldsDropped: boolean
}

export interface ImportResult {
  plays: Play[]
  report: ImportReport
}

export interface RankedItem {
  id: string
  name: string
  subtitle: string
  plays: number
  msPlayed: number
  rank: number
}

export interface YearSummary {
  year: number
  msPlayed: number
  plays: number
  streams: number
  uniqueArtists: number
  uniqueTracks: number
  skips: number
  topArtists: RankedItem[]
  topTracks: RankedItem[]
  topAlbums: RankedItem[]
  coverageNote: string | null
  firstPlay: number
  lastPlay: number
}

export interface YearlyPoint {
  year: number
  plays: number
  msPlayed: number
}

export interface Journey {
  id: string
  name: string
  subtitle: string
  plays: number
  msPlayed: number
  firstPlay: number
  lastPlay: number
  peakYear: number
  years: YearlyPoint[]
  activeYears: number
}

export interface RankChange {
  id: string
  name: string
  subtitle: string
  fromRank: number | null
  toRank: number | null
  fromPlays: number
  toPlays: number
}

export interface YearComparison {
  from: YearSummary
  to: YearSummary
  sharedArtists: RankChange[]
  artistsOnlyInFrom: RankedItem[]
  artistsOnlyInTo: RankedItem[]
  sharedTracks: RankChange[]
  tracksOnlyInFrom: RankedItem[]
  tracksOnlyInTo: RankedItem[]
  artistOverlap: number
  trackOverlap: number
}
