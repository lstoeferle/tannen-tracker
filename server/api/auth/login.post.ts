import { isIP } from 'node:net'
import { z } from 'zod'

const attempts = new Map<string, { count: number, expires: number }>()
const windowMs = 10 * 60 * 1000
let sweepAt = 0

export default defineEventHandler(async event => {
  requireSameOrigin(event)
  const now = Date.now()
  const forwardedIp = useRuntimeConfig(event).trustProxyClientIp
    ? getRequestHeader(event, 'x-tannen-client-ip')
    : undefined
  const key = forwardedIp && isIP(forwardedIp) ? forwardedIp : (getRequestIP(event) ?? 'unknown')
  if (now >= sweepAt) {
    for (const [ip, attempt] of attempts) {
      if (attempt.expires <= now) attempts.delete(ip)
    }
    sweepAt = now + 60_000
  }
  const previous = attempts.get(key)
  if (!previous && attempts.size >= 4096) {
    setResponseHeader(event, 'Retry-After', 60)
    throw createError({ statusCode: 429, statusMessage: 'Too many login attempts' })
  }
  const attempt = previous && previous.expires > now ? previous : { count: 0, expires: now + windowMs }
  if (attempt.count >= 10) {
    setResponseHeader(event, 'Retry-After', Math.ceil((attempt.expires - now) / 1000))
    throw createError({ statusCode: 429, statusMessage: 'Too many login attempts' })
  }
  attempt.count++
  attempts.set(key, attempt)

  const { token } = await tourBody(event, z.object({ token: z.string().max(512) }))
  if (!credentialMatches(token, useRuntimeConfig(event).adminToken)) {
    throw createError({ statusCode: 401, statusMessage: 'Invalid credentials' })
  }
  await replaceUserSession(event, {
    user: { role: 'admin' },
    secure: { adminVersion: adminSessionVersion(event) },
  })
  attempts.delete(key)
  return { ok: true }
})
