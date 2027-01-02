import {
  lazy,
  Suspense,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';

const LazyPdfViewer = lazy(async () => {
  const viewerModule = await import('@/components/pdf-viewer/pdf-viewer');

  return { default: viewerModule.LPSTPDFViewer };
});

const LoadingFallback = ({ label }: { readonly label: string }) => (
  <div className="bg-cream flex min-h-[68svh] items-center justify-center px-6 py-16 text-center">
    <output
      className="border-primary/25 border-t-primary block size-8 animate-spin rounded-full border-2"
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
  deferUntilVisible = false,
  errorMessage,
  loadingLabel = 'Chargement',
  pdf,
}: {
  readonly deferUntilVisible?: boolean;
  readonly errorMessage: string;
  readonly loadingLabel?: string;
  readonly pdf: string;
}) => {
  const mounted = useSyncExternalStore(
    emptySubscribe,
    getClientSnapshot,
    getServerSnapshot
  );
  const sentinelRef = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(!deferUntilVisible);

  useEffect(() => {
    if (!deferUntilVisible || visible) {
      return;
    }

    const node = sentinelRef.current;

    if (!node || typeof IntersectionObserver === 'undefined') {
      setVisible(true);

      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: '400px 0px' }
    );

    observer.observe(node);

    return () => observer.disconnect();
  }, [deferUntilVisible, visible]);

  if (!mounted || !visible) {
    return (
      <div ref={sentinelRef}>
        <LoadingFallback label={loadingLabel} />
      </div>
    );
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
