
import { useEffect, useState } from 'react'
import { supabase } from '../supabase'

const emptyConfig = {
  brandName: '',
  organizerName: '',
  eventName: '',
  tagline: '',
  description: '',
  date: '',
  time: '',
  venue: '',
  address: '',
  city: '',
  supportPhone: '',
  supportEmail: '',
  currency: '₹',
  accent: '#70e1ff',
  logoUrl: '',
  bannerUrl: '',
  paymentQrUrl: '',
  upiId: '',
  paymentInstructions: '',
  bookingInstructions: '',
  bookingEnabled: true,
  showCouponCode: true,
  packages: []
}

const assetFields = {
  logoUrl: 'logo',
  bannerUrl: 'banner',
  paymentQrUrl: 'payment-qr'
}

const allowedTypes = ['image/jpeg', 'image/png', 'image/webp']
const maxFileSize = 5 * 1024 * 1024

export default function AdminSettings() {
  const [config, setConfig] = useState(emptyConfig)
  const [published, setPublished] = useState(emptyConfig)
  const [versions, setVersions] = useState([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [preview, setPreview] = useState(false)

  useEffect(() => {
    loadSettings()
  }, [])

  const loadSettings = async () => {
    setLoading(true)
    setError('')

    try {
      const { data, error } = await supabase
        .from('event_site_settings')
        .select('*')
        .eq('id', 1)
        .single()

      if (error) throw error

      setConfig({
        ...emptyConfig,
        ...(data.draft_config || {})
      })

      setPublished({
        ...emptyConfig,
        ...(data.published_config || {})
      })

      const { data: history, error: historyError } =
        await supabase
          .from('event_site_versions')
          .select('*')
          .order('version_id', { ascending: false })

      if (historyError) throw historyError

      setVersions(history || [])
    } catch (err) {
      setError(err.message || 'Unable to load settings.')
    } finally {
      setLoading(false)
    }
  }

  const updateField = (field, value) => {
    setConfig(old => ({
      ...old,
      [field]: value
    }))
    setMessage('')
  }

  const updatePackage = (index, field, value) => {
    setConfig(old => ({
      ...old,
      packages: old.packages.map((item, i) =>
        i === index
          ? {
              ...item,
              [field]: field === 'price'
                ? Math.max(0, Number(value))
                : value
            }
          : item
      )
    }))
    setMessage('')
  }

  const uploadImage = async (field, file) => {
    if (!file) return

    setError('')
    setMessage('')

    if (!allowedTypes.includes(file.type)) {
      setError('Only JPG, PNG and WebP images are allowed.')
      return
    }

    if (file.size > maxFileSize) {
      setError('Image must be 5 MB or smaller.')
      return
    }

    setUploading(field)

    try {
      const extension = file.type === 'image/jpeg'
        ? 'jpg'
        : file.type === 'image/png'
          ? 'png'
          : 'webp'

      const folder = assetFields[field]
      const path = `event/${folder}/${crypto.randomUUID()}.${extension}`

      const { error: uploadError } = await supabase.storage
        .from('event-assets')
        .upload(path, file, {
          contentType: file.type,
          upsert: false
        })

      if (uploadError) throw uploadError

      const { data } = supabase.storage
        .from('event-assets')
        .getPublicUrl(path)

      if (!data?.publicUrl) {
        throw new Error('Unable to create public image URL.')
      }

      updateField(field, data.publicUrl)
      setMessage(`${folder} uploaded successfully. Remember to save or publish your changes.`)
    } catch (err) {
      setError(err.message || 'Image upload failed.')
    } finally {
      setUploading('')
    }
  }

  const saveDraft = async () => {
    if (saving || uploading) return

    setSaving(true)
    setError('')
    setMessage('')

    try {
      const { error } = await supabase.rpc(
        'admin_save_event_draft',
        { p_config: config }
      )

      if (error) throw error

      setMessage('Draft saved successfully.')
    } catch (err) {
      setError(err.message || 'Unable to save draft.')
    } finally {
      setSaving(false)
    }
  }

  const publishSettings = async () => {
    if (saving || uploading) return

    const confirmed = window.confirm(
      'Publish these settings to the live event website?'
    )

    if (!confirmed) return

    setSaving(true)
    setError('')
    setMessage('')

    try {
      const { error: saveError } = await supabase.rpc(
        'admin_save_event_draft',
        { p_config: config }
      )

      if (saveError) throw saveError

      const { error: publishError } = await supabase.rpc(
        'admin_publish_event_settings'
      )

      if (publishError) throw publishError

      setMessage('Settings published successfully.')
      await loadSettings()
    } catch (err) {
      setError(err.message || 'Unable to publish settings.')
    } finally {
      setSaving(false)
    }
  }

  const restoreVersion = async versionId => {
    if (saving || uploading) return

    const confirmed = window.confirm(
      'Restore this version into Draft? It will not go live until you publish it.'
    )

    if (!confirmed) return

    setSaving(true)
    setError('')
    setMessage('')

    try {
      const { error } = await supabase.rpc(
        'admin_restore_event_version',
        { p_version_id: versionId }
      )

      if (error) throw error

      setMessage('Previous version restored to Draft.')
      await loadSettings()
    } catch (err) {
      setError(err.message || 'Unable to restore version.')
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return <main className="admin-page">Loading website settings...</main>
  }

  const inputStyle = {
    width: '100%',
    padding: '12px',
    borderRadius: '8px',
    border: '1px solid #39465a',
    background: '#111827',
    color: '#ffffff',
    marginTop: '6px',
    boxSizing: 'border-box'
  }

  const sectionStyle = {
    background: '#182234',
    border: '1px solid #334155',
    borderRadius: '12px',
    padding: '18px',
    marginBottom: '18px'
  }

  const field = (label, key, type = 'text') => (
    <label style={{ display: 'block', marginBottom: '14px' }}>
      {label}
      <input
        type={type}
        value={config[key] ?? ''}
        onChange={e => updateField(key, e.target.value)}
        style={inputStyle}
      />
    </label>
  )

  const imageUpload = (label, key) => (
    <div style={{ marginBottom: '22px' }}>
      <label style={{ display: 'block', marginBottom: '8px' }}>
        <b>{label}</b>
      </label>

      {config[key] && (
        <div style={{
          background: '#111827',
          border: '1px solid #39465a',
          borderRadius: '8px',
          padding: '12px',
          marginBottom: '10px'
        }}>
          <img
            src={config[key]}
            alt={`${label} preview`}
            style={{
              display: 'block',
              maxWidth: '100%',
              maxHeight: key === 'bannerUrl' ? '180px' : '220px',
              objectFit: 'contain',
              margin: 'auto',
              borderRadius: '6px'
            }}
          />
          <p style={{
            fontSize: '11px',
            color: '#94a3b8',
            overflowWrap: 'anywhere'
          }}>
            Image uploaded
          </p>
        </div>
      )}

      <label
        className="button button-quiet"
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          cursor: uploading ? 'wait' : 'pointer',
          opacity: uploading ? 0.6 : 1
        }}
      >
        {uploading === key ? 'Uploading...' : `Upload ${label}`}
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          disabled={Boolean(uploading)}
          hidden
          onChange={e => {
            uploadImage(key, e.target.files?.[0])
            e.target.value = ''
          }}
        />
      </label>

      <small style={{
        display: 'block',
        color: '#94a3b8',
        marginTop: '7px'
      }}>
        JPG, PNG or WebP · Maximum 5 MB
      </small>
    </div>
  )

  return (
    <main className="admin-page">
      <div className="admin-header">
        <div>
          <span className="eyebrow">EVENT CONTROL CENTRE</span>
          <h1>Website Settings<span>.</span></h1>
          <p>Edit your event website and ticket information.</p>
        </div>
      </div>

      {error && <p className="form-error">{error}</p>}
      {message && <p>{message}</p>}

      <section style={sectionStyle}>
        <h2>Event Information</h2>
        {field('Website / Brand Name', 'brandName')}
        {field('Organizer Name', 'organizerName')}
        {field('Event Name', 'eventName')}
        {field('Tagline', 'tagline')}
        {field('Event Description', 'description')}
        {field('Event Date', 'date')}
        {field('Event Time', 'time')}
        {field('Venue Name', 'venue')}
        {field('Full Address', 'address')}
        {field('City', 'city')}
      </section>

      <section style={sectionStyle}>
        <h2>Branding</h2>

        {imageUpload('Logo Image', 'logoUrl')}
        {imageUpload('Banner Image', 'bannerUrl')}

        <label style={{ display: 'block', marginBottom: '14px' }}>
          Brand Accent Colour
          <input
            type="color"
            value={config.accent || '#70e1ff'}
            onChange={e => updateField('accent', e.target.value)}
            style={{ ...inputStyle, height: '48px' }}
          />
        </label>
      </section>

      <section style={sectionStyle}>
        <h2>Package Management</h2>

        {config.packages.map((item, index) => (
          <div
            key={item.id}
            style={{
              border: '1px solid #39465a',
              borderRadius: '8px',
              padding: '14px',
              marginBottom: '14px'
            }}
          >
            <h3>{item.name || `Package ${index + 1}`}</h3>

            <label style={{ display: 'block', marginBottom: '12px' }}>
              Package Name
              <input
                value={item.name || ''}
                onChange={e =>
                  updatePackage(index, 'name', e.target.value)
                }
                style={inputStyle}
              />
            </label>

            <label style={{ display: 'block', marginBottom: '12px' }}>
              Price
              <input
                type="number"
                min="0"
                value={item.price ?? 0}
                onChange={e =>
                  updatePackage(index, 'price', e.target.value)
                }
                style={inputStyle}
              />
            </label>

            <label style={{ display: 'block', marginBottom: '12px' }}>
              Package Inclusions
              <input
                value={item.people || ''}
                onChange={e =>
                  updatePackage(index, 'people', e.target.value)
                }
                style={inputStyle}
              />
            </label>

            <label style={{ display: 'block', marginBottom: '12px' }}>
              Description
              <input
                value={item.description || ''}
                onChange={e =>
                  updatePackage(index, 'description', e.target.value)
                }
                style={inputStyle}
              />
            </label>

            <label>
              <input
                type="checkbox"
                checked={item.enabled !== false}
                onChange={e =>
                  updatePackage(index, 'enabled', e.target.checked)
                }
              />{' '}
              Package available for new bookings
            </label>
          </div>
        ))}
      </section>

      <section style={sectionStyle}>
        <h2>Payment Settings</h2>

        {imageUpload('Payment QR Image', 'paymentQrUrl')}

        {field('UPI ID', 'upiId')}
        {field('Payment Instructions', 'paymentInstructions')}

        <div style={{
          border: '1px solid #39465a',
          borderRadius: '10px',
          padding: '16px',
          marginTop: '18px'
        }}>
          <h3 style={{ marginTop: 0 }}>Coupon Display</h3>

          <label style={{
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
            cursor: 'pointer'
          }}>
            <input
              type="checkbox"
              checked={config.showCouponCode !== false}
              onChange={e =>
                updateField('showCouponCode', e.target.checked)
              }
              style={{
                width: '20px',
                height: '20px',
                accentColor: '#70e1ff'
              }}
            />

            <span>
              <b>Show coupon code on payment screen</b>
              <small style={{
                display: 'block',
                color: '#94a3b8',
                marginTop: '4px'
              }}>
                When enabled, customers can enter and apply available coupon codes.
              </small>
            </span>
          </label>

          <p style={{
            color: '#94a3b8',
            fontSize: '13px',
            marginBottom: 0
          }}>
            {config.showCouponCode !== false
              ? 'Coupon field is enabled in the current draft.'
              : 'Coupon field will be hidden from customers after publishing.'}
          </p>
        </div>
      </section>

      <section style={sectionStyle}>
        <h2>Contact and Booking</h2>
        {field('Support Phone / WhatsApp', 'supportPhone')}
        {field('Support Email', 'supportEmail')}
        {field('Booking Instructions', 'bookingInstructions')}

        <label>
          <input
            type="checkbox"
            checked={config.bookingEnabled !== false}
            onChange={e =>
              updateField('bookingEnabled', e.target.checked)
            }
          />{' '}
          Accept new bookings
        </label>
      </section>

      <section style={sectionStyle}>
        <h2>Preview</h2>
        <p>Check the current draft information before publishing.</p>

        <button
          className="button button-quiet"
          onClick={() => setPreview(true)}
        >
          Preview Settings
        </button>
      </section>

      <section style={sectionStyle}>
        <h2>Publish Controls</h2>
        <p>Draft changes are not live until published.</p>

        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <button
            className="button button-quiet"
            disabled={saving || Boolean(uploading)}
            onClick={saveDraft}
          >
            Save Draft
          </button>

          <button
            className="button button-primary"
            disabled={saving || Boolean(uploading)}
            onClick={publishSettings}
          >
            {saving ? 'Please wait...' : 'Publish Changes'}
          </button>
        </div>

        <p>
          Last published: {published.eventName || 'Existing published settings'}
        </p>
      </section>

      <section style={sectionStyle}>
        <h2>Previous Versions</h2>

        {versions.length === 0 ? (
          <p>No previous published versions yet.</p>
        ) : (
          versions.map(version => (
            <div
              key={version.version_id}
              style={{
                padding: '12px 0',
                borderBottom: '1px solid #39465a'
              }}
            >
              <b>Version {version.version_id}</b>
              <p>
                {new Date(version.published_at).toLocaleString()}
              </p>
              <button
                className="button button-quiet"
                disabled={saving || Boolean(uploading)}
                onClick={() => restoreVersion(version.version_id)}
              >
                Restore to Draft
              </button>
            </div>
          ))
        )}
      </section>

      {preview && (
        <div
          className="modal-backdrop"
          style={{ zIndex: 2000 }}
          onClick={() => setPreview(false)}
        >
          <div
            className="review-modal"
            onClick={e => e.stopPropagation()}
          >
            <h2>{config.eventName}</h2>
            <p>{config.tagline}</p>

            {config.bannerUrl && (
              <img
                src={config.bannerUrl}
                alt="Event banner preview"
                style={{ width: '100%', borderRadius: '10px' }}
              />
            )}

            {config.logoUrl && (
              <img
                src={config.logoUrl}
                alt="Event logo preview"
                style={{ maxWidth: '120px', maxHeight: '100px' }}
              />
            )}

            <p>{config.description}</p>
            <p><b>Organizer:</b> {config.organizerName}</p>
            <p><b>Date:</b> {config.date}</p>
            <p><b>Time:</b> {config.time}</p>
            <p><b>Venue:</b> {config.venue}</p>
            <p><b>Address:</b> {config.address}, {config.city}</p>

            <h3>Packages</h3>
            {config.packages
              .filter(item => item.enabled !== false)
              .map(item => (
                <p key={item.id}>
                  <b>{item.name}</b> — {config.currency}{item.price}
                  <br />
                  {item.people} · {item.description}
                </p>
              ))}

            <h3>Payment Information</h3>
            {config.paymentQrUrl && (
              <img
                src={config.paymentQrUrl}
                alt="Payment QR preview"
                style={{ width: '180px', maxWidth: '100%' }}
              />
            )}
            <p>{config.upiId}</p>
            <p>{config.paymentInstructions}</p>

            <p>
              <b>Coupon display:</b>{' '}
              {config.showCouponCode !== false ? 'Enabled' : 'Hidden'}
            </p>

            <button
              className="button button-primary"
              onClick={() => setPreview(false)}
            >
              Close Preview
            </button>
          </div>
        </div>
      )}
    </main>
  )
}
