import { FC, useState } from 'react';
import { Modal, ModalProps } from 'antd';
import { LPSTButton } from '../button';
import { useRouter } from 'next/router';

export const LPSTModal: FC<ModalProps> = (props) => {
  const router = useRouter();

  const [isModalOpen, setIsModalOpen] = useState(true);

  const onClose = () => {
    setIsModalOpen(false);
  };

  const openChristmasMenu = () => {
    setIsModalOpen(false);
    router.push('/menu');
  };

  const openTakeawayMenu = () => {
    setIsModalOpen(false);
    router.push('/takeaway');
  };

  return (
    <Modal
      title={
        <>
          <br />
          <span className="text-primary font-barlow font-medium">
            Nouvelle soirée « Défie tes papilles » Vendredi 14 novembre à 19h45.
          </span>
        </>
      }
      open={isModalOpen}
      footer={null}
      onCancel={onClose}
      {...props}
    >
      <p className="mb-4">
        Jeu autour de la dégustation à l&apos;aveugle de vins et de petits plats
        en équipe !
        <br />
        Toutes les infos sur nos réseaux sociaux.
      </p>
      <p>
        Les menus pour les Fêtes de fin d&apos;année sont&nbsp;
        <LPSTButton
          type="link"
          className="[&_span]:first-letter:lowercase h-auto leading-tight p-0"
          onClick={() => openChristmasMenu()}
        >
          disponibles ici
        </LPSTButton>
        , ainsi que les plats à emporter&nbsp;
        <LPSTButton
          type="link"
          className="[&_span]:first-letter:lowercase h-auto leading-tight p-0"
          onClick={() => openTakeawayMenu()}
        >
          disponibles ici
        </LPSTButton>.
      </p>
      <p className="mb-4">
        Pour toute réservation ou demande d&apos;information, contactez-nous par
        mail :&nbsp;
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
