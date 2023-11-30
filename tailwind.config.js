/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        primary: '#cf6429',
        'neutral-grey': '#f4efe9',
      },
      backgroundImage: {
        'catering-form-background': "url('/photos/catering/form-background.jpg')",
      }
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
