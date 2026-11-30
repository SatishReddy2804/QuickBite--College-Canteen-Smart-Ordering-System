/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          navy: '#0B132B',
          midnight: '#1C2541',
          slate: '#3A506B',
          lime: '#10B981', // fresh emerald/lime accent
          emerald: '#059669',
          cream: '#F8FAFC',
          card: '#FFFFFF',
          danger: '#EF4444',
          warning: '#F59E0B'
        }
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
      }
    },
  },
  plugins: [],
}
