import withNuxt from './.nuxt/eslint.config.mjs'

export default withNuxt(
  {
    name: 'tannen-tracker/brand',
    files: ['app/components/Brand.vue'],
    rules: { 'vue/multi-word-component-names': 'off' },
  },
  {
    name: 'tannen-tracker/admin-layout',
    files: ['app/pages/admin/**/*.vue'],
    // The shared shell spaces the admin page sections as direct children.
    rules: { 'vue/no-multiple-template-root': 'off' },
  },
)
