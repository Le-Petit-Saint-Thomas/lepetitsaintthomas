const colors = require("tailwindcss/colors");

/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./pages/**/*.{js,ts,jsx,tsx}",
    "./components/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    colors: {
      orange: "#c2693b",
      gray: "#404040",
      black: "#000000",
      white: "#FFFFFF",
    },
  },
  plugins: [],
};
