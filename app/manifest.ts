import type { MetadataRoute } from 'next'

// Web App Manifest — makes the app installable on mobile + desktop.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Calisthenics Athlete OS',
    short_name: 'Athlete OS',
    description: 'Build strength. Master control. Become an athlete — your personal calisthenics training command centre.',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#090a0b',
    theme_color: '#090a0b',
    categories: ['health', 'fitness', 'sports', 'lifestyle'],
    icons: [
      { src: '/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
      { src: '/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'maskable' },
    ],
  }
}
