import type { Metadata } from "next";
import { LegalLayout, LegalSection } from "@/components/Legal";

export const metadata: Metadata = {
  title: "Conditions générales de vente",
  description: "Conditions générales de vente du Petit Saint Thomas.",
};

export default function CgvPage() {
  return (
    <LegalLayout title="Conditions générales de vente">
      <LegalSection title="Vente au restaurant (à destination des clients particuliers)">
        <p>
          Services proposés par SARL Le Petit Saint Thomas : restauration sur
          place, restauration à emporter, traiteur, bar à vins. Les prix
          affichés sur le site sont TTC, service compris. Le prix des menus ne
          comprend pas les boissons.
        </p>
        <p>
          <strong>Modalités de paiement acceptées :</strong> chèque, espèces,
          virement bancaire, carte bancaire, titres restaurants, chèques
          vacances.
        </p>
      </LegalSection>

      <LegalSection title="Vente traiteur">
        <p>
          Les conditions générales de vente applicables aux prestations traiteur
          sont communiquées avec chaque devis personnalisé.
        </p>
      </LegalSection>

      <LegalSection title="Règlement des litiges">
        <p>
          Conformément à la réglementation, vous pouvez recourir à la plateforme
          européenne de règlement en ligne des litiges (RLL) :{" "}
          <a
            href="https://ec.europa.eu/consumers/odr/main/index.cfm?event=main.home2.show&lng=FR"
            target="_blank"
            rel="noopener noreferrer"
          >
            ec.europa.eu/consumers/odr
          </a>
          .
        </p>
      </LegalSection>
    </LegalLayout>
  );
}
