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

## Spotify artwork

Artwork on the year and compare pages is off until a visitor turns it on. Album covers load through Spotify's public oEmbed API. Artist photos need the Spotify Web API, using Authorization Code with PKCE, so no client secret is used.

**If you fork or download this project, you need your own Spotify Client ID to load artist photos.** This repository does not include one. Get yours by creating an app with the [Spotify Web API](https://developer.spotify.com/documentation/web-api). Album covers work without a Client ID.

1. Create an app in the [Spotify Developer Dashboard](https://developer.spotify.com/dashboard) and enable the Web API.
2. Add `http://127.0.0.1:5173/` as a redirect URI. If you host your own copy, also add its URL, such as `https://<your-username>.github.io/wrapped_in_time/`.
3. Locally, copy `.env.example` to `.env.local`, set `VITE_SPOTIFY_CLIENT_ID`, and run `npm run dev -- --host 127.0.0.1`.
4. For GitHub Pages, add a repository secret named `VITE_SPOTIFY_CLIENT_ID` under Settings → Secrets and variables → Actions → Secrets, then rerun the deploy workflow. Use only the Client ID. The built site includes this value, so never store the Client Secret there.

Without a configured Client ID, visitors can enter their own. A personal Spotify developer app only works for its owner and the few users on its allowlist.

## Calculation

- A stream counts as a play when it lasted at least 30 seconds.
- Listening time includes all music streams.
- Years follow the browser's time zone.
- Podcasts, audiobooks, and videos are left out of music rankings.
- Rankings are calculated from the uploaded history and can differ from Spotify's official yearly recap.

Years in Music is independent and is not affiliated with Spotify.
