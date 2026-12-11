import { useMemo, useState } from 'react';
import {
  Archive,
  ArrowLeft,
  ArrowRight,
  Film,
  Image as ImageIcon,
  Play,
  Search,
  X,
  ZoomIn,
} from 'lucide-react';
import { Article, Category, SiteSettings } from '../../types/cms';
import { formatItalianDate, toDateObject } from '../../lib/firebase';
import { getThemeTokens } from '../../lib/themeTokens';
import { resolvePlacementZone } from '../../hooks/useFirestoreData';
import { ImageLightbox } from '../ImageLightbox';
import { SafeImage } from '../SafeImage';
import { VideoPlayer } from '../VideoPlayer';
import { ArticleReader } from './ArticleReader';

export type PublicRoute =
  | { view: 'home' }
  | { view: 'category'; slug: string }
  | { view: 'article'; slug: string }
  | { view: 'videos' }
  | { view: 'gallery' }
  | { view: 'archive' };

interface PublicSiteProps {
  settings: SiteSettings;
  settingsReady?: boolean;
  categories: Category[];
  articles: Article[];
  loading: boolean;
  route: PublicRoute;
  onNavigate: (path: string) => void;
}

const ITEMS_PER_PAGE = 9;
const ARCHIVE_ITEMS_PER_PAGE = 12;

export function PublicSite({
  settings,
  settingsReady = true,
  categories,
  articles,
  loading,
  route,
  onNavigate,
}: PublicSiteProps) {
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [activeVideoArticleId, setActiveVideoArticleId] = useState<string | null>(
    null,
  );
  const [categoryPage, setCategoryPage] = useState(1);
  const [archivePage, setArchivePage] = useState(1);
  const [archiveScope, setArchiveScope] = useState<'archived' | 'all'>('archived');
  const [archiveCategory, setArchiveCategory] = useState<string>('all');
  const [archiveYear, setArchiveYear] = useState<string>('all');
  const [archiveQuery, setArchiveQuery] = useState('');
  const [galleryLightboxIndex, setGalleryLightboxIndex] = useState<number | null>(
    null,
  );

  const t = getThemeTokens(settings.themePreset);
  const showBreaking = settings.showBreakingBar ?? true;
  const showSidebar = settings.showSidebarBriefs ?? true;
  const gridCols = settings.gridColumns ?? 3;

  const todayFormatted = useMemo(() => {
    const formatted = new Intl.DateTimeFormat('it-IT', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(new Date());
    return formatted.charAt(0).toUpperCase() + formatted.slice(1);
  }, []);

  const menuCategories = useMemo(
    () => categories.filter((c) => c.showInMenu),
    [categories],
  );

  // Separate active front-page/section articles from articles moved to Archivio Storico
  const activeArticles = useMemo(
    () => articles.filter((a) => resolvePlacementZone(a) !== 'archive'),
    [articles],
  );

  const archivedArticles = useMemo(
    () => articles.filter((a) => resolvePlacementZone(a) === 'archive'),
    [articles],
  );

  // Strict Zero-Duplication Front-Page Allocation (excludes archived articles):
  // Every active published article appears at most ONCE on Prima Pagina.
  const frontPageSlots = useMemo(() => {
    const usedIds = new Set<string>();
    if (activeArticles.length === 0) {
      return {
        hero: null as Article | null,
        topGrid: [] as Article[],
        sidebarBriefs: [] as Article[],
        videoSpotlight: [] as Article[],
        categoryColumns: [] as { category: Category; posts: Article[] }[],
        remainingArchive: [] as Article[],
      };
    }

    // 1. Apertura (Hero)
    const explicitHero = activeArticles.find(
      (a) => resolvePlacementZone(a) === 'hero',
    );
    const hero = explicitHero || activeArticles[0];
    usedIds.add(hero.id);

    // 2. Top Grid (In Primo Piano — strictly unused articles)
    const explicitTopGrid = activeArticles.filter(
      (a) => !usedIds.has(a.id) && resolvePlacementZone(a) === 'top_grid',
    );
    const topGrid = (
      explicitTopGrid.length > 0
        ? explicitTopGrid
        : activeArticles.filter(
            (a) =>
              !usedIds.has(a.id) &&
              resolvePlacementZone(a) !== 'sidebar_briefs' &&
              resolvePlacementZone(a) !== 'video_spotlight',
          )
    ).slice(0, 2);
    topGrid.forEach((a) => usedIds.add(a.id));

    // 3. Right Column (Spalla / Brevi — strictly unused articles)
    const explicitSidebar = activeArticles.filter(
      (a) => !usedIds.has(a.id) && resolvePlacementZone(a) === 'sidebar_briefs',
    );
    const sidebarBriefs = (
      explicitSidebar.length > 0
        ? explicitSidebar
        : activeArticles.filter(
            (a) =>
              !usedIds.has(a.id) && resolvePlacementZone(a) !== 'video_spotlight',
          )
    ).slice(0, 5);
    sidebarBriefs.forEach((a) => usedIds.add(a.id));

    // 4. Video Spotlight (only active articles with video that have NOT been rendered above)
    const explicitVideoSpotlight = activeArticles.filter(
      (a) =>
        !usedIds.has(a.id) &&
        a.hasVideo &&
        resolvePlacementZone(a) === 'video_spotlight',
    );
    const fallbackVideos = activeArticles.filter(
      (a) => !usedIds.has(a.id) && a.hasVideo,
    );
    const videoSpotlight = (
      explicitVideoSpotlight.length > 0 ? explicitVideoSpotlight : fallbackVideos
    ).slice(0, 4);
    videoSpotlight.forEach((a) => usedIds.add(a.id));

    // 5. Dynamic Category Columns (strictly remaining unused articles grouped by dynamic category)
    const categoryColumns: { category: Category; posts: Article[] }[] = [];
    for (const cat of categories) {
      const catPosts = activeArticles
        .filter((a) => !usedIds.has(a.id) && a.categoryId === cat.id)
        .slice(0, 4);
      if (catPosts.length > 0) {
        catPosts.forEach((a) => usedIds.add(a.id));
        categoryColumns.push({ category: cat, posts: catPosts });
      }
    }

    // 6. Any leftover active articles not shown in the sections above
    const remainingArchive = activeArticles.filter((a) => !usedIds.has(a.id));

    return {
      hero,
      topGrid,
      sidebarBriefs,
      videoSpotlight,
      categoryColumns,
      remainingArchive,
    };
  }, [activeArticles, categories]);

  // Show breaking bar only for active articles that actually have an explicit breakingLabel
  const breakingItems = useMemo(
    () =>
      activeArticles
        .filter((a) => Boolean(a.breakingLabel?.trim()))
        .slice(0, 4),
    [activeArticles],
  );

  const videoArticles = useMemo(
    () => activeArticles.filter((a) => a.hasVideo),
    [activeArticles],
  );

  const galleryFrames = useMemo(() => {
    const frames: {
      id: string;
      url: string;
      caption: string;
      credit?: string;
      articleTitle: string;
      articleSlug: string;
      categoryName: string;
    }[] = [];

    for (const art of activeArticles) {
      if (art.coverImage) {
        frames.push({
          id: `${art.id}_cover`,
          url: art.coverImage,
          caption: art.coverCaption || art.title,
          articleTitle: art.title,
          articleSlug: art.slug,
          categoryName: art.categoryName,
        });
      }
      for (const blk of art.blocks) {
        if (blk.type === 'image' && blk.url) {
          frames.push({
            id: `${art.id}_${blk.id}`,
            url: blk.url,
            caption: blk.caption || art.title,
            credit: blk.credit,
            articleTitle: art.title,
            articleSlug: art.slug,
            categoryName: art.categoryName,
          });
        }
        if (blk.type === 'gallery' && blk.galleryItems) {
          blk.galleryItems.forEach((gi, idx) => {
            frames.push({
              id: `${art.id}_${blk.id}_${idx}`,
              url: gi.url,
              caption: gi.caption || art.title,
              articleTitle: art.title,
              articleSlug: art.slug,
              categoryName: art.categoryName,
            });
          });
        }
      }
    }
    return frames;
  }, [activeArticles]);

  // Search covers all published articles (including archived) so readers can still retrieve past coverage
  const filteredSearchArticles = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return [];
    return articles.filter(
      (a) =>
        a.title.toLowerCase().includes(q) ||
        a.subtitle.toLowerCase().includes(q) ||
        a.categoryName.toLowerCase().includes(q) ||
        a.authorName.toLowerCase().includes(q) ||
        (a.tags || []).some((tg) => tg.toLowerCase().includes(q)),
    );
  }, [articles, searchTerm]);

  // Chronological Archive pool, years & filtered results
  const chronologicalArchiveSource = useMemo(() => {
    const base = archiveScope === 'archived' ? archivedArticles : articles;
    return [...base].sort((a, b) => {
      const timeB = toDateObject(b.publishedAt || b.createdAt)?.getTime() ?? 0;
      const timeA = toDateObject(a.publishedAt || a.createdAt)?.getTime() ?? 0;
      return timeB - timeA;
    });
  }, [archiveScope, archivedArticles, articles]);

  const archiveYears = useMemo(() => {
    const years = new Set<string>();
    for (const art of articles) {
      const dt = toDateObject(art.publishedAt || art.createdAt);
      if (dt) years.add(String(dt.getFullYear()));
    }
    return Array.from(years).sort((a, b) => Number(b) - Number(a));
  }, [articles]);

  const filteredArchiveArticles = useMemo(() => {
    const q = archiveQuery.trim().toLowerCase();
    return chronologicalArchiveSource.filter((art) => {
      if (archiveCategory !== 'all' && art.categoryId !== archiveCategory) {
        return false;
      }
      if (archiveYear !== 'all') {
        const dt = toDateObject(art.publishedAt || art.createdAt);
        if (!dt || String(dt.getFullYear()) !== archiveYear) return false;
      }
      if (q) {
        const match =
          art.title.toLowerCase().includes(q) ||
          art.subtitle.toLowerCase().includes(q) ||
          art.categoryName.toLowerCase().includes(q) ||
          art.authorName.toLowerCase().includes(q) ||
          (art.tags || []).some((tg) => tg.toLowerCase().includes(q));
        if (!match) return false;
      }
      return true;
    });
  }, [chronologicalArchiveSource, archiveCategory, archiveYear, archiveQuery]);

  const activeCategory = useMemo(() => {
    if (route.view !== 'category') return null;
    return categories.find((c) => c.slug === route.slug) || null;
  }, [categories, route]);

  const activeArticle = useMemo(() => {
    if (route.view !== 'article') return null;
    return articles.find((a) => a.slug === route.slug) || null;
  }, [articles, route]);

  const selectedSpotlightVideo = useMemo(() => {
    const pool =
      route.view === 'videos' ? videoArticles : frontPageSlots.videoSpotlight;
    if (pool.length === 0) return null;
    return pool.find((a) => a.id === activeVideoArticleId) || pool[0];
  }, [route.view, videoArticles, frontPageSlots.videoSpotlight, activeVideoArticleId]);

  const getPrimaryVideoUrl = (art: Article): string => {
    if (art.featuredVideoUrl) return art.featuredVideoUrl;
    const vidBlock = art.blocks.find((b) => b.type === 'video' && b.url);
    return vidBlock?.url || '';
  };

  const navigateWithReset = (path: string) => {
    setCategoryPage(1);
    setArchivePage(1);
    onNavigate(path);
  };

  const openArchiveForCategory = (categoryId?: string) => {
    setArchiveScope('archived');
    setArchiveCategory(categoryId || 'all');
    setArchiveYear('all');
    setArchiveQuery('');
    setArchivePage(1);
    onNavigate('/archivio');
  };

  return (
    <div className={`min-h-screen flex flex-col ${t.pageBg} ${t.textPrimary}`}>
      {/* Masthead & Navigation */}
      <header className={`${t.mastheadBg} ${t.mastheadText}`}>
        <div className="border-b border-white/10">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-9 flex items-center justify-between text-xs">
            <div className={`flex items-center gap-3 truncate ${t.mastheadSubtext}`}>
              <span className="tabular-nums whitespace-nowrap">{todayFormatted}</span>
              {settingsReady && settings.editionLabel && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="hidden sm:inline whitespace-nowrap">
                    {settings.editionLabel}
                  </span>
                </>
              )}
              {settingsReady && settings.location && (
                <>
                  <span aria-hidden="true" className="hidden md:inline">
                    ·
                  </span>
                  <span className="hidden md:inline whitespace-nowrap">
                    {settings.location}
                  </span>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={() => setSearchOpen((prev) => !prev)}
              className="inline-flex items-center gap-1.5 text-white/90 hover:text-white font-medium whitespace-nowrap shrink-0 transition-colors"
              aria-expanded={searchOpen}
            >
              {searchOpen ? <X className="w-3.5 h-3.5" /> : <Search className="w-3.5 h-3.5" />}
              <span>{searchOpen ? 'Chiudi' : 'Cerca'}</span>
            </button>
          </div>
        </div>

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-7 text-center">
          {settingsReady ? (
            <>
              <a
                href="/"
                onClick={(e) => {
                  e.preventDefault();
                  navigateWithReset('/');
                }}
                className={`inline-block font-editorial text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight ${t.mastheadText} hover:opacity-90 transition-opacity`}
              >
                {settings.siteName}
              </a>
              {settings.tagline && (
                <p className={`mt-1.5 prose-editorial text-sm sm:text-base ${t.mastheadSubtext} max-w-2xl mx-auto`}>
                  {settings.tagline}
                </p>
              )}
            </>
          ) : (
            <div className="flex flex-col items-center gap-2.5 py-2" aria-hidden="true">
              <div className="h-10 sm:h-12 w-72 sm:w-96 bg-white/10 animate-pulse" />
              <div className="h-4 w-64 sm:w-80 bg-white/10 animate-pulse" />
            </div>
          )}
        </div>

        {/* Dynamic Newspaper Menu */}
        <nav
          aria-label="Sezioni del giornale"
          className={`${t.navBg} border-y ${t.borderStrong}`}
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-start sm:justify-center gap-6 sm:gap-8 overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => navigateWithReset('/')}
              className={`py-3 text-sm font-semibold whitespace-nowrap shrink-0 border-b-2 transition-colors ${
                route.view === 'home'
                  ? t.navActiveBorder
                  : `border-transparent ${t.navText} opacity-80 hover:opacity-100`
              }`}
            >
              Prima Pagina
            </button>

            {menuCategories.map((cat) => {
              const isActive =
                route.view === 'category' && route.slug === cat.slug;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => navigateWithReset(`/categoria/${cat.slug}`)}
                  className={`py-3 text-sm font-semibold whitespace-nowrap shrink-0 border-b-2 transition-colors ${
                    isActive
                      ? t.navActiveBorder
                      : `border-transparent ${t.navText} opacity-80 hover:opacity-100`
                  }`}
                >
                  {cat.name}
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => navigateWithReset('/video')}
              className={`py-3 text-sm font-semibold whitespace-nowrap shrink-0 border-b-2 transition-colors inline-flex items-center gap-1.5 ${
                route.view === 'videos'
                  ? t.navActiveBorder
                  : `border-transparent ${t.navText} opacity-80 hover:opacity-100`
              }`}
            >
              <Film className="w-3.5 h-3.5" />
              Video
            </button>

            <button
              type="button"
              onClick={() => navigateWithReset('/galleria')}
              className={`py-3 text-sm font-semibold whitespace-nowrap shrink-0 border-b-2 transition-colors inline-flex items-center gap-1.5 ${
                route.view === 'gallery'
                  ? t.navActiveBorder
                  : `border-transparent ${t.navText} opacity-80 hover:opacity-100`
              }`}
            >
              <ImageIcon className="w-3.5 h-3.5" />
              Galleria
            </button>

            <button
              type="button"
              onClick={() => navigateWithReset('/archivio')}
              className={`py-3 text-sm font-semibold whitespace-nowrap shrink-0 border-b-2 transition-colors inline-flex items-center gap-1.5 ${
                route.view === 'archive'
                  ? t.navActiveBorder
                  : `border-transparent ${t.navText} opacity-80 hover:opacity-100`
              }`}
            >
              <Archive className="w-3.5 h-3.5" />
              Archivio
            </button>
          </div>
        </nav>

        {/* Flash Ticker (only if articles have explicit breakingLabel) */}
        {showBreaking && breakingItems.length > 0 && route.view === 'home' && (
          <div className={`${t.breakingBg} ${t.breakingText}`}>
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2 flex items-center gap-4 overflow-x-auto no-scrollbar text-xs">
              <span className="font-bold uppercase tracking-widest shrink-0">
                Ultim&apos;ora
              </span>
              <div className="flex items-center gap-6 whitespace-nowrap">
                {breakingItems.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigateWithReset(`/articolo/${item.slug}`)}
                    className="hover:underline underline-offset-4 text-left"
                  >
                    <strong>{item.breakingLabel}:</strong> {item.title}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Live Search Drawer */}
        {searchOpen && (
          <div className={`${t.surfaceBg} ${t.textPrimary} border-b ${t.borderStrong}`}>
            <div className="max-w-3xl mx-auto px-4 sm:px-6 py-5">
              <div className="relative">
                <Search className={`w-4 h-4 ${t.textMuted} absolute left-3.5 top-1/2 -translate-y-1/2`} />
                <input
                  type="search"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Cerca per titolo, firma, argomento o categoria..."
                  autoFocus
                  className={`w-full pl-10 pr-4 py-2.5 ${t.pageBg} border ${t.borderRule} text-sm ${t.textPrimary} focus:outline-none`}
                />
              </div>

              {searchTerm.trim().length > 0 && (
                <div className={`mt-4 divide-y ${t.borderRule} max-h-72 overflow-y-auto`}>
                  {filteredSearchArticles.length === 0 ? (
                    <p className={`py-4 text-sm ${t.textMuted}`}>
                      Nessun articolo trovato per “{searchTerm}”.
                    </p>
                  ) : (
                    filteredSearchArticles.map((art) => (
                      <button
                        key={art.id}
                        type="button"
                        onClick={() => {
                          setSearchOpen(false);
                          setSearchTerm('');
                          navigateWithReset(`/articolo/${art.slug}`);
                        }}
                        className="w-full text-left py-3 px-2 flex items-baseline justify-between gap-4 hover:opacity-80"
                      >
                        <div>
                          <span className={`text-xs ${t.accentText} font-semibold`}>
                            {art.categoryName}
                            {resolvePlacementZone(art) === 'archive' ? ' · Archivio' : ''}
                          </span>
                          <p className={`font-editorial text-base font-semibold ${t.textPrimary}`}>
                            {art.title}
                          </p>
                        </div>
                        <span className={`text-xs ${t.textMuted} whitespace-nowrap tabular-nums`}>
                          {formatItalianDate(art.publishedAt || art.createdAt)}
                        </span>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </header>

      {/* Main Broadsheet Viewport */}
      <main className="flex-1">
        {loading ? (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
            <div className={`border ${t.borderRule} ${t.surfaceBg} p-6 grid grid-cols-1 lg:grid-cols-12 gap-6`}>
              <div className={`lg:col-span-8 aspect-video ${t.surfaceAltBg} animate-pulse`} />
              <div className="lg:col-span-4 space-y-4">
                <div className={`h-6 w-1/2 ${t.surfaceAltBg} animate-pulse`} />
                <div className={`h-24 w-full ${t.surfaceAltBg} animate-pulse`} />
                <div className={`h-24 w-full ${t.surfaceAltBg} animate-pulse`} />
              </div>
            </div>
          </div>
        ) : route.view === 'article' ? (
          activeArticle ? (
            <ArticleReader
              article={activeArticle}
              themePreset={settings.themePreset}
              relatedArticles={activeArticles
                .filter(
                  (a) =>
                    a.id !== activeArticle.id &&
                    a.categoryId === activeArticle.categoryId,
                )
                .slice(0, 3)}
              onBack={() => navigateWithReset('/')}
              onOpenArchive={() => navigateWithReset('/archivio')}
              onOpenArticle={(slug) => navigateWithReset(`/articolo/${slug}`)}
              onOpenCategory={(slug) => navigateWithReset(`/categoria/${slug}`)}
            />
          ) : (
            <div className="max-w-2xl mx-auto px-6 py-20 text-center">
              <h1 className={`font-editorial text-3xl font-bold ${t.textPrimary} mb-3`}>
                Articolo non trovato
              </h1>
              <p className={`${t.textMuted} mb-6`}>
                L&apos;articolo richiesto potrebbe essere stato rimosso o non essere ancora stato pubblicato.
              </p>
              <button
                type="button"
                onClick={() => navigateWithReset('/')}
                className={`px-5 py-2.5 ${t.darkBandBg} ${t.darkBandText} text-sm font-medium`}
              >
                Torna in Prima Pagina
              </button>
            </div>
          )
        ) : route.view === 'category' ? (
          <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
            {activeCategory ? (
              <div className={`${t.surfaceBg} border ${t.borderRule}`}>
                <div className={`border-b-2 ${t.borderStrong} px-6 py-6`}>
                  <p className={`text-xs font-semibold tracking-widest uppercase ${t.accentText} mb-1`}>
                    Sezione
                  </p>
                  <h1 className={`font-editorial text-3xl sm:text-4xl font-bold ${t.textPrimary}`}>
                    {activeCategory.name}
                  </h1>
                  {activeCategory.description && (
                    <p className={`prose-editorial text-base ${t.textSecondary} mt-2 max-w-2xl`}>
                      {activeCategory.description}
                    </p>
                  )}
                </div>

                {(() => {
                  const catArticles = activeArticles.filter(
                    (a) => a.categoryId === activeCategory.id,
                  );
                  const archivedCatCount = archivedArticles.filter(
                    (a) => a.categoryId === activeCategory.id,
                  ).length;

                  if (catArticles.length === 0) {
                    return (
                      <div className="py-16 px-6 text-center">
                        <p className={`font-editorial text-xl ${t.textPrimary} mb-2`}>
                          Nessun articolo recente in {activeCategory.name}
                        </p>
                        <p className={`text-sm ${t.textMuted}`}>
                          {archivedCatCount > 0
                            ? `Tutti gli articoli precedenti di questa sezione sono stati conservati in archivio.`
                            : `I prossimi aggiornamenti della redazione appariranno qui automaticamente.`}
                        </p>
                        {archivedCatCount > 0 && (
                          <button
                            type="button"
                            onClick={() => openArchiveForCategory(activeCategory.id)}
                            className={`mt-5 inline-flex items-center gap-2 px-4 py-2 border ${t.borderStrong} text-xs font-semibold uppercase tracking-wider ${t.textPrimary} hover:opacity-80`}
                          >
                            <Archive className="w-3.5 h-3.5" />
                            Consulta {archivedCatCount} in Archivio
                          </button>
                        )}
                      </div>
                    );
                  }
                  const totalPages = Math.ceil(catArticles.length / ITEMS_PER_PAGE);
                  const safePage = Math.min(categoryPage, totalPages);
                  const paged = catArticles.slice(
                    (safePage - 1) * ITEMS_PER_PAGE,
                    safePage * ITEMS_PER_PAGE,
                  );
                  return (
                    <>
                      <div className={`divide-y ${t.borderRule}`}>
                        {paged.map((art) => (
                          <article key={art.id} className="p-6 group">
                            <button
                              type="button"
                              onClick={() => navigateWithReset(`/articolo/${art.slug}`)}
                              className="w-full text-left grid grid-cols-1 md:grid-cols-12 gap-6 items-center"
                            >
                              {art.coverImage && (
                                <div className={`md:col-span-4 aspect-video overflow-hidden border ${t.borderRule}`}>
                                  <SafeImage
                                    src={art.coverImage}
                                    alt={art.title}
                                    fallbackTitle={art.title}
                                    className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                                  />
                                </div>
                              )}
                              <div className={art.coverImage ? 'md:col-span-8' : 'md:col-span-12'}>
                                <div className={`flex items-center gap-2 text-xs ${t.textMuted} mb-2 tabular-nums`}>
                                  <span className={`font-semibold ${t.accentText}`}>
                                    {art.breakingLabel || art.categoryName}
                                  </span>
                                  <span aria-hidden="true">·</span>
                                  <span>
                                    {formatItalianDate(art.publishedAt || art.createdAt)}
                                  </span>
                                  {art.hasVideo && (
                                    <>
                                      <span aria-hidden="true">·</span>
                                      <span className="font-medium">Video</span>
                                    </>
                                  )}
                                </div>
                                <h2 className={`font-editorial text-2xl font-bold ${t.textPrimary} group-hover:underline leading-snug mb-2`}>
                                  {art.title}
                                </h2>
                                {art.subtitle && (
                                  <p className={`prose-editorial text-sm sm:text-base ${t.textSecondary} line-clamp-2 leading-relaxed mb-2`}>
                                    {art.subtitle}
                                  </p>
                                )}
                                <p className={`text-xs ${t.textMuted}`}>
                                  Di {art.authorName} · {art.readingTimeMinutes} min di lettura
                                </p>
                              </div>
                            </button>
                          </article>
                        ))}
                      </div>

                      {totalPages > 1 && (
                        <div className={`px-6 py-4 border-t ${t.borderRule} flex items-center justify-between text-xs`}>
                          <button
                            type="button"
                            disabled={safePage <= 1}
                            onClick={() => setCategoryPage((p) => Math.max(1, p - 1))}
                            className={`inline-flex items-center gap-1.5 px-4 py-2 border ${t.borderRule} disabled:opacity-40`}
                          >
                            <ArrowLeft className="w-3.5 h-3.5" />
                            Precedente
                          </button>
                          <span className="tabular-nums">
                            Pagina {safePage} di {totalPages}
                          </span>
                          <button
                            type="button"
                            disabled={safePage >= totalPages}
                            onClick={() =>
                              setCategoryPage((p) => Math.min(totalPages, p + 1))
                            }
                            className={`inline-flex items-center gap-1.5 px-4 py-2 border ${t.borderRule} disabled:opacity-40`}
                          >
                            Successiva
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}

                      {archivedCatCount > 0 && (
                        <div className={`px-6 py-4 border-t ${t.borderRule} ${t.surfaceAltBg} flex flex-wrap items-center justify-between gap-3 text-xs`}>
                          <span className={t.textMuted}>
                            Sono presenti anche <strong className={t.textPrimary}>{archivedCatCount}</strong>{' '}
                            {archivedCatCount === 1 ? 'articolo archiviato' : 'articoli archiviati'} in {activeCategory.name}.
                          </span>
                          <button
                            type="button"
                            onClick={() => openArchiveForCategory(activeCategory.id)}
                            className={`inline-flex items-center gap-1.5 font-semibold ${t.accentText} hover:underline`}
                          >
                            <Archive className="w-3.5 h-3.5" />
                            Apri in Archivio
                          </button>
                        </div>
                      )}
                    </>
                  );
                })()}
              </div>
            ) : (
              <div className="py-16 text-center">
                <h1 className={`font-editorial text-2xl font-bold ${t.textPrimary} mb-2`}>
                  Categoria non trovata
                </h1>
                <button
                  type="button"
                  onClick={() => navigateWithReset('/')}
                  className={`mt-4 px-4 py-2 ${t.darkBandBg} ${t.darkBandText} text-sm font-medium`}
                >
                  Torna in Prima Pagina
                </button>
              </div>
            )}
          </section>
        ) : route.view === 'videos' ? (
          <section className={`${t.darkBandBg} ${t.darkBandText} py-12 min-h-[70vh]`}>
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
              <div className="border-b border-white/15 pb-6 mb-8">
                <p className="text-xs font-semibold tracking-widest uppercase text-red-400 mb-2">
                  Canale Multimediale
                </p>
                <h1 className="font-editorial text-3xl sm:text-4xl font-bold text-white">
                  Video e Reportage
                </h1>
                <p className="text-sm text-stone-400 mt-1">
                  Inchieste filmate, interviste e contributi video pubblicati dalla redazione.
                </p>
              </div>

              {videoArticles.length === 0 ? (
                <div className="border border-white/15 bg-white/5 py-16 text-center">
                  <Film className="w-8 h-8 text-stone-400 mx-auto mb-3" />
                  <p className="font-editorial text-xl text-stone-200">
                    Nessun contenuto video pubblicato
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                  <div className="lg:col-span-8">
                    {selectedSpotlightVideo && (
                      <div>
                        <VideoPlayer
                          url={getPrimaryVideoUrl(selectedSpotlightVideo)}
                          title={selectedSpotlightVideo.title}
                        />
                        <div className="mt-5">
                          <p className="text-xs text-stone-400 mb-2 tabular-nums">
                            {selectedSpotlightVideo.categoryName} ·{' '}
                            {formatItalianDate(
                              selectedSpotlightVideo.publishedAt ||
                                selectedSpotlightVideo.createdAt,
                            )}
                          </p>
                          <h2 className="font-editorial text-2xl sm:text-3xl font-bold text-white mb-2">
                            {selectedSpotlightVideo.title}
                          </h2>
                          {selectedSpotlightVideo.subtitle && (
                            <p className="prose-editorial text-stone-300 text-base leading-relaxed mb-4">
                              {selectedSpotlightVideo.subtitle}
                            </p>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              navigateWithReset(`/articolo/${selectedSpotlightVideo.slug}`)
                            }
                            className="inline-flex items-center gap-2 text-sm font-medium text-red-400 hover:text-red-300"
                          >
                            Leggi l&apos;articolo completo
                            <ArrowRight className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="lg:col-span-4 border-t lg:border-t-0 lg:border-l border-white/15 pt-6 lg:pt-0 lg:pl-6 space-y-4">
                    <h3 className="text-xs font-semibold tracking-widest uppercase text-stone-400">
                      Tutti i video ({videoArticles.length})
                    </h3>
                    <div className="divide-y divide-white/10">
                      {videoArticles.map((art) => {
                        const isSelected = selectedSpotlightVideo?.id === art.id;
                        return (
                          <button
                            key={art.id}
                            type="button"
                            onClick={() => setActiveVideoArticleId(art.id)}
                            className={`w-full text-left py-3.5 flex gap-3 items-start transition-opacity ${
                              isSelected ? 'opacity-100' : 'opacity-75 hover:opacity-100'
                            }`}
                          >
                            <div className="w-24 aspect-video bg-black border border-white/15 shrink-0 overflow-hidden relative">
                              <SafeImage
                                src={art.coverImage}
                                alt={art.title}
                                className="w-full h-full object-cover"
                              />
                              <span className="absolute inset-0 flex items-center justify-center bg-black/35">
                                <Play className="w-4 h-4 text-white fill-white" />
                              </span>
                            </div>
                            <div className="min-w-0">
                              <p className="text-xs text-stone-400 mb-1">
                                {art.categoryName}
                              </p>
                              <p
                                className={`font-editorial text-sm font-semibold leading-snug line-clamp-2 ${
                                  isSelected ? 'text-red-400' : 'text-stone-100'
                                }`}
                              >
                                {art.title}
                              </p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </section>
        ) : route.view === 'gallery' ? (
          <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
            <div className={`${t.surfaceBg} border ${t.borderRule}`}>
              <div className={`border-b-2 ${t.borderStrong} px-6 py-6`}>
                <p className={`text-xs font-semibold tracking-widest uppercase ${t.accentText} mb-1`}>
                  Fotogiornalismo
                </p>
                <h1 className={`font-editorial text-3xl sm:text-4xl font-bold ${t.textPrimary}`}>
                  Galleria Immagini
                </h1>
              </div>

              {galleryFrames.length === 0 ? (
                <div className="py-16 text-center">
                  <ImageIcon className={`w-8 h-8 ${t.textMuted} mx-auto mb-3`} />
                  <p className={`font-editorial text-xl ${t.textPrimary}`}>
                    Nessuna immagine disponibile in archivio
                  </p>
                </div>
              ) : (
                <div className={`grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 divide-y md:divide-y-0 md:divide-x ${t.borderRule}`}>
                  {galleryFrames.map((frame, frameIdx) => (
                    <figure
                      key={frame.id}
                      className={`p-5 border-b ${t.borderRule} group`}
                    >
                      <button
                        type="button"
                        onClick={() => setGalleryLightboxIndex(frameIdx)}
                        aria-label={`Ingrandisci immagine: ${frame.caption}`}
                        className={`relative w-full block aspect-video overflow-hidden border ${t.borderRule} mb-3 cursor-zoom-in`}
                      >
                        <SafeImage
                          src={frame.url}
                          alt={frame.caption}
                          fallbackTitle={frame.articleTitle}
                          className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                        />
                        <span className="pointer-events-none absolute bottom-2.5 right-2.5 p-1.5 bg-black/70 text-white opacity-0 group-hover:opacity-100 transition-opacity">
                          <ZoomIn className="w-3.5 h-3.5" />
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => navigateWithReset(`/articolo/${frame.articleSlug}`)}
                        className="w-full text-left block hover:opacity-85"
                      >
                        <figcaption className={`text-xs ${t.accentText} font-semibold mb-1`}>
                          {frame.categoryName} · {frame.articleTitle}
                        </figcaption>
                        <p className={`prose-editorial text-sm ${t.textSecondary} line-clamp-2`}>
                          {frame.caption}
                        </p>
                      </button>
                    </figure>
                  ))}
                </div>
              )}
            </div>
          </section>
        ) : route.view === 'archive' ? (
          <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
            <div className={`${t.surfaceBg} border ${t.borderRule}`}>
              <div className={`border-b-2 ${t.borderStrong} px-6 py-6 flex flex-col md:flex-row md:items-end justify-between gap-4`}>
                <div>
                  <p className={`text-xs font-semibold tracking-widest uppercase ${t.accentText} mb-1`}>
                    Raccolta Cronologica
                  </p>
                  <h1 className={`font-editorial text-3xl sm:text-4xl font-bold ${t.textPrimary}`}>
                    Archivio Storico
                  </h1>
                  <p className={`prose-editorial text-sm sm:text-base ${t.textSecondary} mt-1.5 max-w-2xl`}>
                    Gli articoli ritirati dalla Prima Pagina e conservati in ordine cronologico per la consultazione permanente.
                  </p>
                </div>
                <p className={`text-xs ${t.textMuted} tabular-nums shrink-0`}>
                  {filteredArchiveArticles.length}{' '}
                  {filteredArchiveArticles.length === 1 ? 'articolo' : 'articoli'}
                </p>
              </div>

              {/* Archive Filter Toolbar */}
              <div className={`px-6 py-4 border-b ${t.borderRule} ${t.surfaceAltBg} flex flex-wrap items-center justify-between gap-3`}>
                <div className={`flex items-center border ${t.borderRule} ${t.pageBg} p-0.5`}>
                  <button
                    type="button"
                    onClick={() => {
                      setArchiveScope('archived');
                      setArchivePage(1);
                    }}
                    className={`px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors tabular-nums ${
                      archiveScope === 'archived'
                        ? `${t.surfaceBg} ${t.textPrimary}`
                        : `${t.textMuted} hover:opacity-80`
                    }`}
                  >
                    Solo archiviati ({archivedArticles.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setArchiveScope('all');
                      setArchivePage(1);
                    }}
                    className={`px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors tabular-nums ${
                      archiveScope === 'all'
                        ? `${t.surfaceBg} ${t.textPrimary}`
                        : `${t.textMuted} hover:opacity-80`
                    }`}
                  >
                    Tutto lo storico ({articles.length})
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 flex-1 justify-end min-w-[240px]">
                  <div className="relative flex-1 min-w-[180px] max-w-xs">
                    <Search className={`w-3.5 h-3.5 ${t.textMuted} absolute left-3 top-1/2 -translate-y-1/2`} />
                    <input
                      type="search"
                      value={archiveQuery}
                      onChange={(e) => {
                        setArchiveQuery(e.target.value);
                        setArchivePage(1);
                      }}
                      placeholder="Cerca nell'archivio..."
                      className={`w-full pl-8 pr-3 py-1.5 border ${t.borderRule} ${t.pageBg} text-xs ${t.textPrimary} focus:outline-none`}
                    />
                  </div>

                  <select
                    value={archiveCategory}
                    onChange={(e) => {
                      setArchiveCategory(e.target.value);
                      setArchivePage(1);
                    }}
                    aria-label="Filtra per categoria"
                    className={`px-3 py-1.5 border ${t.borderRule} ${t.pageBg} text-xs ${t.textPrimary}`}
                  >
                    <option value="all">Tutte le categorie</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>

                  {archiveYears.length > 0 && (
                    <select
                      value={archiveYear}
                      onChange={(e) => {
                        setArchiveYear(e.target.value);
                        setArchivePage(1);
                      }}
                      aria-label="Filtra per anno"
                      className={`px-3 py-1.5 border ${t.borderRule} ${t.pageBg} text-xs ${t.textPrimary} tabular-nums`}
                    >
                      <option value="all">Tutti gli anni</option>
                      {archiveYears.map((yr) => (
                        <option key={yr} value={yr}>
                          {yr}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              </div>

              {(() => {
                if (filteredArchiveArticles.length === 0) {
                  const hasFilters =
                    archiveCategory !== 'all' ||
                    archiveYear !== 'all' ||
                    archiveQuery.trim().length > 0;
                  return (
                    <div className="py-16 px-6 text-center max-w-xl mx-auto">
                      <Archive className={`w-8 h-8 ${t.textMuted} mx-auto mb-3`} />
                      <p className={`font-editorial text-xl ${t.textPrimary} mb-2`}>
                        {hasFilters
                          ? 'Nessun articolo corrisponde ai filtri selezionati'
                          : archiveScope === 'archived'
                            ? 'L’archivio è attualmente vuoto'
                            : 'Nessun articolo pubblicato'}
                      </p>
                      <p className={`text-sm ${t.textMuted} leading-relaxed`}>
                        {hasFilters
                          ? 'Prova a modificare la categoria, l’anno o la parola chiave di ricerca.'
                          : 'Quando un articolo viene spostato in Archivio dalla dashboard editoriale, scompare dalla Prima Pagina ma resta consultabile qui.'}
                      </p>
                      {hasFilters ? (
                        <button
                          type="button"
                          onClick={() => {
                            setArchiveCategory('all');
                            setArchiveYear('all');
                            setArchiveQuery('');
                            setArchivePage(1);
                          }}
                          className={`mt-4 px-4 py-2 border ${t.borderStrong} text-xs font-medium ${t.textPrimary}`}
                        >
                          Ripristina filtri
                        </button>
                      ) : (
                        archiveScope === 'archived' &&
                        articles.length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setArchiveScope('all');
                              setArchivePage(1);
                            }}
                            className={`mt-4 px-4 py-2 border ${t.borderStrong} text-xs font-medium ${t.textPrimary}`}
                          >
                            Mostra tutto lo storico ({articles.length})
                          </button>
                        )
                      )}
                    </div>
                  );
                }

                const totalArchivePages = Math.ceil(
                  filteredArchiveArticles.length / ARCHIVE_ITEMS_PER_PAGE,
                );
                const safeArchivePage = Math.min(archivePage, totalArchivePages);
                const pagedArchive = filteredArchiveArticles.slice(
                  (safeArchivePage - 1) * ARCHIVE_ITEMS_PER_PAGE,
                  safeArchivePage * ARCHIVE_ITEMS_PER_PAGE,
                );

                return (
                  <>
                    <div className={`divide-y ${t.borderRule}`}>
                      {pagedArchive.map((art) => {
                        const isArch = resolvePlacementZone(art) === 'archive';
                        return (
                          <article key={art.id} className="p-5 sm:p-6 group">
                            <button
                              type="button"
                              onClick={() => navigateWithReset(`/articolo/${art.slug}`)}
                              className="w-full text-left flex flex-col sm:flex-row sm:items-center gap-5"
                            >
                              {art.coverImage && (
                                <div className={`w-full sm:w-44 aspect-video shrink-0 overflow-hidden border ${t.borderRule}`}>
                                  <SafeImage
                                    src={art.coverImage}
                                    alt={art.title}
                                    fallbackTitle={art.title}
                                    className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                                  />
                                </div>
                              )}
                              <div className="min-w-0 flex-1">
                                <div className={`flex flex-wrap items-center gap-2 text-xs ${t.textMuted} mb-1.5 tabular-nums`}>
                                  <span className={`font-semibold uppercase tracking-wider ${t.accentText}`}>
                                    {art.categoryName}
                                  </span>
                                  <span aria-hidden="true">·</span>
                                  <span>
                                    {formatItalianDate(art.publishedAt || art.createdAt)}
                                  </span>
                                  <span aria-hidden="true">·</span>
                                  <span>{art.readingTimeMinutes} min</span>
                                  {art.hasVideo && (
                                    <>
                                      <span aria-hidden="true">·</span>
                                      <span className="font-medium">Video</span>
                                    </>
                                  )}
                                  {archiveScope === 'all' && isArch && (
                                    <>
                                      <span aria-hidden="true">·</span>
                                      <span>In archivio</span>
                                    </>
                                  )}
                                </div>
                                <h2 className={`font-editorial text-xl sm:text-2xl font-bold ${t.textPrimary} group-hover:underline leading-snug mb-1.5`}>
                                  {art.title}
                                </h2>
                                {art.subtitle && (
                                  <p className={`prose-editorial text-sm ${t.textSecondary} line-clamp-2 leading-relaxed mb-1.5`}>
                                    {art.subtitle}
                                  </p>
                                )}
                                <p className={`text-xs ${t.textMuted}`}>
                                  Di {art.authorName}
                                </p>
                              </div>
                            </button>
                          </article>
                        );
                      })}
                    </div>

                    {totalArchivePages > 1 && (
                      <div className={`px-6 py-4 border-t ${t.borderRule} flex items-center justify-between text-xs`}>
                        <button
                          type="button"
                          disabled={safeArchivePage <= 1}
                          onClick={() => setArchivePage((p) => Math.max(1, p - 1))}
                          className={`inline-flex items-center gap-1.5 px-4 py-2 border ${t.borderRule} disabled:opacity-40`}
                        >
                          <ArrowLeft className="w-3.5 h-3.5" />
                          Precedente
                        </button>
                        <span className="tabular-nums">
                          Pagina {safeArchivePage} di {totalArchivePages}
                        </span>
                        <button
                          type="button"
                          disabled={safeArchivePage >= totalArchivePages}
                          onClick={() =>
                            setArchivePage((p) => Math.min(totalArchivePages, p + 1))
                          }
                          className={`inline-flex items-center gap-1.5 px-4 py-2 border ${t.borderRule} disabled:opacity-40`}
                        >
                          Successiva
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </>
                );
              })()}
            </div>
          </section>
        ) : activeArticles.length === 0 ? (
          <section className="max-w-3xl mx-auto px-4 sm:px-6 py-20 text-center">
            <div className={`${t.surfaceBg} border ${t.borderRule} p-12`}>
              <p className={`text-xs font-semibold tracking-widest uppercase ${t.accentText} mb-3`}>
                Nuova Edizione
              </p>
              <h1 className={`font-editorial text-3xl sm:text-4xl font-bold ${t.textPrimary} mb-4 [text-wrap:balance]`}>
                Edizione in preparazione
              </h1>
              <p className={`prose-editorial text-base sm:text-lg ${t.textSecondary} leading-relaxed`}>
                {archivedArticles.length > 0
                  ? `Tutti gli articoli precedenti sono stati spostati in archivio. Pubblica un nuovo articolo dalla redazione oppure consulta l'archivio storico.`
                  : `La redazione sta allestendo le categorie dinamiche e i primi articoli multimediali. Non appena i contenuti saranno pubblicati dalla dashboard editoriale, appariranno in questa prima pagina.`}
              </p>
              {archivedArticles.length > 0 && (
                <button
                  type="button"
                  onClick={() => navigateWithReset('/archivio')}
                  className={`mt-6 inline-flex items-center gap-2 px-5 py-2.5 ${t.darkBandBg} ${t.darkBandText} text-xs font-semibold uppercase tracking-wider`}
                >
                  <Archive className="w-4 h-4" />
                  Sfoglia Archivio ({archivedArticles.length})
                </button>
              )}
            </div>
          </section>
        ) : (
          /* Continuous Broadsheet Newspaper Sheet (Zero Floating Box Cards, Zero Duplication) */
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
            <div className={`${t.surfaceBg} border ${t.borderRule}`}>
              {/* Top Broadsheet Split: Main Editorial Column (left) + Sidebar Column (right) */}
              <div className={`grid grid-cols-1 lg:grid-cols-12 lg:divide-x ${t.borderRule}`}>
                {/* Main Column */}
                <div
                  className={
                    showSidebar && frontPageSlots.sidebarBriefs.length > 0
                      ? 'lg:col-span-8'
                      : 'lg:col-span-12'
                  }
                >
                  {/* 1. Apertura (Hero Story) */}
                  {frontPageSlots.hero && (
                    <article className={`p-5 sm:p-7 border-b ${t.borderRule}`}>
                      <button
                        type="button"
                        onClick={() =>
                          navigateWithReset(`/articolo/${frontPageSlots.hero!.slug}`)
                        }
                        className="w-full text-left group block"
                      >
                        <div className={`flex flex-wrap items-center gap-2 text-xs ${t.textMuted} mb-2 tabular-nums`}>
                          <span className={`font-bold uppercase tracking-wider ${t.accentText}`}>
                            {frontPageSlots.hero.breakingLabel ||
                              frontPageSlots.hero.categoryName}
                          </span>
                          {frontPageSlots.hero.kicker && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{frontPageSlots.hero.kicker}</span>
                            </>
                          )}
                          <span aria-hidden="true">·</span>
                          <span>
                            {formatItalianDate(
                              frontPageSlots.hero.publishedAt ||
                                frontPageSlots.hero.createdAt,
                            )}
                          </span>
                          {frontPageSlots.hero.hasVideo && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className={`inline-flex items-center gap-1 font-semibold ${t.textPrimary}`}>
                                <Film className="w-3.5 h-3.5" />
                                Video
                              </span>
                            </>
                          )}
                        </div>

                        <h1 className={`font-editorial text-3xl sm:text-4xl lg:text-[2.75rem] font-bold ${t.textPrimary} leading-[1.08] [text-wrap:balance] group-hover:underline mb-4`}>
                          {frontPageSlots.hero.title}
                        </h1>

                        <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
                          {frontPageSlots.hero.coverImage && (
                            <div className={`md:col-span-7 aspect-video overflow-hidden border ${t.borderRule}`}>
                              <SafeImage
                                src={frontPageSlots.hero.coverImage}
                                alt={frontPageSlots.hero.title}
                                fallbackTitle={frontPageSlots.hero.title}
                                className="w-full h-full object-cover group-hover:scale-[1.015] transition-transform duration-500"
                              />
                            </div>
                          )}
                          <div
                            className={
                              frontPageSlots.hero.coverImage
                                ? 'md:col-span-5 flex flex-col justify-between'
                                : 'md:col-span-12'
                            }
                          >
                            {frontPageSlots.hero.subtitle && (
                              <p className={`prose-editorial text-base sm:text-[17px] ${t.textSecondary} leading-relaxed mb-4`}>
                                {frontPageSlots.hero.subtitle}
                              </p>
                            )}
                            <p className={`text-xs ${t.textMuted} tabular-nums`}>
                              Di{' '}
                              <strong className={t.textPrimary}>
                                {frontPageSlots.hero.authorName}
                              </strong>
                              {frontPageSlots.hero.authorRole
                                ? ` (${frontPageSlots.hero.authorRole})`
                                : ''}{' '}
                              · {frontPageSlots.hero.readingTimeMinutes} min
                            </p>
                          </div>
                        </div>
                      </button>
                    </article>
                  )}

                  {/* 2. In Primo Piano (Stacked / Two Newspaper Columns directly below Apertura) */}
                  {frontPageSlots.topGrid.length > 0 && (
                    <div
                      className={`grid grid-cols-1 ${
                        frontPageSlots.topGrid.length > 1 ? 'md:grid-cols-2 md:divide-x' : ''
                      } ${t.borderRule} border-b`}
                    >
                      {frontPageSlots.topGrid.map((art) => (
                        <article key={art.id} className="p-5 sm:p-6 group">
                          <button
                            type="button"
                            onClick={() => navigateWithReset(`/articolo/${art.slug}`)}
                            className="w-full text-left flex flex-col"
                          >
                            {art.coverImage && (
                              <div className={`aspect-video w-full overflow-hidden border ${t.borderRule} mb-3.5`}>
                                <SafeImage
                                  src={art.coverImage}
                                  alt={art.title}
                                  fallbackTitle={art.title}
                                  className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                                />
                              </div>
                            )}
                            <div className={`flex items-center gap-2 text-xs ${t.textMuted} mb-1.5 tabular-nums`}>
                              <span className={`font-semibold uppercase tracking-wider ${t.accentText}`}>
                                {art.breakingLabel || art.categoryName}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>
                                {formatItalianDate(art.publishedAt || art.createdAt)}
                              </span>
                            </div>
                            <h2 className={`font-editorial text-xl sm:text-2xl font-bold ${t.textPrimary} group-hover:underline leading-snug mb-2`}>
                              {art.title}
                            </h2>
                            {art.subtitle && (
                              <p className={`prose-editorial text-sm ${t.textSecondary} line-clamp-3 leading-relaxed mb-2`}>
                                {art.subtitle}
                              </p>
                            )}
                            <p className={`text-xs ${t.textMuted}`}>
                              Di {art.authorName} · {art.readingTimeMinutes} min
                            </p>
                          </button>
                        </article>
                      ))}
                    </div>
                  )}
                </div>

                {/* Right Newspaper Column: Ultime & Brevi (vertical stacked list) */}
                {showSidebar && frontPageSlots.sidebarBriefs.length > 0 && (
                  <aside className="lg:col-span-4 flex flex-col">
                    <div className={`px-5 py-3.5 border-b-2 ${t.borderStrong} flex items-baseline justify-between`}>
                      <h2 className={`font-editorial text-lg font-bold ${t.textPrimary}`}>
                        In Colonna · Ultime
                      </h2>
                      <span className={`text-[11px] uppercase tracking-wider ${t.accentText} font-semibold`}>
                        Cronologia
                      </span>
                    </div>

                    <div className={`divide-y ${t.borderRule} flex-1`}>
                      {frontPageSlots.sidebarBriefs.map((art, idx) => (
                        <article key={art.id} className="px-5 py-4 group">
                          <button
                            type="button"
                            onClick={() => navigateWithReset(`/articolo/${art.slug}`)}
                            className="w-full text-left flex items-start gap-3"
                          >
                            <span className={`font-editorial text-lg font-bold ${t.accentText} tabular-nums leading-none mt-0.5 shrink-0`}>
                              {String(idx + 1).padStart(2, '0')}
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className={`flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider ${t.textMuted} mb-1`}>
                                <span className={t.accentText}>{art.categoryName}</span>
                                {art.hasVideo && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span>Video</span>
                                  </>
                                )}
                              </div>
                              <h3 className={`font-editorial text-base font-bold ${t.textPrimary} group-hover:underline leading-snug mb-1`}>
                                {art.title}
                              </h3>
                              {art.subtitle && (
                                <p className={`prose-editorial text-xs ${t.textSecondary} line-clamp-2 leading-relaxed mb-1`}>
                                  {art.subtitle}
                                </p>
                              )}
                              <p className={`text-[11px] ${t.textMuted} tabular-nums`}>
                                {art.authorName} · {art.readingTimeMinutes} min
                              </p>
                            </div>
                          </button>
                        </article>
                      ))}
                    </div>
                  </aside>
                )}
              </div>

              {/* Video Theater Band (ONLY rendered when there are dedicated/unused video articles!) */}
              {frontPageSlots.videoSpotlight.length > 0 && selectedSpotlightVideo && (
                <section className={`${t.darkBandBg} ${t.darkBandText} p-6 sm:p-8 border-y ${t.borderStrong}`}>
                  <div className="flex items-baseline justify-between border-b border-white/15 pb-3 mb-6">
                    <div>
                      <p className="text-xs font-semibold tracking-widest uppercase text-red-400 mb-0.5">
                        Multimedia
                      </p>
                      <h2 className="font-editorial text-2xl font-bold text-white">
                        Video e Reportage
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigateWithReset('/video')}
                      className="text-xs font-medium uppercase tracking-wider text-stone-300 hover:text-white whitespace-nowrap"
                    >
                      Tutti i video
                    </button>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                    <div className="lg:col-span-8">
                      <VideoPlayer
                        url={getPrimaryVideoUrl(selectedSpotlightVideo)}
                        title={selectedSpotlightVideo.title}
                      />
                      <div className="mt-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <p className="text-xs text-stone-400">
                            {selectedSpotlightVideo.categoryName} · Di{' '}
                            {selectedSpotlightVideo.authorName}
                          </p>
                          <h3 className="font-editorial text-xl font-bold text-white">
                            {selectedSpotlightVideo.title}
                          </h3>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            navigateWithReset(`/articolo/${selectedSpotlightVideo.slug}`)
                          }
                          className="text-xs font-semibold uppercase tracking-wider text-red-400 hover:text-red-300 whitespace-nowrap shrink-0"
                        >
                          Leggi servizio
                        </button>
                      </div>
                    </div>

                    <div className="lg:col-span-4 divide-y divide-white/15 border-t lg:border-t-0 lg:border-l border-white/15 lg:pl-5">
                      {frontPageSlots.videoSpotlight.map((vidArt) => {
                        const active = selectedSpotlightVideo.id === vidArt.id;
                        return (
                          <button
                            key={vidArt.id}
                            type="button"
                            onClick={() => setActiveVideoArticleId(vidArt.id)}
                            className={`w-full text-left py-3 first:pt-0 flex gap-3 items-start transition-opacity ${
                              active ? 'opacity-100' : 'opacity-70 hover:opacity-100'
                            }`}
                          >
                            <div className="w-24 aspect-video bg-black border border-white/15 shrink-0 overflow-hidden relative">
                              <SafeImage
                                src={vidArt.coverImage}
                                alt={vidArt.title}
                                className="w-full h-full object-cover"
                              />
                              <span className="absolute inset-0 flex items-center justify-center bg-black/35">
                                <Play className="w-3.5 h-3.5 text-white fill-white" />
                              </span>
                            </div>
                            <div className="min-w-0">
                              <p className="text-xs text-stone-400 mb-0.5">
                                {vidArt.categoryName}
                              </p>
                              <p
                                className={`font-editorial text-sm font-semibold line-clamp-2 leading-snug ${
                                  active ? 'text-red-400' : 'text-stone-100'
                                }`}
                              >
                                {vidArt.title}
                              </p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </section>
              )}

              {/* Dynamic Category Newspaper Columns (Tight vertical columns separated by hairline dividers) */}
              {frontPageSlots.categoryColumns.length > 0 && (
                <section
                  className={`grid grid-cols-1 ${
                    gridCols === 2
                      ? 'md:grid-cols-2'
                      : 'md:grid-cols-2 lg:grid-cols-3'
                  } md:divide-x ${t.borderRule} border-t ${t.borderRule}`}
                >
                  {frontPageSlots.categoryColumns.map(({ category, posts }) => (
                    <div
                      key={category.id}
                      className={`p-5 sm:p-6 border-b ${t.borderRule} flex flex-col`}
                    >
                      <div className={`flex items-baseline justify-between border-b-2 ${t.borderStrong} pb-2 mb-4`}>
                        <h2 className={`font-editorial text-xl font-bold ${t.textPrimary}`}>
                          {category.name}
                        </h2>
                        <button
                          type="button"
                          onClick={() => navigateWithReset(`/categoria/${category.slug}`)}
                          className={`text-xs font-semibold ${t.accentText} hover:underline`}
                        >
                          Tutti
                        </button>
                      </div>

                      <div className={`divide-y ${t.borderRule}`}>
                        {posts.map((post, idx) => (
                          <article key={post.id} className="py-3.5 first:pt-0 last:pb-0 group">
                            <button
                              type="button"
                              onClick={() => navigateWithReset(`/articolo/${post.slug}`)}
                              className="w-full text-left block"
                            >
                              {idx === 0 && post.coverImage && (
                                <div className={`aspect-video overflow-hidden border ${t.borderRule} mb-3`}>
                                  <SafeImage
                                    src={post.coverImage}
                                    alt={post.title}
                                    fallbackTitle={post.title}
                                    className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                                  />
                                </div>
                              )}
                              <h3 className={`font-editorial ${idx === 0 ? 'text-lg' : 'text-base'} font-bold ${t.textPrimary} group-hover:underline leading-snug mb-1`}>
                                {post.title}
                              </h3>
                              {idx === 0 && post.subtitle && (
                                <p className={`prose-editorial text-xs ${t.textSecondary} line-clamp-2 mb-1.5`}>
                                  {post.subtitle}
                                </p>
                              )}
                              <p className={`text-xs ${t.textMuted} tabular-nums`}>
                                {post.authorName} ·{' '}
                                {formatItalianDate(post.publishedAt || post.createdAt)}
                              </p>
                            </button>
                          </article>
                        ))}
                      </div>
                    </div>
                  ))}
                </section>
              )}

              {/* Remaining Stories List (if more articles exist beyond columns) */}
              {frontPageSlots.remainingArchive.length > 0 && (
                <section className={`p-5 sm:p-6 border-t ${t.borderRule}`}>
                  <h2 className={`font-editorial text-xl font-bold ${t.textPrimary} border-b-2 ${t.borderStrong} pb-2 mb-3`}>
                    Altre notizie
                  </h2>
                  <div className={`divide-y ${t.borderRule}`}>
                    {frontPageSlots.remainingArchive.map((art) => (
                      <button
                        key={art.id}
                        type="button"
                        onClick={() => navigateWithReset(`/articolo/${art.slug}`)}
                        className="w-full text-left py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 group"
                      >
                        <div className="min-w-0">
                          <span className={`text-xs font-semibold ${t.accentText} mr-2.5`}>
                            {art.categoryName}
                          </span>
                          <span className={`font-editorial text-base font-semibold ${t.textPrimary} group-hover:underline`}>
                            {art.title}
                          </span>
                        </div>
                        <span className={`text-xs ${t.textMuted} whitespace-nowrap tabular-nums`}>
                          {art.authorName} ·{' '}
                          {formatItalianDate(art.publishedAt || art.createdAt)}
                        </span>
                      </button>
                    ))}
                  </div>
                </section>
              )}
            </div>
          </div>
        )}
      </main>

      {/* Editorial Colophon Footer */}
      <footer className={`${t.footerBg} ${t.footerText} border-t border-white/10 mt-auto`}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="max-w-xl">
            {settingsReady ? (
              <>
                <p className="font-editorial text-xl font-bold text-white">
                  {settings.siteName}
                </p>
                <p className="text-xs mt-1 leading-relaxed">
                  {settings.footerNote}
                </p>
              </>
            ) : (
              <div className="space-y-2" aria-hidden="true">
                <div className="h-6 w-48 bg-white/10 animate-pulse" />
                <div className="h-3.5 w-72 bg-white/10 animate-pulse" />
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs">
            <button
              type="button"
              onClick={() => navigateWithReset('/')}
              className="hover:text-white transition-colors"
            >
              Prima Pagina
            </button>
            <button
              type="button"
              onClick={() => navigateWithReset('/video')}
              className="hover:text-white transition-colors"
            >
              Video
            </button>
            <button
              type="button"
              onClick={() => navigateWithReset('/galleria')}
              className="hover:text-white transition-colors"
            >
              Galleria
            </button>
            <button
              type="button"
              onClick={() => navigateWithReset('/archivio')}
              className="hover:text-white transition-colors"
            >
              Archivio
            </button>
            <a
              href="/dashboard"
              onClick={(e) => {
                e.preventDefault();
                navigateWithReset('/dashboard');
              }}
              className="hover:text-white underline underline-offset-4 transition-colors"
            >
              Redazione
            </a>
          </div>
        </div>
      </footer>
      <ImageLightbox
        items={galleryFrames}
        activeIndex={galleryLightboxIndex}
        onChangeIndex={setGalleryLightboxIndex}
        onClose={() => setGalleryLightboxIndex(null)}
        onOpenArticle={(slug) => navigateWithReset(`/articolo/${slug}`)}
      />
    </div>
  );
}
