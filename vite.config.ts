import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

// base './' so the built app works from any folder (GitHub Pages, preview links)
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
})
