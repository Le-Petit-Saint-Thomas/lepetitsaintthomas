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
          Restaurant fermé le samedi 24, vendredi 30, samedi 31 mai et samedi 7
          juin pour cause de prestation traiteur à l’extérieur.
        </span>
      }
      open={isModalOpen}
      footer={null}
      onCancel={onClose}
      {...props}
    >
      <p>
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
