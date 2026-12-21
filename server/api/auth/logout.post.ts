export default defineEventHandler(async event => {
  requireSameOrigin(event)
  await clearUserSession(event)
  return { ok: true }
})
