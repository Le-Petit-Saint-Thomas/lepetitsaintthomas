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
            Le restaurant et le traiteur sont fermés du lundi 23 juin au
            mercredi 9 juillet inclus.
          </span>
        </>
      }
      open={isModalOpen}
      footer={null}
      onCancel={onClose}
      {...props}
    >
      <p>
        En cas d&apos;urgence, merci de privilégier la prise de contact par mail
        pendant cette période de congés. Nous vous retrouvons à partir du 10
        juillet avec la nouvelle carte été !
      </p>
      <br /> <br />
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
