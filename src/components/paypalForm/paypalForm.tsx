import { FC } from 'react';
import { LPSTButton } from '../button';

type LPSTPayPalFormProps = {
  value: string;
  buttonLabel?: string;
};

export const LPSTPayPalForm: FC<LPSTPayPalFormProps> = (props) => {
  const { value, buttonLabel = 'Offrir ce coffret' } = props;

  const onSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.currentTarget.submit();
  };

  return (
    <form
      action={`https://www.paypal.com/ncp/payment/${value}`}
      method="post"
      target="_blank"
      onSubmit={onSubmit}
      style={{ display: 'inline-grid', justifyItems: 'center', alignContent: 'start', gap: '0.5rem' }}
    >
      <LPSTButton type="primary" htmlType="submit">
        {buttonLabel}
      </LPSTButton>

    </form>
  );
};