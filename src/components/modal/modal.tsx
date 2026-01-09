import { FC, useState, useEffect } from 'react';
import { Modal, ModalProps, Spin } from 'antd';
import { usePublicAnnouncement } from '../../hooks/announcement';

export const LPSTModal: FC<ModalProps> = (props) => {
  const { announcement, isLoading } = usePublicAnnouncement();
  const [isModalOpen, setIsModalOpen] = useState(false);

  useEffect(() => {
    // Only show modal if announcement is active
    if (announcement?.active) {
      setIsModalOpen(true);
    }
  }, [announcement]);

  const onClose = () => {
    setIsModalOpen(false);
  };

  // Don't render anything if loading or no active announcement
  if (isLoading) return null;
  if (!announcement?.active) return null;

  return (
    <Modal
      title={
        <>
          <br />
          <span className="text-primary font-barlow font-medium">
            {announcement.title}
          </span>
        </>
      }
      open={isModalOpen}
      footer={null}
      onCancel={onClose}
      {...props}
    >
      <div 
        className="announcement-content"
        dangerouslySetInnerHTML={{ __html: announcement.content || '' }} 
      />
    </Modal>
  );
};