import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig(({ command }) => ({
  // GitHub Pages serves this project at /wrapped_in_time/.
  base: command === 'build' ? '/wrapped_in_time/' : '/',
  plugins: [react()],
}))
