import { useMemo, useState } from 'react';
import { signInWithPopup, signOut, User } from 'firebase/auth';
import {
  deleteDoc,
  doc,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore';
import {
  Archive,
  ArchiveRestore,
  Edit3,
  ExternalLink,
  FileText,
  Film,
  FolderTree,
  Image as ImageIcon,
  LayoutDashboard,
  LayoutGrid,
  LogOut,
  Plus,
  Search,
  Settings,
  Trash2,
} from 'lucide-react';
import {
  AdminUser,
  Article,
  Category,
  MediaItem,
  PLACEMENT_ZONE_META,
  PlacementZone,
  SiteSettings,
} from '../../types/cms';
import {
  auth,
  db,
  formatItalianDate,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../../lib/firebase';
import { resolvePlacementZone } from '../../hooks/useFirestoreData';
import { CategoryManager } from './CategoryManager';
import { MediaLibrary } from './MediaLibrary';
import { SiteSettingsPanel } from './SiteSettingsPanel';
import { ArticleEditor } from './ArticleEditor';
import { PageLayoutManager } from './PageLayoutManager';

type DashboardTab =
  | 'overview'
  | 'articles'
  | 'editor'
  | 'layout'
  | 'categories'
  | 'media'
  | 'settings';

interface DashboardAppProps {
  user: User | null;
  authReady: boolean;
  isAdmin: boolean;
  isOwner: boolean;
  adminCheckDone: boolean;
  settings: SiteSettings;
  categories: Category[];
  articles: Article[];
  media: MediaItem[];
  admins: AdminUser[];
  loadingData: boolean;
  onNavigatePublic: (path: string) => void;
}

export function DashboardApp({
  user,
  authReady,
  isAdmin,
  isOwner,
  adminCheckDone,
  settings,
  categories,
  articles,
  media,
  admins,
  loadingData,
  onNavigatePublic,
}: DashboardAppProps) {
  const [tab, setTab] = useState<DashboardTab>('overview');
  const [editingArticle, setEditingArticle] = useState<Article | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<
    'all' | 'published' | 'draft' | 'archived'
  >('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [authError, setAuthError] = useState('');
  const [toast, setToast] = useState('');

  const handleLogin = async () => {
    setAuthError('');
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(
        err instanceof Error
          ? err.message
          : 'Impossibile completare l’accesso con Google.',
      );
    }
  };

  const handleLogout = async () => {
    await signOut(auth);
  };

  const filteredArticles = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return articles.filter((art) => {
      const isArchived = resolvePlacementZone(art) === 'archive';
      if (statusFilter === 'published' && (art.status !== 'published' || isArchived)) {
        return false;
      }
      if (statusFilter === 'draft' && art.status !== 'draft') {
        return false;
      }
      if (statusFilter === 'archived' && !isArchived) {
        return false;
      }
      if (categoryFilter !== 'all' && art.categoryId !== categoryFilter) return false;
      if (
        q &&
        !art.title.toLowerCase().includes(q) &&
        !art.categoryName.toLowerCase().includes(q) &&
        !art.authorName.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [articles, searchTerm, statusFilter, categoryFilter]);

  const publishedCount = articles.filter(
    (a) => a.status === 'published' && resolvePlacementZone(a) !== 'archive',
  ).length;
  const archivedCount = articles.filter(
    (a) => resolvePlacementZone(a) === 'archive',
  ).length;
  const draftCount = articles.filter((a) => a.status === 'draft').length;

  const togglePublishStatus = async (art: Article) => {
    const nextStatus = art.status === 'published' ? 'draft' : 'published';
    const nextPublishedAt =
      nextStatus === 'published'
        ? art.publishedAt ?? serverTimestamp()
        : art.publishedAt ?? null;
    try {
      await updateDoc(doc(db, 'articles', art.id), {
        status: nextStatus,
        publishedAt: nextPublishedAt,
        updatedAt: serverTimestamp(),
      });
      setToast(
        nextStatus === 'published'
          ? `"${art.title}" è ora pubblico sul giornale.`
          : `"${art.title}" spostato in bozza.`,
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `articles/${art.id}`);
    }
  };

  const updatePlacementQuick = async (art: Article, zone: PlacementZone) => {
    try {
      await updateDoc(doc(db, 'articles', art.id), {
        placementZone: zone,
        isLead: zone === 'hero',
        updatedAt: serverTimestamp(),
      });
      setToast(
        zone === 'archive'
          ? `"${art.title}" spostato in Archivio (rimosso dalla Prima Pagina).`
          : `Posizionamento di "${art.title}" aggiornato.`,
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `articles/${art.id}`);
    }
  };

  const toggleArchiveArticle = async (art: Article) => {
    const isArchived = resolvePlacementZone(art) === 'archive';
    const nextZone: PlacementZone = isArchived ? 'standard' : 'archive';
    try {
      await updateDoc(doc(db, 'articles', art.id), {
        placementZone: nextZone,
        isLead: false,
        updatedAt: serverTimestamp(),
      });
      setToast(
        isArchived
          ? `"${art.title}" ripristinato dall'Archivio.`
          : `"${art.title}" spostato in Archivio (conservato e rimosso dalla Prima Pagina).`,
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `articles/${art.id}`);
    }
  };

  const deleteArticle = async (art: Article) => {
    try {
      await deleteDoc(doc(db, 'articles', art.id));
      setToast(`Articolo "${art.title}" eliminato.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `articles/${art.id}`);
    }
  };

  const openEditorForNew = () => {
    setEditingArticle(null);
    setTab('editor');
  };

  const openEditorForExisting = (art: Article) => {
    setEditingArticle(art);
    setTab('editor');
  };

  if (!authReady || !adminCheckDone) {
    return (
      <div className="min-h-screen bg-[#E8E1D3] flex items-center justify-center p-6">
        <p className="text-sm text-stone-700">Verifica accesso redazione...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-[#14181F] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-[#F5F1E8] border border-stone-300 p-8">
          <p className="text-xs font-semibold uppercase tracking-widest text-red-900 mb-2">
            Area Riservata
          </p>
          <h1 className="font-editorial text-3xl font-bold text-stone-950 mb-2">
            Dashboard Redazione
          </h1>
          <p className="text-sm text-stone-600 leading-relaxed mb-6">
            Accedi con il tuo account Google autorizzato per gestire categorie dinamiche, impaginazione, articoli multimediali e tema di {settings.siteName}.
          </p>

          {authError && (
            <div className="mb-4 px-3.5 py-2.5 bg-red-50 border border-red-200 text-xs text-red-900">
              {authError}
            </div>
          )}

          <button
            type="button"
            onClick={handleLogin}
            className="w-full py-2.5 px-4 bg-stone-950 text-white text-sm font-medium hover:bg-stone-800 transition-colors mb-4"
          >
            Accedi con Google
          </button>

          <button
            type="button"
            onClick={() => onNavigatePublic('/')}
            className="w-full py-2 px-4 border border-stone-400 text-xs font-medium text-stone-800 hover:bg-stone-200/60 transition-colors"
          >
            Torna al sito pubblico
          </button>
        </div>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="min-h-screen bg-[#14181F] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-[#F5F1E8] border border-stone-300 p-8">
          <p className="text-xs font-semibold uppercase tracking-widest text-red-900 mb-2">
            Accesso non autorizzato
          </p>
          <h1 className="font-editorial text-2xl font-bold text-stone-950 mb-2">
            Permessi redazionali richiesti
          </h1>
          <p className="text-sm text-stone-600 leading-relaxed mb-6">
            L&apos;account <span className="font-mono text-stone-900">{user.email}</span> non risulta abilitato alla redazione.
          </p>
          <div className="flex gap-3">
            <button
              type="button"
              onClick={handleLogout}
              className="flex-1 py-2 px-4 border border-stone-400 text-xs font-medium text-stone-800 hover:bg-stone-200/60"
            >
              Cambia account
            </button>
            <button
              type="button"
              onClick={() => onNavigatePublic('/')}
              className="flex-1 py-2 px-4 bg-stone-950 text-white text-xs font-medium hover:bg-stone-800"
            >
              Vai al giornale
            </button>
          </div>
        </div>
      </div>
    );
  }

  const navItems: {
    id: DashboardTab;
    label: string;
    icon: typeof LayoutDashboard;
  }[] = [
    { id: 'overview', label: 'Riepilogo', icon: LayoutDashboard },
    { id: 'articles', label: 'Articoli', icon: FileText },
    { id: 'layout', label: 'Impaginazione & Tema', icon: LayoutGrid },
    { id: 'categories', label: 'Categorie Dinamiche', icon: FolderTree },
    { id: 'media', label: 'Libreria Media', icon: ImageIcon },
    { id: 'settings', label: 'Impostazioni Testata', icon: Settings },
  ];

  return (
    <div className="min-h-screen bg-[#ECEEF2] text-neutral-900 flex flex-col lg:flex-row">
      {/* Sidebar */}
      <aside className="w-full lg:w-64 bg-[#14181F] text-neutral-200 shrink-0 flex flex-col justify-between">
        <div>
          <div className="px-6 py-5 border-b border-white/10">
            <p className="text-[11px] uppercase tracking-widest text-neutral-400 mb-1">
              CMS Editoriale
            </p>
            <p className="font-editorial text-lg font-bold text-white truncate">
              {settings.siteName}
            </p>
          </div>

          <div className="p-4">
            <button
              type="button"
              onClick={openEditorForNew}
              className="w-full py-2.5 px-4 bg-red-800 hover:bg-red-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors mb-4"
            >
              <Plus className="w-4 h-4" />
              Nuovo Articolo
            </button>

            <nav className="space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active =
                  tab === item.id || (tab === 'editor' && item.id === 'articles');
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setTab(item.id);
                      setToast('');
                    }}
                    className={`w-full px-3 py-2.5 text-left text-xs font-medium inline-flex items-center gap-2.5 transition-colors ${
                      active
                        ? 'bg-white/12 text-white'
                        : 'text-neutral-400 hover:text-white hover:bg-white/5'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>
        </div>

        <div className="p-4 border-t border-white/10 space-y-3">
          <div className="px-2">
            <p className="text-xs font-medium text-white truncate">
              {user.displayName || 'Redattore'}
            </p>
            <p className="text-[11px] text-neutral-400 truncate">{user.email}</p>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="w-full px-3 py-2 text-left text-xs text-neutral-400 hover:text-white hover:bg-white/5 inline-flex items-center gap-2"
          >
            <LogOut className="w-3.5 h-3.5" />
            Disconnetti
          </button>
        </div>
      </aside>

      {/* Main Dashboard Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="bg-white border-b border-neutral-200 px-6 py-4 flex items-center justify-between gap-4">
          <div className="text-xs text-neutral-500">
            <span className="font-medium text-neutral-900">Redazione</span>
            <span className="mx-2">/</span>
            <span>
              {tab === 'overview'
                ? 'Riepilogo'
                : tab === 'articles'
                  ? 'Gestione Articoli'
                  : tab === 'layout'
                    ? 'Impaginazione & Tema'
                    : tab === 'editor'
                      ? editingArticle
                        ? 'Modifica Articolo'
                        : 'Nuovo Articolo'
                      : tab === 'categories'
                        ? 'Categorie Dinamiche'
                        : tab === 'media'
                          ? 'Libreria Media'
                          : 'Impostazioni Testata'}
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <a
              href="/"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-neutral-300 text-xs font-medium text-neutral-800 hover:bg-neutral-50 whitespace-nowrap"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Apri Sito Pubblico
            </a>
            <button
              type="button"
              onClick={() => onNavigatePublic('/')}
              className="px-3.5 py-2 bg-neutral-900 text-white text-xs font-medium hover:bg-neutral-800 whitespace-nowrap"
            >
              Vai al Giornale
            </button>
          </div>
        </header>

        <main className="flex-1 p-6 max-w-7xl w-full mx-auto">
          {toast && (
            <div className="mb-6 px-4 py-3 bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center justify-between">
              <span>{toast}</span>
              <button
                type="button"
                onClick={() => setToast('')}
                className="text-emerald-700 hover:text-emerald-950 font-medium"
              >
                Chiudi
              </button>
            </div>
          )}

          {loadingData ? (
            <div className="py-12 text-center text-sm text-neutral-500">
              Caricamento archivio editoriale...
            </div>
          ) : tab === 'editor' ? (
            <ArticleEditor
              userId={user.uid}
              defaultAuthorName={user.displayName || 'Redazione'}
              article={editingArticle}
              categories={categories}
              media={media}
              allArticles={articles}
              onClose={() => setTab('articles')}
              onSaved={(msg) => {
                setToast(msg);
                setTab('articles');
              }}
            />
          ) : tab === 'layout' ? (
            <PageLayoutManager
              userId={user.uid}
              settings={settings}
              articles={articles}
            />
          ) : tab === 'categories' ? (
            <CategoryManager
              userId={user.uid}
              categories={categories}
              articles={articles}
            />
          ) : tab === 'media' ? (
            <MediaLibrary userId={user.uid} media={media} />
          ) : tab === 'settings' ? (
            <SiteSettingsPanel
              userId={user.uid}
              isOwner={isOwner}
              settings={settings}
              admins={admins}
            />
          ) : tab === 'articles' ? (
            <div className="space-y-5">
              {/* Filter Bar */}
              <div className="bg-white border border-neutral-200 p-4 flex flex-wrap items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[240px]">
                  <div className="relative flex-1 min-w-[200px] max-w-sm">
                    <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="search"
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      placeholder="Cerca titolo, autore o categoria..."
                      className="w-full pl-9 pr-3 py-2 border border-neutral-300 text-xs text-neutral-900 focus:outline-none focus:border-neutral-900"
                    />
                  </div>

                  <div className="flex items-center border border-neutral-300 bg-neutral-50 p-0.5">
                    {(
                      [
                        { id: 'all', label: 'Tutti' },
                        { id: 'published', label: 'Pubblicati' },
                        { id: 'archived', label: `Archiviati (${archivedCount})` },
                        { id: 'draft', label: 'Bozze' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setStatusFilter(opt.id)}
                        className={`px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap tabular-nums ${
                          statusFilter === opt.id
                            ? 'bg-white text-neutral-900 shadow-xs'
                            : 'text-neutral-600 hover:text-neutral-900'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  <select
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value)}
                    className="px-3 py-2 border border-neutral-300 text-xs bg-white text-neutral-800"
                  >
                    <option value="all">Tutte le categorie</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="button"
                  onClick={openEditorForNew}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-neutral-900 text-white text-xs font-medium hover:bg-neutral-800 whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Scrivi articolo
                </button>
              </div>

              {/* Articles Table */}
              <div className="bg-white border border-neutral-200 overflow-x-auto">
                {filteredArticles.length === 0 ? (
                  <div className="p-12 text-center">
                    <p className="text-sm font-medium text-neutral-800 mb-1">
                      Nessun articolo trovato
                    </p>
                    <p className="text-xs text-neutral-500 mb-4">
                      Crea una categoria dinamica e pubblica il tuo primo articolo con testo, foto e video.
                    </p>
                    <button
                      type="button"
                      onClick={openEditorForNew}
                      className="px-4 py-2 bg-neutral-900 text-white text-xs font-medium"
                    >
                      Crea il primo articolo
                    </button>
                  </div>
                ) : (
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-neutral-200 bg-neutral-50 text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
                        <th className="py-3 px-4">Titolo</th>
                        <th className="py-3 px-4">Categoria</th>
                        <th className="py-3 px-4">Posizione Home</th>
                        <th className="py-3 px-4">Stato</th>
                        <th className="py-3 px-4">Media</th>
                        <th className="py-3 px-4">Data</th>
                        <th className="py-3 px-4 text-right">Azioni</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-100 text-sm">
                      {filteredArticles.map((art) => {
                        const isArchived = resolvePlacementZone(art) === 'archive';
                        return (
                        <tr
                          key={art.id}
                          className={
                            isArchived
                              ? 'bg-neutral-50/50 hover:bg-neutral-50'
                              : 'hover:bg-neutral-50/70'
                          }
                        >
                          <td className="py-3.5 px-4 max-w-sm">
                            <div className="min-w-0">
                              <button
                                type="button"
                                onClick={() => openEditorForExisting(art)}
                                className="font-medium text-neutral-900 hover:text-red-900 text-left line-clamp-1"
                              >
                                {art.title}
                              </button>
                              <p className="text-xs text-neutral-500">
                                Di {art.authorName} · {art.readingTimeMinutes} min
                                {art.breakingLabel ? ` · ${art.breakingLabel}` : ''}
                                {isArchived ? ' · In Archivio' : ''}
                              </p>
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-xs text-neutral-700">
                            {art.categoryName}
                          </td>
                          <td className="py-3.5 px-4">
                            <select
                              value={resolvePlacementZone(art)}
                              onChange={(e) =>
                                updatePlacementQuick(
                                  art,
                                  e.target.value as PlacementZone,
                                )
                              }
                              className="px-2 py-1 border border-neutral-200 bg-white text-xs text-neutral-800 max-w-[180px]"
                            >
                              {PLACEMENT_ZONE_META.map((z) => (
                                <option key={z.id} value={z.id}>
                                  {z.label}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="py-3.5 px-4">
                            <button
                              type="button"
                              onClick={() => togglePublishStatus(art)}
                              className={`text-xs font-medium ${
                                art.status === 'published'
                                  ? 'text-emerald-700 hover:text-emerald-900'
                                  : 'text-amber-700 hover:text-amber-900'
                              }`}
                            >
                              {art.status === 'published'
                                ? isArchived
                                  ? 'Archiviato'
                                  : 'Pubblicato'
                                : 'Bozza'}
                            </button>
                          </td>
                          <td className="py-3.5 px-4 text-xs text-neutral-500 tabular-nums">
                            {art.hasVideo ? (
                              <span className="inline-flex items-center gap-1 text-neutral-800">
                                <Film className="w-3.5 h-3.5" />
                                Video
                              </span>
                            ) : art.coverImage ? (
                              <span>Foto</span>
                            ) : (
                              <span>Testo</span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-xs text-neutral-500 tabular-nums whitespace-nowrap">
                            {formatItalianDate(art.publishedAt || art.updatedAt || art.createdAt)}
                          </td>
                          <td className="py-3.5 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              {art.status === 'published' && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onNavigatePublic(`/articolo/${art.slug}`)
                                  }
                                  title="Visualizza sul giornale"
                                  className="p-1.5 text-neutral-500 hover:text-neutral-900"
                                >
                                  <ExternalLink className="w-4 h-4" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => toggleArchiveArticle(art)}
                                title={
                                  isArchived
                                    ? "Ripristina dall'archivio"
                                    : 'Sposta in archivio senza eliminare'
                                }
                                className={`p-1.5 transition-colors ${
                                  isArchived
                                    ? 'text-amber-700 hover:text-neutral-900'
                                    : 'text-neutral-500 hover:text-neutral-900'
                                }`}
                              >
                                {isArchived ? (
                                  <ArchiveRestore className="w-4 h-4" />
                                ) : (
                                  <Archive className="w-4 h-4" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => openEditorForExisting(art)}
                                title="Modifica"
                                className="p-1.5 text-neutral-500 hover:text-neutral-900"
                              >
                                <Edit3 className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => deleteArticle(art)}
                                title="Elimina definitivamente"
                                className="p-1.5 text-neutral-400 hover:text-red-700"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          ) : (
            /* Overview Tab */
            <div className="space-y-8">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                <div className="bg-white border border-neutral-200 p-5">
                  <p className="text-xs text-neutral-500 mb-1">Pubblicati in Prima/Sezioni</p>
                  <p className="text-3xl font-bold text-neutral-950 tabular-nums">
                    {publishedCount}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setStatusFilter('archived');
                    setTab('articles');
                  }}
                  className="bg-white border border-neutral-200 p-5 text-left hover:border-neutral-900 transition-colors"
                >
                  <p className="text-xs text-neutral-500 mb-1">Articoli in Archivio</p>
                  <p className="text-3xl font-bold text-neutral-950 tabular-nums">
                    {archivedCount}
                  </p>
                </button>
                <div className="bg-white border border-neutral-200 p-5">
                  <p className="text-xs text-neutral-500 mb-1">Bozze in Lavorazione</p>
                  <p className="text-3xl font-bold text-neutral-950 tabular-nums">
                    {draftCount}
                  </p>
                </div>
                <div className="bg-white border border-neutral-200 p-5">
                  <p className="text-xs text-neutral-500 mb-1">Categorie Dinamiche</p>
                  <p className="text-3xl font-bold text-neutral-950 tabular-nums">
                    {categories.length}
                  </p>
                </div>
              </div>

              <div className="bg-white border border-neutral-200 p-6">
                <h2 className="text-base font-semibold text-neutral-900 mb-4">
                  Strumenti di Direzione Editoriale
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                  <button
                    type="button"
                    onClick={() => setTab('categories')}
                    className="border border-neutral-200 p-4 text-left hover:border-neutral-900 transition-colors"
                  >
                    <p className="text-xs font-semibold text-red-900 mb-1">01. Menu</p>
                    <p className="text-sm font-semibold text-neutral-900">
                      Categorie Dinamiche
                    </p>
                    <p className="text-xs text-neutral-500 mt-1">
                      Crea e ordina le rubriche del menu ({categories.length}).
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={openEditorForNew}
                    className="border border-neutral-200 p-4 text-left hover:border-neutral-900 transition-colors"
                  >
                    <p className="text-xs font-semibold text-red-900 mb-1">02. Redazione</p>
                    <p className="text-sm font-semibold text-neutral-900">
                      Nuovo Articolo Ricco
                    </p>
                    <p className="text-xs text-neutral-500 mt-1">
                      Testo formattato, gallerie, schede, foto e video.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setTab('layout')}
                    className="border border-neutral-200 p-4 text-left hover:border-neutral-900 transition-colors"
                  >
                    <p className="text-xs font-semibold text-red-900 mb-1">03. Prima Pagina</p>
                    <p className="text-sm font-semibold text-neutral-900">
                      Impaginazione &amp; Tema
                    </p>
                    <p className="text-xs text-neutral-500 mt-1">
                      Posiziona ogni articolo e scegli il tema grafico.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => onNavigatePublic('/')}
                    className="border border-neutral-200 p-4 text-left hover:border-neutral-900 transition-colors bg-neutral-900 text-white"
                  >
                    <p className="text-xs font-semibold text-red-400 mb-1">04. Live</p>
                    <p className="text-sm font-semibold">
                      Visita Sito Pubblico
                    </p>
                    <p className="text-xs text-neutral-400 mt-1">
                      Vedi il giornale finito come appare ai lettori.
                    </p>
                  </button>
                </div>
              </div>

              {articles.length > 0 && (
                <div className="bg-white border border-neutral-200 p-6">
                  <div className="flex items-center justify-between mb-4">
                    <h2 className="text-base font-semibold text-neutral-900">
                      Ultimi Articoli Modificati
                    </h2>
                    <button
                      type="button"
                      onClick={() => setTab('articles')}
                      className="text-xs font-medium text-neutral-600 hover:text-neutral-950"
                    >
                      Vedi tutti
                    </button>
                  </div>
                  <div className="divide-y divide-neutral-100">
                    {articles.slice(0, 5).map((art) => (
                      <div
                        key={art.id}
                        className="py-3 flex items-center justify-between gap-4"
                      >
                        <div className="min-w-0">
                          <button
                            type="button"
                            onClick={() => openEditorForExisting(art)}
                            className="text-sm font-medium text-neutral-900 hover:text-red-900 truncate block"
                          >
                            {art.title}
                          </button>
                          <p className="text-xs text-neutral-500">
                            {art.categoryName} ·{' '}
                            {art.status === 'published' ? 'Pubblicato' : 'Bozza'}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => openEditorForExisting(art)}
                          className="text-xs font-medium text-neutral-700 hover:text-neutral-950 shrink-0"
                        >
                          Modifica
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
