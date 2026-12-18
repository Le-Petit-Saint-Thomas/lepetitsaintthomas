import { lazy, Suspense, useSyncExternalStore } from 'react';

const LazyPdfViewer = lazy(async () => {
  const viewerModule = await import('@/components/pdf-viewer/pdf-viewer');

  return { default: viewerModule.LPSTPDFViewer };
});

const LoadingFallback = ({ label }: { readonly label: string }) => (
  <div className="bg-cream px-6 py-16 text-center">
    <output
      className="border-primary/25 border-t-primary mx-auto block size-8 animate-spin rounded-full border-2"
      aria-label={label}
    />
  </div>
);

const noop = () => {
  // Intentionally empty unsubscribe for static client-mount detection.
};

const emptySubscribe = () => noop;
const getClientSnapshot = () => true;
const getServerSnapshot = () => false;

export const PdfDocument = ({
  errorMessage,
  loadingLabel = 'Chargement',
  pdf,
}: {
  readonly errorMessage: string;
  readonly loadingLabel?: string;
  readonly pdf: string;
}) => {
  const mounted = useSyncExternalStore(
    emptySubscribe,
    getClientSnapshot,
    getServerSnapshot
  );

  if (!mounted) {
    return <LoadingFallback label={loadingLabel} />;
  }

  return (
    <Suspense fallback={<LoadingFallback label={loadingLabel} />}>
      <LazyPdfViewer
        errorMessage={errorMessage}
        loadingLabel={loadingLabel}
        pdf={pdf}
      />
    </Suspense>
  );
};
