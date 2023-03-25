import { FC } from 'react';
import { Card, CardProps } from 'antd';

type LPSTImageCardProps = CardProps & {
  className?: string;
};

export const LPSTImageCard: FC<LPSTImageCardProps> = (props) => {
  const { className } = props;

  return (
    <Card
      {...props}
      className={`${className} last:[&>*]:p-0 rounded-none min-h-24`}
    ></Card>
  );
};
