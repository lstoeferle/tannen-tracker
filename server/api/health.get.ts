import { tours } from '../db/schema'

export default defineEventHandler(event => {
  try {
    getDatabase().select({ id: tours.id }).from(tours).limit(1).get()
    return { ok: true }
  } catch {
    setResponseStatus(event, 503)
    return { ok: false }
  }
})
