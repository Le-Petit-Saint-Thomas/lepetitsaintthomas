import { setRequestLocale, getTranslations } from 'next-intl/server';

import { Breadcrumbs } from '@/components/breadcrumbs';
import { LegalLayout, LegalSection } from '@/components/legal';
import { buildAlternates } from '@/config/seo';

export const generateMetadata = async ({
  params,
}: {
  params: Promise<{ locale: string }>;
}) => {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'legalNotice' });

  return {
    alternates: buildAlternates(locale, '/mentions-legales'),
    description: t('metaDescription'),
    title: t('metaTitle'),
  };
};

const MentionsLegalesPage = async ({
  params,
}: {
  params: Promise<{ locale: string }>;
}) => {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('legalNotice');

  return (
    <LegalLayout title={t('title')}>
      <Breadcrumbs
        locale={locale}
        items={[{ name: t('metaTitle'), path: '/mentions-legales' }]}
      />
      <LegalSection title={t('publisher.title')}>
        <p>
          {t('publisher.p1Before')}
          <a href="tel:+33251490599">{t('publisher.phone')}</a>
          {t('publisher.p1Mid')}
          <a href="mailto:restolesaintthomas@gmail.com">
            restolesaintthomas@gmail.com
          </a>
          {t('publisher.p1After')}
        </p>
      </LegalSection>

      <LegalSection title={t('hosting.title')}>
        <p>
          {t('hosting.p1Line1')}
          <br />
          {t('hosting.p1Line2')}
          <br />
          {t('hosting.p1Line3')}
          <br />
          {t('hosting.p1Line4')}
        </p>
        <p>
          {t('hosting.p2Line1')}
          <br />
          {t('hosting.p2Line2')}
          <br />
          {t('hosting.p2Line3')}
          <br />
          {t('hosting.p2Line4')}
        </p>
      </LegalSection>

      <LegalSection title={t('license.title')}>
        <p>{t('license.p1')}</p>
      </LegalSection>

      <LegalSection title={t('data.title')}>
        <p>
          <strong>{t('data.controllerLabel')}</strong>
          {t('data.controllerBefore')}
          <a href="mailto:restolesaintthomas@gmail.com">
            {t('data.controllerEmail')}
          </a>
          {t('data.controllerAfter')}
        </p>
        <p>{t('data.purpose')}</p>
        <p>{t('data.legalBasis')}</p>
        <p>{t('data.collectedIntro')}</p>
        <ul>
          {t.raw('data.collectedItems').map((item: string) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
        <p>
          {t('data.consentBefore')}
          <strong>{t('data.consentBold')}</strong>
          {t('data.consentMid')}
          <strong>{t('data.consentBoldEnd')}</strong>
        </p>
        <p>
          {t('data.legalObligationBefore')}
          <strong>{t('data.legalObligationBold')}</strong>
        </p>
        <p>{t('data.mandatory')}</p>
        <p>{t('data.access')}</p>
        <p>{t('data.rights')}</p>
        <p>{t('data.portability')}</p>
        <p>{t('data.erasureIntro')}</p>
        <ul>
          {t.raw('data.erasureItems').map((item: string) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
        <p>{t('data.limitation')}</p>
        <p>{t('data.retention')}</p>
        <p>
          {t('data.cnilBefore')}
          <a href="tel:+33153732222">{t('data.cnilPhone')}</a>
          {t('data.cnilMid')}
          <a
            href="https://www.cnil.fr"
            target="_blank"
            rel="noopener noreferrer"
          >
            {t('data.cnilLink')}
          </a>
          {t('data.cnilAfter')}
        </p>
      </LegalSection>

      <LegalSection title={t('credits.title')}>
        <p>{t('credits.intro')}</p>
        <ul>
          {t.raw('credits.items').map((item: string) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </LegalSection>
    </LegalLayout>
  );
};

export default MentionsLegalesPage;
