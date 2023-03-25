import { FC } from 'react';
import { Image, ImageProps } from 'antd';

type LPSTImageProps = ImageProps & {
  className?: string;
};

export const LPSTImage: FC<LPSTImageProps> = (props) => {
  const { alt, className } = props;

  return (
    <Image
      {...props}
      alt={alt}
      preview={false}
      className={`!rounded-none ${className}`}
    ></Image>
  );
};
