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
            Célébrez les fêtes avec nous !
          </span>
        </>
      }
      open={isModalOpen}
      footer={null}
      onCancel={onClose}
      {...props}
    >
      <p className="mb-4">
        Pour vos repas de fin d&apos;année, nous avons préparé avec soin nos&nbsp;
        <LPSTButton
          type="link"
          className="[&_span]:first-letter:lowercase h-auto leading-tight p-0"
          onClick={() => openChristmasMenu()}
        >
          menus de fêtes
        </LPSTButton>
        &nbsp;ainsi qu&apos;une sélection de&nbsp;
        <LPSTButton
          type="link"
          className="[&_span]:first-letter:lowercase h-auto leading-tight p-0"
          onClick={() => openTakeawayMenu()}
        >
          plats à emporter
        </LPSTButton>.
      </p>
      <p className="mb-4">
        N&apos;hésitez pas à nous contacter pour toute réservation ou information :&nbsp;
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