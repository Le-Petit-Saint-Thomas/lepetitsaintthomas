import { FC } from 'react';
import { Image, ImageProps } from 'antd';

type LPSTImageProps = ImageProps & {
  className?: string;
};

export const LPSTImage: FC<LPSTImageProps> = (props) => {
  const { alt, className, preview = false } = props;

  return (
    <Image
      {...props}
      alt={alt}
      preview={preview}
      className={`!rounded-none ${className}`}
    ></Image>
  );
};
