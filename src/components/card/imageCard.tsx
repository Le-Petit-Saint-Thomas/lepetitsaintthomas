import { FC } from 'react';
import { Card, CardProps } from 'antd';

type LCSTImageCardProps = CardProps & {
  className?: string;
};

export const LCSTImageCard: FC<LCSTImageCardProps> = (props) => {
  const { className } = props;

  return (
    <Card {...props} className={`${className} last:[&>*]:p-0 rounded-none`} />
  );
};
