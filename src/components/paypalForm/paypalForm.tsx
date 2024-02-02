import { FC } from 'react';
import { LPSTButton } from '../button';

type LPSTPayPalFormProps = {
  value: string;
};

export const LPSTPayPalForm: FC<LPSTPayPalFormProps> = (props) => {
  const { value } = props;

  const onSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.currentTarget.submit();
  };

  return (
    <form
      action="https://www.paypal.com/cgi-bin/webscr"
      method="post"
      target="_top"
      onSubmit={onSubmit}
    >
      <input type="hidden" name="cmd" value="_s-xclick" />
      <input type="hidden" name="hosted_button_id" value={value} />

      {/* Wide screen - full text content */}
      <LPSTButton className="hidden lg:block" type="primary" htmlType="submit">
        Offrir ce coffret
      </LPSTButton>

      {/* Mobile screen - crop text */}
      <LPSTButton className="block text-primary p-0 [&_span]:lowercase [&_span]:first-letter:uppercase [&_span]:font-medium lg:hidden" type="text" htmlType="submit">
        Offrir
      </LPSTButton>

      {/*eslint-disable-next-line @next/next/no-img-element*/}
      <img
        alt=""
        src="https://www.paypalobjects.com/fr_FR/i/scr/pixel.gif"
        width="1"
        height="1"
      />
    </form>
  );
};
