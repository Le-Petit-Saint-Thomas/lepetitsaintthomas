'use client';

import { FC } from 'react';
import { useTranslations } from 'next-intl';

type LPSTPayPalFormProps = {
  value: string;
  buttonLabel?: string;
};

export const LPSTPayPalForm: FC<LPSTPayPalFormProps> = (props) => {
  const t = useTranslations('offer');
  const { value, buttonLabel = t('paypal.button') } = props;

  const onSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.currentTarget.submit();
  };

  return (
    <form
      action={`https://www.paypal.com/ncp/payment/${value}`}
      method="post"
      target="_blank"
      onSubmit={onSubmit}
      className="inline-grid justify-items-center gap-2"
    >
      <button
        type="submit"
        className="inline-flex items-center justify-center border border-primary bg-primary px-6 py-3 font-barlow text-xs font-semibold uppercase tracking-[0.18em] text-white transition-colors duration-300 hover:bg-transparent hover:text-primary"
      >
        {buttonLabel}
      </button>
    </form>
  );
};
