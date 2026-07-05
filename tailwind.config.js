/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        cream: {
          DEFAULT: '#F5EFE0',
          light: '#FAF6EC',
        },
        maroon: {
          DEFAULT: '#5C1F1F',
          dark: '#3A1313',
        },
        sienna: {
          DEFAULT: '#8B3A2F',
        },
        gold: {
          DEFAULT: '#E8B923',
        },
        orange: {
          DEFAULT: '#E8862E',
        },
        brown: {
          DEFAULT: '#2B1810',
        },
        beige: {
          DEFAULT: '#E4D9C4',
        },
        ocean: {
          DEFAULT: '#2E7FA3',
        }
      },
      fontFamily: {
        sans: ['Poppins', 'Inter', 'sans-serif'],
        display: ['Devanagari', 'serif'], // Fallback display font
      }
    },
  },
  plugins: [],
}
