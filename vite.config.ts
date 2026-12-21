import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  base: '/Ferias2027/',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg'],
      manifest: {
        name: 'Férias 2027 · Porto Seguro',
        short_name: 'Férias 2027',
        description: 'Roteiro e controle da viagem em família.',
        theme_color: '#0d6b66',
        background_color: '#f5f7f4',
        display: 'standalone',
        scope: '/Ferias2027/',
        start_url: '/Ferias2027/',
        icons: [{ src: 'icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any maskable' }]
      },
      workbox: {
        navigateFallback: '/Ferias2027/index.html',
        globPatterns: ['**/*.{js,css,html,svg,webmanifest}']
      }
    })
  ]
})