import type { Metadata } from "next";
import { LegalLayout, LegalSection } from "@/components/Legal";

export const metadata: Metadata = {
  title: "Mentions légales",
  description:
    "Mentions légales du Petit Saint Thomas et politique de traitement des données personnelles et des cookies.",
};

export default function MentionsLegalesPage() {
  return (
    <LegalLayout title="Mentions légales">
      <LegalSection title="Éditeur du site">
        <p>
          Le site Le Petit Saint Thomas est produit par SARL Le Petit Saint
          Thomas, au capital de 7 800,00 €, immatriculée sous le numéro B
          437744196 RCS La Roche sur Yon, dont le siège est situé au 25 rue de
          Lattre de Tassigny, 85710 La Garnache, France. Tél. :{" "}
          <a href="tel:+330251490599">02 51 49 05 99</a>,{" "}
          <a href="mailto:restolesaintthomas@gmail.com">
            restolesaintthomas@gmail.com
          </a>
          . N° d&apos;identification TVA : FR40437744196.
        </p>
      </LegalSection>

      <LegalSection title="Hébergement du site">
        <p>
          Nom de l&apos;entreprise hébergeur : AMAZON WEB SERVICES EMEA SARL
          <br />
          Adresse : 38 AV JOHN F KENNEDY L 1855 99137 LUXEMBOURG
          <br />
          RCS : Nanterre B831001334
          <br />
          Code NAF : 6203Z
        </p>
        <p>
          Entreprise en charge de stocker sur ses serveurs les données du site
          internet : AMAZON WEB SERVICES EMEA SARL
          <br />
          Adresse : 38 AV JOHN F KENNEDY L 1855 99137 LUXEMBOURG
          <br />
          RCS : Nanterre B831001334
          <br />
          Code NAF : 6203Z
        </p>
      </LegalSection>

      <LegalSection title="Licence restaurant">
        <p>
          Autorité de délivrance de la licence restaurant : Préfecture de la
          Vendée, 29 rue Delille, 85000 La Roche Sur Yon.
        </p>
      </LegalSection>

      <LegalSection title="Traitement des données personnelles et utilisation des cookies">
        <p>
          <strong>
            Organisme responsable du traitement informatique des données
            personnelles :
          </strong>{" "}
          SARL Le Petit Saint Thomas, 25 rue de Lattre de Tassigny, 85710 La
          Garnache, 02 51 49 05 99. Le Petit Saint Thomas a désigné un Délégué à
          la Protection des Données Personnelles (DPO) qui sera votre contact
          pour toute question relative au traitement de vos Données. Il sera
          joignable à{" "}
          <a href="mailto:restolesaintthomas@gmail.com">
            restolesaintthomas@gmail.com
          </a>{" "}
          ou par courrier à l&apos;adresse suivante : 25 rue de Lattre de
          Tassigny, 85710 La Garnache.
        </p>
        <p>
          Les données personnelles collectées ont pour finalité de constituer un
          fichier client pour SARL Le Petit Saint Thomas dans l&apos;objectif de
          faire parvenir des campagnes de communication liées à l&apos;activité
          de Le Petit Saint Thomas.
        </p>
        <p>
          Conformément à la réglementation applicable en matière de protection
          des données personnelles, nous ne collectons des Données Personnelles
          que lorsque nous disposons d&apos;un fondement légal à cet effet.
        </p>
        <p>Les Données Personnelles sont collectées soit :</p>
        <ul>
          <li>sur la base de votre consentement ;</li>
          <li>afin de remplir nos obligations légales.</li>
        </ul>
        <p>
          1. Nous collectons des Données Personnelles{" "}
          <strong>sur la base de votre consentement</strong> pour les finalités
          suivantes : <strong>gérer vos demandes de réservations et questions
          et vous adresser nos campagnes de communication.</strong>
        </p>
        <p>
          2. Nous pouvons également être amenés à conserver vos Données
          Personnelles lorsque <strong>la loi Nous y oblige ou afin de faire
          valoir les droits dont Nous disposons en vertu de la loi.</strong>
        </p>
        <p>
          Pour toute réservation (restaurant, traiteur ou bar à vins), il Nous
          est obligatoire de recueillir vos données personnelles afin de
          procéder à la réservation. En cas de non-fourniture des données, votre
          réservation peut ne pas être prise en compte.
        </p>
        <p>
          Seul SARL Le Petit Saint Thomas va recevoir et accéder aux données
          personnelles. Vos Données sont conservées pendant toute la durée
          nécessaire à la finalité pour laquelle elles ont été collectées et, en
          tout état de cause, seront détruites à l&apos;issue de cette durée.
        </p>
        <p>
          Conformément à la réglementation en vigueur, Vous disposez d&apos;un
          droit d&apos;accès à vos Données. Vous avez également la possibilité de
          demander la correction de Vos Données Personnelles si celles-ci sont
          inexactes. Vous avez également le droit, selon la finalité du
          traitement, de demander que les Données Personnelles incomplètes soient
          complétées.
        </p>
        <p>
          Vous pouvez, dans les limites prévues par la loi, exercer votre droit à
          la portabilité des Données Vous permettant de récupérer, dans un format
          interopérable, les Données Personnelles que Vous Nous avez
          communiquées.
        </p>
        <p>
          Vous pouvez demander l&apos;effacement de vos Données Personnelles dans
          les cas suivants :
        </p>
        <ul>
          <li>
            Vous estimez que le traitement de vos Données Personnelles auquel
            Nous procédons n&apos;est plus nécessaire à la réalisation des
            finalités visées dans la présente Politique relative à la Protection
            des Données ;
          </li>
          <li>
            Vous considérez que le traitement est illicite ou contestez
            l&apos;exactitude des Données que Nous traitons Vous concernant ;
          </li>
          <li>
            Vous avez retiré votre consentement au traitement de vos Données.
          </li>
        </ul>
        <p>
          Il Vous est également possible, dans les limites prévues par la loi, de
          demander la limitation du traitement de vos Données.
        </p>
        <p>
          Veuillez noter que malgré l&apos;exercice de votre droit à
          l&apos;effacement des Données ou à la limitation du traitement, Nous
          conserverons certaines de vos Données Personnelles lorsque la loi Nous
          l&apos;imposera ou afin d&apos;exercer ou d&apos;assurer la défense de
          nos droits.
        </p>
        <p>
          En cas de réclamation sur la manière dont Nous traitons vos Données,
          Vous disposez également du droit de contacter la Commission Nationale
          de l&apos;Informatique et des Libertés (CNIL), 3 Place de Fontenoy –
          TSA 80715 – 75334 PARIS CEDEX 07, Tél. :{" "}
          <a href="tel:+33153732222">01 53 73 22 22</a>,{" "}
          <a href="https://www.cnil.fr" target="_blank" rel="noopener noreferrer">
            www.cnil.fr
          </a>
          .
        </p>
      </LegalSection>
    </LegalLayout>
  );
}
