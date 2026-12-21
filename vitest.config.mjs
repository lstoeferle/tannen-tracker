import { defineVitestConfig } from '@nuxt/test-utils/config'

let nuxtAliases = []

const nuxtTestConfig = defineVitestConfig({
  test: {
    include: ['tests/components/*.test.mjs'],
    environment: 'nuxt',
    environmentOptions: {
      nuxt: {
        domEnvironment: 'happy-dom',
        overrides: {
          buildDir: '.nuxt/vitest',
          hooks: {
            'vite:configResolved': (config, { isClient }) => {
              // Preserve Nuxt's array of aliases when test-utils merges its object of test aliases.
              if (isClient && Array.isArray(config.resolve?.alias)) nuxtAliases = config.resolve.alias
            },
          },
        },
      },
    },
    setupFiles: ['tests/components/setup.mjs'],
  },
})

export default async () => {
  const config = await nuxtTestConfig()
  const testAliases = Object.entries(config.resolve.alias).map(([find, replacement]) => ({ find, replacement }))
  config.resolve.alias = [...testAliases, ...nuxtAliases]
  // The hook runs only while generating the config and cannot be sent to Vitest workers.
  delete config.test.environmentOptions.nuxt.overrides.hooks
  return config
}
