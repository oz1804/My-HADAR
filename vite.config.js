import process from 'node:process'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  return {
    plugins: [
      react(),
      tailwindcss(),
    ],
    server: {
      // בפיתוח: כל קריאה ל-/api עוברת לשרת ה-NestJS המקומי (שמוגדר עם app.setGlobalPrefix('api')), כך שהממשק וה-API באותה כתובת (בלי CORS)
      proxy: {
        '/api': { target: env.API_PROXY_TARGET || 'http://localhost:3000', changeOrigin: true },
      },
    },
  }
})
