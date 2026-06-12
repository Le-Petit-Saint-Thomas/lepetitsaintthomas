import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { InnerPageHero } from "@/components/InnerPageHero";
import { Section } from "@/components/Section";
import { MotionH2 } from "@/components/motion/MotionH2";
import { AnimatedFadeUp } from "@/components/motion/AnimatedFadeUp";
import { FeatureRow } from "@/components/home/FeatureRow";
import { Reviews, type Review } from "@/components/Reviews";
import { PhotoGallery } from "@/components/PhotoGallery";
import { ContactBanner } from "@/components/ContactBanner";

export const metadata: Metadata = {
  title: "Traiteur",
  description:
    "Traiteur mariage et événementiel sur-mesure en Vendée et Loire-Atlantique. Mariages, anniversaires et événements professionnels confiés au Petit Saint Thomas.",
};

const primaryBtn =
  "inline-flex items-center justify-center border border-primary bg-primary px-6 py-3 text-center font-barlow text-xs font-semibold uppercase tracking-[0.18em] text-white transition-colors duration-300 hover:bg-transparent hover:text-primary";

const galleryImages = [
  { src: "/photos/catering/gallery-1.jpg", alt: "Des amuses bouche" },
  { src: "/photos/catering/gallery-2.jpg", alt: "Des amuse bouche" },
  { src: "/photos/catering/gallery-3.jpg", alt: "Des légumes" },
  { src: "/photos/catering/gallery-4.jpg", alt: "Du champagne billecart-salmon" },
  { src: "/photos/catering/gallery-5.jpg", alt: "Un buffet" },
  {
    src: "/photos/catering/gallery-6.jpg",
    alt: "Un infusions de plantes aromatiques",
  },
];

const reviews: Review[] = [
  {
    content:
      "Merci à toute l’équipe du Petit Saint-Thomas d’avoir contribué à rendre ce moment exceptionnel ! Les invités ont TOUS fait les louanges de votre travail, aussi bien pour la qualité de ce qu’il y avait dans l’assiette que pour celle de votre service, humain et sincère.",
    user: "Clothilde & Denis",
  },
  {
    content:
      "Depuis plusieurs années j’ai un immense plaisir à proposer les services du petit saint thomas à mes clients. Chaque collaboration se scelle par un franc succès et une pleine satisfaction de mes clients qui tombent complètement sous le charme de la cuisine de David et des précieux conseils de Magali. Choisir le Petit St Thomas pour votre évènement est la garantie d'offrir à vos invités un moment unique.",
    user: "Gwendoline Rondeau, wedding planneur agence So’Happy Events",
  },
  {
    content:
      "Un immense merci pour avoir si bien régalé nos papilles ! Nous avons eu que de bons retours et c’était un vrai plaisir pour nous. Merci pour la qualité de vos mets et un grand merci pour votre gentillesse. On s’est senti entre de bonnes mains, nous avions totalement confiance.",
    user: "Aurore & Yohann",
  },
];

export default function CateringPage() {
  return (
    <>
      <InnerPageHero
        eyebrow="Mariage · Particuliers · Entreprises · À emporter"
        title="Prestations traiteur"
        image="/photos/catering/banner.jpg"
        alt="Buffet de mariage préparé par le traiteur Le Petit Saint Thomas"
      />

      <FeatureRow
        tinted
        title="Un traiteur sur mesure pour votre mariage"
        image={{
          src: "/photos/catering/champagne.png",
          alt: "Une coupe de champagne",
          width: 491,
          height: 466,
        }}
        paragraphs={[
          "Vin d’honneur, repas, cocktail, soirée, retour de noces, boissons, conseils, organisation et coordination… Nous nous occupons de tout pour faire de votre journée un moment inoubliable. Notre offre 100% sur mesure est unique à votre mariage et composée pour vous, avec vous.",
        ]}
        ctas={[
          {
            label: "Demande d'information",
            href: "/booking?type=catering",
            primary: true,
          },
        ]}
      />

      <FeatureRow
        reverse
        title="Évènements pour particuliers"
        image={{
          src: "/photos/catering/wedding-table.png",
          alt: "Une table de mariage",
          width: 491,
          height: 466,
        }}
        paragraphs={[
          "Anniversaire, baptême, évènement… Nous vous accompagnons dans votre projet en déterminant le réceptif qui répond le mieux à vos attentes, selon le budget et sur le lieu de votre choix.",
        ]}
        ctas={[
          {
            label: "Demande d'informations",
            href: "/booking?type=catering",
            primary: true,
          },
        ]}
      />

      <FeatureRow
        tinted
        title="Réceptions d'entreprise pour professionnels"
        image={{
          src: "/photos/catering/appetizer.png",
          alt: "Des amuses bouches",
          width: 491,
          height: 466,
        }}
        paragraphs={[
          "Nous vous accompagnons du petit déjeuner à la soirée en fonction de vos besoins et envies. Nous vous apportons une solution globale pour garantir une réception de qualité.",
        ]}
        ctas={[
          {
            label: "Demande d'informations",
            href: "/booking?type=catering",
            primary: true,
          },
        ]}
      />

      {/* À emporter — bespoke (phone/mail inline) */}
      <Section>
        <div className="grid items-center gap-10 lg:grid-cols-2 lg:gap-16">
          <AnimatedFadeUp className="relative mx-auto aspect-square w-full max-w-md overflow-hidden lg:order-2">
            <Image
              src="/photos/catering/dish.png"
              alt="Des plats à emporter"
              fill
              sizes="(max-width: 1024px) 90vw, 45vw"
              className="object-cover"
            />
          </AnimatedFadeUp>
          <div className="flex flex-col items-start gap-6 lg:order-1">
            <MotionH2 align="left">Plats à emporter</MotionH2>
            <AnimatedFadeUp
              as="p"
              className="max-w-prose font-barlow text-[15px] font-light leading-relaxed text-foreground/80"
            >
              Le Petit Saint Thomas propose également des plats à emporter
              élaborés sous forme de cocottes individuelles déjà dressées.
              Faciles à réchauffer au four et à déguster où que vous soyez !
            </AnimatedFadeUp>
            <AnimatedFadeUp className="font-barlow text-[15px] font-light leading-relaxed text-foreground/80">
              <span className="font-medium text-primary">
                Disponible uniquement sur réservation
              </span>
              <br />
              par téléphone au{" "}
              <a
                href="tel:+330251490599"
                className="font-medium text-foreground hover:text-primary"
              >
                02 51 49 05 99
              </a>{" "}
              ou par mail{" "}
              <a
                href="mailto:reservationssaintthomas@gmail.com"
                className="font-medium text-foreground hover:text-primary"
              >
                reservationssaintthomas@gmail.com
              </a>
            </AnimatedFadeUp>
            <AnimatedFadeUp>
              <Link href="/takeaway" className={primaryBtn}>
                Consulter la carte plats à emporter
              </Link>
            </AnimatedFadeUp>
          </div>
        </div>
      </Section>

      <Reviews reviews={reviews} />
      <PhotoGallery images={galleryImages} />

      <ContactBanner
        image="/photos/catering/footer.jpg"
        alt="Salle de mariage"
        cta={{
          label: "Nous contacter",
          href: "mailto:contact@lepetitsaintthomas.com",
        }}
      />
    </>
  );
}
