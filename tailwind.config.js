/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    fontFamily: {
      goudy: ['Sorts Mill Goudy', 'serif'],
    },
  },
  plugins: [],
  corePlugins: {
    preflight: false,
  }
};
