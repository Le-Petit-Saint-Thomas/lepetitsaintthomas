import { FC, useState } from 'react';
import { Modal, ModalProps } from 'antd';
import { LPSTButton } from '../button';
import router from 'next/router';

export const LPSTModal: FC<ModalProps> = (props) => {
  const [isModalOpen, setIsModalOpen] = useState(false);

  const onClose = () => {
    setIsModalOpen(false);
  };

  return (
    <Modal
      title={
        <span className="text-primary font-barlow font-medium">
          Saint valentin 💌
        </span>
      }
      open={isModalOpen}
      footer={null}
      onCancel={onClose}
      {...props}
    >
      <p>
        Au restaurant
        <br />
        <br />
        Le menu de Saint Valentin au restaurant est disponible{' '}
        <LPSTButton
          type="link"
          className="[&_span]:first-letter:lowercase h-auto leading-tight pl-1 p-0"
          onClick={() => router.push('/menu')}
        >
        ici
        </LPSTButton>
        .<br />
        Il sera servi le 14/02 midi et soir (menu unique), le 15/02 midi et soir
        (à la place du menu Petit St Thomas), le 16/02 midi (à la place du menu
        Petit St Thomas).
        <br />
        <br />
        A emporter
        <br />
        <br />
        Le menu de Saint Valentin à emporter est disponible
        <LPSTButton
          type="link"
          className="[&_span]:first-letter:lowercase h-auto leading-tight pl-1 p-0"
          onClick={() => router.push('/takeaway')}
        >
          ici
        </LPSTButton>
        .
        <br />
        Il est disponible sur commande et sera à venir récupérer au restaurant
        le 14/02 entre 16h et 19h.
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
        {/* Merci pour votre compréhension et à bientôt Au Petit Saint Thomas ! */}
      </p>
    </Modal>
  );
};
