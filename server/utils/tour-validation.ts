import { DateTime } from 'luxon'
import { z } from 'zod'
import { createError, getRequestHeader, setResponseHeader, type H3Event } from 'h3'
import { tourTimeZone } from '../../shared/utils/tour-time.ts'

export const calendarDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine(value => DateTime.fromISO(value, { zone: tourTimeZone }).isValid)
export const positiveId = z.number().int().positive()
export const latitude = z.number().min(-90).max(90)
export const longitude = z.number().min(-180).max(180)
export const revisionBody = z.object({ revision: z.number().int().nonnegative() })
export const tourDetails = z.object({
  name: z.string().trim().min(1).max(120),
  plannedDate: calendarDate,
  plannedTime: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/).nullable().optional(),
  groupSize: z.number().int().positive().nullable().optional(),
})
export const stopDetails = z.object({
  label: z.string().trim().min(1).max(120),
  latitude,
  longitude,
})

export function validate<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value)
  if (!result.success) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid input' })
  }
  return result.data
}

const maxBodyBytes = 64 * 1024

export async function readSmallBody(event: H3Event) {
  const tooLarge = () => {
    setResponseHeader(event, 'Connection', 'close')
    return createError({ statusCode: 413, statusMessage: 'Request body too large' })
  }
  if (Number(getRequestHeader(event, 'content-length')) > maxBodyBytes) throw tooLarge()
  const chunks: Buffer[] = []
  let bytes = 0
  for await (const chunk of event.node.req.iterator({ destroyOnReturn: false }) as AsyncIterable<Buffer>) {
    bytes += chunk.length
    if (bytes > maxBodyBytes) throw tooLarge()
    chunks.push(chunk)
  }
  return Buffer.concat(chunks, bytes).toString('utf8')
}

export async function tourBody<T>(event: H3Event, schema: z.ZodType<T>) {
  const raw = await readSmallBody(event)
  let value: unknown
  try {
    value = JSON.parse(raw)
  } catch {
    throw createError({ statusCode: 400, statusMessage: 'Invalid JSON' })
  }
  return validate(schema, value)
}
