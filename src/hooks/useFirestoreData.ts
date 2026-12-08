import { useEffect, useState } from 'react';
import { User, onAuthStateChanged } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  query,
  Timestamp,
  where,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  AdminUser,
  Article,
  BOOTSTRAPPED_OWNER_EMAIL,
  Category,
  MediaItem,
  PlacementZone,
  SiteSettings,
} from '../types/cms';

export const DEFAULT_SITE_SETTINGS: SiteSettings = {
  siteName: 'La Cronaca Quotidiana',
  tagline: 'Quotidiano indipendente di informazione, analisi e reportage multimediali',
  editionLabel: 'Edizione Nazionale',
  location: 'Roma · Milano',
  footerNote: 'Testata giornalistica indipendente. Tutti i contenuti sono aggiornati in tempo reale dalla redazione.',
  themePreset: 'atlantico',
  showBreakingBar: true,
  showSidebarBriefs: true,
  gridColumns: 3,
  updatedBy: '',
};

const SETTINGS_CACHE_KEY = 'cms_site_settings_v1';

function readCachedSettings(): SiteSettings | null {
  try {
    const raw = window.localStorage.getItem(SETTINGS_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SiteSettings>;
    if (!parsed || typeof parsed.siteName !== 'string' || !parsed.siteName.trim()) {
      return null;
    }
    return {
      ...DEFAULT_SITE_SETTINGS,
      ...parsed,
    };
  } catch {
    return null;
  }
}

function writeCachedSettings(settings: SiteSettings): void {
  try {
    const { updatedAt: _omit, ...serializable } = settings;
    window.localStorage.setItem(SETTINGS_CACHE_KEY, JSON.stringify(serializable));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

function toMillis(ts: unknown): number {
  if (!ts) return 0;
  if (ts instanceof Timestamp) return ts.toMillis();
  if (
    typeof ts === 'object' &&
    ts !== null &&
    'toMillis' in ts &&
    typeof (ts as { toMillis: () => number }).toMillis === 'function'
  ) {
    return (ts as { toMillis: () => number }).toMillis();
  }
  if (ts instanceof Date) return ts.getTime();
  return 0;
}

export function resolvePlacementZone(art: Article): PlacementZone {
  if (art.placementZone) return art.placementZone;
  if (art.isLead) return 'hero';
  return 'standard';
}

export function sortArticlesForLayout(items: Article[]): Article[] {
  return [...items].sort((a, b) => {
    const orderA = a.layoutOrder ?? 100;
    const orderB = b.layoutOrder ?? 100;
    if (orderA !== orderB) return orderA - orderB;
    const bTime = toMillis(b.publishedAt) || toMillis(b.createdAt);
    const aTime = toMillis(a.publishedAt) || toMillis(a.createdAt);
    return bTime - aTime;
  });
}

export function useAuthAdminState() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminCheckDone, setAdminCheckDone] = useState(false);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);

      if (!currentUser || !currentUser.emailVerified) {
        setIsAdmin(false);
        setAdminCheckDone(true);
        return;
      }

      if (currentUser.email === BOOTSTRAPPED_OWNER_EMAIL) {
        setIsAdmin(true);
        setAdminCheckDone(true);
        return;
      }

      try {
        const adminSnap = await getDoc(doc(db, 'admins', currentUser.uid));
        setIsAdmin(adminSnap.exists());
      } catch {
        setIsAdmin(false);
      } finally {
        setAdminCheckDone(true);
      }
    });

    return () => unsub();
  }, []);

  const isOwner = Boolean(
    user && user.emailVerified && user.email === BOOTSTRAPPED_OWNER_EMAIL,
  );

  return { user, authReady, isAdmin, isOwner, adminCheckDone };
}

export function usePublicSiteData() {
  const [cachedInitial] = useState<SiteSettings | null>(() => readCachedSettings());
  const [settings, setSettings] = useState<SiteSettings>(
    cachedInitial ?? DEFAULT_SITE_SETTINGS,
  );
  const [settingsReady, setSettingsReady] = useState<boolean>(
    Boolean(cachedInitial),
  );
  const [categories, setCategories] = useState<Category[]>([]);
  const [articles, setArticles] = useState<Article[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let settingsLoaded = false;
    let categoriesLoaded = false;
    let articlesLoaded = false;

    const markLoaded = () => {
      if (settingsLoaded && categoriesLoaded && articlesLoaded) {
        setLoading(false);
      }
    };

    const unsubSettings = onSnapshot(
      doc(db, 'settings', 'site'),
      (snap) => {
        if (snap.exists()) {
          const resolved: SiteSettings = {
            ...DEFAULT_SITE_SETTINGS,
            ...(snap.data() as Partial<SiteSettings>),
          };
          setSettings(resolved);
          writeCachedSettings(resolved);
        } else {
          setSettings(DEFAULT_SITE_SETTINGS);
        }
        setSettingsReady(true);
        settingsLoaded = true;
        markLoaded();
      },
      (err) => {
        handleFirestoreError(err, OperationType.GET, 'settings/site');
      },
    );

    const catQuery = query(
      collection(db, 'categories'),
      where('visibility', '==', 'public'),
    );
    const unsubCategories = onSnapshot(
      catQuery,
      (snap) => {
        const items = snap.docs.map((d) => d.data() as Category);
        items.sort((a, b) => {
          if (a.order !== b.order) return a.order - b.order;
          return toMillis(a.createdAt) - toMillis(b.createdAt);
        });
        setCategories(items);
        categoriesLoaded = true;
        markLoaded();
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'categories');
      },
    );

    const artQuery = query(
      collection(db, 'articles'),
      where('status', '==', 'published'),
    );
    const unsubArticles = onSnapshot(
      artQuery,
      (snap) => {
        const items = snap.docs.map((d) => d.data() as Article);
        setArticles(sortArticlesForLayout(items));
        articlesLoaded = true;
        markLoaded();
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'articles');
      },
    );

    return () => {
      unsubSettings();
      unsubCategories();
      unsubArticles();
    };
  }, []);

  return { settings, settingsReady, categories, articles, loading };
}

export function useDashboardData(
  user: User | null,
  isAdmin: boolean,
  isOwner: boolean,
) {
  const [cachedInitial] = useState<SiteSettings | null>(() => readCachedSettings());
  const [settings, setSettings] = useState<SiteSettings>(
    cachedInitial ?? DEFAULT_SITE_SETTINGS,
  );
  const [settingsReady, setSettingsReady] = useState<boolean>(
    Boolean(cachedInitial),
  );
  const [categories, setCategories] = useState<Category[]>([]);
  const [articles, setArticles] = useState<Article[]>([]);
  const [media, setMedia] = useState<MediaItem[]>([]);
  const [admins, setAdmins] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(true);

  const userUid = user?.uid || null;

  useEffect(() => {
    if (!userUid || !isAdmin) {
      setLoading(false);
      return;
    }

    setLoading(true);

    const unsubSettings = onSnapshot(
      doc(db, 'settings', 'site'),
      (snap) => {
        if (snap.exists()) {
          const resolved: SiteSettings = {
            ...DEFAULT_SITE_SETTINGS,
            ...(snap.data() as Partial<SiteSettings>),
          };
          setSettings(resolved);
          writeCachedSettings(resolved);
        } else {
          setSettings(DEFAULT_SITE_SETTINGS);
        }
        setSettingsReady(true);
      },
      (err) => handleFirestoreError(err, OperationType.GET, 'settings/site'),
    );

    const catRef = isOwner
      ? collection(db, 'categories')
      : query(collection(db, 'categories'), where('visibility', '==', 'public'));

    const unsubCategories = onSnapshot(
      catRef,
      (snap) => {
        const items = snap.docs.map((d) => d.data() as Category);
        items.sort((a, b) => {
          if (a.order !== b.order) return a.order - b.order;
          return toMillis(a.createdAt) - toMillis(b.createdAt);
        });
        setCategories(items);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'categories'),
    );

    let unsubArticles = () => {};
    if (isOwner) {
      unsubArticles = onSnapshot(
        collection(db, 'articles'),
        (snap) => {
          const items = snap.docs.map((d) => d.data() as Article);
          items.sort(
            (a, b) => toMillis(b.updatedAt) - toMillis(a.updatedAt),
          );
          setArticles(items);
          setLoading(false);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'articles'),
      );
    } else {
      let ownDocs: Article[] = [];
      let pubDocs: Article[] = [];
      const syncMerged = () => {
        const map = new Map<string, Article>();
        for (const item of pubDocs) map.set(item.id, item);
        for (const item of ownDocs) map.set(item.id, item);
        const merged = Array.from(map.values());
        merged.sort((a, b) => toMillis(b.updatedAt) - toMillis(a.updatedAt));
        setArticles(merged);
        setLoading(false);
      };
      const u1 = onSnapshot(
        query(collection(db, 'articles'), where('authorId', '==', userUid)),
        (snap) => {
          ownDocs = snap.docs.map((d) => d.data() as Article);
          syncMerged();
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'articles'),
      );
      const u2 = onSnapshot(
        query(collection(db, 'articles'), where('status', '==', 'published')),
        (snap) => {
          pubDocs = snap.docs.map((d) => d.data() as Article);
          syncMerged();
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'articles'),
      );
      unsubArticles = () => {
        u1();
        u2();
      };
    }

    const mediaRef = isOwner
      ? collection(db, 'media')
      : query(collection(db, 'media'), where('uploadedBy', '==', userUid));
    const unsubMedia = onSnapshot(
      mediaRef,
      (snap) => {
        const items = snap.docs.map((d) => d.data() as MediaItem);
        items.sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
        setMedia(items);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'media'),
    );

    let unsubAdmins = () => {};
    if (isOwner) {
      unsubAdmins = onSnapshot(
        collection(db, 'admins'),
        (snap) => {
          setAdmins(snap.docs.map((d) => d.data() as AdminUser));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'admins'),
      );
    }

    return () => {
      unsubSettings();
      unsubCategories();
      unsubArticles();
      unsubMedia();
      unsubAdmins();
    };
  }, [userUid, isAdmin, isOwner]);

  return { settings, settingsReady, categories, articles, media, admins, loading };
}
