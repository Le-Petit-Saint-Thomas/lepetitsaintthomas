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
        // Banners were migrated to next/image; only the below-the-fold footer
        // backgrounds remain as CSS background-images.
        'about-footer': "url('/photos/about/footer.jpg')",
        'wine-footer': "url('/photos/wine/footer.jpg')",
        'catering-footer': "url('/photos/catering/footer.jpg')",
        'restaurant-footer': "url('/photos/restaurant/footer.jpg')",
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
