import { FC, useState } from 'react';
import { Modal, ModalProps } from 'antd';

export const LPSTModal: FC<ModalProps> = (props) => {
  const [isModalOpen, setIsModalOpen] = useState(true);

  const onClose = () => {
    setIsModalOpen(false);
  };

  return (
    <Modal
      title={
        <span className="text-primary font-barlow font-medium">
          Maintenance et renouvellement site web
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
        Nous tenons à vous informer que notre site web est actuellement en cours
        de maintenance pendant les 48 à 72 prochaines heures, la réservation via le formulaire est temporairement
        indisponible.
        <br />
        <br />
        Nous nous excusons pour tout inconvénient que cela pourrait occasionner.
        Pour toute question ou réservation, n&apos;hésitez pas à nous contacter
        directement au 02 51 49 05 99.
        <br /> <br />
        Merci pour votre compréhension et à bientôt Au Petit
        Saint Thomas !
      </p>
    </Modal>
  );
};
