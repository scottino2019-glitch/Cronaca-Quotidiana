import { useCallback, useEffect, useState } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { DashboardApp } from './components/dashboard/DashboardApp';
import { PublicRoute, PublicSite } from './components/public/PublicSite';
import {
  useAuthAdminState,
  useDashboardData,
  usePublicSiteData,
} from './hooks/useFirestoreData';

function isDashboardPath(pathname: string): boolean {
  const clean = pathname.toLowerCase().replace(/\/+$/, '') || '/';
  return (
    clean === '/dashboard' ||
    clean.startsWith('/dashboard/') ||
    clean === '/redazione' ||
    clean.startsWith('/redazione/') ||
    clean === '/admin' ||
    clean.startsWith('/admin/')
  );
}

function parsePublicRoute(pathname: string): PublicRoute {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/video') return { view: 'videos' };
  if (clean === '/galleria') return { view: 'gallery' };
  if (clean.startsWith('/categoria/')) {
    const slug = decodeURIComponent(clean.slice('/categoria/'.length));
    if (slug) return { view: 'category', slug };
  }
  if (clean.startsWith('/articolo/')) {
    const slug = decodeURIComponent(clean.slice('/articolo/'.length));
    if (slug) return { view: 'article', slug };
  }
  return { view: 'home' };
}

function DashboardShell({
  onNavigate,
}: {
  onNavigate: (path: string) => void;
}) {
  const { user, authReady, isAdmin, isOwner, adminCheckDone } =
    useAuthAdminState();
  const {
    settings,
    categories,
    articles,
    media,
    admins,
    loading,
  } = useDashboardData(user, isAdmin, isOwner);

  useEffect(() => {
    document.title = `Redazione · ${settings.siteName}`;
  }, [settings.siteName]);

  return (
    <DashboardApp
      user={user}
      authReady={authReady}
      isAdmin={isAdmin}
      isOwner={isOwner}
      adminCheckDone={adminCheckDone}
      settings={settings}
      categories={categories}
      articles={articles}
      media={media}
      admins={admins}
      loadingData={loading}
      onNavigatePublic={onNavigate}
    />
  );
}

function PublicShell({
  pathname,
  onNavigate,
}: {
  pathname: string;
  onNavigate: (path: string) => void;
}) {
  const { settings, categories, articles, loading } = usePublicSiteData();
  const route = parsePublicRoute(pathname);

  useEffect(() => {
    if (route.view === 'article') {
      const found = articles.find((a) => a.slug === route.slug);
      document.title = found
        ? `${found.title} — ${settings.siteName}`
        : settings.siteName;
    } else if (route.view === 'category') {
      const cat = categories.find((c) => c.slug === route.slug);
      document.title = cat
        ? `${cat.name} — ${settings.siteName}`
        : settings.siteName;
    } else if (route.view === 'videos') {
      document.title = `Video e Reportage — ${settings.siteName}`;
    } else if (route.view === 'gallery') {
      document.title = `Galleria Immagini — ${settings.siteName}`;
    } else {
      document.title = `${settings.siteName} — Testata Giornalistica`;
    }
  }, [route, articles, categories, settings.siteName]);

  return (
    <PublicSite
      settings={settings}
      categories={categories}
      articles={articles}
      loading={loading}
      route={route}
      onNavigate={onNavigate}
    />
  );
}

export default function App() {
  const [pathname, setPathname] = useState<string>(() => window.location.pathname);

  useEffect(() => {
    const onPopState = () => {
      setPathname(window.location.pathname);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((targetPath: string) => {
    if (targetPath !== window.location.pathname) {
      window.history.pushState({}, '', targetPath);
      setPathname(targetPath);
    }
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, []);

  return (
    <ErrorBoundary>
      {isDashboardPath(pathname) ? (
        <DashboardShell onNavigate={navigate} />
      ) : (
        <PublicShell pathname={pathname} onNavigate={navigate} />
      )}
    </ErrorBoundary>
  );
}
