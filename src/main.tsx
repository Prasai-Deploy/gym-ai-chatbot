import './lib/httpInterceptor';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { PageLoader } from './components/PageLoader';
import './index.css';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

const root = createRoot(document.getElementById('root')!);
root.render(<PageLoader />);

void import('./App').then(({ default: App }) => {
  root.render(
    <StrictMode>
      <QueryClientProvider client={queryClient}>
        <App />
      </QueryClientProvider>
    </StrictMode>,
  );
}).catch(() => {
  root.render(
    <main className="staff-light flex min-h-dvh items-center justify-center px-4">
      <section className="max-w-sm space-y-4 text-center" role="alert">
        <h1 className="text-xl font-semibold">STRIVA couldn’t start</h1>
        <p className="text-sm text-staff-muted">Reload the page to try again.</p>
        <button className="rounded-md border border-staff-line px-4 py-2 text-sm" type="button" onClick={() => window.location.reload()}>
          Reload
        </button>
      </section>
    </main>,
  );
});
