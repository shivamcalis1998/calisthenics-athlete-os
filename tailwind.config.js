/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./app/**/*.{ts,tsx}', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // Athlete OS — near-black base + graphite card surfaces
        ink: {
          900: '#090a0b', // --bg
          800: '#0c0d0f', // --side
          700: '#151719', // --card
          600: '#1b1d1f', // --raised
          500: '#101213', // --card-bot
          400: '#252A2C',
        },
        line: {
          DEFAULT: 'rgba(255,255,255,0.07)',
          strong: 'rgba(255,255,255,0.11)',
        },
        // Electric lime accent (--lime family)
        lime: {
          DEFAULT: '#80F02A',
          50: '#eafed6',
          100: '#d4fcad',
          200: '#b6fa6f',
          300: '#A1FF42', // --lime-b (bright)
          400: '#80F02A', // --lime
          500: '#58C418', // --lime-d
          600: '#479d13',
          glow: 'rgba(128,240,42,0.16)',
          on: '#0B1604', // --on-lime (text on lime)
        },
        // Supporting data-viz accents
        blue: { DEFAULT: '#3B8CF5' },
        violet: { DEFAULT: '#A35CF2' },
        indigo: { DEFAULT: '#6D7EE8' },
        ember: { DEFAULT: '#FF8A1D' },
        muted: {
          DEFAULT: '#A6A8AA', // --ink-2
          soft: '#777B7E', // --ink-3
        },
      },
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
      },
      borderRadius: {
        xl: '0.9rem',
        '2xl': '1.25rem',
        '3xl': '1.75rem',
      },
      boxShadow: {
        card: '0 14px 34px rgba(0,0,0,0.35), inset 0 1px 0 rgba(255,255,255,0.03)',
        glow: '0 0 0 1px rgba(128,240,42,0.4), 0 0 24px -4px rgba(128,240,42,0.35)',
        'go': '0 6px 22px rgba(128,240,42,0.22)',
      },
      keyframes: {
        'fade-in': {
          '0%': { opacity: '0', transform: 'translateY(6px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        shimmer: {
          '100%': { transform: 'translateX(100%)' },
        },
        'pulse-ring': {
          '0%': { boxShadow: '0 0 0 0 rgba(128,240,42,0.4)' },
          '70%': { boxShadow: '0 0 0 12px rgba(128,240,42,0)' },
          '100%': { boxShadow: '0 0 0 0 rgba(128,240,42,0)' },
        },
      },
      animation: {
        'fade-in': 'fade-in 0.35s ease-out both',
        shimmer: 'shimmer 1.5s infinite',
        'pulse-ring': 'pulse-ring 2s infinite',
      },
    },
  },
  plugins: [],
}
