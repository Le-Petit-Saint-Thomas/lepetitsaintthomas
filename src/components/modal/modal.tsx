import { FC } from 'react';
import { Modal, ModalProps } from 'antd';

export const LPSTModal: FC<ModalProps> = (props) => {
  return (
    <Modal
      title={
        <span className="text-primary font-barlow font-medium">
          Soirée bar à vin
        </span>
      }
      open={false}
      footer={null}
      {...props}
    >
      <p>Bonjour les amis, on va faire une soriée bar à vin</p>
    </Modal>
  );
};
