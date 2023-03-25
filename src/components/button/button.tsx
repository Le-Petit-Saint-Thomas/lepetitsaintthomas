import { FC } from 'react';
import { Button, ButtonProps } from 'antd';

type LPSTButtonProps = ButtonProps & {
  className?: string;
};

export const LPSTButton: FC<LPSTButtonProps> = (props) => {
  const { className } = props;

  return <Button {...props} className={`rounded-none ${className}`}></Button>;
};
