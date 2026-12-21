/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', '-apple-system', 'BlinkMacSystemFont', 'SF Pro Display', 'SF Pro Text', 'Segoe UI', 'sans-serif'],
      },
      colors: {
        midnight: '#0B1220',
        ocean: '#17243A',
        appleBlue: '#007AFF',
        windCyan: '#00C7BE',
        sysGreen: '#30D158',
        warnAmber: '#FF9F0A',
        critRed: '#FF453A',
      },
      boxShadow: {
        glass: '0 12px 40px -10px rgba(0, 0, 0, 0.45)',
        soft: '0 8px 24px -8px rgba(11, 18, 32, 0.25)',
      },
    },
  },
  plugins: [],
};
