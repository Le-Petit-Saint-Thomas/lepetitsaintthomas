import React, { ReactElement } from 'react';

enum ItemsSize {
  S = 's',
  M = 'm',
  L = 'l',
  XL = 'xl',
}

type ItemsProps = {
  children: Array<ReactElement>;
  size?: ItemsSize;
};

const ItemConfigs: Record<string, string> = {
  s: 'w-1/2',
  m: 'w-1/3',
  l: 'w-1/4',
  xl: 'w-1/5',
};

export default function Items(props: ItemsProps): ReactElement {
  const { children = [], size = ItemsSize.S } = props;

  return (
    <div className="container px-5 py-2 mx-auto lg:pt-12 lg:px-32">
      <div className="flex flex-wrap -m-1 md:-m-2">
        <>
          {children.map((child: ReactElement, index: number) => {
            return (
              <div
                className={`flex flex-wrap ${ItemConfigs[size]}`}
                key={index}
              >
                {child}
              </div>
            );
          })}
        </>
      </div>
    </div>
  );
}

export { ItemsSize };
