import { FC, useState } from 'react';
import { Modal, ModalProps } from 'antd';
import { LCSTButton } from '../button';

export const LCSTModal: FC<ModalProps> = (props) => {
  const [isModalOpen, setIsModalOpen] = useState(false);

  const onClose = () => {
    setIsModalOpen(false);
  };

  return (
    <Modal
      title={
        <span className="text-primary font-barlow font-medium">
          Fermetures exceptionelles les samedis 13, 20 et 27 juillet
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
        Le restaurant sera fermé pour congés annuels du 24 juin au 11 juillet
        inclus.
        <br />
        Nous serons également exceptionnellement fermés les samedis 13, 20 et 27
        juillet.
        <br />
        <br />
        Pour toute réservation ou demande d&apos;information, vous pouvez nous
        contacter par mail:&nbsp;
        <LCSTButton
          type="link"
          className="[&_span]:first-letter:lowercase h-auto leading-tight p-0"
          href="mailto:contact@leclosdupetitsaintthomas.com"
        >
          contact@leclosdupetitsaintthomas.com
        </LCSTButton>
        <br /> <br />
        Merci pour votre compréhension et à bientôt Au Petit Saint Thomas !
      </p>
    </Modal>
  );
};
