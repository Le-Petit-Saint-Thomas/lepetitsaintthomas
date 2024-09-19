/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        primary: '#D0C4B8',
        secondary: '#414530',
      },
      backgroundImage: {
        'home-banner': "url('/photos/home/banner.jpg')",
      },
    },
    fontFamily: {
      goudy: ['Sorts Mill Goudy', 'serif'],
      barlow: ['Barlow', 'serif'],
      tanMeringue: ['Tan Meringue', 'serif'],
    },
  },
  plugins: [],
  corePlugins: {
    preflight: false,
  },
};
