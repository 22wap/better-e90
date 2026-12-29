import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'

export default defineConfig({ plugins: [vue()], server: { host: process.env.HOST ?? '127.0.0.1', strictPort: true } })
