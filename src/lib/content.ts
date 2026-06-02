import type { Activity, FooterLink, GalleryImage, Hotel, Service } from "@/types/content";

export const hotels: Hotel[] = [
  {
    slug: "bellevoire-montmartre",
    name: "Bellevoire Montmartre",
    description:
      "Nestled in the artistic heart of Paris, this boutique hotel blends bohemian charm with serene garden courtyards and panoramic city views.",
    href: "/hotels/bellevoire-montmartre",
    thumbImage: "/images/hotels/montmartre-thumb.jpeg",
    mainImage: "/images/hotels/montmartre-main.jpeg",
  },
  {
    slug: "bellevoire-champs-elysees",
    name: "Bellevoire Champs-Élysées",
    description:
      "Just steps from luxury shopping and iconic landmarks, experience modern elegance and refined Parisian glamour.",
    href: "/hotels/bellevoire-champs-elysees",
    thumbImage: "/images/hotels/champs-elysees-thumb.jpeg",
    mainImage: "/images/hotels/champs-elysees-main.png",
  },
  {
    slug: "bellevoire-saint-germain",
    name: "Bellevoire Saint-Germain",
    description:
      "Tucked into the storied Left Bank, Bellevoire Saint-Germain is a refined retreat for the poetic soul. Surrounded by art galleries, antique bookstores, historic cafés.",
    href: "/hotels/bellevoire-saint-germain",
    thumbImage: "/images/hotels/saint-germain-thumb.png",
    mainImage: "/images/hotels/saint-germain-main.png",
  },
];

export type HotelDetail = Hotel & {
  tagline: string;
  intro: string;
  storyHeading: string;
  storyBody: string;
  designToneSubtitle: string;
  rooms: { count: string; name: string; description: string }[];
  roomFeaturesTitle: string;
  roomFeatures: string[];
  amenitiesSubtitle: string;
  amenities: { title: string; description: string }[];
  locationHeading: string;
  locationBody: string;
  galleryHeading: string;
  galleryBlurb: string;
  galleryImages: { src: string; alt: string }[];
};

export const hotelDetails: Record<string, HotelDetail> = {
  "bellevoire-montmartre": {
    ...hotels[0],
    tagline: "Where Elegance Meets Ease",
    intro:
      "Bellevoire Montmartre features 18 uniquely designed rooms, each thoughtfully crafted to reflect the artistic soul of Montmartre while offering modern-day comfort.",
    storyHeading: "A Parisian Stay Like No Other",
    storyBody:
      "At Bellevoire Montmartre, you're not just staying in a hotel — you're stepping into a story of beauty, art, and soul. Whether you're here for romance, inspiration, or relaxation, every detail is designed to create a memorable Parisian experience.",
    designToneSubtitle:
      "Inspired by the golden age of Montmartre's revolution. Rich velvet textures & locally sourced antiques create a soulful aesthetic.",
    rooms: [
      { count: "6", name: "Deluxe Rooms", description: "Elegant queen beds, large windows overlooking the garden, and curated vintage décor." },
      { count: "5", name: "Montmartre View Rooms", description: "City-facing rooms with postcard-worthy views of Montmartre rooftops and the Eiffel Tower in the distance." },
      { count: "4", name: "Garden Suites", description: "Spacious king suites with private balconies opening to our serene inner courtyard." },
      { count: "3", name: "Bellevoire Signature Suites", description: "Top-floor panoramic suites with a private terrace, walk-in showers, reading nooks, and designer furnishings." },
    ],
    roomFeaturesTitle: "Each room includes:",
    roomFeatures: [
      "Plush bedding with high-thread-count linens",
      "Marble bathrooms with rain showers",
      "Artisan-crafted furniture",
      "High-speed Wi-Fi",
      "Flat-screen TV with international channels",
      "Eco-friendly toiletries",
      "Complimentary minibar with French delicacies",
    ],
    amenitiesSubtitle: "Comfort and Tranquility at Every Turn",
    amenities: [
      { title: "Secret Courtyard Garden", description: "A tranquil green space perfect for morning coffee or evening wine." },
      { title: "Panoramic Rooftop Lounge", description: "Enjoy sunsets and skyline views over Paris." },
      { title: "Bellevoire Breakfast", description: "Locally sourced organic ingredients served in-room or garden-side." },
      { title: "24/7 Concierge", description: "Personalized experiences, restaurant bookings, and neighborhood secrets." },
      { title: "Art Library & Reading Room", description: "Cozy space featuring Parisian art books and vintage records." },
      { title: "In-Room Spa Services", description: "Massage, facials, and wellness treatments available on request." },
    ],
    locationHeading: "Location",
    locationBody:
      "Just steps from the Sacré-Cœur Basilica, Place du Tertre, and countless galleries and cafés, Bellevoire Montmartre places you at the cultural and creative heart of Paris.",
    galleryHeading: "A Glimpse of Bellevoire - Montmartre",
    galleryBlurb:
      "Discover the timeless charm of Bellevoire Montmartre through curated visuals of our rooms, gardens, and breathtaking views.",
    galleryImages: [
      // Match bundle order: WxpSVkj47 (5), VVHoIQ6v (4), aBAIVgABn (1), 8orgR1nd (2), tonXqKxJ (3)
      { src: "/images/hotels/montmartre/glimpse-5.jpeg", alt: "Bellevoire Montmartre" },
      { src: "/images/hotels/montmartre/glimpse-4.jpeg", alt: "Bellevoire Montmartre" },
      { src: "/images/hotels/montmartre/glimpse-1.jpeg", alt: "Bellevoire Montmartre" },
      { src: "/images/hotels/montmartre/glimpse-2.jpeg", alt: "Bellevoire Montmartre" },
      { src: "/images/hotels/montmartre/glimpse-3.jpeg", alt: "Bellevoire Montmartre" },
    ],
  },
  "bellevoire-champs-elysees": {
    ...hotels[1],
    tagline: "Parisian Prestige, Redefined",
    intro:
      "Bellevoire Champs-Élysées offers 22 meticulously styled rooms and suites, blending modern Parisian design with comfort and class.",
    storyHeading: "Bellevoire, Reimagined",
    storyBody:
      "At Bellevoire Champs-Élysées, luxury isn't loud — it's curated, personal, and deeply Parisian. Whether you're in town for fashion, business, or romance, our boutique hotel offers a stay that's both memorable and meaningful.",
    designToneSubtitle: "With a color palette of ivory, gold, and deep charcoal",
    rooms: [
      { count: "8", name: "Deluxe Rooms", description: "Featuring soft neutral palettes, plush king beds, and large windows overlooking the iconic Parisian boulevards." },
      { count: "6", name: "Avenue View Rooms", description: "Elegant rooms with direct views of the Champs-Élysées and custom furniture inspired by mid-century Paris." },
      { count: "5", name: "Bellevoire Prestige Suites", description: "Spacious, light-filled suites with private balconies, premium furnishings, and designer lighting." },
      { count: "3", name: "Grand Parisian Residences", description: "Ultimate indulgence — expansive suites with dining areas, soaking tubs, curated art, and full panoramic city views." },
    ],
    roomFeaturesTitle: "Each room includes:",
    roomFeatures: [
      "High-thread-count linens & premium mattresses",
      "Marble-clad bathrooms with rain showers or tubs",
      "Soundproof windows",
      "In-room espresso bar",
      "Complimentary Wi-Fi and entertainment system",
      "Handcrafted minibar selection",
      "Signature Bellevoire fragrance amenities",
    ],
    amenitiesSubtitle: "Elevated Comfort in Every Detail",
    amenities: [
      { title: "Private Rooftop Lounge", description: "Sunset cocktails with views of the Eiffel Tower." },
      { title: "In-Room Dining", description: "Refined French cuisine brought to your door." },
      { title: "Wellness Studio", description: "Personal training, yoga, and massage services." },
      { title: "Concierge Services", description: "From private drivers to exclusive shopping appointments." },
      { title: "Petite Bellevoire Café", description: "A stylish breakfast and afternoon tea lounge." },
      { title: "VIP Transfers", description: "Luxury car service to/from Charles de Gaulle or Le Bourget." },
    ],
    locationHeading: "Location",
    locationBody:
      "Located on the legendary Champs-Élysées, the hotel places you moments away from the Arc de Triomphe, Place de la Concorde, and the finest haute couture fashion houses in Paris.",
    galleryHeading: "A Glimpse of Bellevoire Champs-Élysées",
    galleryBlurb:
      "Step inside the elegance of Bellevoire Champs-Élysées through captivating visuals — from opulent suites and rooftop views to quiet corners of refined Parisian charm.",
    galleryImages: [
      { src: "/images/hotels/champs-elysees/gallery-01.jpeg", alt: "Bellevoire Champs-Élysées" },
      { src: "/images/hotels/champs-elysees/gallery-02.jpeg", alt: "Bellevoire Champs-Élysées" },
      { src: "/images/hotels/champs-elysees/gallery-03.jpeg", alt: "Bellevoire Champs-Élysées" },
      { src: "/images/hotels/champs-elysees/design-tone.png", alt: "Bellevoire Champs-Élysées" },
    ],
  },
  "bellevoire-saint-germain": {
    ...hotels[2],
    tagline: "Where Paris Thinks, Dreams, and Sleeps",
    intro:
      "Bellevoire Saint-Germain features 16 character-rich rooms, blending classical French architecture with modern bohemian warmth.",
    storyHeading: "Bellevoire for the Soul",
    storyBody:
      "At Bellevoire Saint-Germain, every moment is an invitation to slow down, reflect, and reconnect — with Paris, with beauty, and with yourself.",
    designToneSubtitle: "A blend of Left Bank charm and quiet luxury",
    rooms: [
      { count: "6", name: "Classic Rooms", description: "Cozy and elegant, with exposed beams, vintage furnishings, and views over cobbled streets." },
      { count: "4", name: "Seine View Rooms", description: "Romantic, light-filled rooms facing the river — perfect for dreamy mornings and sunset reflections." },
      { count: "4", name: "Writer's Suites", description: "Inspired by literary legends, each suite features a quiet writing corner, curated art, and deep soaking tubs." },
      { count: "2", name: "Bellevoire Library Suites", description: "Lined with antique books and furnished with custom pieces, these top-floor suites offer immersive comfort and cityscape views." },
    ],
    roomFeaturesTitle: "Room features include:",
    roomFeatures: [
      "Organic French linens & artisan pillows",
      "Stone bathrooms with walk-in rainfall showers",
      "Built-in reading nooks and writing desks",
      "Curated mini libraries with Parisian classics",
      "High-speed Wi-Fi & Bluetooth speakers",
      "Complimentary organic tea and espresso sets",
    ],
    amenitiesSubtitle: "Quiet Luxury in the Cultural Heart of Paris",
    amenities: [
      { title: "Garden Breakfast Room", description: "Sunlit, serene, and freshly baked each morning." },
      { title: "Evening Lounge Bar", description: "Ideal for sipping wine or reading by the fireplace." },
      { title: "In-Room Wellness Kits", description: "Aromatherapy, yoga mats, and sleep rituals on request." },
      { title: "Cultural Concierge", description: "Bookstore tours, private gallery visits, and literary walks." },
      { title: "Bicycle Rentals", description: "Explore the Left Bank like a local." },
      { title: "Pet-Friendly Services", description: "Because true comfort includes your companion." },
    ],
    locationHeading: "Location",
    locationBody:
      "Located in Saint-Germain-des-Prés, just moments from the Luxembourg Gardens, Café de Flore, and Musée d'Orsay. It's the perfect setting for those who want to live Paris like a local — with heart, intellect, and style.",
    galleryHeading: "A Glimpse of Bellevoire Saint-Germain",
    galleryBlurb:
      "Explore our space through curated images that capture the charm, stillness, and elegance of Bellevoire Saint-Germain — from heritage rooms to riverside mornings.",
    galleryImages: [
      { src: "/images/hotels/saint-germain/gallery-01.png", alt: "Bellevoire Saint-Germain" },
      { src: "/images/hotels/saint-germain/gallery-02.png", alt: "Bellevoire Saint-Germain" },
      { src: "/images/hotels/saint-germain/gallery-03.png", alt: "Bellevoire Saint-Germain" },
      { src: "/images/hotels/saint-germain/design-tone.png", alt: "Bellevoire Saint-Germain" },
    ],
  },
};

export const services: Service[] = [
  {
    number: "01",
    title: "Private Chef",
    description:
      "Core Elements, Guidelines  We create engaging brand and campaign identities that resonate with your target audience, from logo design to complete brand experience.",
    image: "/images/services/private-chef.jpeg",
  },
  {
    number: "02",
    title: "Boarding Assistance",
    description:
      "Begin and end your journey with ease. Our VIP airport service includes priority check-in, luggage handling, and a smooth, stress-free transfer to your hotel.",
    image: "/images/services/boarding-assistance.jpeg",
  },
  {
    number: "03",
    title: "Personal Concierge",
    description:
      "From securing reservations at Paris's finest restaurants to arranging exclusive cultural experiences, our dedicated concierge ensures your stay is effortlessly exceptional.",
    image: "/images/services/personal-concierge.jpeg",
  },
  {
    number: "04",
    title: "Chauffeur-Driven",
    description:
      "Discover Paris at your own pace in a luxury vehicle with a professional chauffeur — whether for city sightseeing, shopping trips, or elegant evening outings.",
    image: "/images/services/chauffeur-driven.jpeg",
  },
];

// Extra services that appear on the dedicated /services page
export const extraServices: Service[] = [
  {
    number: "05",
    title: "Concierge",
    description:
      "From exclusive reservations to custom experiences, our concierge is here to fulfill every detail of your Parisian journey.",
    image: "/images/services/personal-concierge.jpeg",
  },
  {
    number: "06",
    title: "Spa & Wellness",
    description:
      "In-room massage, aromatherapy, and curated wellness kits designed to help you unwind in luxury.",
    image: "/images/activities/in-suite-spa.png",
  },
  {
    number: "07",
    title: "Petite Café",
    description:
      "Daily artisan pastries, locally sourced breakfast, and signature tea blends in an intimate, Parisian setting.",
    image: "/images/services/private-chef.jpeg",
  },
  {
    number: "08",
    title: "Photography Styling",
    description:
      "Whether for personal memories or branding needs, enjoy in-house photo sessions and artistic styling services.",
    image: "/images/about/woman-portrait.jpg",
  },
  {
    number: "09",
    title: "Event Hosting",
    description:
      "Host private dinners, elopements, or meetings with full Bellevoire curation — design, service, and atmosphere.",
    image: "/images/about/rooftop-dining.webp",
  },
];

export const allServices: Service[] = [...services, ...extraServices];

export type ActivityDetail = Activity & {
  tagline: string;
  description: string;
};

export const activities: Activity[] = [
  { slug: "swimming", title: "Swimming", image: "/images/activities/swimming.jpeg" },
  { slug: "golf-getaways", title: "Golf Getaways", image: "/images/activities/golf-getaways.jpeg" },
  { slug: "in-suite-spa", title: "In-Suite Spa", image: "/images/activities/in-suite-spa.png" },
  { slug: "cultural-tours", title: "Cultural Tours", image: "/images/activities/cultural-tours.webp" },
  { slug: "cooking-masterclass", title: "Cooking Masterclass", image: "/images/activities/cooking-masterclass.jpeg" },
  { slug: "chauffeured-trips", title: "Chauffeured Trips", image: "/images/activities/chauffeured-trips.jpeg" },
  { slug: "yoga-meditation", title: "Yoga & Meditation", image: "/images/activities/yoga-meditation.png" },
];

export const activityDetails: ActivityDetail[] = [
  { ...activities[0], tagline: "Dip into serenity.", description: "Discover tranquil indoor and rooftop pools where elegance meets calm. Whether you're unwinding after a day in the city or starting fresh in the morning light." },
  { ...activities[1], tagline: "Tee off in timeless style.", description: "Enjoy exclusive access to lush, world-class golf courses just outside Paris. Our golf getaways include private transport, curated tee times, and post-game relaxation." },
  { ...activities[2], tagline: "Wellness, reimagined in your room.", description: "Rejuvenate in total privacy with our bespoke in-suite spa rituals. From aromatherapy massages to calming facials, each treatment is delivered by expert therapists using premium organic products, tailored to your needs." },
  { ...activities[3], tagline: "Walk through Parisian history.", description: "Embark on private, guided tours through museums, hidden art studios, and historic landmarks. Our cultural journeys are led by local experts who bring the soul of Paris to life with depth, insight, and elegance." },
  { ...activities[4], tagline: "Taste, create, savor.", description: "Join an intimate culinary experience with Parisian chefs. Learn to craft traditional dishes from scratch — from fresh baguettes to delicate pastries" },
  { ...activities[5], tagline: "Paris, effortlessly yours.", description: "Travel in comfort and class with our private chauffeured service. Whether you're exploring the city, heading to a vineyard, or arriving at an event, your ride is seamless, stylish, and entirely at your pace." },
  { ...activities[6], tagline: "Find stillness in the city.", description: "Start your day with peace and clarity. Our guided yoga and meditation sessions." },
];

export const extraActivityDetails: ActivityDetail[] = [
  { slug: "river-cruise", title: "River Cruise", image: "/images/about/yacht-portrait.webp", tagline: "Sail through the heart of Paris.", description: "Experience the Seine like never before on a private or small-group river cruise. Float past illuminated landmarks." },
  { slug: "air-balloon-rides", title: "Air Balloon Rides", image: "/images/activities/golf-getaways.jpeg", tagline: "Above the rooftops, beyond the ordinary.", description: "Rise at dawn for a magical hot air balloon ride over the French countryside. With panoramic views, gentle silence, and a celebratory toast in the sky, this is one of the most breathtaking experiences we offer." },
  { slug: "helicopter-tour", title: "Helicopter Tour", image: "/images/activities/chauffeured-trips.jpeg", tagline: "Paris from a new perspective.", description: "Take to the skies in a luxury helicopter for an unforgettable aerial tour. Fly over the Eiffel Tower, the Seine, and the rolling countryside with commentary and comfort only Bellevoire can provide." },
  { slug: "rooftop-dining", title: "Rooftop Dining", image: "/images/about/rooftop-dining.webp", tagline: "Savor the skyline.", description: "Enjoy gourmet cuisine under the stars with our rooftop dining experiences. From intimate candlelit dinners to private tastings." },
];

export const allActivityDetails: ActivityDetail[] = [...activityDetails, ...extraActivityDetails];

// Home gallery marquee — bundle cycles 5 images in this exact order.
export const galleryImages: GalleryImage[] = [
  { src: "/images/gallery/gate.jpg", alt: "Bellevoire Gate" },
  { src: "/images/gallery/view.png", alt: "Bellevoire view" },
  { src: "/images/gallery/portrait.png", alt: "Bellevoire portrait" },
  { src: "/images/gallery/hotel-location.png", alt: "Bellevoire hotel location" },
  { src: "/images/gallery/bellevoire.jpg", alt: "Bellevoire" },
];

// Extended gallery for the /gallery page (more images)
export const fullGallery: GalleryImage[] = [
  ...galleryImages,
  { src: "/images/gallery-extra/img1.png", alt: "Bellevoire detail" },
  { src: "/images/gallery-extra/img2.jpeg", alt: "Bellevoire dining" },
  { src: "/images/gallery-extra/img3.jpeg", alt: "Bellevoire suite" },
  { src: "/images/gallery-extra/img4.jpeg", alt: "Bellevoire courtyard" },
  { src: "/images/about/rooftop-dining.webp", alt: "Rooftop dining at Bellevoire" },
  { src: "/images/about/yacht-portrait.webp", alt: "Bellevoire experience — yacht" },
  { src: "/images/about/woman-portrait.jpg", alt: "Bellevoire guest portrait" },
  { src: "/images/about/interior.jpg", alt: "Bellevoire interior detail" },
  { src: "/images/about/montmartre-extra.jpg", alt: "Bellevoire Montmartre street" },
  { src: "/images/banner-seaside.jpeg", alt: "Bellevoire seaside escape" },
];

// /gallery page — three hotel-grouped photo grids that mirror the bundle's filter-tab layout.
export const galleryByHotel: { slug: string; anchor: string; label: string; images: GalleryImage[] }[] = [
  {
    slug: "bellevoire-montmartre",
    anchor: "bellevoire-montmartre",
    label: "Bellevoire Montmartre",
    images: [
      { src: "/images/gallery/montmartre/01.png", alt: "Bellevoire Montmartre" },
      { src: "/images/gallery/montmartre/02.jpeg", alt: "Bellevoire Montmartre" },
      { src: "/images/gallery/montmartre/03.jpeg", alt: "Bellevoire Montmartre" },
      { src: "/images/gallery/montmartre/04.jpeg", alt: "Bellevoire Montmartre" },
      { src: "/images/gallery/montmartre/05.jpeg", alt: "Bellevoire Montmartre" },
      { src: "/images/gallery/montmartre/06.jpeg", alt: "Bellevoire Montmartre" },
      { src: "/images/gallery/montmartre/07.jpeg", alt: "Bellevoire Montmartre" },
      { src: "/images/gallery/montmartre/08.jpeg", alt: "Bellevoire Montmartre" },
      { src: "/images/gallery/montmartre/09.jpeg", alt: "Bellevoire Montmartre" },
      { src: "/images/gallery/montmartre/10.jpeg", alt: "Bellevoire Montmartre" },
    ],
  },
  {
    slug: "bellevoire-champs-elysees",
    anchor: "champs-elysees",
    label: "Bellevoire Champs-Élysées",
    images: [
      { src: "/images/gallery/champs-elysees/01.png", alt: "Bellevoire Champs-Élysées" },
      { src: "/images/gallery/champs-elysees/02.jpeg", alt: "Bellevoire Champs-Élysées" },
      { src: "/images/gallery/champs-elysees/03.png", alt: "Bellevoire Champs-Élysées" },
      { src: "/images/gallery/champs-elysees/04.png", alt: "Bellevoire Champs-Élysées" },
      { src: "/images/gallery/champs-elysees/05.png", alt: "Bellevoire Champs-Élysées" },
      { src: "/images/gallery/champs-elysees/06.jpeg", alt: "Bellevoire Champs-Élysées" },
      { src: "/images/gallery/champs-elysees/07.jpeg", alt: "Bellevoire Champs-Élysées" },
      { src: "/images/gallery/champs-elysees/08.jpeg", alt: "Bellevoire Champs-Élysées" },
      { src: "/images/gallery/champs-elysees/09.jpeg", alt: "Bellevoire Champs-Élysées" },
      { src: "/images/gallery/champs-elysees/10.jpeg", alt: "Bellevoire Champs-Élysées" },
    ],
  },
  {
    slug: "bellevoire-saint-germain",
    anchor: "saint-germain",
    label: "Bellevoire Saint-Germain",
    images: [
      { src: "/images/gallery/saint-germain/01.png", alt: "Bellevoire Saint-Germain" },
      { src: "/images/gallery/saint-germain/02.png", alt: "Bellevoire Saint-Germain" },
      { src: "/images/gallery/saint-germain/03.png", alt: "Bellevoire Saint-Germain" },
      { src: "/images/gallery/saint-germain/04.png", alt: "Bellevoire Saint-Germain" },
      { src: "/images/gallery/saint-germain/05.png", alt: "Bellevoire Saint-Germain" },
      { src: "/images/gallery/saint-germain/06.png", alt: "Bellevoire Saint-Germain" },
      { src: "/images/gallery/saint-germain/07.png", alt: "Bellevoire Saint-Germain" },
      { src: "/images/gallery/saint-germain/08.png", alt: "Bellevoire Saint-Germain" },
      { src: "/images/gallery/saint-germain/09.png", alt: "Bellevoire Saint-Germain" },
      { src: "/images/gallery/saint-germain/10.png", alt: "Bellevoire Saint-Germain" },
      // 11th image — bundle's final 3-up row reuses the reserve (WxpSVkj47) asset
      { src: "/images/reserve-bedroom.jpeg", alt: "Bellevoire Saint-Germain" },
    ],
  },
];

export const faqs = [
  {
    q: "What time is check-in and check-out?",
    a: "Check-in is from 3:00 PM and check-out is by 11:00 AM. Early check-in or late check-out can be arranged based on availability — just let our concierge know in advance.",
  },
  {
    q: "Is breakfast included in my stay?",
    a: "A daily Parisian breakfast at our Petite Café is included in most of our rates. In-room breakfast is available for a small additional charge.",
  },
  {
    q: "Are pets allowed at the hotel?",
    a: "Yes — we welcome well-behaved pets in our designated rooms. Please let us know at the time of booking so we can prepare a comfortable space for them.",
  },
  {
    q: "Do rooms include Wi-Fi?",
    a: "All rooms and suites include complimentary high-speed Wi-Fi. Premium connections are available for guests who need conferencing or streaming-grade bandwidth.",
  },
  {
    q: "Are there in-room wellness or spa services?",
    a: "Yes. Our in-suite spa rituals include aromatherapy massages, facials, and curated wellness kits — all bookable through your concierge.",
  },
  {
    q: "Can I customize my stay with additional services?",
    a: "Absolutely. From private chefs to chauffeured day trips and event hosting, every Bellevoire stay can be tailored to your preferences.",
  },
  {
    q: "Is there parking available?",
    a: "Valet parking is available at each Bellevoire hotel, subject to availability. We also offer secure on-site garage parking at our Champs-Élysées location.",
  },
  {
    q: "Do you offer airport transfers?",
    a: "Yes — our Boarding Assistance service includes priority check-in, luggage handling, and a smooth chauffeured transfer between Paris airports and your hotel.",
  },
  {
    q: "Is smoking allowed in the rooms?",
    a: "Smoking is not permitted indoors. Designated outdoor terraces and courtyards are available at each property for guests who wish to smoke.",
  },
  {
    q: "How do I make a special request?",
    a: "Reach out to our concierge anytime — by email, phone, or directly through your booking portal. We tailor every stay to your preferences, so no request is too small.",
  },
];

export const contact = {
  address: "128 Rue de Rivoli, 4th Arrondissement 75001 Paris, France",
  email: "INFO@BELLEVOIRE.COM",
  emailHref: "mailto:info@bellevoire.com",
  phone: "+01 1234567890",
  phoneHref: "tel:+0112345678900",
};

export const sitemapLinks: FooterLink[] = [
  { label: "Home", href: "/" },
  { label: "About us", href: "/about" },
  { label: "Services", href: "/services" },
  { label: "Activities", href: "/activities" },
  { label: "Gallery", href: "/gallery" },
  { label: "Contact", href: "/contact" },
];

export const socialLinks: FooterLink[] = [
  { label: "Twitter", href: "https://x.com", external: true },
  { label: "Instagram", href: "https://www.instagram.com", external: true },
  { label: "Linkedin", href: "https://www.linkedin.com", external: true },
  { label: "Store", href: "#", external: true },
];
