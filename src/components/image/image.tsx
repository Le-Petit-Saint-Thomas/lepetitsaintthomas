import { FC } from 'react';
import { Image, ImageProps } from 'antd';

type LCSTImageProps = ImageProps & {
  className?: string;
};

export const LCSTImage: FC<LCSTImageProps> = (props) => {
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
