# Orbit — local-first job tracker

A single-page Kanban board for organizing a job search. Your applications are stored locally in the browser with IndexedDB; there is no backend, account, or network API.

## Run locally

```sh
npm install
npm run dev
```

Create a production build with `npm run build`.

## Features

- Six drag-and-drop stages, with independent scrolling and per-column date sorting
- Add, edit, search, and delete application cards
- Browser IndexedDB persistence via `idb`
- Resume name suggestions based on names already in your tracker
- Optional per-job follow-up reminders with due-today, upcoming, and overdue indicators
- Multiple recruiter/referral contacts per job, including contact details and how you connected
- Dashboard analytics for six-week application trends, response rate, interviews, and offers
- Offer comparison for salary, benefits, location, and response deadlines
- JSON backup export and restore
- Light and dark themes

Backups can contain personal application notes and should be stored accordingly. Clearing this browser's site data will remove locally stored jobs; export a JSON backup to keep a copy.
