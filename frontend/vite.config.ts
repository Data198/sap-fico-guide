import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// base './' and hash routes (see main.tsx) let the demo run from any static host.
export default defineConfig(({ mode }) => ({
  plugins: [react()],
  base: mode === 'demo' ? './' : '/',
  build: { target: 'es2022', outDir: mode === 'demo' ? 'dist-demo' : 'dist' },
  server: { port: 5180, fs: { allow: ['..'] }, proxy: { '/api': 'http://localhost:8010' } },
}))
