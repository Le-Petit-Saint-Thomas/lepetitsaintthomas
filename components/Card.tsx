import React, { ReactElement } from 'react';

type CardProps = {
  title: string;
  body: ReactElement;
  actions?: Array<ReactElement>;
};

export default function Card(props: CardProps): ReactElement {
  const { title, body, actions = [] } = props;

  return (
    <div className="max-w-sm p-6 bg-white border border-gray-200 rounded-lg shadow-md text-center">
      <a href="#">
        <h5 className="mb-2 text-2xl font-goudy tracking-tight text-gray">
          {title}
        </h5>
      </a>
      {body}
      {actions.length > 0 && (
        <>
          {actions.map((child: ReactElement, index: number) => {
            return (
              <div key={index} className="mb-3">
                {child}
              </div>
            );
          })}
        </>
      )}
    </div>
  );
}

export { Card };
