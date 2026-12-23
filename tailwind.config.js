/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.tsx'],
  theme: {
    extend: {
      fontFamily: { sans: ['"Geist Variable"', 'system-ui', 'sans-serif'] },
      colors: {
        bg: '#0b1326', side: '#111a2e', card: '#151e33', inset: '#0f1830', soft: '#17213a',
        line: '#24304b', line2: '#2f3c5a', edge: '#3a4867', track: '#2a3652',
        ink: '#f1f5f9', body: '#c6d2e6', muted: '#a3b3cc', up: '#6ee7b7', down: '#fda4af', warn: '#fcd34d',
        brand: '#7c3aed', hero: '#6d28d9', deep: '#5b21b6', accent: '#a78bfa', link: '#c4b5fd', active: '#3b2a75',
      },
    },
  },
};
