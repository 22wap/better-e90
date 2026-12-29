import { defineConfig } from 'vite'

export default defineConfig({ root: 'web', server: { host: process.env.HOST ?? '127.0.0.1', strictPort: true } })
