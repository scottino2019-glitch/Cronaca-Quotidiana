import { useMemo, useState } from 'react';
import { ArrowLeft, Film, ZoomIn } from 'lucide-react';
import { Article, ThemePreset } from '../../types/cms';
import { formatItalianDate } from '../../lib/firebase';
import { renderInlineRichText } from '../../lib/richText';
import { getThemeTokens } from '../../lib/themeTokens';
import { resolvePlacementZone } from '../../hooks/useFirestoreData';
import { HtmlEmbedViewer } from '../HtmlEmbedViewer';
import { ImageLightbox, LightboxImageItem } from '../ImageLightbox';
import { SafeImage } from '../SafeImage';
import { VideoPlayer } from '../VideoPlayer';

interface ArticleReaderProps {
  article: Article;
  relatedArticles: Article[];
  themePreset?: ThemePreset;
  onBack: () => void;
  onOpenArchive?: () => void;
  onOpenArticle: (slug: string) => void;
  onOpenCategory: (slug: string) => void;
}

export function ArticleReader({
  article,
  relatedArticles,
  themePreset = 'atlantico',
  onBack,
  onOpenArchive,
  onOpenArticle,
  onOpenCategory,
}: ArticleReaderProps) {
  const t = getThemeTokens(themePreset);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const isArchived = resolvePlacementZone(article) === 'archive';

  const lightboxItems = useMemo<LightboxImageItem[]>(() => {
    const list: LightboxImageItem[] = [];
    if (article.coverImage) {
      list.push({
        id: 'cover',
        url: article.coverImage,
        caption: article.coverCaption || article.title,
      });
    }
    for (const blk of article.blocks) {
      if (blk.type === 'image' && blk.url) {
        list.push({
          id: blk.id,
          url: blk.url,
          caption: blk.caption || article.title,
          credit: blk.credit,
        });
      }
      if (blk.type === 'gallery' && blk.galleryItems) {
        blk.galleryItems.forEach((gi, idx) => {
          list.push({
            id: `${blk.id}_${idx}`,
            url: gi.url,
            caption: gi.caption || article.title,
          });
        });
      }
    }
    return list;
  }, [article]);

  const openLightboxById = (id: string) => {
    const idx = lightboxItems.findIndex((item) => item.id === id);
    if (idx !== -1) setLightboxIndex(idx);
  };

  const pubDate =
    formatItalianDate(article.publishedAt) ||
    formatItalianDate(article.createdAt);

  const allowDropCap = article.showDropCap ?? true;
  let firstParagraphRendered = false;

  return (
    <article className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <div className={`mb-8 flex items-center justify-between gap-4 border-b ${t.borderRule} pb-4`}>
        <button
          type="button"
          onClick={isArchived && onOpenArchive ? onOpenArchive : onBack}
          className={`inline-flex items-center gap-2 text-xs font-medium tracking-wider uppercase ${t.textMuted} hover:opacity-80 transition-opacity`}
        >
          <ArrowLeft className="w-4 h-4" />
          {isArchived && onOpenArchive ? 'Torna in Archivio' : 'Torna alla prima pagina'}
        </button>

        <div className="flex items-center gap-3">
          {isArchived && (
            <span className={`text-xs font-medium tracking-widest uppercase ${t.textMuted}`}>
              Archivio
            </span>
          )}
          {isArchived && <span aria-hidden="true" className={t.textMuted}>·</span>}
          <button
            type="button"
            onClick={() => onOpenCategory(article.categorySlug)}
            className={`text-xs font-semibold tracking-widest uppercase ${t.accentText} hover:underline underline-offset-4`}
          >
            {article.categoryName}
          </button>
        </div>
      </div>

      {/* Article Header */}
      <header className="max-w-3xl mx-auto text-center mb-10">
        {(article.breakingLabel || article.kicker) && (
          <p className={`text-xs font-semibold tracking-widest uppercase ${t.accentText} mb-3`}>
            {[article.breakingLabel, article.kicker].filter(Boolean).join(' · ')}
          </p>
        )}
        <h1 className={`font-editorial text-3xl sm:text-4xl lg:text-5xl font-bold ${t.textPrimary} leading-tight [text-wrap:balance] mb-4`}>
          {article.title}
        </h1>
        {article.subtitle && (
          <p className={`prose-editorial text-lg sm:text-xl ${t.textSecondary} leading-relaxed mb-6 [text-wrap:balance]`}>
            {article.subtitle}
          </p>
        )}
        <div className={`flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs ${t.textMuted} border-y ${t.borderRule} py-3 tabular-nums`}>
          <span className={`font-semibold ${t.textPrimary}`}>
            Di {article.authorName}
            {article.authorRole ? ` (${article.authorRole})` : ''}
          </span>
          <span aria-hidden="true">·</span>
          <span>{article.categoryName}</span>
          {pubDate && (
            <>
              <span aria-hidden="true">·</span>
              <time>{pubDate}</time>
            </>
          )}
          <span aria-hidden="true">·</span>
          <span>{article.readingTimeMinutes} min di lettura</span>
          {article.hasVideo && (
            <>
              <span aria-hidden="true">·</span>
              <span className={`inline-flex items-center gap-1 ${t.accentText} font-medium`}>
                <Film className="w-3.5 h-3.5" />
                Contiene video
              </span>
            </>
          )}
        </div>
      </header>

      {/* Primary Media */}
      {article.featuredVideoUrl ? (
        <figure className="max-w-4xl mx-auto mb-10">
          <VideoPlayer url={article.featuredVideoUrl} title={article.title} />
          {(article.coverCaption || article.title) && (
            <figcaption className={`text-xs prose-editorial italic ${t.textMuted} mt-2.5`}>
              {article.coverCaption || `Servizio video — ${article.title}`}
            </figcaption>
          )}
        </figure>
      ) : article.coverImage ? (
        <figure className="max-w-4xl mx-auto mb-10">
          <button
            type="button"
            onClick={() => openLightboxById('cover')}
            aria-label="Ingrandisci immagine di copertina"
            className={`group relative block w-full aspect-video overflow-hidden ${t.surfaceBg} border ${t.borderRule} cursor-zoom-in`}
          >
            <SafeImage
              src={article.coverImage}
              alt={article.title}
              fallbackTitle={article.title}
              className="w-full h-full object-cover group-hover:scale-[1.01] transition-transform duration-300"
            />
            <span className="pointer-events-none absolute bottom-3 right-3 p-2 bg-black/70 text-white opacity-0 group-hover:opacity-100 transition-opacity">
              <ZoomIn className="w-4 h-4" />
            </span>
          </button>
          {article.coverCaption && (
            <figcaption className={`text-xs prose-editorial italic ${t.textMuted} mt-2.5`}>
              {article.coverCaption}
            </figcaption>
          )}
        </figure>
      ) : null}

      {article.featuredVideoUrl && article.coverImage && (
        <figure className="max-w-2xl mx-auto mb-10">
          <button
            type="button"
            onClick={() => openLightboxById('cover')}
            aria-label="Ingrandisci immagine di copertina"
            className={`group relative block w-full aspect-video overflow-hidden ${t.surfaceBg} border ${t.borderRule} cursor-zoom-in`}
          >
            <SafeImage
              src={article.coverImage}
              alt={article.title}
              fallbackTitle={article.title}
              className="w-full h-full object-cover group-hover:scale-[1.01] transition-transform duration-300"
            />
            <span className="pointer-events-none absolute bottom-3 right-3 p-2 bg-black/70 text-white opacity-0 group-hover:opacity-100 transition-opacity">
              <ZoomIn className="w-4 h-4" />
            </span>
          </button>
          {article.coverCaption && (
            <figcaption className={`text-xs prose-editorial italic ${t.textMuted} mt-2`}>
              {article.coverCaption}
            </figcaption>
          )}
        </figure>
      )}

      {/* Rich Block Content */}
      <div className="max-w-2xl mx-auto space-y-6">
        {article.blocks.map((block) => {
          if (block.type === 'heading') {
            return block.level === 'h3' ? (
              <h3
                key={block.id}
                className={`font-editorial text-xl sm:text-2xl font-semibold ${t.textPrimary} pt-4`}
              >
                {block.content}
              </h3>
            ) : (
              <h2
                key={block.id}
                className={`font-editorial text-2xl sm:text-3xl font-bold ${t.textPrimary} pt-6 border-t ${t.borderRule}`}
              >
                {block.content}
              </h2>
            );
          }

          if (block.type === 'list') {
            const lines = block.content
              .split('\n')
              .map((l) => l.trim())
              .filter(Boolean);
            if (lines.length === 0) return null;
            return block.listStyle === 'numbered' ? (
              <ol
                key={block.id}
                className={`list-decimal pl-6 space-y-2 prose-editorial text-[17px] leading-[1.75] ${t.textSecondary}`}
              >
                {lines.map((line, i) => (
                  <li key={i}>{renderInlineRichText(line)}</li>
                ))}
              </ol>
            ) : (
              <ul
                key={block.id}
                className={`list-disc pl-6 space-y-2 prose-editorial text-[17px] leading-[1.75] ${t.textSecondary}`}
              >
                {lines.map((line, i) => (
                  <li key={i}>{renderInlineRichText(line)}</li>
                ))}
              </ul>
            );
          }

          if (block.type === 'quote') {
            return (
              <blockquote
                key={block.id}
                className={`border-y ${t.borderRule} py-7 my-8 text-center px-4`}
              >
                <p className={`font-editorial italic text-2xl sm:text-3xl ${t.textPrimary} leading-snug whitespace-pre-line`}>
                  “{renderInlineRichText(block.content)}”
                </p>
                {block.attribution && (
                  <footer className={`mt-3 text-xs tracking-widest uppercase ${t.textMuted} font-sans`}>
                    {block.attribution}
                  </footer>
                )}
              </blockquote>
            );
          }

          if (block.type === 'callout') {
            return (
              <aside
                key={block.id}
                className={`${t.surfaceBg} border ${t.borderRule} p-6 my-8`}
              >
                {block.attribution && (
                  <p className={`text-xs font-semibold uppercase tracking-widest ${t.accentText} mb-2`}>
                    {block.attribution}
                  </p>
                )}
                <div className={`prose-editorial text-[16px] leading-relaxed ${t.textSecondary} whitespace-pre-line`}>
                  {renderInlineRichText(block.content)}
                </div>
              </aside>
            );
          }

          if (block.type === 'image') {
            if (!block.url) return null;
            return (
              <figure
                key={block.id}
                className={
                  block.layout === 'full'
                    ? 'my-8 lg:-mx-28'
                    : block.layout === 'wide'
                      ? 'my-8 lg:-mx-16'
                      : 'my-8'
                }
              >
                <button
                  type="button"
                  onClick={() => openLightboxById(block.id)}
                  aria-label="Ingrandisci fotografia"
                  className={`group relative block w-full overflow-hidden ${t.surfaceBg} border ${t.borderRule} cursor-zoom-in`}
                >
                  <SafeImage
                    src={block.url}
                    alt={block.caption || article.title}
                    fallbackTitle={block.caption || article.title}
                    className="w-full max-h-[560px] object-cover group-hover:scale-[1.01] transition-transform duration-300"
                  />
                  <span className="pointer-events-none absolute bottom-3 right-3 p-2 bg-black/70 text-white opacity-0 group-hover:opacity-100 transition-opacity">
                    <ZoomIn className="w-4 h-4" />
                  </span>
                </button>
                {(block.caption || block.credit) && (
                  <figcaption className={`text-xs prose-editorial italic ${t.textMuted} mt-2 flex justify-between gap-4`}>
                    <span>{block.caption}</span>
                    {block.credit && (
                      <span className="not-italic font-sans shrink-0">
                        Foto: {block.credit}
                      </span>
                    )}
                  </figcaption>
                )}
              </figure>
            );
          }

          if (block.type === 'gallery') {
            const items = block.galleryItems || [];
            if (items.length === 0) return null;
            return (
              <div
                key={block.id}
                className={`my-8 lg:-mx-12 grid gap-4 ${
                  block.galleryColumns === 3
                    ? 'grid-cols-1 sm:grid-cols-3'
                    : 'grid-cols-1 sm:grid-cols-2'
                }`}
              >
                {items.map((item, idx) => (
                  <figure key={idx}>
                    <button
                      type="button"
                      onClick={() => openLightboxById(`${block.id}_${idx}`)}
                      aria-label={`Ingrandisci foto ${idx + 1}`}
                      className={`group relative block w-full aspect-[4/3] overflow-hidden ${t.surfaceBg} border ${t.borderRule} cursor-zoom-in`}
                    >
                      <SafeImage
                        src={item.url}
                        alt={item.caption || article.title}
                        className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                      />
                      <span className="pointer-events-none absolute bottom-2.5 right-2.5 p-1.5 bg-black/70 text-white opacity-0 group-hover:opacity-100 transition-opacity">
                        <ZoomIn className="w-3.5 h-3.5" />
                      </span>
                    </button>
                    {item.caption && (
                      <figcaption className={`text-xs prose-editorial italic ${t.textMuted} mt-1.5`}>
                        {item.caption}
                      </figcaption>
                    )}
                  </figure>
                ))}
              </div>
            );
          }

          if (block.type === 'video') {
            if (!block.url) return null;
            return (
              <figure
                key={block.id}
                className={
                  block.layout === 'wide'
                    ? 'my-8 lg:-mx-16'
                    : 'my-8'
                }
              >
                <VideoPlayer
                  url={block.url}
                  title={block.caption || article.title}
                  aspectClass={
                    block.aspectRatio === '4:3' ? 'aspect-[4/3]' : 'aspect-video'
                  }
                />
                {block.caption && (
                  <figcaption className={`text-xs prose-editorial italic ${t.textMuted} mt-2`}>
                    {block.caption}
                  </figcaption>
                )}
              </figure>
            );
          }

          if (block.type === 'html') {
            if (!block.content.trim() && !block.url?.trim()) return null;
            return (
              <figure
                key={block.id}
                className={
                  block.layout === 'full'
                    ? 'my-8 lg:-mx-28'
                    : block.layout === 'wide'
                      ? 'my-8 lg:-mx-16'
                      : 'my-8'
                }
              >
                <HtmlEmbedViewer
                  html={block.content}
                  srcUrl={block.url}
                  title={block.caption || article.title}
                  frameHeight={block.frameHeight || 'medium'}
                />
                {block.caption && (
                  <figcaption className={`text-xs prose-editorial italic ${t.textMuted} mt-2`}>
                    {block.caption}
                  </figcaption>
                )}
              </figure>
            );
          }

          if (block.type === 'divider') {
            return (
              <div key={block.id} className="py-4 flex items-center justify-center gap-4">
                <span className={`h-px flex-1 border-t ${t.borderRule}`} />
                <span className={`text-xs tracking-widest ${t.textMuted}`}>♦</span>
                <span className={`h-px flex-1 border-t ${t.borderRule}`} />
              </div>
            );
          }

          const applyDropCap =
            allowDropCap &&
            !firstParagraphRendered &&
            block.content.trim().length > 40;
          if (applyDropCap) firstParagraphRendered = true;

          const alignClass =
            block.align === 'justify'
              ? 'text-justify'
              : block.align === 'center'
                ? 'text-center'
                : 'text-left';

          return (
            <p
              key={block.id}
              className={`prose-editorial text-[18px] leading-[1.82] ${t.textSecondary} whitespace-pre-line ${alignClass} ${
                applyDropCap && !t.isDark ? 'editorial-dropcap' : ''
              }`}
            >
              {renderInlineRichText(block.content)}
            </p>
          );
        })}

        {/* Article Tags Footer */}
        {article.tags && article.tags.length > 0 && (
          <div className={`pt-6 mt-8 border-t ${t.borderRule} flex flex-wrap items-center gap-x-3 gap-y-1 text-xs ${t.textMuted}`}>
            <span className={`font-semibold uppercase tracking-wider ${t.textPrimary}`}>
              Argomenti:
            </span>
            {article.tags.map((tag, i) => (
              <span key={tag}>
                #{tag}
                {i < (article.tags?.length || 0) - 1 ? ' ·' : ''}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Related Stories */}
      {relatedArticles.length > 0 && (
        <section className={`max-w-5xl mx-auto mt-16 pt-10 border-t ${t.borderStrong}`}>
          <div className="flex items-baseline justify-between mb-6">
            <h2 className={`font-editorial text-2xl font-bold ${t.textPrimary}`}>
              Altro in {article.categoryName}
            </h2>
            <button
              type="button"
              onClick={() => onOpenCategory(article.categorySlug)}
              className={`text-xs font-medium uppercase tracking-wider ${t.textMuted} hover:opacity-80`}
            >
              Vedi tutta la sezione
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {relatedArticles.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onOpenArticle(item.slug)}
                className="text-left group block"
              >
                {item.coverImage && (
                  <div className={`aspect-[4/3] overflow-hidden ${t.surfaceBg} border ${t.borderRule} mb-3`}>
                    <SafeImage
                      src={item.coverImage}
                      alt={item.title}
                      fallbackTitle={item.title}
                      className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                    />
                  </div>
                )}
                <p className={`text-xs ${t.textMuted} mb-1 tabular-nums`}>
                  {item.categoryName} · {formatItalianDate(item.publishedAt || item.createdAt)}
                </p>
                <h3 className={`font-editorial text-lg font-bold ${t.textPrimary} group-hover:underline leading-snug`}>
                  {item.title}
                </h3>
              </button>
            ))}
          </div>
        </section>
      )}
      <ImageLightbox
        items={lightboxItems}
        activeIndex={lightboxIndex}
        onChangeIndex={setLightboxIndex}
        onClose={() => setLightboxIndex(null)}
      />
    </article>
  );
}
