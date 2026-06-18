import type { Config } from 'tailwindcss'

const config: Config = {
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          50:  '#EEF0FF',
          100: '#DDE2FF',
          400: '#7B8FFF',
          500: '#5570F1',
          600: '#3D56D9',
        },
        surface: '#F5F7FF',
        card:    '#FFFFFF',
      },
      boxShadow: {
        card: '0 2px 12px rgba(85,112,241,0.08)',
        popup: '0 8px 32px rgba(85,112,241,0.16)',
      },
    },
  },
  plugins: [],
}

export default config
