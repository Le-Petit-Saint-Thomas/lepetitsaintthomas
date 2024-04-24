import { FC, useState } from 'react';
import { Modal, ModalProps } from 'antd';
import { LPSTButton } from '../button';

export const LPSTModal: FC<ModalProps> = (props) => {
  const [isModalOpen, setIsModalOpen] = useState(false);

  const onClose = () => {
    setIsModalOpen(false);
  };

  return (
    <Modal
      title={
        <span className="text-primary font-barlow font-medium">
          Fermeture exceptionnelle du restaurant du 8 avril au 23 avril
        </span>
      }
      open={isModalOpen}
      footer={null}
      onCancel={onClose}
      {...props}
    >
      <p>
        Cher client,
        <br /> <br />
        Nous vous informons que le restaurant sera exceptionnellement fermé du 8
        avril au 23 avril inclus.
        <br />
        <br />
        Mais comme une nouvelle ne vient jamais seule, vous l&apos;auriez peut-être remarqué notre site internet a fait peau neuve ! 🎉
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
