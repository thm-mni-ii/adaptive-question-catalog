import '@mdi/font/css/materialdesignicons.css'
import 'vuetify/styles'

import { createVuetify } from 'vuetify'
import { de, en } from 'vuetify/locale'

const BLUE = {
  300: '#93C5FD',
  500: '#3B82F6',
  600: '#2563EB',
  700: '#1D4ED8'
} as const

export const BORDER_STRONG = '#CBD5E1'

export const competencyGraphPalette = {
  textPrimary: '#0F172A',
  accent: BLUE[600],
  courseNode: BLUE[500],
  questionNode: '#8CA2BE',
  edgeDefault: '#B8C6D8',
  edgeFocus: '#627992',
  labelBackground: '#EEF3F8'
} as const

export default createVuetify({
  components: {},
  locale: { locale: 'de', fallback: 'en', messages: { de, en } },
  defaults: {
    // Normale Schreibweise statt Großbuchstaben, damit Aktionen gut lesbar bleiben.
    VBtn: { class: 'text-none', style: 'letter-spacing: normal' },
    VTab: { class: 'text-none', style: 'letter-spacing: normal' }
  },
  theme: {
    themes: {
      light: {
        colors: {
          background: '#F6F8F7',
          surface: '#FFFFFF',
          primary: BLUE[600],
          'primary-dark': BLUE[700],
          'primary-light': BLUE[300],
          secondary: BLUE[500],
          error: '#E74C3C',
          info: BLUE[500],
          success: BLUE[500],
          warning: '#FB8C00',
          'app-surface-muted': '#F1F5F9',
          'app-text-primary': '#1F2937',
          'app-text-secondary': '#6B7280',
          'app-border': '#E5E7EB',
          'app-border-strong': BORDER_STRONG
        }
      }
    }
  }
})
