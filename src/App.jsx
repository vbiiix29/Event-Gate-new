import { useState } from 'react'
import Topbar from './components/Topbar'
import Footer from './components/Footer'
import Home from './pages/Home'
import BookingStatus from './pages/BookingStatus'
import Admin from './pages/Admin'
import { eventConfig } from './data/event'

export default function App() {
  const [page, setPage] = useState('home')
  // Intentionally in-memory only: refresh clears demo bookings.
  const [bookings, setBookings] = useState([])
  return <div className="app-shell"><Topbar page={page} setPage={setPage} brandName={eventConfig.brandName}/>
    {page === 'home' && <Home bookings={bookings} setBookings={setBookings} setPage={setPage}/>}
    {page === 'status' && <BookingStatus bookings={bookings}/>}
    {page === 'admin' && <Admin bookings={bookings} setBookings={setBookings}/>}
    <Footer brandName={eventConfig.brandName}/>
  </div>
}
