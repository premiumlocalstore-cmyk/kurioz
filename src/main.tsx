import { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// K-24: Lazy-load AdminApp agar bundle publik pembaca tetap ramping
const AdminApp = lazy(() =>
  import('./components/admin/AdminApp.tsx').then((m) => ({ default: m.AdminApp }))
);

function RootRouter() {
  const [isAdminRoute, setIsAdminRoute] = useState<boolean>(() =>
    window.location.pathname.startsWith('/admin')
  );

  useEffect(() => {
    const onPopState = () => {
      setIsAdminRoute(window.location.pathname.startsWith('/admin'));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigateTo = useCallback((path: string) => {
    if (window.location.pathname !== path) {
      window.history.pushState({}, '', path);
    }
    setIsAdminRoute(path.startsWith('/admin'));
    window.scrollTo({ top: 0 });
  }, []);

  if (isAdminRoute) {
    return (
      <Suspense
        fallback={
          <div className="min-h-screen flex items-center justify-center bg-[#E6E9FB] dark:bg-[#120D1B] text-sm font-semibold text-[#231535] dark:text-[#F8F7FB]">
            Memuat Dashboard Kurioz...
          </div>
        }
      >
        <AdminApp onExitToReader={() => navigateTo('/')} />
      </Suspense>
    );
  }

  // K-12: Jangan tampilkan tautan Dashboard Admin di antarmuka publik anonim
  return <App />;
}

createRoot(document.getElementById('root')!).render(<RootRouter />);
