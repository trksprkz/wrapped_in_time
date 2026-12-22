import type {
  Journey,
  Play,
  RankChange,
  RankedItem,
  YearComparison,
  YearSummary,
  YearlyPoint,
} from './types'

export const PLAY_THRESHOLD_MS = 30_000

export function yearOf(timestamp: number): number {
  return new Date(timestamp).getFullYear()
}

export function trackId(play: Pick<Play, 'trackUri' | 'trackName' | 'artistName'>): string {
  if (play.trackUri) return play.trackUri
  return `name:${play.trackName.toLocaleLowerCase()}\u0000${play.artistName.toLocaleLowerCase()}`
}

export function artistId(artistName: string): string {
  return artistName.toLocaleLowerCase()
}

export function albumId(play: Pick<Play, 'albumName' | 'artistName'>): string {
  return `${play.albumName.toLocaleLowerCase()}\u0000${play.artistName.toLocaleLowerCase()}`
}

export function filterPlays(plays: Play[], includePrivateSessions: boolean): Play[] {
  return includePrivateSessions ? plays : plays.filter((play) => !play.privateSession)
}

interface Aggregate {
  id: string
  name: string
  subtitle: string
  plays: number
  msPlayed: number
}

function rank(map: Map<string, Aggregate>, limit?: number): RankedItem[] {
  const items = [...map.values()].sort(
    (a, b) =>
      b.plays - a.plays ||
      b.msPlayed - a.msPlayed ||
      a.name.localeCompare(b.name) ||
      a.subtitle.localeCompare(b.subtitle),
  )
  const limited = limit === undefined ? items : items.slice(0, limit)
  return limited.map((item, index) => ({ ...item, rank: index + 1 }))
}

function add(map: Map<string, Aggregate>, id: string, name: string, subtitle: string, play: Play) {
  let entry = map.get(id)
  if (!entry) {
    entry = { id, name, subtitle, plays: 0, msPlayed: 0 }
    map.set(id, entry)
  }
  entry.msPlayed += play.msPlayed
  if (play.msPlayed >= PLAY_THRESHOLD_MS) entry.plays += 1
}

function formatDay(timestamp: number): string {
  return new Date(timestamp).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })
}

function coverageNote(year: number, historyStart: number, historyEnd: number): string | null {
  const yearStart = new Date(year, 0, 1).getTime()
  const yearEnd = new Date(year, 11, 31, 23, 59, 59).getTime()
  const margin = 31 * 24 * 60 * 60 * 1000
  const startsLate = historyStart > yearStart + margin && yearOf(historyStart) === year
  const endsEarly = historyEnd < yearEnd - margin && yearOf(historyEnd) === year

  if (startsLate && endsEarly) {
    return `History in this file runs from ${formatDay(historyStart)} to ${formatDay(historyEnd)}`
  }
  if (startsLate) return `History in this file begins ${formatDay(historyStart)}`
  if (endsEarly) return `History in this file ends ${formatDay(historyEnd)}`
  return null
}

export function groupByYear(plays: Play[]): Map<number, Play[]> {
  const groups = new Map<number, Play[]>()
  for (const play of plays) {
    const year = yearOf(play.endedAt)
    const group = groups.get(year)
    if (group) group.push(play)
    else groups.set(year, [play])
  }
  return groups
}

export function summarizeYear(
  year: number,
  plays: Play[],
  historyStart: number,
  historyEnd: number,
  limit = 10,
): YearSummary {
  const artists = new Map<string, Aggregate>()
  const tracks = new Map<string, Aggregate>()
  const albums = new Map<string, Aggregate>()
  let msPlayed = 0
  let countedPlays = 0
  let skips = 0
  let firstPlay = Infinity
  let lastPlay = -Infinity

  for (const play of plays) {
    msPlayed += play.msPlayed
    if (play.msPlayed >= PLAY_THRESHOLD_MS) countedPlays += 1
    if (play.skipped) skips += 1
    if (play.endedAt < firstPlay) firstPlay = play.endedAt
    if (play.endedAt > lastPlay) lastPlay = play.endedAt

    add(artists, artistId(play.artistName), play.artistName, '', play)
    add(tracks, trackId(play), play.trackName, play.artistName, play)
    if (play.albumName) add(albums, albumId(play), play.albumName, play.artistName, play)
  }

  const topArtists = rank(artists).filter((item) => item.plays > 0)
  const topTracks = rank(tracks).filter((item) => item.plays > 0)
  const topAlbums = rank(albums).filter((item) => item.plays > 0)

  return {
    year,
    msPlayed,
    plays: countedPlays,
    streams: plays.length,
    uniqueArtists: topArtists.length,
    uniqueTracks: topTracks.length,
    skips,
    topArtists: topArtists.slice(0, limit),
    topTracks: topTracks.slice(0, limit),
    topAlbums: topAlbums.slice(0, limit),
    coverageNote: coverageNote(year, historyStart, historyEnd),
    firstPlay: firstPlay === Infinity ? 0 : firstPlay,
    lastPlay: lastPlay === -Infinity ? 0 : lastPlay,
  }
}

export function summarizeYears(plays: Play[], limit = 10): YearSummary[] {
  if (plays.length === 0) return []
  let historyStart = Infinity
  let historyEnd = -Infinity
  for (const play of plays) {
    if (play.endedAt < historyStart) historyStart = play.endedAt
    if (play.endedAt > historyEnd) historyEnd = play.endedAt
  }
  return [...groupByYear(plays).entries()]
    .sort(([a], [b]) => a - b)
    .map(([year, yearPlays]) => summarizeYear(year, yearPlays, historyStart, historyEnd, limit))
}

type JourneyKind = 'artist' | 'track'

function journeyKey(play: Play, kind: JourneyKind): { id: string; name: string; subtitle: string } {
  if (kind === 'artist') {
    return { id: artistId(play.artistName), name: play.artistName, subtitle: '' }
  }
  return { id: trackId(play), name: play.trackName, subtitle: play.artistName }
}

export function buildJourneys(plays: Play[], kind: JourneyKind): Journey[] {
  const map = new Map<
    string,
    {
      id: string
      name: string
      subtitle: string
      plays: number
      msPlayed: number
      firstPlay: number
      lastPlay: number
      years: Map<number, YearlyPoint>
    }
  >()

  for (const play of plays) {
    const key = journeyKey(play, kind)
    let entry = map.get(key.id)
    if (!entry) {
      entry = {
        ...key,
        plays: 0,
        msPlayed: 0,
        firstPlay: play.endedAt,
        lastPlay: play.endedAt,
        years: new Map(),
      }
      map.set(key.id, entry)
    }
    const counted = play.msPlayed >= PLAY_THRESHOLD_MS ? 1 : 0
    entry.plays += counted
    entry.msPlayed += play.msPlayed
    if (play.endedAt < entry.firstPlay) entry.firstPlay = play.endedAt
    if (play.endedAt > entry.lastPlay) entry.lastPlay = play.endedAt

    const year = yearOf(play.endedAt)
    const point = entry.years.get(year) ?? { year, plays: 0, msPlayed: 0 }
    point.plays += counted
    point.msPlayed += play.msPlayed
    entry.years.set(year, point)
  }

  const journeys: Journey[] = []
  for (const entry of map.values()) {
    if (entry.plays === 0) continue
    const years = [...entry.years.values()].sort((a, b) => a.year - b.year)
    let peak = years[0]
    for (const point of years) {
      if (point.plays > peak.plays || (point.plays === peak.plays && point.msPlayed > peak.msPlayed)) {
        peak = point
      }
    }
    journeys.push({
      id: entry.id,
      name: entry.name,
      subtitle: entry.subtitle,
      plays: entry.plays,
      msPlayed: entry.msPlayed,
      firstPlay: entry.firstPlay,
      lastPlay: entry.lastPlay,
      peakYear: peak.year,
      years,
      activeYears: years.filter((point) => point.plays > 0).length,
    })
  }

  journeys.sort((a, b) => b.plays - a.plays || b.msPlayed - a.msPlayed || a.name.localeCompare(b.name))
  return journeys
}

function fullRanking(plays: Play[], kind: JourneyKind | 'album'): RankedItem[] {
  const map = new Map<string, Aggregate>()
  for (const play of plays) {
    if (kind === 'artist') add(map, artistId(play.artistName), play.artistName, '', play)
    else if (kind === 'track') add(map, trackId(play), play.trackName, play.artistName, play)
    else if (play.albumName) add(map, albumId(play), play.albumName, play.artistName, play)
  }
  return rank(map).filter((item) => item.plays > 0)
}

function compareRankings(
  fromItems: RankedItem[],
  toItems: RankedItem[],
): { shared: RankChange[]; onlyFrom: RankedItem[]; onlyTo: RankedItem[]; overlap: number } {
  const fromMap = new Map(fromItems.map((item) => [item.id, item]))
  const toMap = new Map(toItems.map((item) => [item.id, item]))
  const shared: RankChange[] = []
  const onlyFrom: RankedItem[] = []
  const onlyTo: RankedItem[] = []

  for (const item of fromItems) {
    const other = toMap.get(item.id)
    if (other) {
      shared.push({
        id: item.id,
        name: item.name,
        subtitle: item.subtitle,
        fromRank: item.rank,
        toRank: other.rank,
        fromPlays: item.plays,
        toPlays: other.plays,
      })
    } else {
      onlyFrom.push(item)
    }
  }
  for (const item of toItems) {
    if (!fromMap.has(item.id)) onlyTo.push(item)
  }

  shared.sort((a, b) => (a.toRank ?? 0) - (b.toRank ?? 0))
  const union = fromItems.length + onlyTo.length
  return {
    shared,
    onlyFrom,
    onlyTo,
    overlap: union === 0 ? 0 : shared.length / union,
  }
}

export function compareYears(plays: Play[], fromYear: number, toYear: number): YearComparison | null {
  if (plays.length === 0) return null
  const groups = groupByYear(plays)
  const fromPlays = groups.get(fromYear)
  const toPlays = groups.get(toYear)
  if (!fromPlays || !toPlays) return null

  let historyStart = Infinity
  let historyEnd = -Infinity
  for (const play of plays) {
    if (play.endedAt < historyStart) historyStart = play.endedAt
    if (play.endedAt > historyEnd) historyEnd = play.endedAt
  }

  const artists = compareRankings(fullRanking(fromPlays, 'artist'), fullRanking(toPlays, 'artist'))
  const tracks = compareRankings(fullRanking(fromPlays, 'track'), fullRanking(toPlays, 'track'))

  return {
    from: summarizeYear(fromYear, fromPlays, historyStart, historyEnd),
    to: summarizeYear(toYear, toPlays, historyStart, historyEnd),
    sharedArtists: artists.shared,
    artistsOnlyInFrom: artists.onlyFrom,
    artistsOnlyInTo: artists.onlyTo,
    sharedTracks: tracks.shared,
    tracksOnlyInFrom: tracks.onlyFrom,
    tracksOnlyInTo: tracks.onlyTo,
    artistOverlap: artists.overlap,
    trackOverlap: tracks.overlap,
  }
}

/** Fill missing years with zero so a journey chart shows gaps. */
export function fillYearGaps(points: YearlyPoint[], firstYear: number, lastYear: number): YearlyPoint[] {
  const byYear = new Map(points.map((point) => [point.year, point]))
  const filled: YearlyPoint[] = []
  for (let year = firstYear; year <= lastYear; year += 1) {
    filled.push(byYear.get(year) ?? { year, plays: 0, msPlayed: 0 })
  }
  return filled
}
