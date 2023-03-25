import { FC } from 'react';
import { Card, CardProps } from 'antd';

type LPSTCardProps = CardProps & {
  className?: string;
};

export const LPSTCard: FC<LPSTCardProps> = (props) => {
  const { className } = props;

  return <Card {...props} className={`${className} rounded-none`}></Card>;
};
