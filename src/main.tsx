import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { getArtworkState } from './lib/artwork'

// Restores the route after a Spotify sign-in before the router reads it.
getArtworkState()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
