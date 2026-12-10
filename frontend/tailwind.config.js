/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          primary: '#0F766E',
          dark: '#134E4A',
          light: '#CCFBF1',
        },
        surface: {
          bg: '#F8FAFC',
          card: '#FFFFFF',
        },
        status: {
          warning: '#F59E0B',
          emergency: '#DC2626',
          success: '#16A34A',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        heading: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
