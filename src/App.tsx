import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import { Layout } from './components/Layout'
import { Compare } from './pages/Compare'
import { Data } from './pages/Data'
import { Home } from './pages/Home'
import { ArtistDetail, Artists, SongDetail, Songs } from './pages/Journeys'
import { Timeline } from './pages/Timeline'
import { Year } from './pages/Year'
import { HistoryProvider } from './state/HistoryContext'

export default function App() {
  return (
    <HistoryProvider>
      <HashRouter>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<Home />} />
            <Route path="timeline" element={<Timeline />} />
            <Route path="year/:year" element={<Year />} />
            <Route path="compare" element={<Compare />} />
            <Route path="artists" element={<Artists />} />
            <Route path="artists/:id" element={<ArtistDetail />} />
            <Route path="songs" element={<Songs />} />
            <Route path="songs/:id" element={<SongDetail />} />
            <Route path="data" element={<Data />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </HashRouter>
    </HistoryProvider>
  )
}
