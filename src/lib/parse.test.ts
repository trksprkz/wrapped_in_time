import { strToU8, zipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import { mergePlays, parseHistoryFiles } from './parse'
import { createDemoPlays } from './demo'
import { buildJourneys, compareYears, summarizeYears } from './stats'
import type { Play } from './types'

function jsonFile(name: string, value: unknown) {
  return { name, data: strToU8(JSON.stringify(value)) }
}

function extendedRow(overrides: Record<string, unknown> = {}) {
  return {
    ts: '2021-06-01T12:00:00Z',
    platform: 'ios',
    ms_played: 180000,
    conn_country: 'US',
    ip_addr: '192.0.2.1',
    master_metadata_track_name: 'Song A',
    master_metadata_album_artist_name: 'Artist A',
    master_metadata_album_album_name: 'Album A',
    spotify_track_uri: 'spotify:track:aaa',
    episode_name: null,
    episode_show_name: null,
    spotify_episode_uri: null,
    reason_start: 'trackdone',
    reason_end: 'trackdone',
    shuffle: false,
    skipped: false,
    offline: false,
    offline_timestamp: 0,
    incognito_mode: false,
    ...overrides,
  }
}

function play(overrides: Partial<Play>): Play {
  return {
    endedAt: new Date(2020, 5, 1, 12).getTime(),
    msPlayed: 200_000,
    trackName: 'Song',
    artistName: 'Artist',
    albumName: 'Album',
    trackUri: 'spotify:track:x',
    skipped: false,
    privateSession: false,
    source: 'extended',
    ...overrides,
  }
}

describe('parseHistoryFiles', () => {
  it('reads extended history from a ZIP and drops private fields', () => {
    const zip = zipSync({
      'Spotify Extended Streaming History/Streaming_History_Audio_2020-2021_0.json': strToU8(
        JSON.stringify([
          extendedRow(),
          extendedRow({
            ts: '2021-06-02T12:00:00Z',
            master_metadata_track_name: null,
            master_metadata_album_artist_name: null,
            spotify_track_uri: null,
            episode_name: 'Episode',
            spotify_episode_uri: 'spotify:episode:1',
          }),
          extendedRow({ ts: '2021-06-03T12:00:00Z', reason_end: 'fwdbtn', incognito_mode: true }),
        ]),
      ),
      'Spotify Extended Streaming History/Streaming_History_Video_2021.json': strToU8('[]'),
      'Spotify Extended Streaming History/ReadMeFirst_ExtendedStreamingHistory.pdf': strToU8('pdf'),
      '__MACOSX/._Streaming_History_Audio_2020-2021_0.json': strToU8('junk'),
    })

    const { plays, report } = parseHistoryFiles([{ name: 'my_spotify_data.zip', data: zip }])

    expect(plays).toHaveLength(2)
    expect(plays[0]).toMatchObject({
      trackName: 'Song A',
      artistName: 'Artist A',
      albumName: 'Album A',
      trackUri: 'spotify:track:aaa',
      skipped: false,
      source: 'extended',
    })
    expect(plays[1].skipped).toBe(true)
    expect(plays[1].privateSession).toBe(true)
    expect(JSON.stringify(plays)).not.toContain('192.0.2.1')
    expect(report.sensitiveFieldsDropped).toBe(true)
    expect(report.nonMusicRows).toBe(1)
    expect(report.filesIgnored).toContain('Streaming_History_Video_2021.json')
  })

  it('reads the one-year account data format as UTC', () => {
    const { plays } = parseHistoryFiles([
      jsonFile('StreamingHistory_music_0.json', [
        { endTime: '2023-01-05 08:30', artistName: 'Artist B', trackName: 'Song B', msPlayed: 120000 },
      ]),
      jsonFile('StreamingHistory_podcast_0.json', [
        { endTime: '2023-01-05 09:30', podcastName: 'Show', episodeName: 'Ep', msPlayed: 1000 },
      ]),
    ])

    expect(plays).toHaveLength(1)
    expect(plays[0].endedAt).toBe(Date.parse('2023-01-05T08:30:00Z'))
    expect(plays[0].source).toBe('account')
    expect(plays[0].trackUri).toBeNull()
  })

  it('removes duplicate streams and prefers extended history over overlapping account data', () => {
    const { plays, report } = parseHistoryFiles([
      jsonFile('Streaming_History_Audio_2021_0.json', [
        extendedRow(),
        extendedRow(),
        extendedRow({ ts: '2021-12-01T00:00:00Z' }),
      ]),
      jsonFile('StreamingHistory_music_0.json', [
        { endTime: '2021-06-01 12:00', artistName: 'Artist A', trackName: 'Song A', msPlayed: 180000 },
      ]),
    ])

    expect(plays).toHaveLength(2)
    expect(report.duplicatesRemoved).toBe(1)
    expect(report.accountRowsSuperseded).toBe(1)
  })

  it('detects history by content when the file was renamed', () => {
    const { plays } = parseHistoryFiles([jsonFile('history.json', [extendedRow()])])
    expect(plays).toHaveLength(1)
  })

  it('explains when no history files are present', () => {
    expect(() => parseHistoryFiles([jsonFile('Playlist1.json', { playlists: [] })])).toThrow(
      /No Spotify streaming history/,
    )
  })

  it('merges later imports without duplicating streams', () => {
    const first = parseHistoryFiles([jsonFile('Streaming_History_Audio_0.json', [extendedRow()])]).plays
    const second = parseHistoryFiles([
      jsonFile('Streaming_History_Audio_0.json', [extendedRow(), extendedRow({ ts: '2022-01-01T00:00:00Z' })]),
    ]).plays
    const merged = mergePlays(first, second)
    expect(merged.plays).toHaveLength(2)
    expect(merged.duplicatesRemoved).toBe(1)
  })
})

describe('statistics', () => {
  const plays: Play[] = [
    play({ endedAt: new Date(2020, 2, 1).getTime(), artistName: 'Alpha', trackName: 'One', trackUri: 'spotify:track:1' }),
    play({ endedAt: new Date(2020, 2, 2).getTime(), artistName: 'Alpha', trackName: 'One', trackUri: 'spotify:track:1' }),
    play({ endedAt: new Date(2020, 3, 2).getTime(), artistName: 'Beta', trackName: 'Two', trackUri: 'spotify:track:2' }),
    play({
      endedAt: new Date(2020, 3, 3).getTime(),
      artistName: 'Gamma',
      trackName: 'Skipped',
      trackUri: 'spotify:track:3',
      msPlayed: 5_000,
    }),
    play({ endedAt: new Date(2021, 6, 1).getTime(), artistName: 'Beta', trackName: 'Two', trackUri: 'spotify:track:2' }),
    play({ endedAt: new Date(2021, 6, 2).getTime(), artistName: 'Beta', trackName: 'Three', trackUri: 'spotify:track:4' }),
    play({ endedAt: new Date(2021, 6, 3).getTime(), artistName: 'Delta', trackName: 'Four', trackUri: 'spotify:track:5' }),
  ]

  it('ranks each year by plays of at least 30 seconds', () => {
    const years = summarizeYears(plays)
    expect(years.map((year) => year.year)).toEqual([2020, 2021])
    expect(years[0].topArtists.map((item) => [item.name, item.plays])).toEqual([
      ['Alpha', 2],
      ['Beta', 1],
    ])
    expect(years[0].plays).toBe(3)
    expect(years[0].streams).toBe(4)
    expect(years[0].msPlayed).toBe(605_000)
    expect(years[0].uniqueArtists).toBe(2)
  })

  it('compares shared and unique artists between years', () => {
    const comparison = compareYears(plays, 2020, 2021)!
    expect(comparison.sharedArtists.map((item) => item.name)).toEqual(['Beta'])
    expect(comparison.sharedArtists[0]).toMatchObject({ fromRank: 2, toRank: 1 })
    expect(comparison.artistsOnlyInFrom.map((item) => item.name)).toEqual(['Alpha'])
    expect(comparison.artistsOnlyInTo.map((item) => item.name)).toEqual(['Delta'])
    expect(comparison.tracksOnlyInTo.map((item) => item.name).sort()).toEqual(['Four', 'Three'])
  })

  it('builds artist journeys with first play and peak year', () => {
    const journeys = buildJourneys(plays, 'artist')
    const beta = journeys.find((journey) => journey.name === 'Beta')!
    expect(beta.plays).toBe(3)
    expect(beta.peakYear).toBe(2021)
    expect(beta.years.map((point) => [point.year, point.plays])).toEqual([
      [2020, 1],
      [2021, 2],
    ])
    expect(journeys.some((journey) => journey.name === 'Gamma')).toBe(false)
  })

  it('creates demo history spanning several years', () => {
    const years = summarizeYears(createDemoPlays())
    expect(years.length).toBe(9)
    expect(years[0].topArtists[0].name).toBe('Harbor Lights')
  })
})
