import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Built into /docs so GitHub Pages can serve it straight from the main branch.
export default defineConfig({
  base: './',
  plugins: [react()],
  build: { outDir: 'docs', emptyOutDir: true },
})
