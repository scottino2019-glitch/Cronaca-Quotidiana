import { doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import {
  Archive,
  ArchiveRestore,
  ArrowDown,
  ArrowUp,
  LayoutGrid,
  Newspaper,
} from 'lucide-react';
import {
  Article,
  PLACEMENT_ZONE_META,
  PlacementZone,
  SiteSettings,
  ThemePreset,
} from '../../types/cms';
import {
  db,
  handleFirestoreError,
  OperationType,
} from '../../lib/firebase';
import {
  resolvePlacementZone,
  sortArticlesForLayout,
} from '../../hooks/useFirestoreData';

interface PageLayoutManagerProps {
  userId: string;
  settings: SiteSettings;
  articles: Article[];
}

const THEME_OPTIONS: {
  id: 'atlantico' | 'salmone' | 'smeraldo' | 'bordeaux';
  name: string;
  description: string;
  mastheadColor: string;
  pageColor: string;
  sheetColor: string;
  accentColor: string;
}[] = [
  {
    id: 'atlantico',
    name: 'Blu Atlantico & Carta',
    description: 'Testata blu notte, carta grigio-azzurra e dettagli cobalto.',
    mastheadColor: '#16324F',
    pageColor: '#DCE4EC',
    sheetColor: '#F3F6F9',
    accentColor: '#1D4ED8',
  },
  {
    id: 'salmone',
    name: 'Carta Salmone & Grafite',
    description: 'Carta rosa salmone stile quotidiano finanziario con testata grafite.',
    mastheadColor: '#2B2523',
    pageColor: '#EED2C2',
    sheetColor: '#F8E5DA',
    accentColor: '#9A3412',
  },
  {
    id: 'smeraldo',
    name: 'Verde Bosco & Salvia',
    description: 'Testata verde foresta, sfondo salvia minerale e accenti pino.',
    mastheadColor: '#143528',
    pageColor: '#D6E2D8',
    sheetColor: '#EDF3EE',
    accentColor: '#15803D',
  },
  {
    id: 'bordeaux',
    name: 'Rosso Gazzetta & Lino',
    description: 'Testata rosso cremisi classico su carta lino sabbia.',
    mastheadColor: '#6B131C',
    pageColor: '#E6DDD0',
    sheetColor: '#F4EEE4',
    accentColor: '#881337',
  },
];

export function PageLayoutManager({
  userId,
  settings,
  articles,
}: PageLayoutManagerProps) {
  const rawTheme = settings.themePreset || 'atlantico';
  const activeTheme: 'atlantico' | 'salmone' | 'smeraldo' | 'bordeaux' =
    rawTheme === 'salmone' ||
    rawTheme === 'smeraldo' ||
    rawTheme === 'bordeaux' ||
    rawTheme === 'atlantico'
      ? rawTheme
      : 'atlantico';

  const showBreaking = settings.showBreakingBar ?? true;
  const showSidebar = settings.showSidebarBriefs ?? true;
  const gridColumns = settings.gridColumns ?? 3;

  const updateSiteLayoutSetting = async (patch: Partial<SiteSettings>) => {
    try {
      await setDoc(doc(db, 'settings', 'site'), {
        siteName: settings.siteName,
        tagline: settings.tagline,
        editionLabel: settings.editionLabel,
        location: settings.location,
        footerNote: settings.footerNote,
        themePreset: activeTheme,
        showBreakingBar: settings.showBreakingBar ?? true,
        showSidebarBriefs: settings.showSidebarBriefs ?? true,
        gridColumns: settings.gridColumns ?? 3,
        ...patch,
        updatedBy: userId,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'settings/site');
    }
  };

  const changeArticleZone = async (art: Article, nextZone: PlacementZone) => {
    try {
      await updateDoc(doc(db, 'articles', art.id), {
        placementZone: nextZone,
        isLead: nextZone === 'hero',
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `articles/${art.id}`);
    }
  };

  const nudgeOrder = async (art: Article, delta: number) => {
    const current = art.layoutOrder ?? 100;
    const nextOrder = Math.max(0, Math.min(9999, current + delta));
    try {
      await updateDoc(doc(db, 'articles', art.id), {
        layoutOrder: nextOrder,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `articles/${art.id}`);
    }
  };

  const publishedArticles = sortArticlesForLayout(
    articles.filter((a) => a.status === 'published'),
  );
  const frontPageZones = PLACEMENT_ZONE_META.filter((z) => z.id !== 'archive');
  const archivedArticles = publishedArticles.filter(
    (a) => resolvePlacementZone(a) === 'archive',
  );

  return (
    <div className="space-y-8">
      {/* Theme & Front-Page Structure Controls */}
      <div className="bg-white border border-neutral-200 p-6 space-y-6">
        <div className="flex items-start justify-between gap-4 border-b border-neutral-100 pb-4">
          <div>
            <h2 className="text-lg font-semibold text-neutral-900">
              Tema Visivo &amp; Struttura Prima Pagina
            </h2>
            <p className="text-xs text-neutral-500 mt-0.5">
              Scegli tra quattro palette giornalistiche ben distinte e regola la struttura delle colonne in tempo reale.
            </p>
          </div>
          <Newspaper className="w-5 h-5 text-neutral-400 shrink-0" />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {THEME_OPTIONS.map((t) => {
            const selected = activeTheme === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() =>
                  updateSiteLayoutSetting({ themePreset: t.id as ThemePreset })
                }
                className={`text-left border transition-all overflow-hidden ${
                  selected
                    ? 'border-neutral-900 ring-2 ring-neutral-900'
                    : 'border-neutral-200 hover:border-neutral-400'
                }`}
              >
                {/* Live Mini Broadsheet Preview */}
                <div
                  className="p-2.5 space-y-1.5 border-b border-neutral-200"
                  style={{ backgroundColor: t.pageColor }}
                >
                  <div
                    className="h-5 px-2 flex items-center justify-between"
                    style={{ backgroundColor: t.mastheadColor }}
                  >
                    <span className="w-12 h-1.5 bg-white/85" />
                    <span
                      className="w-3 h-1.5"
                      style={{ backgroundColor: t.accentColor }}
                    />
                  </div>
                  <div
                    className="p-2 grid grid-cols-3 gap-1.5 border border-black/10"
                    style={{ backgroundColor: t.sheetColor }}
                  >
                    <div className="col-span-2 space-y-1">
                      <div
                        className="h-1.5 w-8"
                        style={{ backgroundColor: t.accentColor }}
                      />
                      <div className="h-5 w-full bg-black/15" />
                    </div>
                    <div className="space-y-1 border-l border-black/10 pl-1.5">
                      <div className="h-1.5 w-full bg-black/20" />
                      <div className="h-1.5 w-4/5 bg-black/15" />
                      <div className="h-1.5 w-full bg-black/15" />
                    </div>
                  </div>
                </div>

                <div className="p-3.5 bg-white">
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <p className="text-xs font-semibold text-neutral-900">
                      {t.name}
                    </p>
                    {selected && (
                      <span
                        className="text-[10px] font-bold uppercase"
                        style={{ color: t.accentColor }}
                      >
                        Attivo
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-neutral-500 leading-relaxed">
                    {t.description}
                  </p>
                </div>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-neutral-100">
          <label className="flex items-start gap-3 p-3 border border-neutral-200 cursor-pointer hover:bg-neutral-50">
            <input
              type="checkbox"
              checked={showBreaking}
              onChange={(e) =>
                updateSiteLayoutSetting({ showBreakingBar: e.target.checked })
              }
              className="mt-0.5 w-4 h-4 accent-neutral-900"
            />
            <div>
              <span className="block text-xs font-semibold text-neutral-900">
                Barra Ultim&apos;ora / Flash
              </span>
              <span className="block text-[11px] text-neutral-500">
                Mostra la fascia rapida per articoli con etichetta.
              </span>
            </div>
          </label>

          <label className="flex items-start gap-3 p-3 border border-neutral-200 cursor-pointer hover:bg-neutral-50">
            <input
              type="checkbox"
              checked={showSidebar}
              onChange={(e) =>
                updateSiteLayoutSetting({ showSidebarBriefs: e.target.checked })
              }
              className="mt-0.5 w-4 h-4 accent-neutral-900"
            />
            <div>
              <span className="block text-xs font-semibold text-neutral-900">
                Colonna Destra (Brevi &amp; Ultime)
              </span>
              <span className="block text-[11px] text-neutral-500">
                Spalla laterale destra accanto all&apos;apertura.
              </span>
            </div>
          </label>

          <div className="p-3 border border-neutral-200 flex items-center justify-between gap-3">
            <div>
              <span className="block text-xs font-semibold text-neutral-900">
                Colonne Categorie
              </span>
              <span className="block text-[11px] text-neutral-500">
                Griglia delle sezioni in homepage.
              </span>
            </div>
            <div className="flex border border-neutral-300 bg-neutral-50">
              {([2, 3] as const).map((cols) => (
                <button
                  key={cols}
                  type="button"
                  onClick={() => updateSiteLayoutSetting({ gridColumns: cols })}
                  className={`px-2.5 py-1 text-xs font-medium tabular-nums ${
                    gridColumns === cols
                      ? 'bg-neutral-900 text-white'
                      : 'text-neutral-700 hover:bg-neutral-100'
                  }`}
                >
                  {cols}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Interactive Zone Allocation */}
      <div className="bg-white border border-neutral-200 p-6">
        <div className="flex items-center justify-between border-b border-neutral-100 pb-4 mb-6">
          <div>
            <h2 className="text-lg font-semibold text-neutral-900">
              Posizionamento Articoli in Prima Pagina
            </h2>
            <p className="text-xs text-neutral-500 mt-0.5">
              Assegna ogni articolo pubblicato a una zona esatta del giornale e regola l&apos;ordine di apparizione.
            </p>
          </div>
          <LayoutGrid className="w-5 h-5 text-neutral-400 shrink-0" />
        </div>

        {publishedArticles.length === 0 ? (
          <div className="p-10 text-center border border-dashed border-neutral-300 text-neutral-500 text-sm">
            Pubblica almeno un articolo per gestirne il posizionamento in Prima Pagina.
          </div>
        ) : (
          <div className="space-y-6">
            {frontPageZones.map((zone) => {
              const zoneArticles = publishedArticles.filter(
                (a) => resolvePlacementZone(a) === zone.id,
              );
              return (
                <div
                  key={zone.id}
                  className="border border-neutral-200 bg-neutral-50/60"
                >
                  <div className="px-4 py-3 bg-neutral-100 border-b border-neutral-200 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-neutral-900">
                        {zone.label} ({zoneArticles.length})
                      </h3>
                      <p className="text-[11px] text-neutral-500">
                        {zone.description}
                      </p>
                    </div>
                  </div>

                  {zoneArticles.length === 0 ? (
                    <p className="px-4 py-4 text-xs text-neutral-400 italic">
                      Nessun articolo assegnato a questa zona.
                    </p>
                  ) : (
                    <div className="divide-y divide-neutral-200 bg-white">
                      {zoneArticles.map((art, index) => (
                        <div
                          key={art.id}
                          className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="min-w-0 flex items-center gap-3">
                            <span className="text-xs font-mono tabular-nums text-neutral-400 w-6 shrink-0">
                              #{index + 1}
                            </span>
                            <div className="min-w-0">
                              <p className="text-sm font-medium text-neutral-900 truncate">
                                {art.title}
                              </p>
                              <p className="text-xs text-neutral-500">
                                {art.categoryName} · Priorità:{' '}
                                <span className="font-mono tabular-nums">
                                  {art.layoutOrder ?? 100}
                                </span>
                                {art.breakingLabel && ` · ${art.breakingLabel}`}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => nudgeOrder(art, -10)}
                              title="Aumenta priorità (sposta prima)"
                              className="p-1.5 border border-neutral-200 text-neutral-600 hover:bg-neutral-100"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => nudgeOrder(art, 10)}
                              title="Riduci priorità (sposta dopo)"
                              className="p-1.5 border border-neutral-200 text-neutral-600 hover:bg-neutral-100"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>

                            <select
                              value={resolvePlacementZone(art)}
                              onChange={(e) =>
                                changeArticleZone(
                                  art,
                                  e.target.value as PlacementZone,
                                )
                              }
                              className="px-2.5 py-1.5 border border-neutral-300 bg-white text-xs text-neutral-800"
                            >
                              {PLACEMENT_ZONE_META.map((opt) => (
                                <option key={opt.id} value={opt.id}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>

                            <button
                              type="button"
                              onClick={() => changeArticleZone(art, 'archive')}
                              title="Sposta subito in Archivio (togli dalla Prima Pagina)"
                              className="p-1.5 border border-neutral-200 text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900"
                            >
                              <Archive className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}

            {/* Archivio Storico Bucket */}
            <div className="border border-neutral-300 bg-neutral-100/70">
              <div className="px-4 py-3 bg-neutral-200/70 border-b border-neutral-300 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-neutral-900 inline-flex items-center gap-2">
                    <Archive className="w-4 h-4 text-neutral-700" />
                    Archivio Storico ({archivedArticles.length})
                  </h3>
                  <p className="text-[11px] text-neutral-600">
                    Conservati senza eliminarli: non compaiono in Prima Pagina o nelle sezioni attive ma restano consultabili in Archivio.
                  </p>
                </div>
              </div>

              {archivedArticles.length === 0 ? (
                <p className="px-4 py-4 text-xs text-neutral-500 italic bg-white">
                  Nessun articolo archiviato. Usa il pulsante Archivio su qualsiasi articolo per conservarlo qui.
                </p>
              ) : (
                <div className="divide-y divide-neutral-200 bg-white">
                  {archivedArticles.map((art) => (
                    <div
                      key={art.id}
                      className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-neutral-900 truncate">
                          {art.title}
                        </p>
                        <p className="text-xs text-neutral-500">
                          {art.categoryName} · Di {art.authorName}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => changeArticleZone(art, 'standard')}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-neutral-300 bg-white text-xs font-medium text-neutral-800 hover:bg-neutral-50"
                        >
                          <ArchiveRestore className="w-3.5 h-3.5" />
                          Ripristina
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
