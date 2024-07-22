import { FC } from 'react';
import ReactPlayer, { ReactPlayerProps } from 'react-player';

export const LCSTPlayer: FC<ReactPlayerProps> = (props) => {
  return (
    <div className="relative pt-[56.25%]">
      <ReactPlayer
        className="absolute top-0 left-0"
        width="100%"
        height="100%"
        muted
        controls
        {...props}
      />
    </div>
  );
};
