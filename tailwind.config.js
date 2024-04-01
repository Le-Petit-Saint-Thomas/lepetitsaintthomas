/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        primary: '#cf6429',
        'neutral-grey': '#f4efe9',
      },
      backgroundImage: {
        'booking-restaurant-form': "url('/photos/booking/form-restaurant.jpg')",
        'booking-catering-form': "url('/photos/booking/form-catering.jpg')",
        'about-footer': "url('/photos/about/footer.jpg')",
        'wine-banner': "url('/photos/wine/banner.jpg')",
        'wine-footer': "url('/photos/wine/footer.jpg')",
        'catering-banner': "url('/photos/catering/banner.jpg')",
        'catering-footer': "url('/photos/catering/footer.jpg')",
        'restaurant-banner': "url('/photos/restaurant/banner.jpg')",
        'restaurant-footer': "url('/photos/restaurant/footer.jpg')",
        'housing-banner': "url('/photos/housing/banner.jpg')",
        'housing-footer': "url('/photos/housing/footer.png')",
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
