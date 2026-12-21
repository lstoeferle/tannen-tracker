import de from '../../i18n/locales/de.json'

function escapeAttribute(value: string) {
  return value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
}

export default defineNitroPlugin(nitro => {
  // The guest page renders in the browser, but chat previews read the initial HTML.
  nitro.hooks.hook('render:html', (html, { event }) => {
    const url = getRequestURL(event)
    const token = /^\/t\/([A-Za-z0-9_-]{43})\/?$/.exec(url.pathname)?.[1]
    if (!token) return

    try {
      const tour = findSharedTour(getDatabase(), tokenDigest(token))
      if (!tour) return

      const origin = useRuntimeConfig(event).appOrigin || url.origin
      const image = new URL('/icons/icon-512.png', origin).href
      const guestUrl = new URL(`/t/${token}`, origin).href
      html.head.push(
        `<meta property="og:title" content="${escapeAttribute(tour.name)}">`,
        `<meta property="og:description" content="${escapeAttribute(de.guest.previewDescription)}">`,
        '<meta property="og:site_name" content="Tannen-Tracker">',
        '<meta property="og:type" content="website">',
        `<meta property="og:url" content="${escapeAttribute(guestUrl)}">`,
        `<meta property="og:image" content="${escapeAttribute(image)}">`,
        `<meta property="og:image:alt" content="${escapeAttribute(de.guest.previewImageAlt)}">`,
      )
    } catch {
      // Keep serving the guest page without logging its secret URL.
      console.error('Guest link preview unavailable')
    }
  })
})
