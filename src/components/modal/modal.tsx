import { FC, useState } from 'react';
import { Modal, ModalProps } from 'antd';
import { LPSTButton } from '../button';
import router from 'next/router';

export const LPSTModal: FC<ModalProps> = (props) => {
  const [isModalOpen, setIsModalOpen] = useState(true);

  const onClose = () => {
    setIsModalOpen(false);
  };

  return (
    <Modal
      title={
        <span className="text-primary font-barlow font-medium">
          Fêtes de fin d&apos;année
        </span>
      }
      open={isModalOpen}
      footer={null}
      onCancel={onClose}
      {...props}
    >
      <p>
        Chers clients,
        <br /> <br />
        Voici ce que nous vous proposons pour les fêtes de fin d’année
        <br />
        <br />
        Noël:
        <ul>
          <li>
            Ouvert le 24/12 pour récupération de plats à emporter entre 10h et
            12h (restaurant fermé)
          </li>
          <li>Ouvert le 25/12 pour le déjeuner uniquement (menu unique)</li>
          <li>Fermé le 26/12</li>
        </ul>
        Nouvel an:
        <ul>
          <li>Ouvert le 31/12 pour le dîner uniquement (menu unique)</li>
          <li>Plats à emporter le 31/12 entre 10h et 12h</li>
          <li>Fermé du 1er au 21 janvier</li>
        </ul>
        Notre carte de fin d’année est disponible, consultez là{' '}
        <LPSTButton
          type="link"
          className="[&_span]:first-letter:lowercase h-auto leading-tight p-0"
          onClick={() => {
            onClose();
            router.push('/christmas');
          }}
        >
          ici
        </LPSTButton>
        <br />
        <br />
        Pour toute réservation ou demande d&apos;information, vous pouvez nous
        contacter par mail:&nbsp;
        <LPSTButton
          type="link"
          className="[&_span]:first-letter:lowercase h-auto leading-tight p-0"
          href="mailto:reservationssaintthomas@gmail.com"
        >
          reservationssaintthomas@gmail.com
        </LPSTButton>
        <br /> <br />
        Merci pour votre compréhension et à bientôt Au Petit Saint Thomas !
      </p>
    </Modal>
  );
};
