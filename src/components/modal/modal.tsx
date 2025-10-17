import { FC, useState } from 'react';
import { Modal, ModalProps } from 'antd';
import { LPSTButton } from '../button';

export const LPSTModal: FC<ModalProps> = (props) => {
  const [isModalOpen, setIsModalOpen] = useState(true);

  const onClose = () => {
    setIsModalOpen(false);
  };

  return (
    <Modal
      title={
        <>
          <br />
          <span className="text-primary font-barlow font-medium">
            Le restaurant sera fermé du lundi 20 au mercredi 29 octobre pour
            congés.
          </span>
        </>
      }
      open={isModalOpen}
      footer={null}
      onCancel={onClose}
      {...props}
    >
      <p className="mb-4">
        Nouvelle soirée « Défie tes papilles » Vendredi 14 novembre à 19h45.
        <br />
        Jeu autour de la dégustation à l&apos;aveugle de vins et de petits plats en équipe !
        <br />
        Toutes les infos sur nos réseaux sociaux. Pensez à réserver !
      </p>
      <p className="mb-4">
        Pour toute réservation ou demande d&apos;information, contactez-nous par mail :&nbsp;
        <LPSTButton
          type="link"
          className="[&_span]:first-letter:lowercase h-auto leading-tight p-0"
          href="mailto:reservationssaintthomas@gmail.com"
        >
          reservationssaintthomas@gmail.com
        </LPSTButton>
      </p>

      <p className="text-sm">
        Merci pour votre compréhension et à bientôt Au Petit Saint Thomas !
      </p>
    </Modal>
  );
};