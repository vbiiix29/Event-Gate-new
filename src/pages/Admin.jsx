
import { useEffect, useMemo, useState } from 'react'
import {
  Activity, Check, CircleDollarSign, Clock3, Search, Ticket,
  X, Upload, FileSpreadsheet, Download, MessageCircle, ShieldCheck,
  Settings, Tag, RefreshCw, RotateCcw
} from 'lucide-react'
import * as XLSX from 'xlsx'
import QRCode from 'qrcode'
import { formatINR, eventConfig } from '../data/event'
import { supabase } from '../supabase'
import AdminSettings from './AdminSettings'
import AdminCoupons from './AdminCoupons'
import AdminGuards from './AdminGuards'

export default function Admin({ bookings, setBookings, onLogout }) {
  const [adminTab, setAdminTab] = useState('bookings')
  const [liveConfig, setLiveConfig] = useState(eventConfig)
  const [query, setQuery] = useState('')
  const [tab, setTab] = useState('all')
  const [selected, setSelected] = useState(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [proofUrl, setProofUrl] = useState('')
  const [proofLoading, setProofLoading] = useState(false)
  const [proofError, setProofError] = useState('')
  const [ticketFile, setTicketFile] = useState(null)
  const [ticketRows, setTicketRows] = useState([])
  const [ticketError, setTicketError] = useState('')
  const [ticketMessage, setTicketMessage] = useState('')
  const [ticketLoading, setTicketLoading] = useState(false)
  const [approvedTicket, setApprovedTicket] = useState(null)
  const [ticketActionLoading, setTicketActionLoading] = useState(false)

  // Ticket management state
  const [ticketRecords, setTicketRecords] = useState([])
  const [ticketRecordsLoading, setTicketRecordsLoading] = useState(false)
  const [ticketRecordsError, setTicketRecordsError] = useState('')
  const [ticketSearch, setTicketSearch] = useState('')
  const [ticketFilter, setTicketFilter] = useState('all')
  const [selectedInventoryTicket, setSelectedInventoryTicket] = useState(null)
  const [resetReason, setResetReason] = useState('')
  const [resetLoading, setResetLoading] = useState(false)
  const [resetError, setResetError] = useState('')
  const [resetMessage, setResetMessage] = useState('')

  useEffect(() => {
    let active = true

    const loadEventSettings = async () => {
      const { data, error } = await supabase
        .from('event_site_settings')
        .select('published_config')
        .eq('id', 1)
        .maybeSingle()

      if (active && !error && data?.published_config) {
        setLiveConfig({
          ...eventConfig,
          ...data.published_config
        })
      }
    }

    loadEventSettings()
    return () => { active = false }
  }, [])

  useEffect(() => {
    let active = true

    const loadProof = async () => {
      setProofUrl('')
      setProofError('')

      if (!selected?.proofFilePath) return

      setProofLoading(true)

      const { data, error } = await supabase.storage
        .from('payment-proofs')
        .createSignedUrl(selected.proofFilePath, 300)

      if (!active) return

      if (error) {
        setProofError(error.message || 'Unable to load screenshot.')
      } else {
        setProofUrl(data.signedUrl)
      }

      setProofLoading(false)
    }

    loadProof()
    return () => { active = false }
  }, [selected])

  const getStatus = status =>
    String(status || '').trim().toLowerCase()

  const getItems = booking => {
    if (Array.isArray(booking?.items) && booking.items.length) {
      return booking.items
    }

    const packageName = booking?.packageName || 'Package'
    const packageId = String(booking?.packageId || '').toLowerCase()
    const groupSize = Number(booking?.groupSize || 0)

    let peopleCount = 1
    if (packageId === 'couple') peopleCount = 2
    else if (packageId === 'family') peopleCount = 4
    else if (packageId === 'group') peopleCount = groupSize || 1

    return [{
      packageId: booking?.packageId || '',
      packageName,
      quantity: 1,
      peopleCount,
      unitPrice: Number(booking?.originalAmount ?? booking?.amount ?? 0),
      lineTotal: Number(booking?.originalAmount ?? booking?.amount ?? 0)
    }]
  }

  const getTotalPeople = booking =>
    Number(booking?.totalPeople) ||
    getItems(booking).reduce(
      (sum, item) => sum + Number(item.peopleCount || 0),
      0
    )

  const getPackageSummary = booking =>
    getItems(booking)
      .map(item => `${item.packageName} × ${item.quantity}`)
      .join(' + ')

  const filtered = useMemo(
    () =>
      bookings.filter(
        b =>
          (tab === 'all' || getStatus(b.status).startsWith(tab)) &&
          `${b.name} ${b.id} ${b.phone}`
            .toLowerCase()
            .includes(query.toLowerCase())
      ),
    [bookings, query, tab]
  )

  // Load ticket inventory through the secure admin-only RPC.
  const loadTicketManagement = async () => {
    setTicketRecordsLoading(true)
    setTicketRecordsError('')
    setResetMessage('')

    try {
      const { data, error: dbError } = await supabase.rpc(
        'admin_get_ticket_management'
      )

      if (dbError) throw dbError

      if (!Array.isArray(data)) {
        throw new Error('Unexpected ticket dashboard response.')
      }

      setTicketRecords(data)
    } catch (err) {
      setTicketRecordsError(
        err.message || 'Unable to load ticket management data.'
      )
    } finally {
      setTicketRecordsLoading(false)
    }
  }

  useEffect(() => {
    if (adminTab === 'tickets') {
      loadTicketManagement()
    }
  }, [adminTab])

  const filteredTickets = useMemo(() => {
    const search = ticketSearch.trim().toLowerCase()

    return ticketRecords.filter(ticket => {
      const status = getStatus(ticket.status)
      const isUsed = status === 'used' || Boolean(ticket.used_at)

      const matchesFilter =
        ticketFilter === 'all' ||
        (ticketFilter === 'used' && isUsed) ||
        (ticketFilter === 'unused' && !isUsed)

      const matchesSearch =
        !search ||
        [
          ticket.ticket_id,
          ticket.booking_reference,
          ticket.customer_name,
          ticket.phone,
          ticket.guard_name
        ].join(' ').toLowerCase().includes(search)

      return matchesFilter && matchesSearch
    })
  }, [ticketRecords, ticketFilter, ticketSearch])

  const usedTicketCount = ticketRecords.filter(
    t => getStatus(t.status) === 'used' || Boolean(t.used_at)
  ).length

  const unusedTicketCount = ticketRecords.length - usedTicketCount

  const openReview = async booking => {
    setError('')
    setApprovedTicket(null)

    if (getStatus(booking.status) === 'rejected') {
      const { data, error: dbError } = await supabase
        .from('bookings')
        .select('secondary_verified_at, rejection_reason')
        .eq('booking_reference', booking.id)
        .maybeSingle()

      if (dbError) {
        setError(dbError.message)
        return
      }

      setSelected({
        ...booking,
        secondaryVerifiedAt: data?.secondary_verified_at || null,
        rejectionReason: data?.rejection_reason || null
      })
    } else {
      setSelected(booking)
    }
  }

  const rejectBooking = async () => {
    if (!selected || saving) return

    const reason = window.prompt(
      'Enter the reason for rejecting this booking:'
    )

    if (reason === null) return

    if (!reason.trim()) {
      setError('Please enter a rejection reason.')
      return
    }

    setSaving(true)
    setError('')

    try {
      const { error: dbError } = await supabase.rpc(
        'admin_reject_booking',
        {
          p_reference: selected.id,
          p_reason: reason.trim()
        }
      )

      if (dbError) throw dbError

      setBookings(old =>
        old.map(b =>
          b.id === selected.id
            ? { ...b, status: 'Rejected' }
            : b
        )
      )

      setSelected(null)
      alert('Booking rejected. Reason saved.')
    } catch (err) {
      setError(err.message || 'Unable to reject booking.')
    } finally {
      setSaving(false)
    }
  }

  const secondaryVerify = async () => {
    if (!selected || saving) return

    const notes = window.prompt(
      'Enter secondary verification notes (payment screenshot and UTR rechecked):'
    )

    if (notes === null) return

    if (!notes.trim()) {
      setError('Please enter verification notes.')
      return
    }

    setSaving(true)
    setError('')

    try {
      const { error: dbError } = await supabase.rpc(
        'admin_secondary_verify_booking',
        {
          p_reference: selected.id,
          p_notes: notes.trim()
        }
      )

      if (dbError) throw dbError

      setSelected(old => ({
        ...old,
        secondaryVerifiedAt: new Date().toISOString()
      }))

      alert('Secondary verification completed. You can now approve this booking.')
    } catch (err) {
      setError(err.message || 'Secondary verification failed.')
    } finally {
      setSaving(false)
    }
  }

  const makeTicketDetails = (booking, ticketId, qrPayload) => ({
    name: booking.name || '',
    phone: booking.phone || '',
    packageName: getPackageSummary(booking),
    items: getItems(booking),
    totalPeople: getTotalPeople(booking),
    bookingReference: booking.id,
    ticketId,
    qrPayload
  })

  const loadAssignedTicket = async booking => {
    if (!booking || ticketActionLoading) return

    setTicketActionLoading(true)
    setError('')

    try {
      const { data, error: dbError } = await supabase
        .from('ticket_inventory')
        .select('ticket_id, qr_payload')
        .ilike('booking_reference', booking.id)
        .maybeSingle()

      if (dbError) throw dbError

      if (!data?.ticket_id || !data?.qr_payload) {
        throw new Error('No assigned ticket or QR details found.')
      }

      setApprovedTicket(
        makeTicketDetails(booking, data.ticket_id, data.qr_payload)
      )
    } catch (err) {
      setError(err.message || 'Unable to load assigned ticket.')
    } finally {
      setTicketActionLoading(false)
    }
  }

  const updateStatus = async (id, status) => {
    setSaving(true)
    setError('')
    setApprovedTicket(null)

    try {
      if (status === 'Approved') {
        const booking = bookings.find(b => b.id === id) || selected

        const { data, error: dbError } = await supabase.rpc(
          'admin_approve_booking_with_ticket',
          { p_reference: id }
        )

        if (dbError) throw dbError

        if (!data?.ticket_id || !data?.qr_payload) {
          throw new Error('Ticket details were not returned.')
        }

        setBookings(old =>
          old.map(b =>
            b.id === id ? { ...b, status: 'Approved' } : b
          )
        )

        setApprovedTicket(
          makeTicketDetails(booking || {}, data.ticket_id, data.qr_payload)
        )

        setSelected(null)
      }
    } catch (err) {
      setError(err.message || 'Unable to update booking.')
    } finally {
      setSaving(false)
    }
  }

  const createTicketImage = async ticket => {
    const qrImage = await QRCode.toDataURL(ticket.qrPayload, {
      width: 420,
      margin: 2,
      errorCorrectionLevel: 'M'
    })

    const canvas = document.createElement('canvas')
    canvas.width = 1200
    canvas.height = 1650

    const ctx = canvas.getContext('2d')

    ctx.fillStyle = '#101827'
    ctx.fillRect(0, 0, 1200, 1650)

    ctx.fillStyle = liveConfig.accent || '#70e1ff'
    ctx.fillRect(0, 0, 1200, 18)

    ctx.fillStyle = '#ffffff'
    ctx.textAlign = 'center'
    ctx.font = 'bold 42px Arial'
    ctx.fillText(liveConfig.brandName || '', 600, 85)

    ctx.font = 'bold 64px Arial'
    ctx.fillText(liveConfig.eventName || '', 600, 175, 1080)

    ctx.font = '30px Arial'
    ctx.fillStyle = '#b9c6d8'
    ctx.fillText(liveConfig.date || '', 600, 240)
    ctx.fillText(liveConfig.time || '', 600, 285)

    ctx.font = '28px Arial'
    ctx.fillText(liveConfig.venue || '', 600, 335, 1080)

    ctx.fillStyle = '#ffffff'
    ctx.fillRect(75, 375, 1050, 2)

    ctx.textAlign = 'left'
    ctx.fillStyle = '#b9c6d8'
    ctx.font = '24px Arial'
    ctx.fillText('CUSTOMER', 110, 435)
    ctx.fillText('BOOKING REFERENCE', 110, 535)
    ctx.fillText('PHYSICAL TICKET ID', 110, 635)

    ctx.fillStyle = '#ffffff'
    ctx.font = 'bold 34px Arial'
    ctx.fillText(ticket.name || '', 110, 480, 980)
    ctx.fillText(ticket.bookingReference || '', 110, 580, 980)
    ctx.fillText(ticket.ticketId || '', 110, 680, 980)

    ctx.fillStyle = '#b9c6d8'
    ctx.font = 'bold 25px Arial'
    ctx.fillText('PACKAGE BREAKDOWN', 110, 745)

    let y = 795
    ctx.fillStyle = '#ffffff'
    ctx.font = '25px Arial'

    for (const item of ticket.items || []) {
      const line = `${item.packageName}  x${item.quantity}  |  ${item.peopleCount} people`
      ctx.fillText(line, 110, y, 980)
      y += 42
    }

    ctx.fillStyle = '#70e1ff'
    ctx.font = 'bold 28px Arial'
    ctx.fillText(`TOTAL PEOPLE: ${ticket.totalPeople}`, 110, y + 5)

    const qr = new Image()

    await new Promise((resolve, reject) => {
      qr.onload = resolve
      qr.onerror = reject
      qr.src = qrImage
    })

    ctx.fillStyle = '#ffffff'
    ctx.fillRect(370, 1100, 460, 460)
    ctx.drawImage(qr, 390, 1120, 420, 420)

    ctx.textAlign = 'center'
    ctx.fillStyle = '#b9c6d8'
    ctx.font = '24px Arial'
    ctx.fillText('Present this ticket QR at the entry gate', 600, 1600)

    return new Promise(resolve => {
      canvas.toBlob(resolve, 'image/png')
    })
  }

  const downloadTicket = async () => {
    if (!approvedTicket || ticketActionLoading) return

    setTicketActionLoading(true)

    try {
      const blob = await createTicketImage(approvedTicket)

      if (!blob) throw new Error('Unable to create ticket image.')

      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')

      link.href = url
      link.download = `Ticket-${approvedTicket.ticketId}.png`
      link.click()

      setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (err) {
      alert(err.message || 'Ticket download failed.')
    } finally {
      setTicketActionLoading(false)
    }
  }

  const openWhatsAppMessage = () => {
    if (!approvedTicket) return

    let phone = String(approvedTicket.phone || '').replace(/\D/g, '')
    if (phone.length === 10) phone = '91' + phone

    const packageLines = (approvedTicket.items || [])
      .map(item =>
        `• ${item.packageName} × ${item.quantity} (${item.peopleCount} people)`
      )
      .join('\n')

    const message =
      `Hello ${approvedTicket.name}, your booking is confirmed!\n\n` +
      `Event: ${liveConfig.eventName || ''}\n` +
      `Date: ${liveConfig.date || ''}\n` +
      `Time: ${liveConfig.time || ''}\n` +
      `Venue: ${liveConfig.venue || ''}\n\n` +
      `Package breakdown:\n${packageLines}\n` +
      `Total people: ${approvedTicket.totalPeople}\n\n` +
      `Booking Reference: ${approvedTicket.bookingReference}\n` +
      `Ticket ID: ${approvedTicket.ticketId}\n\n` +
      `Please find your event ticket attached.`

    window.open(
      `https://wa.me/${phone}?text=${encodeURIComponent(message)}`,
      '_blank'
    )
  }

  const handleTicketFile = async file => {
    setTicketFile(file || null)
    setTicketRows([])
    setTicketError('')
    setTicketMessage('')

    if (!file) return

    if (!/\.(csv|xlsx|xls)$/i.test(file.name)) {
      setTicketError('Please select a CSV or Excel file.')
      return
    }

    try {
      const buffer = await file.arrayBuffer()
      const workbook = XLSX.read(buffer, { type: 'array' })
      const sheet = workbook.Sheets[workbook.SheetNames[0]]

      if (!sheet) throw new Error('No worksheet found.')

      const rawRows = XLSX.utils.sheet_to_json(sheet, {
        defval: '',
        raw: false
      })

      if (!rawRows.length) throw new Error('The file is empty.')

      const rows = rawRows.map(row => {
        const normalized = {}

        Object.keys(row).forEach(key => {
          normalized[key.trim().toLowerCase()] =
            String(row[key] ?? '').trim()
        })

        return {
          ticket_id: normalized.ticket_id || '',
          qr_payload: normalized.qr_payload || ''
        }
      })

      const invalidRow = rows.findIndex(
        row => !row.ticket_id || !row.qr_payload
      )

      if (invalidRow !== -1) {
        throw new Error(
          `Row ${invalidRow + 2} is missing ticket_id or qr_payload.`
        )
      }

      if (rows.length > 10000) {
        throw new Error('Maximum 10,000 tickets per upload.')
      }

      const ids = rows.map(row => row.ticket_id.toUpperCase())
      const payloads = rows.map(row => row.qr_payload)

      if (new Set(ids).size !== ids.length) {
        throw new Error('Duplicate ticket IDs found in this file.')
      }

      if (new Set(payloads).size !== payloads.length) {
        throw new Error('Duplicate QR payloads found in this file.')
      }

      setTicketRows(rows)
    } catch (err) {
      setTicketError(err.message || 'Unable to read file.')
    }
  }

  const uploadTickets = async () => {
    if (!ticketRows.length || !ticketFile || ticketLoading) return

    setTicketLoading(true)
    setTicketError('')
    setTicketMessage('')

    try {
      const { data, error: rpcError } = await supabase.rpc(
        'admin_import_physical_tickets',
        {
          p_tickets: ticketRows,
          p_upload_batch: ticketFile.name
        }
      )

      if (rpcError) throw rpcError

      setTicketMessage(
        `Upload complete. ${data.inserted} tickets added, ${data.duplicates} duplicates skipped, out of ${data.total} rows.`
      )

      setTicketRows([])
      setTicketFile(null)

      const input = document.getElementById('physical-ticket-file')
      if (input) input.value = ''

      if (adminTab === 'tickets') loadTicketManagement()
    } catch (err) {
      setTicketError(err.message || 'Ticket upload failed.')
    } finally {
      setTicketLoading(false)
    }
  }

  // Reset a used ticket through the admin-only RPC.
  const resetUsedTicket = async () => {
    if (!selectedInventoryTicket || resetLoading) return

    if (resetReason.trim().length < 5) {
      setResetError('Enter a reason of at least 5 characters.')
      return
    }

    const confirmed = window.confirm(
      `Reset ticket ${selectedInventoryTicket.ticket_id}?\n\n` +
      'This will allow the ticket to be scanned again. ' +
      'Previous scan history will remain preserved.'
    )

    if (!confirmed) return

    setResetLoading(true)
    setResetError('')
    setResetMessage('')

    try {
      const { data, error: rpcError } = await supabase.rpc(
        'admin_reset_used_ticket',
        {
          p_ticket_id: selectedInventoryTicket.ticket_id,
          p_reason: resetReason.trim()
        }
      )

      if (rpcError) throw rpcError
      if (!data?.success) {
        throw new Error(data?.message || 'Ticket reset was not confirmed.')
      }

      setResetMessage(
        `Ticket ${data.ticket_id} has been reset successfully.`
      )
      setResetReason('')
      setSelectedInventoryTicket(null)

      await loadTicketManagement()
    } catch (err) {
      setResetError(err.message || 'Unable to reset ticket.')
    } finally {
      setResetLoading(false)
    }
  }

  const pending = bookings.filter(
    b => getStatus(b.status) === 'pending verification'
  ).length

  const approved = bookings.filter(
    b => getStatus(b.status) === 'approved'
  ).length

  const revenue = bookings
    .filter(b => getStatus(b.status) === 'approved')
    .reduce((sum, b) => sum + Number(b.amount || 0), 0)

  const rejected = bookings.filter(
    b => getStatus(b.status) === 'rejected'
  ).length

  if (
    adminTab === 'settings' ||
    adminTab === 'coupons' ||
    adminTab === 'guards'
  ) {
    return (
      <main className="admin-page">
        <button
          className="button button-quiet"
          onClick={() => setAdminTab('bookings')}
          style={{ marginBottom: '18px' }}
        >
          ← Back to Admin Dashboard
        </button>

        {adminTab === 'settings'
          ? <AdminSettings />
          : adminTab === 'coupons'
            ? <AdminCoupons />
            : <AdminGuards />}
      </main>
    )
  }

  return (
    <main className="admin-page">
      <div className="admin-header">
        <button className="button button-quiet" onClick={onLogout}>
          Logout
        </button>

        <div>
          <span className="eyebrow">EVENT CONTROL CENTRE</span>
          <h1>Overview<span>.</span></h1>
          <p>Manage bookings, tickets and event operations.</p>
        </div>

        <div className="admin-badge">
          <Activity size={16} /> ADMIN PANEL
        </div>
      </div>

      <div style={{
        display: 'flex',
        gap: '10px',
        flexWrap: 'wrap',
        marginBottom: '24px'
      }}>
        <button
          className={`button ${adminTab === 'bookings' ? 'button-primary' : 'button-quiet'}`}
          onClick={() => setAdminTab('bookings')}
        >
          <Ticket size={16} /> Bookings Dashboard
        </button>

        <button
          className={`button ${adminTab === 'tickets' ? 'button-primary' : 'button-quiet'}`}
          onClick={() => setAdminTab('tickets')}
        >
          <ShieldCheck size={16} /> Ticket Management
        </button>

        <button
          className="button button-quiet"
          onClick={() => setAdminTab('settings')}
        >
          <Settings size={16} /> Website Customization
        </button>

        <button
          className="button button-quiet"
          onClick={() => setAdminTab('coupons')}
        >
          <Tag size={16} /> Coupon Management
        </button>

        <button
          className="button button-quiet"
          onClick={() => setAdminTab('guards')}
        >
          <ShieldCheck size={16} /> Guard Management
        </button>
      </div>

      {adminTab === 'tickets' ? (
        <>
          <section className="metric-grid">
            <div className="metric-card">
              <span><Ticket /> Total tickets</span>
              <strong>{ticketRecords.length}</strong>
              <small>Physical ticket inventory</small>
            </div>

            <div className="metric-card">
              <span><Check /> Used tickets</span>
              <strong>{usedTicketCount}</strong>
              <small>Scanned at the gate</small>
            </div>

            <div className="metric-card">
              <span><Clock3 /> Unused tickets</span>
              <strong>{unusedTicketCount}</strong>
              <small>Not currently checked in</small>
            </div>
          </section>

          {resetMessage && (
            <p className="form-success">{resetMessage}</p>
          )}

          <section className="admin-table-card">
            <div className="table-heading">
              <div>
                <h2><ShieldCheck size={20} /> Ticket Management</h2>
                <p>Monitor ticket usage, customer details and gate check-ins.</p>
              </div>

              <button
                className="button button-quiet"
                onClick={loadTicketManagement}
                disabled={ticketRecordsLoading}
              >
                <RefreshCw size={16} />
                {ticketRecordsLoading ? 'Refreshing...' : 'Refresh'}
              </button>
            </div>

            <label className="search-box" style={{ margin: '16px 0' }}>
              <Search size={16} />
              <input
                value={ticketSearch}
                onChange={e => setTicketSearch(e.target.value)}
                placeholder="Search ticket, customer, phone or booking ID"
              />
            </label>

            <div className="table-tabs">
              <button
                className={ticketFilter === 'all' ? 'active' : ''}
                onClick={() => setTicketFilter('all')}
              >
                All ({ticketRecords.length})
              </button>
              <button
                className={ticketFilter === 'used' ? 'active' : ''}
                onClick={() => setTicketFilter('used')}
              >
                Used ({usedTicketCount})
              </button>
              <button
                className={ticketFilter === 'unused' ? 'active' : ''}
                onClick={() => setTicketFilter('unused')}
              >
                Unused ({unusedTicketCount})
              </button>
            </div>

            {ticketRecordsError && (
              <p className="form-error">{ticketRecordsError}</p>
            )}

            {ticketRecordsLoading ? (
              <div className="empty-state">
                <RefreshCw size={24} />
                <b>Loading ticket records...</b>
              </div>
            ) : filteredTickets.length ? (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Ticket ID</th>
                      <th>Customer</th>
                      <th>Booking reference</th>
                      <th>People</th>
                      <th>Status</th>
                      <th>Last check-in</th>
                      <th></th>
                    </tr>
                  </thead>

                  <tbody>
                    {filteredTickets.map(ticket => {
                      const isUsed =
                        getStatus(ticket.status) === 'used' ||
                        Boolean(ticket.used_at)

                      const latestCheckin =
                        Array.isArray(ticket.checkins) &&
                        ticket.checkins.length
                          ? ticket.checkins[0]
                          : null

                      return (
                        <tr key={ticket.ticket_id}>
                          <td className="mono">
                            <b>{ticket.ticket_id}</b>
                          </td>
                          <td>
                            <b>{ticket.customer_name || 'Not assigned'}</b>
                            <small>{ticket.phone || ''}</small>
                          </td>
                          <td className="mono">
                            {ticket.booking_reference || '—'}
                          </td>
                          <td>{ticket.total_people || 0}</td>
                          <td>
                            <span className={`status-pill ${isUsed ? 'approved' : 'pending'}`}>
                              {isUsed ? 'Used' : 'Unused'}
                            </span>
                          </td>
                          <td>
                            {latestCheckin
                              ? new Date(latestCheckin.checked_in_at).toLocaleString()
                              : '—'}
                          </td>
                          <td>
                            <button
                              className="table-action"
                              onClick={() => {
                                setSelectedInventoryTicket(ticket)
                                setResetReason('')
                                setResetError('')
                              }}
                            >
                              Details
                            </button>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="empty-state">
                <Ticket size={28} />
                <b>No ticket records found</b>
                <span>Try another filter or search term.</span>
              </div>
            )}
          </section>

          {selectedInventoryTicket && (
            <div
              className="modal-backdrop"
              onClick={() => !resetLoading && setSelectedInventoryTicket(null)}
            >
              <div
                className="review-modal"
                onClick={e => e.stopPropagation()}
              >
                <div className="modal-top">
                  <div>
                    <span className="step-label">TICKET DETAILS</span>
                    <h2>{selectedInventoryTicket.ticket_id}</h2>
                  </div>

                  <button
                    className="icon-button"
                    disabled={resetLoading}
                    onClick={() => setSelectedInventoryTicket(null)}
                  >
                    <X />
                  </button>
                </div>

                <div className="review-details">
                  <div>
                    <small>Ticket status</small>
                    <b>
                      {getStatus(selectedInventoryTicket.status) === 'used' ||
                      selectedInventoryTicket.used_at
                        ? 'Used'
                        : 'Unused'}
                    </b>
                  </div>
                  <div>
                    <small>Customer</small>
                    <b>{selectedInventoryTicket.customer_name || 'Not assigned'}</b>
                  </div>
                  <div>
                    <small>Phone</small>
                    <b>{selectedInventoryTicket.phone || 'Not available'}</b>
                  </div>
                  <div>
                    <small>Booking reference</small>
                    <b>{selectedInventoryTicket.booking_reference || '—'}</b>
                  </div>
                  <div>
                    <small>Total people</small>
                    <b>{selectedInventoryTicket.total_people || 0}</b>
                  </div>
                  <div>
                    <small>Booking status</small>
                    <b>{selectedInventoryTicket.booking_status || 'Not assigned'}</b>
                  </div>
                  <div>
                    <small>Assigned at</small>
                    <b>
                      {selectedInventoryTicket.assigned_at
                        ? new Date(selectedInventoryTicket.assigned_at).toLocaleString()
                        : '—'}
                    </b>
                  </div>
                  <div>
                    <small>Used at</small>
                    <b>
                      {selectedInventoryTicket.used_at
                        ? new Date(selectedInventoryTicket.used_at).toLocaleString()
                        : '—'}
                    </b>
                  </div>
                </div>

                <div className="payment-proof">
                  <h3>Package breakdown</h3>

                  {Array.isArray(selectedInventoryTicket.items) &&
                  selectedInventoryTicket.items.length ? (
                    selectedInventoryTicket.items.map((item, index) => (
                      <div
                        key={`${item.package_id}-${index}`}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          gap: '12px',
                          padding: '9px 0',
                          borderBottom: '1px solid rgba(255,255,255,0.1)'
                        }}
                      >
                        <div>
                          <b>{item.package_name}</b>
                          <p style={{ margin: '4px 0' }}>
                            Quantity: {item.quantity} · People: {item.people_count}
                          </p>
                        </div>
                        <b>₹{formatINR(item.line_total)}</b>
                      </div>
                    ))
                  ) : (
                    <p>No package breakdown available for this booking.</p>
                  )}

                  <p style={{ marginTop: '12px' }}>
                    Total people: <b>{selectedInventoryTicket.total_people || 0}</b>
                  </p>
                </div>

                <div className="payment-proof">
                  <h3>Gate scan history</h3>

                  {Array.isArray(selectedInventoryTicket.checkins) &&
                  selectedInventoryTicket.checkins.length ? (
                    selectedInventoryTicket.checkins.map((scan, index) => (
                      <div
                        key={`${scan.checked_in_at}-${index}`}
                        style={{
                          padding: '10px 0',
                          borderBottom: '1px solid rgba(255,255,255,0.1)'
                        }}
                      >
                        <b>
                          {new Date(scan.checked_in_at).toLocaleString()}
                        </b>
                        <p style={{ margin: '5px 0' }}>
                          Guard: {scan.guard_name || 'Unknown'}
                          {scan.guard_code ? ` (${scan.guard_code})` : ''}
                        </p>
                      </div>
                    ))
                  ) : (
                    <p>No successful check-in recorded.</p>
                  )}
                </div>

                <div className="payment-proof">
                  <h3>Reset history</h3>

                  {Array.isArray(selectedInventoryTicket.reset_history) &&
                  selectedInventoryTicket.reset_history.length ? (
                    selectedInventoryTicket.reset_history.map((entry, index) => (
                      <div
                        key={`${entry.reset_at}-${index}`}
                        style={{
                          padding: '10px 0',
                          borderBottom: '1px solid rgba(255,255,255,0.1)'
                        }}
                      >
                        <b>{new Date(entry.reset_at).toLocaleString()}</b>
                        <p style={{ margin: '5px 0' }}>
                          Reason: {entry.reason}
                        </p>
                        <small>Admin user ID: {entry.reset_by}</small>
                      </div>
                    ))
                  ) : (
                    <p>No previous resets recorded.</p>
                  )}
                </div>

                {getStatus(selectedInventoryTicket.status) === 'used' &&
                  selectedInventoryTicket.used_at && (
                    <div className="payment-proof">
                      <h3><RotateCcw size={17} /> Reset used ticket</h3>
                      <p>
                        Only reset this ticket when a genuine customer issue
                        requires another entry attempt. Previous scan records
                        will remain in the database.
                      </p>

                      <label style={{ display: 'block', margin: '12px 0 6px' }}>
                        Reset reason (required)
                      </label>

                      <textarea
                        value={resetReason}
                        onChange={e => setResetReason(e.target.value)}
                        placeholder="Explain why this ticket needs to be reset..."
                        rows={3}
                        style={{ width: '100%' }}
                        disabled={resetLoading}
                      />

                      {resetError && (
                        <p className="form-error">{resetError}</p>
                      )}

                      <button
                        className="button button-primary"
                        style={{ marginTop: '12px' }}
                        disabled={
                          resetLoading ||
                          resetReason.trim().length < 5
                        }
                        onClick={resetUsedTicket}
                      >
                        <RotateCcw size={16} />
                        {resetLoading ? 'Resetting...' : 'Reset ticket to unused'}
                      </button>
                    </div>
                  )}

                {getStatus(selectedInventoryTicket.status) !== 'used' &&
                  !selectedInventoryTicket.used_at && (
                    <p>
                      This ticket is currently unused. No reset action is required.
                    </p>
                  )}
              </div>
            </div>
          )}
        </>
      ) : (
        <>
          {error && <p className="form-error">{error}</p>}

          <div className="metric-grid">
            <div className="metric-card">
              <span><Ticket /> Total bookings</span>
              <strong>{bookings.length}</strong>
              <small>Saved in Supabase</small>
            </div>

            <div className="metric-card">
              <span><Clock3 /> Pending review</span>
              <strong>{pending}</strong>
              <small>Awaiting verification</small>
            </div>

            <div className="metric-card">
              <span><Check /> Approved</span>
              <strong>{approved}</strong>
              <small>Approved bookings</small>
            </div>

            <div className="metric-card">
              <span><CircleDollarSign /> Approved value</span>
              <strong>₹{formatINR(revenue)}</strong>
              <small>Approved booking amount</small>
            </div>
          </div>

          <section className="admin-table-card">
            <div className="table-heading">
              <div>
                <h2><FileSpreadsheet size={20} /> Physical ticket inventory</h2>
                <p>Upload existing printed ticket IDs and QR contents.</p>
              </div>
            </div>

            <div style={{ padding: '16px 0' }}>
              <p>Required columns: <b>ticket_id</b> and <b>qr_payload</b>.</p>

              <input
                id="physical-ticket-file"
                type="file"
                accept=".csv,.xlsx,.xls"
                disabled={ticketLoading}
                onChange={e => handleTicketFile(e.target.files?.[0])}
                style={{ display: 'block', width: '100%', margin: '16px 0' }}
              />

              {ticketFile && <p>Selected: <b>{ticketFile.name}</b></p>}

              {ticketRows.length > 0 && (
                <p><b>{ticketRows.length}</b> valid rows ready to import.</p>
              )}

              {ticketError && <p className="form-error">{ticketError}</p>}
              {ticketMessage && <p>{ticketMessage}</p>}

              <button
                className="button button-primary"
                disabled={!ticketRows.length || ticketLoading}
                onClick={uploadTickets}
              >
                <Upload size={16} />
                {ticketLoading ? 'Uploading...' : 'Import physical tickets'}
              </button>
            </div>
          </section>

          <section className="admin-table-card">
            <div className="table-heading">
              <div>
                <h2>Bookings</h2>
                <p>Review and update customer bookings.</p>
              </div>

              <label className="search-box">
                <Search size={16} />
                <input
                  value={query}
                  onChange={e => setQuery(e.target.value)}
                  placeholder="Search name, phone or ID"
                />
              </label>
            </div>

            <div className="table-tabs">
              <button className={tab === 'all' ? 'active' : ''} onClick={() => setTab('all')}>
                All ({bookings.length})
              </button>
              <button className={tab === 'pending' ? 'active' : ''} onClick={() => setTab('pending')}>
                Pending ({pending})
              </button>
              <button className={tab === 'approved' ? 'active' : ''} onClick={() => setTab('approved')}>
                Approved ({approved})
              </button>
              <button className={tab === 'rejected' ? 'active' : ''} onClick={() => setTab('rejected')}>
                Rejected ({rejected})
              </button>
            </div>

            {filtered.length ? (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Customer</th>
                      <th>Booking ID</th>
                      <th>Package</th>
                      <th>People</th>
                      <th>Amount</th>
                      <th>Status</th>
                      <th></th>
                    </tr>
                  </thead>

                  <tbody>
                    {filtered.map(b => (
                      <tr key={b.id}>
                        <td>
                          <b>{b.name}</b>
                          <small>{b.phone}</small>
                        </td>
                        <td className="mono">{b.id}</td>
                        <td><b>{getPackageSummary(b)}</b></td>
                        <td>{getTotalPeople(b)}</td>
                        <td>₹{formatINR(b.amount)}</td>
                        <td>
                          <span className={`status-pill ${
                            getStatus(b.status) === 'approved'
                              ? 'approved'
                              : getStatus(b.status) === 'rejected'
                                ? 'rejected'
                                : 'pending'
                          }`}>
                            {b.status}
                          </span>
                        </td>
                        <td>
                          <button
                            className="table-action"
                            onClick={() => openReview(b)}
                          >
                            Review
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="empty-state">
                <Ticket size={28} />
                <b>No bookings found</b>
                <span>New customer bookings will appear here.</span>
              </div>
            )}
          </section>

          {selected && (
            <div
              className="modal-backdrop"
              onClick={() => !saving && !ticketActionLoading && setSelected(null)}
            >
              <div className="review-modal" onClick={e => e.stopPropagation()}>
                <div className="modal-top">
                  <div>
                    <span className="step-label">BOOKING REVIEW</span>
                    <h2>{selected.id}</h2>
                  </div>

                  <button
                    className="icon-button"
                    disabled={saving || ticketActionLoading}
                    onClick={() => setSelected(null)}
                  >
                    <X />
                  </button>
                </div>

                <div className="review-details">
                  <div><small>Customer</small><b>{selected.name}</b></div>
                  <div><small>Mobile</small><b>{selected.phone}</b></div>
                  <div><small>Email</small><b>{selected.email || 'Not provided'}</b></div>
                  <div><small>Total people</small><b>{getTotalPeople(selected)}</b></div>
                  <div><small>UTR</small><b>{selected.utr || 'Not provided'}</b></div>
                  <div><small>Screenshot filename</small><b>{selected.proofName || 'Not provided'}</b></div>
                </div>

                <div className="payment-proof">
                  <h3>Package breakdown</h3>

                  {getItems(selected).map((item, index) => (
                    <div
                      key={`${item.packageId}-${index}`}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        gap: '12px',
                        padding: '10px 0',
                        borderBottom: '1px solid rgba(255,255,255,0.1)'
                      }}
                    >
                      <div>
                        <b>{item.packageName}</b>
                        <p style={{ margin: '4px 0' }}>
                          Quantity: {item.quantity} · People: {item.peopleCount}
                        </p>
                        <small>Unit price: ₹{formatINR(item.unitPrice)}</small>
                      </div>
                      <b>₹{formatINR(item.lineTotal)}</b>
                    </div>
                  ))}

                  <div style={{ paddingTop: '12px' }}>
                    <p>Total people: <b>{getTotalPeople(selected)}</b></p>
                    <p>Original amount: <b>₹{formatINR(selected.originalAmount ?? selected.amount)}</b></p>
                    <p>Coupon: <b>{selected.couponCode || 'Not applied'}</b></p>
                    <p>Discount: <b>−₹{formatINR(selected.discountAmount || 0)}</b></p>
                    <h3 style={{ marginTop: '12px' }}>
                      Final amount: ₹{formatINR(selected.amount)}
                    </h3>
                  </div>
                </div>

                {getStatus(selected.status) === 'rejected' && (
                  <div className="payment-proof">
                    <h3>Secondary verification</h3>
                    <p>
                      Rejection reason: {selected.rejectionReason || 'Not recorded'}
                    </p>

                    {selected.secondaryVerifiedAt ? (
                      <p><ShieldCheck size={16} /> Secondary verification completed.</p>
                    ) : (
                      <p>Recheck the payment screenshot and UTR before proceeding.</p>
                    )}
                  </div>
                )}

                <div className="payment-proof">
                  <h3>Payment screenshot</h3>

                  {proofLoading && <p>Loading screenshot...</p>}

                  {!proofLoading && proofUrl && (
                    <a href={proofUrl} target="_blank" rel="noreferrer">
                      <img
                        src={proofUrl}
                        alt="Customer payment screenshot"
                        style={{
                          display: 'block',
                          width: '100%',
                          maxHeight: '420px',
                          objectFit: 'contain',
                          borderRadius: '12px',
                          marginTop: '12px'
                        }}
                      />
                      <small>Tap image to open full size</small>
                    </a>
                  )}

                  {!proofLoading && !proofUrl && (
                    <p className="form-error">
                      {proofError || 'No payment screenshot is available for this booking.'}
                    </p>
                  )}
                </div>

                {error && <p className="form-error">{error}</p>}

                <div className="modal-actions">
                  {getStatus(selected.status) === 'approved' ? (
                    <button
                      className="button button-primary"
                      disabled={ticketActionLoading}
                      onClick={() => loadAssignedTicket(selected)}
                    >
                      <Ticket size={17} />
                      {ticketActionLoading ? 'Loading ticket...' : 'Load Assigned Ticket'}
                    </button>
                  ) : getStatus(selected.status) === 'rejected' ? (
                    <>
                      {!selected.secondaryVerifiedAt && (
                        <button
                          className="button button-quiet"
                          disabled={saving}
                          onClick={secondaryVerify}
                        >
                          <ShieldCheck size={17} />
                          {saving ? 'Verifying...' : 'Complete Secondary Verification'}
                        </button>
                      )}

                      <button
                        className="button button-primary"
                        disabled={saving || !selected.secondaryVerifiedAt}
                        onClick={() => updateStatus(selected.id, 'Approved')}
                      >
                        {saving ? 'Saving...' : 'Approve After Verification'}
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        className="button button-danger"
                        disabled={saving}
                        onClick={rejectBooking}
                      >
                        {saving ? 'Saving...' : 'Reject booking'}
                      </button>

                      <button
                        className="button button-primary"
                        disabled={saving}
                        onClick={() => updateStatus(selected.id, 'Approved')}
                      >
                        {saving ? 'Saving...' : 'Approve booking'}
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          )}

          {approvedTicket && (
            <div
              className="modal-backdrop"
              style={{ zIndex: 1000 }}
              onClick={() => setApprovedTicket(null)}
            >
              <div
                className="review-modal"
                onClick={e => e.stopPropagation()}
              >
                <div className="modal-top">
                  <div>
                    <span className="step-label">TICKET READY</span>
                    <h2>Booking confirmed</h2>
                  </div>

                  <button
                    className="icon-button"
                    onClick={() => setApprovedTicket(null)}
                  >
                    <X />
                  </button>
                </div>

                <div className="review-details">
                  <div><small>Customer</small><b>{approvedTicket.name}</b></div>
                  <div><small>Total people</small><b>{approvedTicket.totalPeople}</b></div>
                  <div><small>Ticket ID</small><b>{approvedTicket.ticketId}</b></div>
                  <div><small>Booking Reference</small><b>{approvedTicket.bookingReference}</b></div>
                </div>

                <div className="payment-proof">
                  <h3>Package breakdown</h3>
                  {(approvedTicket.items || []).map((item, index) => (
                    <p key={`${item.packageId}-${index}`}>
                      <b>{item.packageName}</b> × {item.quantity}
                      {' '}— {item.peopleCount} people
                    </p>
                  ))}
                  <p><b>One QR ticket covers this entire booking.</b></p>
                </div>

                <div className="modal-actions">
                  <button
                    className="button button-primary"
                    disabled={ticketActionLoading}
                    onClick={downloadTicket}
                  >
                    <Download size={17} />
                    Download Ticket
                  </button>

                  <button
                    className="button button-quiet"
                    onClick={openWhatsAppMessage}
                  >
                    <MessageCircle size={17} />
                    WhatsApp Message
                  </button>
                </div>

                <button
                  className="button button-quiet"
                  onClick={() => setApprovedTicket(null)}
                >
                  Close
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </main>
  )
}

