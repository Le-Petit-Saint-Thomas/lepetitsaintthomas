import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { InnerPageHero } from "@/components/InnerPageHero";
import { Section } from "@/components/Section";
import { MotionH2 } from "@/components/motion/MotionH2";
import { AnimatedFadeUp } from "@/components/motion/AnimatedFadeUp";
import { ImageCard } from "@/components/ImageCard";
import { Reviews, type Review } from "@/components/Reviews";
import { PhotoGallery } from "@/components/PhotoGallery";
import { ContactBanner } from "@/components/ContactBanner";

export const metadata: Metadata = {
  title: "Le Restaurant",
  description:
    "Découvrez le restaurant gastronomique Le Petit Saint Thomas en Vendée : une cuisine fait-maison, BIB Michelin et Maître Restaurateur, au gré des saisons.",
};

const primaryBtn =
  "inline-flex items-center justify-center border border-primary bg-primary px-6 py-3 text-center font-barlow text-xs font-semibold uppercase tracking-[0.18em] text-white transition-colors duration-300 hover:bg-transparent hover:text-primary";

const rooms = [
  { src: "/photos/restaurant/carousel-room.jpg", title: "La salle" },
  { src: "/photos/restaurant/carousel-veranda.jpg", title: "La véranda" },
  { src: "/photos/restaurant/carousel-terrace.jpg", title: "La terrasse" },
];

const galleryImages = [
  { src: "/photos/restaurant/gallery-1.jpg", alt: "La salle" },
  { src: "/photos/restaurant/gallery-2.jpg", alt: "Un dessert" },
  { src: "/photos/restaurant/gallery-3.jpg", alt: "La deuxième salle" },
  { src: "/photos/restaurant/gallery-4.jpg", alt: "Un plat" },
  { src: "/photos/restaurant/gallery-5.jpg", alt: "Guide michelin" },
  { src: "/photos/restaurant/gallery-6.jpg", alt: "Vu extérieur" },
];

const reviews: Review[] = [
  {
    content:
      "Le chef de cuisine et son équipe font preuve d’une grande créativité. La cave est fort sympathique, le service très agréable et Magali guide parfaitement la clientèle dans le choix des vins.",
    user: "S. Guenot",
  },
  {
    content:
      "L'accueil est très agréable. Les saveurs étaient magnifiques à découvrir à chaque plat. Il faut, selon moi, voir ce lieu pas vraiment comme un restaurant mais comme un lieu d'exposition d'art.",
    user: "A. Hivert",
  },
  {
    content:
      "Tout bonnement un régal pour les papilles. Les produits cuisinés sont de saison, le service irréprochable et le cadre magnifique.",
    user: "C. Gibier",
  },
];

export default function RestaurantPage() {
  return (
    <>
      <InnerPageHero
        eyebrow="Le Petit Saint Thomas"
        title="Restaurant gastronomique"
        image="/photos/restaurant/banner.jpg"
        alt="Façade du restaurant Le Petit Saint Thomas, Maître Restaurateur"
      />

      {/* Réserver / privatiser + the rooms */}
      <Section>
        <div className="mx-auto flex max-w-2xl flex-col items-center gap-6 text-center">
          <MotionH2>Réserver ou privatiser le restaurant</MotionH2>
          <AnimatedFadeUp
            as="p"
            className="font-barlow text-[15px] font-light leading-relaxed text-foreground/80"
          >
            Découvrez une cuisine locale revisitée, issue de produits locaux et
            respectueux de la nature. Des mets concoctés au fil des saisons et
            faits maison par David Bourmaud et sa brigade. Côté salle, c’est
            Magali et son équipe qui vous accueillent chaleureusement et vous
            proposent un large choix de vins sélectionnés avec soin. Vous
            souhaitez privatiser le restaurant pour un événement ? Contactez-nous
            directement.
          </AnimatedFadeUp>
          <AnimatedFadeUp className="flex flex-wrap justify-center gap-3">
            <Link href="/booking?type=restaurant" className={primaryBtn}>
              Réserver une table au restaurant
            </Link>
            <a
              href="mailto:reservationssaintthomas@gmail.com"
              className={primaryBtn}
            >
              Demande de privatisation
            </a>
          </AnimatedFadeUp>
        </div>

        <div className="mt-14 grid gap-4 md:grid-cols-3 md:gap-6">
          {rooms.map((room, i) => (
            <AnimatedFadeUp key={room.src} delay={i * 0.1}>
              <ImageCard src={room.src} alt={room.title} label={room.title} />
            </AnimatedFadeUp>
          ))}
        </div>
      </Section>

      {/* Notre carte */}
      <Section tinted>
        <div className="grid items-center gap-10 lg:grid-cols-2 lg:gap-16">
          <AnimatedFadeUp className="relative mx-auto aspect-square w-full max-w-md overflow-hidden">
            <Image
              src="/photos/restaurant/menu.png"
              alt="photo d'un plat"
              fill
              sizes="(max-width: 1024px) 90vw, 45vw"
              className="object-cover"
            />
          </AnimatedFadeUp>
          <div className="flex flex-col items-start gap-6">
            <MotionH2 align="left">Notre carte</MotionH2>
            <AnimatedFadeUp
              as="p"
              className="max-w-prose font-barlow text-[15px] font-light leading-relaxed text-foreground/80"
            >
              Découvrez les menus et choix à la carte de cette saison. Pour toute
              demande spécifique, merci de nous contacter directement.
            </AnimatedFadeUp>
            <AnimatedFadeUp className="flex flex-wrap gap-3">
              <Link href="/menu" className={primaryBtn}>
                Consulter la carte
              </Link>
              <Link href="/christmas" className={primaryBtn}>
                Fêtes de fin d&apos;année 2024
              </Link>
            </AnimatedFadeUp>
          </div>
        </div>
      </Section>

      {/* Bons cadeaux + à emporter */}
      <Section>
        <div className="grid gap-12 md:grid-cols-2">
          <AnimatedFadeUp className="flex flex-col items-start gap-5">
            <h2 className="font-serif text-3xl italic md:text-4xl">
              Bons Cadeaux à offrir
            </h2>
            <p className="font-barlow text-[15px] font-light leading-relaxed text-foreground/80">
              Pour une très bonne idée cadeau, régalez vos proches d’un bon pour
              une « escapade gourmande » à valoir au restaurant Le Petit Saint
              Thomas à la date de leur choix. Valable 1 an à partir de la date
              d’achat.
            </p>
            <Link href="/offer" className={primaryBtn}>
              Offrir une expérience
            </Link>
          </AnimatedFadeUp>
          <AnimatedFadeUp className="flex flex-col items-start gap-5">
            <h2 className="font-serif text-3xl italic md:text-4xl">
              Commande à emporter
            </h2>
            <p className="font-barlow text-[15px] font-light leading-relaxed text-foreground/80">
              Le Petit Saint Thomas s&apos;invite chez vous... Commandez nos
              plats à emporter. Disponible sur réservation au 02 51 49 05 99 ou
              reservationssaintthomas@gmail.com
            </p>
            <Link href="/takeaway" className={primaryBtn}>
              Plats à emporter
            </Link>
          </AnimatedFadeUp>
        </div>
      </Section>

      <Reviews reviews={reviews} />
      <PhotoGallery images={galleryImages} />

      <ContactBanner
        image="/photos/restaurant/footer.jpg"
        alt="Bannière maître restaurateur"
        cta={{ label: "Réserver une table au restaurant", href: "/booking?type=restaurant" }}
      />
    </>
  );
}
