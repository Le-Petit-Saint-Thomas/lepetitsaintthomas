import type { Metadata } from "next";
import Image from "next/image";
import { Star, Coffee, Wine, Leaf, Sparkles, Truck } from "lucide-react";
import { Section } from "@/components/Section";
import { MotionH2 } from "@/components/motion/MotionH2";
import { AnimatedFadeUp } from "@/components/motion/AnimatedFadeUp";
import { KenBurnsImage } from "@/components/motion/KenBurnsImage";
import { PhotoGallery } from "@/components/PhotoGallery";
import { ContactBanner } from "@/components/ContactBanner";

export const metadata: Metadata = {
  title: "Hébergements",
  description:
    "Le Clos du Petit Saint Thomas : un hébergement intimiste et haut de gamme au cœur du bourg de La Garnache, jusqu’à 18 couchages.",
};

const villas = [
  {
    src: "/photos/housing/arty.jpg",
    title: "La Villa Arty",
    specs: ["190m²", "12 couchages", "5 salles de bain", "1 sauna"],
  },
  {
    src: "/photos/housing/artistes.jpg",
    title: "L'Atelier d'Artistes",
    specs: ["110m²", "6 couchages", "2 salles de bain", "1 grande verrière"],
  },
  {
    src: "/photos/housing/patio.jpg",
    title: "Le Patio",
    specs: ["120m²", "Aucun vis-à-vis", "Terrasse extérieure", "Jardin arboré"],
  },
];

const services = [
  {
    Icon: Star,
    text: "Parking, wifi, équipement éléctroménager haut de gamme, linge de lit et de toilette",
  },
  {
    Icon: Coffee,
    text: "Les petits-déjeuners fait-maison par Le Petit Saint Thomas",
  },
  {
    Icon: Wine,
    text: "Les soirées dégustations de vin sur place et/ou les bons petits plats à emporter du Petit Saint Thomas",
  },
  {
    Icon: Leaf,
    text: "Les services d'un chauffeur, d'un professeur de yoga, d'une masseuse...",
  },
  { Icon: Sparkles, text: "Un ménage supplémentaire sur les séjours longs" },
  { Icon: Truck, text: "La livraison de vos courses avant votre arrivée" },
];

const galleryImages = [
  { src: "/photos/housing/gallery-1.jpg", alt: "Salon" },
  { src: "/photos/housing/gallery-2.jpg", alt: "Papier peint" },
  { src: "/photos/housing/gallery-3.jpg", alt: "Chambre avec baignoire" },
  { src: "/photos/housing/gallery-4.jpg", alt: "Feu de cheminée" },
  { src: "/photos/housing/gallery-5.jpg", alt: "Cuisine" },
  { src: "/photos/housing/gallery-6.jpg", alt: "Chambre avec lit double" },
];

export default function HousingPage() {
  return (
    <>
      {/* Hero — Clos wordmark over the banner */}
      <section className="relative flex min-h-[58svh] w-full items-center justify-center overflow-hidden">
        <KenBurnsImage
          src="/photos/housing/banner.jpg"
          alt="Le Clos du Petit Saint Thomas, hébergements à La Garnache"
          fill
          priority
          sizes="100vw"
          className="object-cover"
        />
        <div className="absolute inset-0 bg-black/40" />
        <AnimatedFadeUp className="relative z-10 px-6">
          <Image
            src="/logos/logo-white-clos.svg"
            alt="Le Clos du Petit Saint Thomas"
            width={420}
            height={150}
            priority
            className="w-[min(360px,80vw)]"
          />
        </AnimatedFadeUp>
      </section>

      {/* Intro */}
      <Section>
        <div className="mx-auto flex max-w-3xl flex-col items-center gap-6 text-center">
          <MotionH2>Location et Privatisation de Villa, à La Garnache en Vendée</MotionH2>
          <AnimatedFadeUp
            as="p"
            className="font-barlow text-[15px] font-light leading-relaxed text-foreground/80"
          >
            Niché au cœur du bourg historique de la Garnache, sur la bande
            rétro-littorale vendéenne, le Clos du Petit Saint Thomas vous
            accueille dans un cadre intimiste et haut de gamme de plus de 400m2.
            <br />
            <br />
            Les deux bâtisses et leur patio du XVIIème siècle sans vis-à-vis ont
            été entièrement refaits par deux architectes locaux pour refléter
            l’équilibre entre charme d’antan et confort moderne à la décoration
            artistique. Besoin d&apos;un lieu privé pour se retrouver ?
          </AnimatedFadeUp>
        </div>
      </Section>

      {/* Villas */}
      <section className="bg-[#d1c6b9]">
        <div className="mx-auto w-full max-w-screen-2xl px-5 py-16 md:px-10 md:py-24">
          <AnimatedFadeUp className="mb-12 flex justify-center">
            <Image
              src="/logos/logo-white-clos.svg"
              alt="Le Clos du Petit Saint Thomas"
              width={300}
              height={108}
              className="w-[min(240px,70vw)]"
            />
          </AnimatedFadeUp>
          <div className="grid gap-6 md:grid-cols-3">
            {villas.map((villa, i) => (
              <AnimatedFadeUp
                key={villa.title}
                delay={i * 0.1}
                className="flex flex-col bg-white"
              >
                <div className="relative aspect-[4/3] overflow-hidden">
                  <Image
                    src={villa.src}
                    alt={villa.title}
                    fill
                    sizes="(max-width: 768px) 100vw, 33vw"
                    className="object-cover"
                  />
                </div>
                <div className="flex flex-col items-center gap-3 px-6 py-7 text-center">
                  <h3 className="font-serif text-2xl italic">{villa.title}</h3>
                  <p className="font-barlow text-sm font-light leading-relaxed text-foreground/80">
                    {villa.specs.map((s, j) => (
                      <span key={s}>
                        {s}
                        {j < villa.specs.length - 1 && <br />}
                      </span>
                    ))}
                  </p>
                </div>
              </AnimatedFadeUp>
            ))}
          </div>
        </div>
      </section>

      {/* Services */}
      <Section>
        <div className="flex flex-col items-center gap-12">
          <div className="flex max-w-3xl flex-col items-center gap-6 text-center">
            <MotionH2>Nos Services</MotionH2>
            <AnimatedFadeUp
              as="p"
              className="font-barlow text-[15px] font-light leading-relaxed text-foreground/80"
            >
              Être comme à l&apos;hôtel tout en se sentant chez soi. Posez vos
              valises et profitez. La maison est entièrement équipée.
              <br />
              Nous vous proposons également de nombreux services sur mesure pour
              que ce moment passé au Clos du Petit Saint Thomas soit une
              véritable expérience.
            </AnimatedFadeUp>
          </div>
          <div className="grid w-full gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
            {services.map(({ Icon, text }, i) => (
              <AnimatedFadeUp
                key={text}
                delay={(i % 3) * 0.08}
                className="flex flex-col items-center gap-4 text-center"
              >
                <Icon className="size-9 text-primary" strokeWidth={1.25} />
                <p className="font-barlow text-sm font-light leading-relaxed text-foreground/80">
                  {text}
                </p>
              </AnimatedFadeUp>
            ))}
          </div>
        </div>
      </Section>

      {/* Privatisation */}
      <Section tinted>
        <div className="grid items-center gap-10 lg:grid-cols-2 lg:gap-16">
          <AnimatedFadeUp className="relative mx-auto aspect-square w-full max-w-md overflow-hidden lg:order-2">
            <Image
              src="/photos/housing/champagne.jpg"
              alt="Villa"
              fill
              sizes="(max-width: 1024px) 90vw, 45vw"
              className="object-cover"
            />
          </AnimatedFadeUp>
          <div className="flex flex-col items-start gap-6 lg:order-1">
            <MotionH2 align="left">Privatisation de l&apos;ensemble du Clos</MotionH2>
            <AnimatedFadeUp
              as="p"
              className="max-w-prose font-barlow text-[15px] font-light leading-relaxed text-foreground/80"
            >
              Besoin d&apos;un lieu privé pour se retrouver ?
              <br />
              Le Clos, La Villa Arty et l&apos;Atelier d&apos;Artistes se
              privatisent aussi pour vos évènements, avec ou sans couchage.
              Réunions de famille, week-end entre amis, marige en petit comité,
              séminaire d&apos;entreprises, shooting photo; nous serions heureux
              de vous accueillir pour vos évènements privés ou professionnels.
            </AnimatedFadeUp>
            <AnimatedFadeUp className="font-barlow text-sm font-light leading-relaxed text-foreground/80">
              <span className="font-semibold text-primary">Sur réservation</span>
              <br />
              au{" "}
              <a
                href="tel:+330251490599"
                className="font-semibold text-foreground hover:text-primary"
              >
                02 51 49 05 99
              </a>{" "}
              ou par mail à{" "}
              <a
                href="mailto:reservationssaintthomas@gmail.com"
                className="font-semibold text-foreground hover:text-primary"
              >
                reservationssaintthomas@gmail.com
              </a>
            </AnimatedFadeUp>
          </div>
        </div>
      </Section>

      <PhotoGallery images={galleryImages} />

      <ContactBanner
        image="/photos/housing/footer.png"
        alt="Le Clos du Petit Saint Thomas"
        cta={{
          label: "Je réserve en direct",
          href: "mailto:contact@lepetitsaintthomas.com",
        }}
      />
    </>
  );
}
