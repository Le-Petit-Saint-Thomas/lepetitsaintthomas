import { FC } from 'react';
import { Divider, DividerProps } from 'antd';

export const LCSTDivider: FC<DividerProps> = (props) => {
  return <Divider {...props} className="h-auto top-0"></Divider>;
};
