/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        primary: '#d1c6ba',
        secondary: '#414530',
      },
      backgroundImage: {
        'welcome-banner': "url('/photos/restaurant/banner.jpg')",
      },
    },
    fontFamily: {
      goudy: ['Sorts Mill Goudy', 'serif'],
      barlow: ['Barlow', 'serif'],
    },
  },
  plugins: [],
  corePlugins: {
    preflight: false,
  },
};
