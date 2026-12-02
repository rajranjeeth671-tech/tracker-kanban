import { openDB } from 'idb'

const DATABASE_NAME = 'orbit-job-tracker'
const STORE_NAME = 'jobs'

const database = openDB(DATABASE_NAME, 1, {
  upgrade(db) {
    if (!db.objectStoreNames.contains(STORE_NAME)) {
      db.createObjectStore(STORE_NAME, { keyPath: 'id' })
    }
  },
})

export async function getJobs() {
  return (await database).getAll(STORE_NAME)
}

export async function saveJob(job) {
  return (await database).put(STORE_NAME, job)
}

export async function removeJob(id) {
  return (await database).delete(STORE_NAME, id)
}

export async function replaceJobs(jobs) {
  const db = await database
  const transaction = db.transaction(STORE_NAME, 'readwrite')
  await transaction.store.clear()
  await Promise.all(jobs.map((job) => transaction.store.put(job)))
  await transaction.done
}
