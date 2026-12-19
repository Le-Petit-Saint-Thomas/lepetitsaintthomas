'use client';

import { AdminGuard } from '@/components/admin-guard';
import { AdminPage } from '@/components/admin-page';
import { GiftCardAnalyticsView } from '@/components/gift-cards/gift-card-analytics-view';

const GiftCardsPage = () => (
  <AdminGuard>
    <AdminPage
      title="Bons cadeaux"
      description="Comparez l'évolution des ventes de coffrets cadeaux d'une année sur l'autre."
      maxWidth="max-w-6xl"
    >
      <GiftCardAnalyticsView />
    </AdminPage>
  </AdminGuard>
);

export default GiftCardsPage;
