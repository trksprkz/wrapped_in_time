import type { Play } from './types'

interface DemoArtist {
  name: string
  tracks: string[]
  album: string
  /** Relative weight per year, starting at 2018. */
  weights: number[]
}

const FIRST_YEAR = 2018
const LAST_YEAR = 2026

const ARTISTS: DemoArtist[] = [
  {
    name: 'Harbor Lights',
    tracks: ['Low Tide', 'Paper Boats', 'North Pier', 'Salt Air'],
    album: 'Coastline',
    weights: [9, 8, 5, 2, 1, 1, 0, 1, 0],
  },
  {
    name: 'June Arcade',
    tracks: ['Neon Rain', 'Save Point', 'After Hours'],
    album: 'Player Two',
    weights: [7, 9, 8, 4, 2, 1, 1, 0, 1],
  },
  {
    name: 'Mara Venn',
    tracks: ['Glasshouse', 'Slow Signal', 'Blue Hour', 'Undertow'],
    album: 'Glasshouse',
    weights: [3, 4, 9, 10, 7, 4, 3, 2, 2],
  },
  {
    name: 'The Copper Pines',
    tracks: ['Wildfire Season', 'Old Road', 'Kindling'],
    album: 'Kindling',
    weights: [2, 3, 6, 7, 5, 3, 2, 2, 1],
  },
  {
    name: 'Kofi Lane',
    tracks: ['Golden', 'Late Reply', 'City Lines', 'Same Time'],
    album: 'City Lines',
    weights: [0, 1, 2, 5, 9, 10, 8, 5, 4],
  },
  {
    name: 'Velvet Static',
    tracks: ['Frequency', 'Soft Crash', 'Mirrorball'],
    album: 'Frequency',
    weights: [1, 0, 1, 2, 4, 8, 9, 6, 5],
  },
  {
    name: 'Solene',
    tracks: ['Moonwalk Home', 'Daybreak', 'Open Window'],
    album: 'Daybreak',
    weights: [0, 0, 0, 1, 2, 3, 6, 10, 9],
  },
  {
    name: 'Rio & The Tides',
    tracks: ['Summer Repeat', 'Postcard', 'Float'],
    album: 'Postcard',
    weights: [4, 2, 1, 3, 2, 4, 2, 3, 6],
  },
  {
    name: 'Northbound Choir',
    tracks: ['Evergreen', 'Carry Me'],
    album: 'Evergreen',
    weights: [5, 5, 4, 4, 4, 3, 3, 3, 3],
  },
  {
    name: 'Eleven Eleven',
    tracks: ['Wish', 'Midnight Call'],
    album: 'Wish',
    weights: [0, 0, 3, 0, 0, 2, 0, 4, 7],
  },
  {
    name: 'Cassette Sunday',
    tracks: ['Rewind', 'Side B'],
    album: 'Side B',
    weights: [6, 6, 3, 1, 0, 0, 0, 0, 0],
  },
  {
    name: 'Little Atlas',
    tracks: ['Maps', 'Faraway', 'Compass'],
    album: 'Maps',
    weights: [1, 1, 1, 2, 3, 2, 4, 5, 8],
  },
]

const YEAR_VOLUME = [520, 610, 840, 760, 700, 780, 820, 900, 640]

function mulberry32(seed: number) {
  let state = seed
  return () => {
    state |= 0
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function slug(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, '-')
}

/** Fictional listening history so the comparison can be explored without a personal export. */
export function createDemoPlays(): Play[] {
  const random = mulberry32(20261221)
  const plays: Play[] = []

  for (let year = FIRST_YEAR; year <= LAST_YEAR; year += 1) {
    const index = year - FIRST_YEAR
    const weights = ARTISTS.map((artist) => artist.weights[index])
    const totalWeight = weights.reduce((sum, weight) => sum + weight, 0)
    const volume = YEAR_VOLUME[index]
    const lastMonth = year === LAST_YEAR ? 9 : 11

    for (let i = 0; i < volume; i += 1) {
      let pick = random() * totalWeight
      let artistIndex = 0
      while (artistIndex < weights.length - 1 && pick > weights[artistIndex]) {
        pick -= weights[artistIndex]
        artistIndex += 1
      }
      const artist = ARTISTS[artistIndex]
      const trackIndex = Math.min(artist.tracks.length - 1, Math.floor(random() ** 1.6 * artist.tracks.length))
      const trackName = artist.tracks[trackIndex]
      const month = Math.floor(random() * (lastMonth + 1))
      const day = 1 + Math.floor(random() * 28)
      const hour = Math.floor(random() * 24)
      const minute = Math.floor(random() * 60)
      const endedAt = new Date(year, month, day, hour, minute, Math.floor(random() * 60)).getTime()
      const skipped = random() < 0.12
      const duration = 150_000 + Math.floor(random() * 110_000)
      const msPlayed = skipped ? Math.floor(random() * 45_000) : Math.floor(duration * (0.75 + random() * 0.25))

      plays.push({
        endedAt,
        msPlayed,
        trackName,
        artistName: artist.name,
        albumName: artist.album,
        trackUri: `spotify:track:demo-${slug(artist.name)}-${slug(trackName)}`,
        skipped,
        privateSession: random() < 0.03,
        source: 'extended',
      })
    }
  }

  plays.sort((a, b) => a.endedAt - b.endedAt)
  return plays
}
