import { execFileSync } from 'node:child_process'
import { fileURLToPath, URL } from 'node:url'

import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import vueJsx from '@vitejs/plugin-vue-jsx'
import eslintPlugin from 'vite-plugin-eslint'
import vuetify from 'vite-plugin-vuetify'

// The host-side dev server uses the same public FBS settings as the Compose API.
function localFbsSettings() {
  const root = fileURLToPath(new URL('../', import.meta.url))
  const compose = execFileSync('docker', ['compose', 'config', '--format', 'json', 'api'], { cwd: root, encoding: 'utf8' })
  const { JWT_ISSUER, OIDC_CLIENT_ID } = JSON.parse(compose).services.api.environment
  return {
    'import.meta.env.VITE_FBS_HOST_ORIGIN': JSON.stringify(JWT_ISSUER),
    'import.meta.env.VITE_FBS_PROVIDER_ID': JSON.stringify(OIDC_CLIENT_ID)
  }
}

export default defineConfig(({ command, isPreview }) => ({
  envDir: false,
  define: command === 'serve' && !isPreview ? localFbsSettings() : {},
  base: process.env.AQC_BASE_PATH ?? '/',
  css: {
    postcss: {
      plugins: [
        {
          postcssPlugin: 'internal:charset-removal',
          AtRule: {
            charset: (atRule: any) => {
              if (atRule.name === 'charset') {
                atRule.remove()
              }
            }
          }
        }
      ]
    },
    preprocessorOptions: {
      scss: {
        additionalData: `@import "@/assets/settings.scss";`
      }
    }
  },
  plugins: [
    vue(),
    vueJsx(),
    eslintPlugin(),
    vuetify({
      autoImport: true
    })
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url))
    }
  },
  server: {
    host: true,
    port: 8086,
    strictPort: true,
    proxy: {
      '/api_v1': {
        target: 'http://127.0.0.1:3000/',
        changeOrigin: true,
        secure: false
      },
      '/api_v2': {
        target: 'http://127.0.0.1:3001/',
        changeOrigin: true,
        secure: false
      },
      '/core': {
        target: 'https://127.0.0.1/',
        changeOrigin: true,
        secure: false,
        rewrite: (path) => path.replace(/^\/core/, '/api/v1')
      }
    }
  }
}))
