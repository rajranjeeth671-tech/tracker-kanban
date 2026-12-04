import { useEffect, useMemo, useRef, useState } from 'react'
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from '@dnd-kit/core'
import { getJobs, removeJob, replaceJobs, saveJob } from './db.js'
import { addDays, daysBetween, getReminderState, isValidDateOnly, today } from './reminders.js'
import { getDashboardAnalytics } from './analytics.js'
import { getOfferComparisons } from './offers.js'

const COLUMNS = [
  { id: 'wishlist', label: 'Wishlist', color: '#818cf8', tint: 'violet' },
  { id: 'applied', label: 'Applied', color: '#60a5fa', tint: 'blue' },
  { id: 'follow-up', label: 'Follow-up', color: '#fbbf24', tint: 'amber' },
  { id: 'interview', label: 'Interview', color: '#c084fc', tint: 'purple' },
  { id: 'offer', label: 'Offer', color: '#34d399', tint: 'green' },
  { id: 'rejected', label: 'Rejected', color: '#fb7185', tint: 'rose' },
]

const CONTACT_TYPES = [
  { id: 'recruiter', label: 'Recruiter' },
  { id: 'referral', label: 'Referral' },
  { id: 'other', label: 'Other' },
]

const EMPTY_FORM = {
  company: '',
  role: '',
  url: '',
  resume: '',
  appliedDate: today(),
  salary: '',
  offerBenefits: '',
  offerLocation: '',
  offerDeadline: '',
  notes: '',
  followUpDate: '',
  contacts: [],
  status: 'wishlist',
}

function emptyContact() {
  return {
    name: '',
    type: 'recruiter',
    email: '',
    phone: '',
    linkedin: '',
    connection: '',
  }
}

function isHttpUrl(value) {
  try {
    const url = new URL(value)
    return url.protocol === 'http:' || url.protocol === 'https:'
  } catch {
    return false
  }
}

function daysSince(dateString) {
  if (!dateString) return 0
  const [year, month, day] = dateString.split('-').map(Number)
  const applied = new Date(year, month - 1, day)
  return Math.max(0, Math.floor((new Date() - applied) / 86400000))
}

function makeId() {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`
}

function Icon({ name, size = 18, className = '' }) {
  const paths = {
    plus: <><path d="M12 5v14M5 12h14" /></>,
    search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></>,
    sun: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42" /></>,
    moon: <path d="M20.9 13A9 9 0 0 1 11 3.1 9 9 0 1 0 20.9 13Z" />,
    download: <><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><path d="m7 10 5 5 5-5M12 15V3" /></>,
    upload: <><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><path d="m17 8-5-5-5 5M12 3v12" /></>,
    close: <><path d="m18 6-12 12M6 6l12 12" /></>,
    link: <><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" /><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" /></>,
    calendar: <><rect x="3" y="4" width="18" height="17" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" /></>,
    grip: <><circle cx="9" cy="5" r="1" /><circle cx="15" cy="5" r="1" /><circle cx="9" cy="12" r="1" /><circle cx="15" cy="12" r="1" /><circle cx="9" cy="19" r="1" /><circle cx="15" cy="19" r="1" /></>,
    edit: <><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z" /></>,
    trash: <><path d="M3 6h18M8 6V4h8v2m3 0-1 14H6L5 6m4 4v7m6-7v7" /></>,
    chevron: <path d="m9 18 6-6-6-6" />,
    briefcase: <><rect x="3" y="7" width="18" height="14" rx="2" /><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m-5 5h2m-10 0h18" /></>,
    sort: <><path d="M3 6h18M6 12h12m-9 6h6" /></>,
  }
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {paths[name]}
    </svg>
  )
}

function readJobImport(data) {
  if (!Array.isArray(data)) throw new Error('The backup must contain a list of jobs.')
  const validStatuses = new Set(COLUMNS.map(({ id }) => id))
  const validContactTypes = new Set(CONTACT_TYPES.map(({ id }) => id))
  const jobs = data.map((job) => {
    if (!job || typeof job !== 'object' || !job.company?.trim() || !job.role?.trim() || !validStatuses.has(job.status)) {
      throw new Error('The backup contains a job with missing required fields or an invalid status.')
    }
    const followUpDate = typeof job.followUpDate === 'string' ? job.followUpDate : ''
    if (followUpDate && !isValidDateOnly(followUpDate)) {
      throw new Error('The backup contains an invalid follow-up reminder date.')
    }
    const offerDeadline = typeof job.offerDeadline === 'string' ? job.offerDeadline : ''
    if (offerDeadline && !isValidDateOnly(offerDeadline)) {
      throw new Error('The backup contains an invalid offer response deadline.')
    }
    if (job.contacts !== undefined && !Array.isArray(job.contacts)) {
      throw new Error('The backup contains invalid contact data.')
    }
    const contacts = (job.contacts || []).map((contact) => {
      if (!contact || typeof contact !== 'object') throw new Error('The backup contains invalid contact data.')
      const normalized = {
        name: typeof contact.name === 'string' ? contact.name.trim() : '',
        type: typeof contact.type === 'string' ? contact.type : '',
        email: typeof contact.email === 'string' ? contact.email.trim() : '',
        phone: typeof contact.phone === 'string' ? contact.phone.trim() : '',
        linkedin: typeof contact.linkedin === 'string' ? contact.linkedin.trim() : '',
        connection: typeof contact.connection === 'string' ? contact.connection.trim() : '',
      }
      const hasDetails = normalized.email || normalized.phone || normalized.linkedin || normalized.connection
      if (!validContactTypes.has(normalized.type) || (hasDetails && !normalized.name)) {
        throw new Error('The backup contains a contact with missing or invalid fields.')
      }
      if (normalized.linkedin && !isHttpUrl(normalized.linkedin)) {
        throw new Error('The backup contains an invalid contact LinkedIn URL.')
      }
      return normalized
    }).filter((contact) => contact.name)
    return {
      id: typeof job.id === 'string' && job.id ? job.id : makeId(),
      company: String(job.company).trim(),
      role: String(job.role).trim(),
      url: typeof job.url === 'string' ? job.url : '',
      resume: typeof job.resume === 'string' ? job.resume : '',
      appliedDate: typeof job.appliedDate === 'string' ? job.appliedDate : today(),
      salary: typeof job.salary === 'string' ? job.salary : '',
      offerBenefits: typeof job.offerBenefits === 'string' ? job.offerBenefits : '',
      offerLocation: typeof job.offerLocation === 'string' ? job.offerLocation : '',
      offerDeadline,
      notes: typeof job.notes === 'string' ? job.notes : '',
      followUpDate,
      contacts,
      status: job.status,
    }
  })
  if (new Set(jobs.map(({ id }) => id)).size !== jobs.length) {
    throw new Error('The backup contains duplicate job IDs.')
  }
  return jobs
}

function JobCard({ job, onEdit, onDelete, todayDate, dragOverlay = false }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: job.id })
  const column = COLUMNS.find(({ id }) => id === job.status)
  const age = daysSince(job.appliedDate)
  const reminderState = job.status === 'follow-up' ? getReminderState(job.followUpDate, todayDate) : null
  const isLegacyFollowUpOverdue = job.status === 'follow-up' && !job.followUpDate && age > 2
  const reminderDays = reminderState ? daysBetween(job.followUpDate, todayDate) : 0
  const reminderLabel = reminderState === 'overdue'
    ? `Overdue by ${Math.abs(reminderDays)}d`
    : reminderState === 'today'
      ? 'Due today'
      : reminderState === 'upcoming'
        ? reminderDays === 1 ? 'Due tomorrow' : `Due in ${reminderDays} days`
        : ''
  const style = {
    transform: transform ? `translate3d(${transform.x}px, ${transform.y}px, 0)` : undefined,
    borderLeftColor: reminderState === 'overdue'
      ? '#e45e6d'
      : (reminderState || isLegacyFollowUpOverdue) ? '#eab308' : column?.color,
  }
  const reminderClass = reminderState === 'overdue'
    ? 'job-card-reminder-overdue'
    : reminderState
      ? 'job-card-reminder-due'
      : isLegacyFollowUpOverdue ? 'job-card-follow-up-overdue' : ''
  return (
    <article
      ref={setNodeRef}
      style={style}
      className={`job-card group ${reminderClass} ${isDragging && !dragOverlay ? 'job-card-dragging' : ''} ${dragOverlay ? 'job-card-overlay' : ''}`}
    >
      <div className="card-topline">
        <div className="company-mark" style={{ backgroundColor: `${column?.color}20`, color: column?.color }}>
          {job.company.trim().slice(0, 1).toUpperCase()}
        </div>
        <div className="card-actions">
          <button className="icon-button card-action" onClick={() => onEdit(job)} aria-label={`Edit ${job.company} job`} title="Edit job">
            <Icon name="edit" size={15} />
          </button>
          <button className="icon-button card-action danger-hover" onClick={() => onDelete(job)} aria-label={`Delete ${job.company} job`} title="Delete job">
            <Icon name="trash" size={15} />
          </button>
          <button className="icon-button drag-handle" {...listeners} {...attributes} aria-label={`Drag ${job.company} job`} title="Drag to move">
            <Icon name="grip" size={17} />
          </button>
        </div>
      </div>
      <h3 className="job-company">{job.company}</h3>
      <p className="job-role">{job.role}</p>
      {reminderLabel && <p className={`reminder-badge reminder-badge-${reminderState}`}><Icon name="calendar" size={12} />{reminderLabel}</p>}
      {job.contacts?.length > 0 && (
        <div className="card-contacts" aria-label="Recruiter and referral contacts">
          {job.contacts.slice(0, 2).map((contact, index) => (
            <div className="card-contact" key={`${contact.name}-${index}`}>
              <div className="card-contact-heading">
                <strong>{contact.name}</strong>
                <span>{CONTACT_TYPES.find(({ id }) => id === contact.type)?.label || 'Contact'}</span>
              </div>
              {contact.connection && <p className="card-contact-connection" title={contact.connection}>{contact.connection}</p>}
              {(contact.email || contact.phone || contact.linkedin) && (
                <div className="card-contact-details">
                  {contact.email && <a href={`mailto:${contact.email}`} aria-label={`Email ${contact.name}`}>{contact.email}</a>}
                  {contact.phone && <span>{contact.phone}</span>}
                  {contact.linkedin && <a href={contact.linkedin} target="_blank" rel="noreferrer">LinkedIn</a>}
                </div>
              )}
            </div>
          ))}
          {job.contacts.length > 2 && <span className="more-contacts">+{job.contacts.length - 2} more</span>}
        </div>
      )}
      <div className="card-meta">
        {job.resume && <span className="resume-tag" title={job.resume}>{job.resume}</span>}
        <span className="applied-age"><Icon name="calendar" size={13} /> {age === 0 ? 'Today' : `${age}d ago`}</span>
      </div>
      {(job.salary || job.url) && (
        <div className="card-bottom">
          {job.salary && <span className="salary-label">{job.salary}</span>}
          {job.url && (
            <a className="linkedin-link" href={job.url} target="_blank" rel="noreferrer" aria-label={`Open ${job.company} job listing`}>
              <span className="linkedin-mark">in</span>
              <Icon name="link" size={13} />
            </a>
          )}
        </div>
      )}
      {job.notes && <p className="job-note" title={job.notes}>{job.notes}</p>}
    </article>
  )
}

function Column({ column, jobs, onEdit, onDelete, sortOrder, onToggleSort, onAdd, todayDate }) {
  const { setNodeRef, isOver } = useDroppable({ id: column.id })
  return (
    <section className={`kanban-column ${isOver ? 'column-over' : ''}`} aria-label={`${column.label} jobs`}>
      <div className="column-heading">
        <span className={`status-dot ${column.tint}`} />
        <h2>{column.label}</h2>
        <span className="column-count">{jobs.length}</span>
        <button className="icon-button sort-button" onClick={() => onToggleSort(column.id)} aria-label={`Sort ${column.label} by ${sortOrder === 'newest' ? 'oldest' : 'newest'} date`} title={`Sort ${sortOrder === 'newest' ? 'oldest' : 'newest'} first`}>
          <Icon name="sort" size={16} />
        </button>
        <button className="icon-button column-add" onClick={() => onAdd(column.id)} aria-label={`Add job to ${column.label}`} title="Add job">
          <Icon name="plus" size={16} />
        </button>
      </div>
      <div className="column-scroll" ref={setNodeRef}>
        <div className="column-cards">
          {jobs.map((job) => <JobCard key={job.id} job={job} onEdit={onEdit} onDelete={onDelete} todayDate={todayDate} />)}
          {jobs.length === 0 && (
            <div className="empty-column">
              <span className="empty-dot" style={{ backgroundColor: column.color }} />
              <span>Drop a job here</span>
            </div>
          )}
        </div>
      </div>
    </section>
  )
}

function JobModal({ job, initialStatus, resumes, onClose, onSave }) {
  const [form, setForm] = useState(() => job
    ? { ...EMPTY_FORM, ...job, contacts: Array.isArray(job.contacts) ? job.contacts : [] }
    : { ...EMPTY_FORM, appliedDate: today(), status: initialStatus || 'wishlist' })
  const [error, setError] = useState('')
  const update = (field) => (event) => setForm((current) => ({ ...current, [field]: event.target.value }))

  function updateContact(index, field, value) {
    setForm((current) => ({
      ...current,
      contacts: current.contacts.map((contact, contactIndex) => contactIndex === index
        ? { ...contact, [field]: value }
        : contact),
    }))
  }

  function addContact() {
    setForm((current) => ({ ...current, contacts: [...current.contacts, emptyContact()] }))
  }

  function removeContact(index) {
    setForm((current) => ({
      ...current,
      contacts: current.contacts.filter((_, contactIndex) => contactIndex !== index),
    }))
  }

  function submit(event) {
    event.preventDefault()
    if (!form.company.trim() || !form.role.trim()) {
      setError('Company and role are required.')
      return
    }
    if (form.url && !/^https?:\/\/.+/i.test(form.url.trim())) {
      setError('Enter a valid URL starting with http:// or https://.')
      return
    }
    const contacts = form.contacts
      .map((contact) => ({
        ...contact,
        name: contact.name.trim(),
        email: contact.email.trim(),
        phone: contact.phone.trim(),
        linkedin: contact.linkedin.trim(),
        connection: contact.connection.trim(),
      }))
      .filter((contact) => contact.name || contact.email || contact.phone || contact.linkedin || contact.connection)
    if (contacts.some((contact) => !contact.name)) {
      setError('Add a name for each contact with contact details.')
      return
    }
    if (contacts.some((contact) => contact.linkedin && !isHttpUrl(contact.linkedin))) {
      setError('Enter a valid contact LinkedIn URL starting with http:// or https://.')
      return
    }
    onSave({
      ...form,
      id: job?.id || makeId(),
      company: form.company.trim(),
      role: form.role.trim(),
      url: form.url.trim(),
      resume: form.resume.trim(),
      salary: form.salary.trim(),
      offerBenefits: form.offerBenefits.trim(),
      offerLocation: form.offerLocation.trim(),
      offerDeadline: form.offerDeadline,
      notes: form.notes.trim(),
      contacts,
    })
  }

  return (
    <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <section className="job-modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">
        <div className="modal-heading">
          <div>
            <span className="eyebrow">{job ? 'KEEP IT UP TO DATE' : 'A NEW OPPORTUNITY'}</span>
            <h2 id="modal-title">{job ? 'Edit application' : 'Add a job'}</h2>
          </div>
          <button className="icon-button" onClick={onClose} aria-label="Close dialog"><Icon name="close" /></button>
        </div>
        <form onSubmit={submit}>
          <div className="form-grid">
            <label className="form-field">
              <span>Company <b>*</b></span>
              <input autoFocus required value={form.company} onChange={update('company')} placeholder="e.g. Linear" />
            </label>
            <label className="form-field">
              <span>Job title <b>*</b></span>
              <input required value={form.role} onChange={update('role')} placeholder="e.g. Product Designer" />
            </label>
            <label className="form-field form-full">
              <span>LinkedIn job URL</span>
              <div className="input-with-icon"><Icon name="link" size={16} /><input type="url" value={form.url} onChange={update('url')} placeholder="https://linkedin.com/jobs/..." /></div>
            </label>
            <label className="form-field">
              <span>Resume used</span>
              <input list="resume-options" value={form.resume} onChange={update('resume')} placeholder="Choose or type a name" />
              <datalist id="resume-options">{resumes.map((resume) => <option key={resume} value={resume} />)}</datalist>
            </label>
            <label className="form-field">
              <span>Date applied</span>
              <input type="date" value={form.appliedDate} onChange={update('appliedDate')} />
            </label>
            <label className="form-field">
              <span>Next follow-up reminder</span>
              <input type="date" value={form.followUpDate || ''} onChange={update('followUpDate')} />
            </label>
            <label className="form-field">
              <span>Status</span>
              <select value={form.status} onChange={update('status')}>
                {COLUMNS.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
              </select>
            </label>
            <label className="form-field">
              <span>Salary range</span>
              <input value={form.salary} onChange={update('salary')} placeholder="e.g. $150-180K" />
            </label>
            {form.status === 'offer' && (
              <section className="offer-details-section form-full" aria-label="Offer details">
                <div className="offer-details-heading">
                  <strong>Offer details</strong>
                  <span>Add the terms you want to compare.</span>
                </div>
                <div className="offer-details-grid">
                  <label className="form-field">
                    <span>Location</span>
                    <input value={form.offerLocation || ''} onChange={update('offerLocation')} placeholder="e.g. Remote, New York" />
                  </label>
                  <label className="form-field">
                    <span>Respond by</span>
                    <input type="date" value={form.offerDeadline || ''} onChange={update('offerDeadline')} />
                  </label>
                  <label className="form-field form-full">
                    <span>Benefits</span>
                    <textarea rows="2" value={form.offerBenefits || ''} onChange={update('offerBenefits')} placeholder="e.g. Health insurance, equity, 401(k), PTO..." />
                  </label>
                </div>
              </section>
            )}
            <label className="form-field form-full">
              <span>Notes</span>
              <textarea rows="3" value={form.notes} onChange={update('notes')} placeholder="Recruiter, referral, interview notes..." />
            </label>
            <section className="contact-form-section form-full" aria-label="Recruiter and referral contacts">
              <div className="contact-form-heading">
                <div>
                  <strong>Recruiter &amp; referral contacts</strong>
                  <span>Keep track of people connected to this opportunity.</span>
                </div>
                <button type="button" className="button button-quiet contact-add-button" onClick={addContact}>
                  <Icon name="plus" size={14} /> Add contact
                </button>
              </div>
              {(form.contacts || []).map((contact, index) => (
                <div className="contact-editor" key={index}>
                  <div className="contact-editor-heading">
                    <strong>Contact {index + 1}</strong>
                    <button type="button" className="icon-button danger-hover" onClick={() => removeContact(index)} aria-label={`Remove contact ${index + 1}`} title="Remove contact">
                      <Icon name="trash" size={15} />
                    </button>
                  </div>
                  <div className="contact-editor-grid">
                    <label className="form-field">
                      <span>Name</span>
                      <input value={contact.name} onChange={(event) => updateContact(index, 'name', event.target.value)} placeholder="e.g. Alex Morgan" />
                    </label>
                    <label className="form-field">
                      <span>Contact type</span>
                      <select value={contact.type} onChange={(event) => updateContact(index, 'type', event.target.value)}>
                        {CONTACT_TYPES.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
                      </select>
                    </label>
                    <label className="form-field">
                      <span>Email</span>
                      <input type="email" value={contact.email} onChange={(event) => updateContact(index, 'email', event.target.value)} placeholder="alex@example.com" />
                    </label>
                    <label className="form-field">
                      <span>Phone</span>
                      <input type="tel" value={contact.phone} onChange={(event) => updateContact(index, 'phone', event.target.value)} placeholder="+1 555 0100" />
                    </label>
                    <label className="form-field form-full">
                      <span>LinkedIn profile</span>
                      <input type="url" value={contact.linkedin} onChange={(event) => updateContact(index, 'linkedin', event.target.value)} placeholder="https://linkedin.com/in/..." />
                    </label>
                    <label className="form-field form-full">
                      <span>How did you connect?</span>
                      <input value={contact.connection} onChange={(event) => updateContact(index, 'connection', event.target.value)} placeholder="e.g. Referred by Sam, met at a conference..." />
                    </label>
                  </div>
                </div>
              ))}
            </section>
          </div>
          {error && <p className="form-error" role="alert">{error}</p>}
          <div className="modal-footer">
            <button type="button" className="button button-quiet" onClick={onClose}>Cancel</button>
            <button type="submit" className="button button-primary">{job ? 'Save changes' : 'Add to tracker'}</button>
          </div>
        </form>
      </section>
    </div>
  )
}

export default function App() {
  const [jobs, setJobs] = useState([])
  const [search, setSearch] = useState('')
  const [sortOrders, setSortOrders] = useState({})
  const [modal, setModal] = useState(null)
  const [activeJob, setActiveJob] = useState(null)
  const [darkMode, setDarkMode] = useState(() => localStorage.getItem('orbit-theme') === 'dark')
  const [loading, setLoading] = useState(true)
  const [notice, setNotice] = useState('')
  const [todayDate, setTodayDate] = useState(today())
  const importRef = useRef(null)
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor),
  )

  useEffect(() => {
    let mounted = true
    getJobs().then((storedJobs) => {
      if (mounted) setJobs(storedJobs)
    }).catch((error) => {
      console.error('Unable to load saved jobs from IndexedDB.', error)
      if (mounted) setNotice('Could not load your saved jobs. Please check browser storage settings.')
    }).finally(() => {
      if (mounted) setLoading(false)
    })
    return () => { mounted = false }
  }, [])

  useEffect(() => {
    document.documentElement.dataset.theme = darkMode ? 'dark' : 'light'
    localStorage.setItem('orbit-theme', darkMode ? 'dark' : 'light')
  }, [darkMode])

  useEffect(() => {
    if (!notice) return undefined
    const timer = window.setTimeout(() => setNotice(''), 4500)
    return () => window.clearTimeout(timer)
  }, [notice])

  useEffect(() => {
    const timer = window.setInterval(() => {
      setTodayDate((current) => {
        const next = today()
        return current === next ? current : next
      })
    }, 60000)
    return () => window.clearInterval(timer)
  }, [])

  const resumes = useMemo(() => [...new Set(jobs.map(({ resume }) => resume).filter(Boolean))].sort(), [jobs])
  const filteredJobs = useMemo(() => {
    const query = search.trim().toLowerCase()
    return jobs.filter((job) => !query || job.company.toLowerCase().includes(query) || job.role.toLowerCase().includes(query))
  }, [jobs, search])
  const totalActive = jobs.filter(({ status }) => status !== 'rejected').length
  const analytics = useMemo(() => getDashboardAnalytics(jobs, todayDate), [jobs, todayDate])
  const offers = useMemo(() => getOfferComparisons(jobs), [jobs])
  const followUpReminders = useMemo(() => jobs
    .filter(({ status, followUpDate }) => status === 'follow-up'
      && isValidDateOnly(followUpDate)
      && followUpDate <= addDays(todayDate, 2))
    .sort((a, b) => a.followUpDate.localeCompare(b.followUpDate)), [jobs, todayDate])
  const overdueReminders = followUpReminders.filter(({ followUpDate }) => followUpDate < todayDate).length
  const todayReminders = followUpReminders.filter(({ followUpDate }) => followUpDate === todayDate).length
  const upcomingReminders = followUpReminders.filter(({ followUpDate }) => followUpDate > todayDate).length

  async function persistJob(job) {
    try {
      await saveJob(job)
      setJobs((current) => {
        const exists = current.some(({ id }) => id === job.id)
        return exists ? current.map((item) => item.id === job.id ? job : item) : [...current, job]
      })
      setModal(null)
      setNotice('Your job was saved.')
    } catch (error) {
      console.error('Unable to save job to IndexedDB.', error)
      setNotice('Could not save this job. Your browser storage may be unavailable.')
    }
  }

  async function deleteJob(job) {
    if (!window.confirm(`Delete the ${job.role} role at ${job.company}? This can't be undone.`)) return
    try {
      await removeJob(job.id)
      setJobs((current) => current.filter(({ id }) => id !== job.id))
      setNotice('Job deleted.')
    } catch (error) {
      console.error('Unable to delete job from IndexedDB.', error)
      setNotice('Could not delete this job.')
    }
  }

  async function moveJob(jobId, status) {
    const job = jobs.find(({ id }) => id === jobId)
    if (!job || job.status === status) return
    await persistJob({ ...job, status })
  }

  function exportJobs() {
    const blob = new Blob([JSON.stringify(jobs, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `orbit-job-tracker-${today()}.json`
    link.click()
    URL.revokeObjectURL(url)
    setNotice('Backup exported.')
  }

  async function importJobs(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    try {
      const imported = readJobImport(JSON.parse(await file.text()))
      if (!window.confirm(`Replace your ${jobs.length} saved jobs with ${imported.length} jobs from this backup?`)) return
      await replaceJobs(imported)
      setJobs(imported)
      setNotice(`${imported.length} jobs restored from backup.`)
    } catch (error) {
      console.error('Unable to import job tracker backup.', error)
      setNotice(error instanceof SyntaxError ? 'That file is not valid JSON.' : error.message || 'Could not import that backup.')
    }
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <a className="brand" href="#" aria-label="Orbit home">
          <span className="brand-mark"><Icon name="briefcase" size={18} /></span>
          <span>Job orbit<span className="brand-period">.</span></span>
        </a>
        <div className="topbar-right">
          <span className="privacy-badge"><span /> Your data stays on this device</span>
          <span className="topbar-divider" />
          <button className="icon-button theme-toggle" onClick={() => setDarkMode((value) => !value)} aria-label={`Switch to ${darkMode ? 'light' : 'dark'} mode`} title={`${darkMode ? 'Light' : 'Dark'} mode`}>
            <Icon name={darkMode ? 'sun' : 'moon'} size={18} />
          </button>
          <button className="icon-button theme-toggle" onClick={exportJobs} aria-label="Export jobs as JSON" title="Export backup"><Icon name="download" size={18} /></button>
          <button className="icon-button theme-toggle" onClick={() => importRef.current?.click()} aria-label="Import jobs from JSON" title="Import backup"><Icon name="upload" size={18} /></button>
          <input ref={importRef} className="visually-hidden" type="file" accept="application/json,.json" onChange={importJobs} />
          <button className="button button-primary header-add" onClick={() => setModal({ job: null, status: 'wishlist' })}>
            <Icon name="plus" size={17} /><span>Add job</span>
          </button>
        </div>
      </header>

      <section className="workspace">
        <div className="page-intro">
          <div>
            <h2 className="daily-message">Today is a great day and today is made for you #NEVER SETTLE!!!!</h2>
            <div className="eyebrow">YOUR CAREER, IN MOTION</div>
            <h1>Job tracker<span className="heading-period">.</span></h1>
            <p className="intro-copy">A little more organized. A lot less overwhelming.</p>
          </div>
          <div className="stats-card">
            <div className="stats-icon"><Icon name="briefcase" size={18} /></div>
            <div><strong>{jobs.length}</strong><span>total opportunities</span></div>
            <span className="stats-divider" />
            <div><strong>{totalActive}</strong><span>in progress</span></div>
          </div>
        </div>

        <section className="analytics-panel" aria-labelledby="analytics-title">
          <div className="analytics-heading">
            <div>
              <h2 id="analytics-title">Application analytics</h2>
              <p>See how your search is progressing.</p>
            </div>
            <span>Last 6 weeks</span>
          </div>
          <div className="analytics-layout">
            <div className="weekly-chart" role="img" aria-label="Applications per week for the last six weeks">
              {analytics.weeklyApplications.map((week) => {
                const barHeight = week.count === 0 ? 4 : Math.max(10, (week.count / analytics.maxWeeklyApplications) * 100)
                return (
                  <div className="weekly-chart-column" key={week.startDate} aria-label={`Week of ${week.startDate}: ${week.count} applications`}>
                    <span className="weekly-chart-count">{week.count}</span>
                    <div className="weekly-chart-track">
                      <div className="weekly-chart-bar" style={{ height: `${barHeight}%` }} />
                    </div>
                    <span className="weekly-chart-label">{week.label}</span>
                  </div>
                )
              })}
            </div>
            <div className="analytics-metrics">
              <div className="analytics-metric">
                <strong>{analytics.metrics.applications}</strong>
                <span>Applications sent</span>
              </div>
              <div className="analytics-metric">
                <strong>{analytics.metrics.responseRate}%</strong>
                <span>Response rate</span>
                <small>{analytics.metrics.responses} of {analytics.metrics.applications} applications moved past Applied</small>
              </div>
              <div className="analytics-metric">
                <strong>{analytics.metrics.interviews}</strong>
                <span>In interview</span>
              </div>
              <div className="analytics-metric">
                <strong>{analytics.metrics.offers}</strong>
                <span>Offers received</span>
              </div>
            </div>
          </div>
        </section>

        {offers.length > 0 && (
          <section className="offer-comparison-panel" aria-labelledby="offer-comparison-title">
            <div className="offer-comparison-heading">
              <div>
                <h2 id="offer-comparison-title">Compare offers</h2>
                <p>Review compensation, benefits, location, and response deadlines side by side.</p>
              </div>
              <span className="offer-count">{offers.length} offer{offers.length === 1 ? '' : 's'}</span>
            </div>
            <div className="offer-table-scroll">
              <table className="offer-table">
                <thead>
                  <tr>
                    <th scope="col">Company / role</th>
                    <th scope="col">Salary</th>
                    <th scope="col">Location</th>
                    <th scope="col">Benefits</th>
                    <th scope="col">Respond by</th>
                  </tr>
                </thead>
                <tbody>
                  {offers.map((offer) => {
                    const deadlineIsPast = isValidDateOnly(offer.offerDeadline) && offer.offerDeadline < todayDate
                    return (
                      <tr key={offer.id}>
                        <th scope="row">
                          <span className="offer-company">{offer.company}</span>
                          <span className="offer-role">{offer.role}</span>
                        </th>
                        <td>{offer.salary || <span className="offer-missing">Not set</span>}</td>
                        <td>{offer.offerLocation || <span className="offer-missing">Not set</span>}</td>
                        <td className="offer-benefits-cell">{offer.offerBenefits || <span className="offer-missing">Not set</span>}</td>
                        <td className={deadlineIsPast ? 'offer-deadline-past' : ''}>
                          {offer.offerDeadline
                            ? <><time dateTime={offer.offerDeadline}>{new Date(`${offer.offerDeadline}T00:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}</time>{deadlineIsPast && <span className="offer-overdue-label">Past deadline</span>}</>
                            : <span className="offer-missing">Not set</span>}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {followUpReminders.length > 0 && (
          <aside className={`reminder-summary ${overdueReminders > 0 ? 'reminder-summary-overdue' : ''}`} aria-label="Follow-up reminders">
            <div className="reminder-summary-icon"><Icon name="calendar" size={18} /></div>
            <div className="reminder-summary-copy">
              <strong>Follow-ups to revisit</strong>
              <span>{followUpReminders.length} reminder{followUpReminders.length === 1 ? '' : 's'} due or coming up</span>
            </div>
            <div className="reminder-summary-counts">
              {overdueReminders > 0 && <span className="summary-count overdue"><strong>{overdueReminders}</strong> overdue</span>}
              {todayReminders > 0 && <span className="summary-count due-today"><strong>{todayReminders}</strong> due today</span>}
              {upcomingReminders > 0 && <span className="summary-count upcoming"><strong>{upcomingReminders}</strong> in next 2 days</span>}
            </div>
          </aside>
        )}

        <div className="board-toolbar">
          <div className="board-label"><span className="board-dot" /> APPLICATIONS <span className="board-total">{jobs.length}</span></div>
          <label className="search-box">
            <Icon name="search" size={17} />
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search companies or roles..." aria-label="Search companies or roles" />
            {search && <button className="search-clear" onClick={() => setSearch('')} aria-label="Clear search"><Icon name="close" size={15} /></button>}
          </label>
        </div>

        {loading ? (
          <div className="loading-board"><span className="loading-spinner" /> Loading your tracker...</div>
        ) : (
          <DndContext
            sensors={sensors}
            onDragStart={({ active }) => setActiveJob(jobs.find(({ id }) => id === active.id) || null)}
            onDragEnd={({ active, over }) => {
              setActiveJob(null)
              if (over) moveJob(active.id, over.id)
            }}
            onDragCancel={() => setActiveJob(null)}
          >
            <div className="kanban-board">
              {COLUMNS.map((column) => {
                const columnJobs = filteredJobs.filter(({ status }) => status === column.id)
                const order = sortOrders[column.id] || 'newest'
                columnJobs.sort((a, b) => order === 'newest' ? b.appliedDate.localeCompare(a.appliedDate) : a.appliedDate.localeCompare(b.appliedDate))
                return (
                  <Column
                    key={column.id}
                    column={column}
                    jobs={columnJobs}
                    onEdit={(job) => setModal({ job })}
                    onDelete={deleteJob}
                    sortOrder={order}
                    onToggleSort={(id) => setSortOrders((current) => ({ ...current, [id]: (current[id] || 'newest') === 'newest' ? 'oldest' : 'newest' }))}
                    onAdd={(status) => setModal({ job: null, status })}
                    todayDate={todayDate}
                  />
                )
              })}
            </div>
            <DragOverlay>{activeJob ? <JobCard job={activeJob} onEdit={() => {}} onDelete={() => {}} todayDate={todayDate} dragOverlay /> : null}</DragOverlay>
          </DndContext>
        )}
        <footer className="board-footer"><span>MADE FOR THE NEXT CHAPTER</span><span>Everything saved locally, just for you.</span></footer>
      </section>

      {modal && <JobModal job={modal.job} initialStatus={modal.status} resumes={resumes} onClose={() => setModal(null)} onSave={persistJob} />}
      {notice && <div className="toast" role="status">{notice}</div>}
    </main>
  )
}
