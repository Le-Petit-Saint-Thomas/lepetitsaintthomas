'use client';

import { useTranslations } from 'next-intl';
import type { FC } from 'react';

interface LPSTPayPalFormProps {
  value: string;
  buttonLabel?: string;
}

const onSubmit = (event: React.FormEvent<HTMLFormElement>) => {
  event.currentTarget.submit();
};

export const LPSTPayPalForm: FC<LPSTPayPalFormProps> = (props) => {
  const t = useTranslations('offer');
  const { value, buttonLabel = t('paypal.button') } = props;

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
        className="border-primary bg-primary font-barlow hover:text-primary inline-flex items-center justify-center border px-6 py-3 text-xs font-semibold tracking-[0.18em] text-white uppercase transition-colors duration-300 hover:bg-transparent"
      >
        {buttonLabel}
      </button>
    </form>
  );
};
