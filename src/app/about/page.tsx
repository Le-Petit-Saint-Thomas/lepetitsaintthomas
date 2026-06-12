import type { Metadata } from "next";
import Image from "next/image";
import { InnerPageHero } from "@/components/InnerPageHero";
import { Section, Eyebrow } from "@/components/Section";
import { MotionH2 } from "@/components/motion/MotionH2";
import { AnimatedFadeUp } from "@/components/motion/AnimatedFadeUp";
import { VideoEmbed } from "@/components/VideoEmbed";
import { Marquee } from "@/components/Marquee";
import { PhotoGallery } from "@/components/PhotoGallery";
import { ContactBanner } from "@/components/ContactBanner";

export const metadata: Metadata = {
  title: "À propos",
  description:
    "L'histoire du Petit Saint Thomas, restaurant gastronomique tenu par David et Magali à La Garnache, en Vendée.",
};

const galleryImages = [
  { src: "/photos/about/gallery-1.jpg", alt: "Vu extérieur" },
  { src: "/photos/about/gallery-2.jpg", alt: "Une amuse bouche" },
  {
    src: "/photos/about/gallery-3.jpg",
    alt: "Une maraîchère avec le chef Davide Bourmaud",
  },
  { src: "/photos/about/gallery-4.jpg", alt: "Guide michelin" },
  { src: "/photos/about/gallery-5.jpg", alt: "Des aromates" },
  { src: "/photos/about/gallery-6.jpg", alt: "Un dessert" },
];

const producerItems = [
  { src: "/photos/about/aurelien.png", alt: "Aurélien Péaud" },
  { src: "/photos/about/cricri.png", alt: "Cricri des Bois" },
  { src: "/photos/about/freddy.png", alt: "Freddy Pineau" },
  { src: "/photos/about/gerald.png", alt: "Gérald" },
  { src: "/photos/about/helene.png", alt: "Hélène Michaud" },
  { src: "/photos/about/louise.png", alt: "Louise Maté" },
  { src: "/photos/about/nancy.png", alt: "Nancy Michaud" },
  { src: "/photos/about/nicolas.png", alt: "Nicolas Rabiller" },
];

export default function AboutPage() {
  return (
    <>
      <InnerPageHero
        eyebrow="Le Petit Saint Thomas"
        title="À propos"
        image="/photos/about/gallery-1.jpg"
        alt="Vue extérieure du restaurant Le Petit Saint Thomas"
      />

      {/* Video */}
      <Section>
        <AnimatedFadeUp className="mx-auto max-w-4xl">
          <VideoEmbed
            url="https://vimeo.com/889809418"
            title="Le Petit Saint Thomas en vidéo"
          />
        </AnimatedFadeUp>
      </Section>

      {/* Magali & David */}
      <Section tinted>
        <div className="grid items-center gap-10 lg:grid-cols-2 lg:gap-16">
          <AnimatedFadeUp className="relative mx-auto aspect-square w-full max-w-md overflow-hidden">
            <Image
              src="/photos/about/david-magali.png"
              alt="David et Magali"
              fill
              sizes="(max-width: 1024px) 90vw, 45vw"
              className="object-cover"
            />
          </AnimatedFadeUp>
          <div className="flex flex-col items-start gap-6">
            <MotionH2 align="left">Magali &amp; David Bourmaud</MotionH2>
            <AnimatedFadeUp
              as="p"
              className="max-w-prose font-barlow text-[15px] font-light leading-relaxed text-foreground/80"
            >
              Ces deux passionnés se sont rencontrés sur les bancs de l’école
              hôtelière et ne se sont plus jamais quittés. Après avoir affûté
              leur savoir faire de la Normandie à la Côte d’Azur, ils reviennent
              dans leur région natale et reprennent le Petit Saint Thomas en
              2001. Amoureux de leur métier, ils partagent autour d’eux les
              valeurs qui leur sont chères : le travail des bons et beaux
              produits, sublimés par un accueil chaleureux et professionnel.
            </AnimatedFadeUp>
            <AnimatedFadeUp>
              <Image
                src="/photos/about/asso-maitre-restaurateur.png"
                alt="Association maîtres restaurateurs"
                width={192}
                height={96}
                className="h-auto w-48"
              />
            </AnimatedFadeUp>
          </div>
        </div>
      </Section>

      {/* Engagements */}
      <Section>
        <div className="grid items-center gap-10 lg:grid-cols-2 lg:gap-16">
          <AnimatedFadeUp className="relative mx-auto aspect-square w-full max-w-md overflow-hidden lg:order-2">
            <Image
              src="/photos/about/catering.png"
              alt="Une table lors d'un évènement extérieur"
              fill
              sizes="(max-width: 1024px) 90vw, 45vw"
              className="object-cover"
            />
          </AnimatedFadeUp>
          <div className="flex flex-col items-start gap-6 lg:order-1">
            <MotionH2 align="left">Des engagements dans l&apos;assiette !</MotionH2>
            <AnimatedFadeUp
              as="p"
              className="font-barlow text-[15px] font-medium text-primary"
            >
              Nos engagements :
              <br />
              <span className="text-foreground">
                sur-mesure, fait-maison et produits de saison qualitatifs.
              </span>
            </AnimatedFadeUp>
            <AnimatedFadeUp
              as="p"
              className="max-w-prose font-barlow text-[15px] font-light leading-relaxed text-foreground/80"
            >
              Les démarches qualitatives et éco-responsables que nous avons
              choisies nous poussent à sourcer un maximum de produits localement,
              dont la plupart sont en agriculture biologique. Nos mots d’ordre :
              travailler des produits bruts et tous élaborés “maison”. Nous
              sommes d’ailleurs certifiés Maître Restaurateur de Vendée.
            </AnimatedFadeUp>
          </div>
        </div>
      </Section>

      {/* Producers */}
      <Section tinted>
        <div className="flex flex-col gap-10">
          <div className="grid items-center gap-10 lg:grid-cols-2 lg:gap-16">
            <div className="flex flex-col items-start gap-6">
              <MotionH2 align="left">
                Nos producteurs d&apos;exception, en circuit court
              </MotionH2>
              <AnimatedFadeUp className="font-barlow text-[15px] font-light leading-relaxed text-foreground/80">
                <p className="mb-4">
                  Pour tenir ces engagements, nous bénéficions du soutien de :
                </p>
                <ul className="flex flex-col gap-2">
                  <li>
                    <span className="font-medium">Fruits et légumes bio : </span>
                    Louise Maté et Yannick Allouin
                  </li>
                  <li>
                    <span className="font-medium">Cueillette sauvage : </span>
                    Cricri des Bois
                  </li>
                  <li>
                    <span className="font-medium">Plantes aromatiques : </span>
                    Nancy Michaud
                  </li>
                  <li>
                    <span className="font-medium">Viande : </span>
                    Sophie et Adrien Choblet, Ludovic Forest, Nicolas Rabiller
                  </li>
                  <li>
                    <span className="font-medium">Homard et poulpes : </span>
                    Freddy Pineau
                  </li>
                  <li>
                    <span className="font-medium">Huîtres : </span>
                    Aurélien Péaud
                  </li>
                </ul>
                <p className="mt-4">Et bien d’autres...</p>
              </AnimatedFadeUp>
            </div>
            <AnimatedFadeUp className="relative aspect-square w-full max-w-md overflow-hidden rounded-none">
              <Image
                src="/photos/about/aurelien.png"
                alt="Aurélien Péaud, producteur partenaire"
                fill
                sizes="(max-width: 1024px) 90vw, 45vw"
                className="object-cover"
              />
            </AnimatedFadeUp>
          </div>
          <Marquee items={producerItems} />
        </div>
      </Section>

      {/* Video recipes + press */}
      <Section>
        <div className="grid gap-12 md:grid-cols-2">
          <AnimatedFadeUp className="flex flex-col items-start gap-5">
            <Eyebrow>Recettes</Eyebrow>
            <h2 className="font-serif text-3xl italic md:text-4xl">
              Découvrir nos recettes vidéo
            </h2>
            <p className="font-barlow text-[15px] font-light leading-relaxed text-foreground/80">
              Devenez votre propre chef à domicile en retrouvant ici toutes nos
              vidéos filmées en partenariat avec
              <span className="font-medium"> Cooking University</span>
            </p>
            <a
              href="/video"
              className="inline-flex items-center justify-center border border-primary bg-primary px-6 py-3 font-barlow text-xs font-semibold uppercase tracking-[0.18em] text-white transition-colors duration-300 hover:bg-transparent hover:text-primary"
            >
              Voir les vidéos
            </a>
          </AnimatedFadeUp>
          <AnimatedFadeUp className="flex flex-col items-start gap-5">
            <Eyebrow>Presse</Eyebrow>
            <h2 className="font-serif text-3xl italic md:text-4xl">
              On parle de nous
            </h2>
            <p className="font-barlow text-[15px] font-light leading-relaxed text-foreground/80">
              Découvrez toutes les parutions presse, télévisuelles et radio du
              Petit Saint Thomas
            </p>
            <a
              href="/press"
              className="inline-flex items-center justify-center border border-primary bg-primary px-6 py-3 font-barlow text-xs font-semibold uppercase tracking-[0.18em] text-white transition-colors duration-300 hover:bg-transparent hover:text-primary"
            >
              Voir les parutions
            </a>
          </AnimatedFadeUp>
        </div>
      </Section>

      {/* Gallery */}
      <PhotoGallery images={galleryImages} />

      {/* Contact */}
      <ContactBanner
        image="/photos/about/footer.jpg"
        alt="Bannière maître restaurateur"
        cta={{
          label: "Nous contacter",
          href: "mailto:contact@lepetitsaintthomas.com",
        }}
      />
    </>
  );
}
