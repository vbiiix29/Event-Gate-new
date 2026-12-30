
import { LayoutDashboard, Menu, X } from 'lucide-react'
import { useState } from 'react'
import Brand from './Brand'

export default function Topbar({ page, setPage, brandName }) {
  const [open, setOpen] = useState(false)

  const go = next => {
    setPage(next)
    setOpen(false)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  return (
    <header className="topbar">
      <div className="topbar-inner">
        <button className="brand-button" onClick={() => go('home')}>
          <Brand name={brandName} />
        </button>

        <button
          className="mobile-menu"
          onClick={() => setOpen(!open)}
          aria-label="Toggle menu"
        >
          {open ? <X /> : <Menu />}
        </button>

        <nav className={open ? 'nav-links open' : 'nav-links'}>
          <button
            className={page === 'home' ? 'nav-link active' : 'nav-link'}
            onClick={() => go('home')}
          >
            Discover
          </button>

          <button
            className={page === 'status' ? 'nav-link active' : 'nav-link'}
            onClick={() => go('status')}
          >
            Booking Status
          </button>

          <button className="nav-admin" onClick={() => go('admin')}>
            <LayoutDashboard size={16} />
            Admin
          </button>
        </nav>
      </div>
    </header>
  )
}
