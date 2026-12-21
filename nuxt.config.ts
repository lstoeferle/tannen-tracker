import { fileURLToPath } from 'node:url'
import type { NitroConfig } from 'nitropack/types'

const defaultLocale = { code: 'de', language: 'de-DE', file: 'de.json' }
const privateHeaders = {
  'cache-control': 'no-store',
  'referrer-policy': 'no-referrer',
  'x-robots-tag': 'noindex, nofollow',
}
const privateRoute = { headers: privateHeaders, cache: false } as const
const securityHeaders = {
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'permissions-policy': 'camera=(), microphone=(), geolocation=()',
  'referrer-policy': 'no-referrer',
  'content-security-policy-report-only': [
    "default-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "frame-ancestors 'none'",
    "form-action 'self'",
    "img-src 'self' data: https://tile.openstreetmap.org",
    "style-src 'self' 'unsafe-inline'",
  ].join('; '),
}

const nitro = {
  preset: 'node-server',
  externals: {
    // The Docker image runs the migration script with Nitro's bundled dependencies.
    traceInclude: [fileURLToPath(new URL('./scripts/migrate.mjs', import.meta.url))],
  },
  routeRules: {
    '/**': { headers: securityHeaders },
    '/sw.js': {
      headers: {
        'cache-control': 'no-cache',
        'content-security-policy-report-only': `${securityHeaders['content-security-policy-report-only']}; connect-src https://tile.openstreetmap.org`,
      },
    },
    '/admin': privateRoute,
    '/admin/**': privateRoute,
    '/t': privateRoute,
    '/t/**': privateRoute,
    '/api/**': privateRoute,
  },
} satisfies NitroConfig

export default defineNuxtConfig({
  compatibilityDate: '2025-11-01',
  modules: ['@nuxt/ui', 'nuxt-auth-utils', '@nuxt/eslint', '@nuxtjs/i18n'],
  i18n: {
    defaultLocale: defaultLocale.code,
    locales: [defaultLocale],
    strategy: 'no_prefix',
    detectBrowserLanguage: false,
  },
  css: ['~/assets/main.css'],
  vite: {
    // Resolve Nuxt's generated absolute async-helper import like its bare import.
    resolve: { alias: [{ find: /^.*\/node_modules\/unctx\/dist\/index\.mjs$/, replacement: 'unctx' }] },
  },
  nitro,
  routeRules: { '/t/**': { ssr: false } },
  runtimeConfig: {
    adminToken: '',
    trackingUsername: '',
    trackingToken: '',
    databasePath: './data/tannen-tracker.sqlite',
    appOrigin: '',
    trustProxyClientIp: false,
    session: {
      password: '',
      maxAge: 8 * 60 * 60,
      sessionHeader: false,
      cookie: { secure: true, httpOnly: true, sameSite: 'lax' },
    },
  },
  app: {
    head: {
      htmlAttrs: { lang: defaultLocale.language },
      titleTemplate: '%s · Tannen-Tracker',
      viewport: 'width=device-width, initial-scale=1, viewport-fit=cover',
    },
  },
})
