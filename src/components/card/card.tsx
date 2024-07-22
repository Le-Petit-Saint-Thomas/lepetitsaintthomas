import { FC } from 'react';
import { Card, CardProps } from 'antd';

type LCSTCardProps = CardProps & {
  className?: string;
};

export const LCSTCard: FC<LCSTCardProps> = (props) => {
  const { className } = props;

  return <Card {...props} className={`${className} rounded-none`}></Card>;
};
