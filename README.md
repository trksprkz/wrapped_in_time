# Years in Music

Ever get your music app's yearly recap and wanted things for previous years? Now you can.

Compare how your music listening changed from year to year. Spotify import is available now. YouTube Music and Apple Music are shown as coming soon.

The app runs entirely in the browser. Uploaded files are read on the device, IP addresses and device details are discarded, and the imported music streams are stored only in the browser's IndexedDB.

Try it live at [trksprkz.github.io/wrapped_in_time](https://trksprkz.github.io/wrapped_in_time/).

## Run locally

```sh
npm install
npm run dev
```

Other commands:

```sh
npm test
npm run build
npm run lint
```

## Getting Spotify history

1. Open [spotify.com/account/privacy](https://www.spotify.com/account/privacy/).
2. Under **Download your data**, request **Extended streaming history**.
3. Confirm the request from Spotify's email.
4. Upload the downloaded ZIP on the site.

The shorter account-data export (`StreamingHistory_music_*.json`) is also accepted and covers about the past year.

## Artwork

Images on the year and compare pages are off until a visitor turns them on. No API key or sign-in is needed.

- Artist photos come from [Wikidata](https://www.wikidata.org/) and [Wikimedia Commons](https://commons.wikimedia.org/). Credits and licenses are listed under **Photo credits**.
- Album covers come from Spotify's public [oEmbed API](https://developer.spotify.com/documentation/embeds/reference/oembed). When an artist has no photo, one of their album covers is shown instead.

## Calculation

- A stream counts as a play when it lasted at least 30 seconds.
- Listening time includes all music streams.
- Years follow the browser's time zone.
- Podcasts, audiobooks, and videos are left out of music rankings.
- Rankings are calculated from the uploaded history and can differ from Spotify's official yearly recap.

Years in Music is independent and is not affiliated with Spotify.
