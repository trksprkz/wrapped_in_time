import { useEffect } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { useHistory } from '../state/HistoryContext'

const links = [
  { to: '/timeline', label: 'Timeline' },
  { to: '/compare', label: 'Compare' },
  { to: '/artists', label: 'Artists' },
  { to: '/songs', label: 'Songs' },
  { to: '/data', label: 'Data' },
]

export function Layout() {
  const { history, storageError } = useHistory()
  const location = useLocation()
  const hasData = history.plays.length > 0

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [location.pathname])

  return (
    <div className="app-shell">
      <header className="site-header">
        <NavLink to="/" className="brand" aria-label="Years in Music home">
          <span className="brand-mark" aria-hidden="true">
            <i />
            <i />
            <i />
            <i />
          </span>
          <span>Years in Music</span>
        </NavLink>
        {hasData && (
          <nav className="site-nav" aria-label="Main">
            {links.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                className={({ isActive }) =>
                  isActive ||
                  (link.to === '/timeline' && location.pathname.startsWith('/year')) ||
                  (link.to === '/artists' && location.pathname.startsWith('/artists/')) ||
                  (link.to === '/songs' && location.pathname.startsWith('/songs/'))
                    ? 'active'
                    : undefined
                }
              >
                {link.label}
              </NavLink>
            ))}
          </nav>
        )}
      </header>

      {history.isDemo && hasData && (
        <div className="banner" role="status">
          You are viewing fictional demo history.{' '}
          <NavLink to="/data">Import your own export</NavLink> to replace it.
        </div>
      )}
      {storageError && (
        <div className="banner banner-warning" role="status">
          {storageError}
        </div>
      )}

      <main className="site-main">
        <Outlet />
      </main>

      <footer className="site-footer">
        <p>
          Years in Music calculates its own statistics from the listening history you upload. Rankings can differ
          from Spotify’s official yearly recap. This site is independent and is not affiliated with Spotify.
        </p>
      </footer>
    </div>
  )
}
