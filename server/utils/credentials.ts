import { createHash, createHmac, timingSafeEqual } from 'node:crypto'
import type { H3Event } from 'h3'
import type { UserSession } from '#auth-utils'

declare module '#auth-utils' {
  interface User {
    role: 'admin'
  }

  interface SecureSessionData {
    adminVersion?: string
  }
}

export function adminSessionVersion(event: H3Event) {
  const config = useRuntimeConfig(event)
  return createHmac('sha256', config.session.password)
    .update(`tannen-tracker/admin-session/v1:${config.adminToken}`)
    .digest('hex')
}

export function isAdminSession(event: H3Event, session: UserSession) {
  return session.user?.role === 'admin'
    && credentialMatches(session.secure?.adminVersion ?? '', adminSessionVersion(event))
}

export function tokenDigest(value: string) {
  return createHash('sha256').update(value).digest('hex')
}

export function guestShareToken(seed: string) {
  return createHmac('sha256', useRuntimeConfig().session.password)
    .update(`tannen-tracker/guest-link/v1:${seed}`)
    .digest('base64url')
}

export function credentialMatches(actual: string, expected: string) {
  return Boolean(expected) && timingSafeEqual(
    Buffer.from(tokenDigest(actual), 'hex'),
    Buffer.from(tokenDigest(expected), 'hex'),
  )
}

export function requireSameOrigin(event: H3Event) {
  const origin = useRuntimeConfig(event).appOrigin || getRequestURL(event).origin
  if (getRequestHeader(event, 'origin') !== origin) {
    throw createError({ statusCode: 403, statusMessage: 'Origin not allowed' })
  }
}
