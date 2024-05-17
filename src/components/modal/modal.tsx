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
        <span className="text-primary font-barlow font-medium">
          Fermetures exceptionelles les samedis 1er et 8 juin prochain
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
        Nous vous proposons un menu unique spécialement élaboré pour la Fête des
        Mères le dimanche 26 mai prochain. N’hésitez pas à le consulter dans
        notre onglet « menus » et à réserver.
        <br />
        <br />
        A noter : nous serons exceptionnellement fermés les samedis 1er et 8
        juin prochain pour cause de prestation traiteur à l’extérieur.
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
