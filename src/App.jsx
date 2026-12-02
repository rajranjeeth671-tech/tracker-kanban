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

const COLUMNS = [
  { id: 'wishlist', label: 'Wishlist', color: '#818cf8', tint: 'violet' },
  { id: 'applied', label: 'Applied', color: '#60a5fa', tint: 'blue' },
  { id: 'follow-up', label: 'Follow-up', color: '#fbbf24', tint: 'amber' },
  { id: 'interview', label: 'Interview', color: '#c084fc', tint: 'purple' },
  { id: 'offer', label: 'Offer', color: '#34d399', tint: 'green' },
  { id: 'rejected', label: 'Rejected', color: '#fb7185', tint: 'rose' },
]

const EMPTY_FORM = {
  company: '',
  role: '',
  url: '',
  resume: '',
  appliedDate: today(),
  salary: '',
  notes: '',
  status: 'wishlist',
}

function today() {
  const date = new Date()
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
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
  const jobs = data.map((job) => {
    if (!job || typeof job !== 'object' || !job.company?.trim() || !job.role?.trim() || !validStatuses.has(job.status)) {
      throw new Error('The backup contains a job with missing required fields or an invalid status.')
    }
    return {
      id: typeof job.id === 'string' && job.id ? job.id : makeId(),
      company: String(job.company).trim(),
      role: String(job.role).trim(),
      url: typeof job.url === 'string' ? job.url : '',
      resume: typeof job.resume === 'string' ? job.resume : '',
      appliedDate: typeof job.appliedDate === 'string' ? job.appliedDate : today(),
      salary: typeof job.salary === 'string' ? job.salary : '',
      notes: typeof job.notes === 'string' ? job.notes : '',
      status: job.status,
    }
  })
  if (new Set(jobs.map(({ id }) => id)).size !== jobs.length) {
    throw new Error('The backup contains duplicate job IDs.')
  }
  return jobs
}

function JobCard({ job, onEdit, onDelete, dragOverlay = false }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: job.id })
  const column = COLUMNS.find(({ id }) => id === job.status)
  const age = daysSince(job.appliedDate)
  const isFollowUpOverdue = job.status === 'follow-up' && age > 2
  const style = {
    transform: transform ? `translate3d(${transform.x}px, ${transform.y}px, 0)` : undefined,
    borderLeftColor: isFollowUpOverdue ? '#eab308' : column?.color,
  }
  return (
    <article
      ref={setNodeRef}
      style={style}
      className={`job-card group ${isFollowUpOverdue ? 'job-card-follow-up-overdue' : ''} ${isDragging && !dragOverlay ? 'job-card-dragging' : ''} ${dragOverlay ? 'job-card-overlay' : ''}`}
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

function Column({ column, jobs, onEdit, onDelete, sortOrder, onToggleSort, onAdd }) {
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
          {jobs.map((job) => <JobCard key={job.id} job={job} onEdit={onEdit} onDelete={onDelete} />)}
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
    ? { ...EMPTY_FORM, ...job }
    : { ...EMPTY_FORM, appliedDate: today(), status: initialStatus || 'wishlist' })
  const [error, setError] = useState('')
  const update = (field) => (event) => setForm((current) => ({ ...current, [field]: event.target.value }))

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
    onSave({
      ...form,
      id: job?.id || makeId(),
      company: form.company.trim(),
      role: form.role.trim(),
      url: form.url.trim(),
      resume: form.resume.trim(),
      salary: form.salary.trim(),
      notes: form.notes.trim(),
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
              <span>Status</span>
              <select value={form.status} onChange={update('status')}>
                {COLUMNS.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
              </select>
            </label>
            <label className="form-field">
              <span>Salary range</span>
              <input value={form.salary} onChange={update('salary')} placeholder="e.g. $150-180K" />
            </label>
            <label className="form-field form-full">
              <span>Notes</span>
              <textarea rows="3" value={form.notes} onChange={update('notes')} placeholder="Recruiter, referral, interview notes..." />
            </label>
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

  const resumes = useMemo(() => [...new Set(jobs.map(({ resume }) => resume).filter(Boolean))].sort(), [jobs])
  const filteredJobs = useMemo(() => {
    const query = search.trim().toLowerCase()
    return jobs.filter((job) => !query || job.company.toLowerCase().includes(query) || job.role.toLowerCase().includes(query))
  }, [jobs, search])
  const totalActive = jobs.filter(({ status }) => status !== 'rejected').length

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
                  />
                )
              })}
            </div>
            <DragOverlay>{activeJob ? <JobCard job={activeJob} onEdit={() => {}} onDelete={() => {}} dragOverlay /> : null}</DragOverlay>
          </DndContext>
        )}
        <footer className="board-footer"><span>MADE FOR THE NEXT CHAPTER</span><span>Everything saved locally, just for you.</span></footer>
      </section>

      {modal && <JobModal job={modal.job} initialStatus={modal.status} resumes={resumes} onClose={() => setModal(null)} onSave={persistJob} />}
      {notice && <div className="toast" role="status">{notice}</div>}
    </main>
  )
}
