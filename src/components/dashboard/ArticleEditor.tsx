import { useCallback, useRef, useState } from 'react';
import {
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Code2,
  Eye,
  FileSpreadsheet,
  Film,
  Heading2,
  Image as ImageIcon,
  Images,
  List,
  Minus,
  Plus,
  Quote,
  Save,
  Send,
  Trash2,
  Type,
  Upload,
  X,
} from 'lucide-react';
import {
  Article,
  ArticleBlock,
  ArticleBlockType,
  Category,
  CMS_LIMITS,
  GalleryPhotoItem,
  MediaItem,
  PLACEMENT_ZONE_META,
  PlacementZone,
} from '../../types/cms';
import {
  createEntityId,
  db,
  handleFirestoreError,
  OperationType,
  slugify,
} from '../../lib/firebase';
import {
  compressImageFile,
  EDITORIAL_GALLERY_ASSETS,
  parseVideoUrl,
} from '../../lib/mediaUtils';
import { resolvePlacementZone } from '../../hooks/useFirestoreData';
import {
  extractPlainTextFromHtml,
  normalizeHtmlPageUrl,
} from '../../lib/htmlSanitizer';
import { HtmlEmbedViewer } from '../HtmlEmbedViewer';
import { SafeImage } from '../SafeImage';
import { VideoPlayer } from '../VideoPlayer';
import { ArticleReader } from '../public/ArticleReader';
import { RichTextBlockEditor } from './RichTextBlockEditor';

interface ArticleEditorProps {
  userId: string;
  defaultAuthorName: string;
  article: Article | null;
  categories: Category[];
  media: MediaItem[];
  allArticles: Article[];
  onClose: () => void;
  onSaved: (message: string) => void;
}

const BREAKING_SUGGESTIONS = [
  'Esclusiva',
  "Ultim'ora",
  'Inchiesta',
  'Analisi',
  'Reportage',
];

export function ArticleEditor({
  userId,
  defaultAuthorName,
  article,
  categories,
  media,
  allArticles,
  onClose,
  onSaved,
}: ArticleEditorProps) {
  const [title, setTitle] = useState(article?.title || '');
  const [kicker, setKicker] = useState(article?.kicker || '');
  const [breakingLabel, setBreakingLabel] = useState(article?.breakingLabel || '');
  const [subtitle, setSubtitle] = useState(article?.subtitle || '');
  const [slug, setSlug] = useState(article?.slug || '');
  const [slugEdited, setSlugEdited] = useState(Boolean(article));
  const [categoryId, setCategoryId] = useState(
    article?.categoryId || categories[0]?.id || '',
  );
  const [authorName, setAuthorName] = useState(
    article?.authorName || defaultAuthorName || 'Redazione',
  );
  const [authorRole, setAuthorRole] = useState(article?.authorRole || '');
  const [coverImage, setCoverImage] = useState(article?.coverImage || '');
  const [coverCaption, setCoverCaption] = useState(article?.coverCaption || '');
  const [featuredVideoUrl, setFeaturedVideoUrl] = useState(
    article?.featuredVideoUrl || '',
  );
  const [placementZone, setPlacementZone] = useState<PlacementZone>(
    article ? resolvePlacementZone(article) : 'standard',
  );
  const [layoutOrder, setLayoutOrder] = useState<number>(
    article?.layoutOrder ?? 100,
  );
  const [showDropCap, setShowDropCap] = useState<boolean>(
    article?.showDropCap ?? true,
  );
  const [tags, setTags] = useState<string[]>(article?.tags || []);
  const [tagInput, setTagInput] = useState('');

  const [blocks, setBlocks] = useState<ArticleBlock[]>(
    article?.blocks && article.blocks.length > 0
      ? article.blocks
      : [
          {
            id: createEntityId('blk'),
            type: 'paragraph',
            content: '',
            align: 'left',
          },
        ],
  );

  const [quickCatOpen, setQuickCatOpen] = useState(false);
  const [quickCatName, setQuickCatName] = useState('');

  const [pickerTarget, setPickerTarget] = useState<
    | { kind: 'cover' }
    | { kind: 'block'; blockId: string; mediaType: 'image' | 'video' }
    | { kind: 'gallery'; blockId: string }
    | null
  >(null);

  const [previewOpen, setPreviewOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [lastAddedBlockId, setLastAddedBlockId] = useState<string | null>(null);
  const [htmlPreviewModes, setHtmlPreviewModes] = useState<
    Record<string, 'code' | 'url' | 'preview'>
  >({});
  const coverFileInputRef = useRef<HTMLInputElement | null>(null);

  const handleTitleChange = (val: string) => {
    setTitle(val.slice(0, CMS_LIMITS.ARTICLE_TITLE_MAX));
    if (!slugEdited) {
      setSlug(slugify(val, CMS_LIMITS.ARTICLE_SLUG_MAX));
    }
  };

  const addBlock = (type: ArticleBlockType) => {
    if (blocks.length >= CMS_LIMITS.MAX_BLOCKS) {
      setError(`Limite massimo di ${CMS_LIMITS.MAX_BLOCKS} blocchi raggiunto.`);
      return;
    }
    const newId = createEntityId('blk');
    const next: ArticleBlock = {
      id: newId,
      type,
      content: '',
      ...(type === 'paragraph' ? { align: 'left' as const } : {}),
      ...(type === 'heading' ? { level: 'h2' as const } : {}),
      ...(type === 'list' ? { listStyle: 'bullet' as const } : {}),
      ...(type === 'quote' ? { attribution: '' } : {}),
      ...(type === 'callout' ? { attribution: 'Scheda di approfondimento' } : {}),
      ...(type === 'image'
        ? { url: '', caption: '', credit: '', layout: 'standard' as const }
        : {}),
      ...(type === 'gallery'
        ? { galleryColumns: 2 as const, galleryItems: [], caption: '' }
        : {}),
      ...(type === 'video'
        ? {
            url: '',
            caption: '',
            aspectRatio: '16:9' as const,
            layout: 'standard' as const,
          }
        : {}),
      ...(type === 'html'
        ? {
            caption: '',
            layout: 'standard' as const,
            frameHeight: 'medium' as const,
          }
        : {}),
    };
    setLastAddedBlockId(newId);
    setBlocks((prev) => [...prev, next]);
  };

  const updateBlock = useCallback((id: string, patch: Partial<ArticleBlock>) => {
    setBlocks((prev) =>
      prev.map((b) => (b.id === id ? { ...b, ...patch } : b)),
    );
  }, []);

  const moveBlock = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= blocks.length) return;
    setBlocks((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(index, 1);
      copy.splice(target, 0, item);
      return copy;
    });
  };

  const removeBlock = (id: string) => {
    setBlocks((prev) => prev.filter((b) => b.id !== id));
  };

  const addGalleryPhoto = (blockId: string, item: GalleryPhotoItem) => {
    setBlocks((prev) =>
      prev.map((b) => {
        if (b.id !== blockId) return b;
        const current = b.galleryItems || [];
        if (current.length >= 6) return b;
        return { ...b, galleryItems: [...current, item] };
      }),
    );
  };

  const removeGalleryPhoto = (blockId: string, idx: number) => {
    setBlocks((prev) =>
      prev.map((b) => {
        if (b.id !== blockId) return b;
        const next = (b.galleryItems || []).filter((_, i) => i !== idx);
        return { ...b, galleryItems: next };
      }),
    );
  };

  const addTag = () => {
    const clean = tagInput.trim().slice(0, CMS_LIMITS.TAG_MAX);
    if (!clean) return;
    if (tags.length >= CMS_LIMITS.MAX_TAGS) return;
    if (!tags.includes(clean)) {
      setTags((prev) => [...prev, clean]);
    }
    setTagInput('');
  };

  const handleQuickCreateCategory = async () => {
    const cleanName = quickCatName.trim().slice(0, CMS_LIMITS.CATEGORY_NAME_MAX);
    if (!cleanName) return;
    const catId = createEntityId('cat');
    const catSlug = slugify(cleanName, CMS_LIMITS.CATEGORY_SLUG_MAX);
    try {
      await setDoc(doc(db, 'categories', catId), {
        id: catId,
        name: cleanName,
        slug: catSlug,
        description: '',
        order: categories.length + 1,
        showInMenu: true,
        visibility: 'public',
        authorId: userId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setCategoryId(catId);
      setQuickCatName('');
      setQuickCatOpen(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `categories/${catId}`);
    }
  };

  const handleUploadImage = async (
    file: File,
    onSuccess: (dataUrl: string) => void,
  ) => {
    setError('');
    try {
      const compressed = await compressImageFile(file);
      onSuccess(compressed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Errore caricamento immagine.');
    }
  };

  const computeReadingTime = (): number => {
    const textParts = [
      title,
      subtitle,
      ...blocks
        .filter((b) =>
          ['paragraph', 'heading', 'quote', 'list', 'callout', 'html'].includes(
            b.type,
          ),
        )
        .map((b) =>
          b.type === 'html' ? extractPlainTextFromHtml(b.content) : b.content,
        ),
    ].join(' ');
    const words = textParts.trim().split(/\s+/).filter(Boolean).length;
    return Math.max(1, Math.min(120, Math.ceil(words / 180)));
  };

  const sanitizedBlocks = blocks.filter((b) => {
    if (b.type === 'divider') return true;
    if (b.type === 'gallery') return Boolean(b.galleryItems && b.galleryItems.length > 0);
    if (b.type === 'image' || b.type === 'video') return Boolean(b.url?.trim());
    if (b.type === 'html') return Boolean(b.content.trim() || b.url?.trim());
    return Boolean(b.content.trim());
  });

  const computedHasVideo = Boolean(
    featuredVideoUrl.trim() ||
      sanitizedBlocks.some((b) => b.type === 'video' && b.url?.trim()),
  );

  const selectedCategory = categories.find((c) => c.id === categoryId) || null;

  const saveArticle = async (targetStatus: 'draft' | 'published') => {
    setError('');
    const cleanTitle = title.trim().slice(0, CMS_LIMITS.ARTICLE_TITLE_MAX);
    const cleanSlug = slugify(slug || cleanTitle, CMS_LIMITS.ARTICLE_SLUG_MAX);

    if (cleanTitle.length < 2) {
      setError('Il titolo deve contenere almeno 2 caratteri.');
      return;
    }

    if (!selectedCategory) {
      setError('Seleziona o crea una categoria dinamica prima di salvare.');
      return;
    }

    if (featuredVideoUrl.trim() && parseVideoUrl(featuredVideoUrl).kind === 'invalid') {
      setError("L'URL del video principale non è valido (usa YouTube, Vimeo o link .mp4).");
      return;
    }

    if (coverImage.length > CMS_LIMITS.COVER_IMAGE_MAX) {
      setError("L'immagine di copertina supera la dimensione consentita.");
      return;
    }

    const oversizedHtml = sanitizedBlocks.find(
      (b) => b.type === 'html' && b.content.length > CMS_LIMITS.HTML_CONTENT_MAX,
    );
    if (oversizedHtml) {
      setError(
        `Un blocco HTML supera il limite massimo di ${CMS_LIMITS.HTML_CONTENT_MAX.toLocaleString('it-IT')} caratteri. Per file più pesanti usa la scheda «File in public / URL».`,
      );
      return;
    }

    const invalidHtmlUrl = sanitizedBlocks.find(
      (b) => b.type === 'html' && b.url?.trim() && !normalizeHtmlPageUrl(b.url),
    );
    if (invalidHtmlUrl) {
      setError(
        "Il percorso HTML deve iniziare con / (es. /pagine/file.html) oppure con https://...",
      );
      return;
    }

    const totalPayloadEstimate =
      coverImage.length +
      JSON.stringify(sanitizedBlocks).length;
    if (totalPayloadEstimate > 920000) {
      setError(
        "Il contenuto totale dell'articolo supera 1 MB. Per file HTML molto pesanti con audio o immagini base64, caricalo nella cartella public/ e collegalo nella scheda «File in public / URL».",
      );
      return;
    }

    const duplicateSlug = allArticles.find(
      (a) => a.slug === cleanSlug && a.id !== article?.id,
    );
    const finalSlug = duplicateSlug
      ? `${cleanSlug}-${Math.floor(Date.now() % 10000)}`.slice(0, CMS_LIMITS.ARTICLE_SLUG_MAX)
      : cleanSlug;

    const safeOrder = Math.max(0, Math.min(9999, Number(layoutOrder) || 0));
    const isHero = placementZone === 'hero';

    setSaving(true);
    try {
      const readingTimeMinutes = computeReadingTime();
      const payloadBase = {
        title: cleanTitle,
        subtitle: subtitle.trim().slice(0, CMS_LIMITS.ARTICLE_SUBTITLE_MAX),
        kicker: kicker.trim().slice(0, CMS_LIMITS.ARTICLE_KICKER_MAX),
        breakingLabel: breakingLabel.trim().slice(0, CMS_LIMITS.BREAKING_LABEL_MAX),
        slug: finalSlug,
        categoryId: selectedCategory.id,
        categoryName: selectedCategory.name,
        categorySlug: selectedCategory.slug,
        coverImage: coverImage.trim(),
        coverCaption: coverCaption.trim().slice(0, CMS_LIMITS.CAPTION_MAX),
        featuredVideoUrl: featuredVideoUrl.trim().slice(0, CMS_LIMITS.VIDEO_URL_MAX),
        hasVideo: computedHasVideo,
        blocks: sanitizedBlocks.slice(0, CMS_LIMITS.MAX_BLOCKS),
        tags: tags.slice(0, CMS_LIMITS.MAX_TAGS),
        authorName: (authorName.trim() || 'Redazione').slice(
          0,
          CMS_LIMITS.AUTHOR_NAME_MAX,
        ),
        authorRole: authorRole.trim().slice(0, CMS_LIMITS.AUTHOR_ROLE_MAX),
        status: targetStatus,
        isLead: isHero,
        placementZone,
        layoutOrder: safeOrder,
        showDropCap,
        readingTimeMinutes,
        updatedAt: serverTimestamp(),
      };

      if (isHero && targetStatus === 'published') {
        const prevLeads = allArticles.filter(
          (a) => (a.isLead || a.placementZone === 'hero') && a.id !== article?.id,
        );
        for (const prev of prevLeads) {
          try {
            await updateDoc(doc(db, 'articles', prev.id), {
              isLead: false,
              placementZone: 'top_grid',
              updatedAt: serverTimestamp(),
            });
          } catch (err) {
            handleFirestoreError(err, OperationType.UPDATE, `articles/${prev.id}`);
          }
        }
      }

      if (article) {
        const nextPublishedAt =
          targetStatus === 'published'
            ? article.status === 'published' && article.publishedAt
              ? article.publishedAt
              : serverTimestamp()
            : article.publishedAt ?? null;

        try {
          await updateDoc(doc(db, 'articles', article.id), {
            ...payloadBase,
            publishedAt: nextPublishedAt,
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `articles/${article.id}`);
        }
      } else {
        const newId = createEntityId('art');
        try {
          await setDoc(doc(db, 'articles', newId), {
            id: newId,
            ...payloadBase,
            authorId: userId,
            publishedAt: targetStatus === 'published' ? serverTimestamp() : null,
            createdAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `articles/${newId}`);
        }
      }

      onSaved(
        targetStatus === 'published'
          ? `Articolo "${cleanTitle}" pubblicato e impaginato sul sito!`
          : `Bozza "${cleanTitle}" salvata.`,
      );
    } finally {
      setSaving(false);
    }
  };

  if (previewOpen) {
    const previewArticle: Article = {
      id: article?.id || 'preview',
      title: title || 'Titolo articolo in anteprima',
      subtitle,
      kicker,
      breakingLabel,
      slug: slug || 'anteprima',
      categoryId: selectedCategory?.id || 'cat',
      categoryName: selectedCategory?.name || 'Categoria',
      categorySlug: selectedCategory?.slug || 'categoria',
      coverImage,
      coverCaption,
      featuredVideoUrl,
      hasVideo: computedHasVideo,
      blocks: sanitizedBlocks,
      tags,
      authorName: authorName || 'Redazione',
      authorRole,
      authorId: userId,
      status: 'published',
      isLead: placementZone === 'hero',
      placementZone,
      layoutOrder,
      showDropCap,
      readingTimeMinutes: computeReadingTime(),
      publishedAt: new Date(),
      createdAt: new Date(),
    };

    return (
      <div className="bg-[#EAE3D5] min-h-screen -m-6 p-6">
        <div className="max-w-6xl mx-auto mb-6 flex items-center justify-between bg-neutral-950 text-white px-5 py-3">
          <span className="text-xs font-medium">
            Modalità Anteprima Editoriale (non ancora salvata)
          </span>
          <button
            type="button"
            onClick={() => setPreviewOpen(false)}
            className="px-3 py-1 bg-white text-neutral-900 text-xs font-semibold"
          >
            Torna all&apos;editor
          </button>
        </div>
        <ArticleReader
          article={previewArticle}
          relatedArticles={[]}
          onBack={() => setPreviewOpen(false)}
          onOpenArticle={() => {}}
          onOpenCategory={() => {}}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Sticky Top Action Bar */}
      <div className="bg-white border border-neutral-200 px-5 py-3.5 flex flex-wrap items-center justify-between gap-4 sticky top-0 z-20">
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-2 text-xs font-medium text-neutral-600 hover:text-neutral-950"
        >
          <ArrowLeft className="w-4 h-4" />
          Torna agli articoli
        </button>

        <div className="flex flex-wrap items-center gap-2.5">
          <span className="text-xs text-neutral-500 tabular-nums mr-2 hidden sm:inline">
            {computeReadingTime()} min · {blocks.length} blocchi
          </span>
          <button
            type="button"
            onClick={() => setPreviewOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-neutral-300 text-xs font-medium text-neutral-800 hover:bg-neutral-50"
          >
            <Eye className="w-3.5 h-3.5" />
            Anteprima
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => saveArticle('draft')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-neutral-300 text-xs font-medium text-neutral-800 hover:bg-neutral-50 disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            Salva bozza
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => saveArticle('published')}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-red-900 text-white text-xs font-semibold hover:bg-red-800 disabled:opacity-50"
          >
            <Send className="w-3.5 h-3.5" />
            {saving
              ? 'Pubblicazione...'
              : article?.status === 'published'
                ? 'Aggiorna articolo'
                : 'Pubblica sul sito'}
          </button>
        </div>
      </div>

      {error && (
        <div className="px-4 py-3 bg-red-50 border border-red-200 text-xs text-red-900">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Main Rich Block Composer */}
        <div className="lg:col-span-8 space-y-6">
          <div className="bg-white border border-neutral-200 p-6 space-y-4">
            <input
              type="text"
              value={kicker}
              onChange={(e) => setKicker(e.target.value.slice(0, CMS_LIMITS.ARTICLE_KICKER_MAX))}
              placeholder="Occhiello tematico (es. Il retroscena, L'intervista, Dossier)..."
              className="w-full text-xs font-semibold uppercase tracking-widest text-red-900 placeholder:text-neutral-400 focus:outline-none"
            />
            <textarea
              value={title}
              onChange={(e) => handleTitleChange(e.target.value)}
              rows={2}
              placeholder="Titolo principale dell'articolo..."
              className="w-full font-editorial text-2xl sm:text-3xl font-bold text-neutral-950 placeholder:text-neutral-300 focus:outline-none resize-none"
            />
            <textarea
              value={subtitle}
              onChange={(e) =>
                setSubtitle(e.target.value.slice(0, CMS_LIMITS.ARTICLE_SUBTITLE_MAX))
              }
              rows={2}
              placeholder="Sommario / sottotitolo introduttivo per i lettori..."
              className="w-full prose-editorial text-base text-neutral-600 placeholder:text-neutral-300 focus:outline-none resize-none border-t border-neutral-100 pt-3"
            />
          </div>

          {/* Content Blocks */}
          <div className="space-y-4">
            {blocks.map((block, index) => (
              <div
                key={block.id}
                className="bg-white border border-neutral-200 p-5"
              >
                <div className="flex items-center justify-between pb-3 mb-3 border-b border-neutral-100">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
                    {index + 1}.{' '}
                    {block.type === 'paragraph'
                      ? 'Paragrafo formattabile'
                      : block.type === 'heading'
                        ? 'Titolo sezione'
                        : block.type === 'list'
                          ? 'Elenco punti'
                          : block.type === 'quote'
                            ? 'Citazione editoriale'
                            : block.type === 'callout'
                              ? 'Box approfondimento'
                              : block.type === 'image'
                                ? 'Immagine singola'
                                : block.type === 'gallery'
                                  ? 'Galleria fotografica'
                                  : block.type === 'video'
                                    ? 'Video incorporato'
                                    : block.type === 'html'
                                      ? 'Pagina / Codice HTML completo'
                                      : 'Separatore editoriale'}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => moveBlock(index, -1)}
                      disabled={index === 0}
                      className="p-1 text-neutral-400 hover:text-neutral-900 disabled:opacity-30"
                      title="Sposta su"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveBlock(index, 1)}
                      disabled={index === blocks.length - 1}
                      className="p-1 text-neutral-400 hover:text-neutral-900 disabled:opacity-30"
                      title="Sposta giù"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeBlock(block.id)}
                      className="p-1 text-neutral-400 hover:text-red-700 ml-1"
                      title="Rimuovi blocco"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {block.type === 'paragraph' && (
                  <RichTextBlockEditor
                    value={block.content}
                    onChange={(nextContent) =>
                      updateBlock(block.id, { content: nextContent })
                    }
                    align={block.align || 'left'}
                    onAlignChange={(nextAlign) =>
                      updateBlock(block.id, { align: nextAlign })
                    }
                    showAlignControls
                    autoFocus={lastAddedBlockId === block.id}
                    placeholder="Scrivi qui il corpo del paragrafo... Seleziona il testo per applicare grassetto, corsivo, sottolineato, evidenziato o link."
                  />
                )}

                {block.type === 'heading' && (
                  <div className="space-y-3">
                    <div className="flex gap-2">
                      {(['h2', 'h3'] as const).map((lvl) => (
                        <button
                          key={lvl}
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => updateBlock(block.id, { level: lvl })}
                          className={`px-2.5 py-1 text-xs font-mono border ${
                            (block.level || 'h2') === lvl
                              ? 'bg-neutral-900 text-white border-neutral-900'
                              : 'border-neutral-300 text-neutral-600'
                          }`}
                        >
                          {lvl.toUpperCase()}
                        </button>
                      ))}
                    </div>
                    <input
                      type="text"
                      value={block.content}
                      onChange={(e) => updateBlock(block.id, { content: e.target.value })}
                      autoFocus={lastAddedBlockId === block.id}
                      placeholder="Sottotitolo del capitolo..."
                      className="w-full font-editorial text-xl font-bold text-neutral-900 focus:outline-none"
                    />
                  </div>
                )}

                {block.type === 'list' && (
                  <div className="space-y-3">
                    <div className="flex gap-2">
                      {(
                        [
                          { id: 'bullet', label: 'Elenco puntato' },
                          { id: 'numbered', label: 'Elenco numerato' },
                        ] as const
                      ).map((st) => (
                        <button
                          key={st.id}
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => updateBlock(block.id, { listStyle: st.id })}
                          className={`px-2.5 py-1 text-xs border ${
                            (block.listStyle || 'bullet') === st.id
                              ? 'bg-neutral-900 text-white border-neutral-900'
                              : 'border-neutral-300 text-neutral-600'
                          }`}
                        >
                          {st.label}
                        </button>
                      ))}
                    </div>
                    <RichTextBlockEditor
                      value={block.content}
                      onChange={(nextContent) =>
                        updateBlock(block.id, { content: nextContent })
                      }
                      minHeightClass="min-h-[110px]"
                      editorClassName="prose-editorial text-sm text-neutral-900 leading-relaxed"
                      autoFocus={lastAddedBlockId === block.id}
                      placeholder="Scrivi un punto per riga (premi Invio per il punto successivo)..."
                    />
                  </div>
                )}

                {block.type === 'quote' && (
                  <div className="space-y-3">
                    <RichTextBlockEditor
                      value={block.content}
                      onChange={(nextContent) =>
                        updateBlock(block.id, { content: nextContent })
                      }
                      minHeightClass="min-h-[96px]"
                      editorClassName="font-editorial italic text-xl text-neutral-900 leading-snug"
                      autoFocus={lastAddedBlockId === block.id}
                      placeholder="Testo della citazione in evidenza..."
                    />
                    <input
                      type="text"
                      value={block.attribution || ''}
                      onChange={(e) =>
                        updateBlock(block.id, { attribution: e.target.value })
                      }
                      placeholder="Autore o fonte della citazione (opzionale)"
                      className="w-full text-xs text-neutral-600 border-t border-neutral-100 pt-2 focus:outline-none"
                    />
                  </div>
                )}

                {block.type === 'callout' && (
                  <div className="space-y-3 bg-stone-50 border border-stone-200 p-4">
                    <input
                      type="text"
                      value={block.attribution || ''}
                      onChange={(e) =>
                        updateBlock(block.id, { attribution: e.target.value })
                      }
                      placeholder="Titolo del box (es. I numeri chiave, Cronologia, Scheda tecnica)"
                      className="w-full text-sm font-semibold text-stone-900 bg-transparent border-b border-stone-200 pb-2 focus:outline-none"
                    />
                    <RichTextBlockEditor
                      value={block.content}
                      onChange={(nextContent) =>
                        updateBlock(block.id, { content: nextContent })
                      }
                      minHeightClass="min-h-[110px]"
                      editorClassName="prose-editorial text-sm text-stone-800 leading-relaxed"
                      autoFocus={lastAddedBlockId === block.id}
                      placeholder="Contenuto informativo della scheda di approfondimento..."
                    />
                  </div>
                )}

                {block.type === 'image' && (
                  <div className="space-y-3">
                    <div className="flex flex-wrap gap-2">
                      <input
                        type="text"
                        value={block.url || ''}
                        onChange={(e) => updateBlock(block.id, { url: e.target.value })}
                        placeholder="URL immagine oppure scegli dalla libreria..."
                        className="flex-1 min-w-[200px] px-3 py-2 border border-neutral-300 text-xs text-neutral-900 focus:outline-none focus:border-neutral-900"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setPickerTarget({
                            kind: 'block',
                            blockId: block.id,
                            mediaType: 'image',
                          })
                        }
                        className="px-3 py-2 border border-neutral-300 text-xs font-medium text-neutral-800 hover:bg-neutral-50"
                      >
                        Libreria Media
                      </button>
                      <label className="px-3 py-2 border border-neutral-300 text-xs font-medium text-neutral-800 hover:bg-neutral-50 cursor-pointer inline-flex items-center gap-1">
                        <Upload className="w-3.5 h-3.5" />
                        Carica
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) {
                              void handleUploadImage(f, (dataUrl) =>
                                updateBlock(block.id, { url: dataUrl }),
                              );
                            }
                          }}
                        />
                      </label>
                    </div>

                    {block.url && (
                      <div className="aspect-video max-h-64 overflow-hidden bg-neutral-100 border border-neutral-200">
                        <SafeImage
                          src={block.url}
                          alt={block.caption || 'Anteprima immagine'}
                          className="w-full h-full object-cover"
                        />
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <input
                        type="text"
                        value={block.caption || ''}
                        onChange={(e) =>
                          updateBlock(block.id, {
                            caption: e.target.value.slice(0, CMS_LIMITS.CAPTION_MAX),
                          })
                        }
                        placeholder="Didascalia fotografia"
                        className="sm:col-span-2 px-3 py-2 border border-neutral-200 text-xs text-neutral-800 focus:outline-none"
                      />
                      <select
                        value={block.layout || 'standard'}
                        onChange={(e) =>
                          updateBlock(block.id, {
                            layout: e.target.value as 'standard' | 'wide' | 'full',
                          })
                        }
                        className="px-3 py-2 border border-neutral-200 text-xs bg-white text-neutral-800"
                      >
                        <option value="standard">Larghezza colonna</option>
                        <option value="wide">Larghezza ampia</option>
                        <option value="full">Tutta pagina</option>
                      </select>
                    </div>

                    <input
                      type="text"
                      value={block.credit || ''}
                      onChange={(e) => updateBlock(block.id, { credit: e.target.value })}
                      placeholder="Credito fotografo / agenzia (opzionale)"
                      className="w-full px-3 py-2 border border-neutral-200 text-xs text-neutral-700 focus:outline-none"
                    />
                  </div>
                )}

                {block.type === 'gallery' && (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-neutral-600">Colonne:</span>
                        {([2, 3] as const).map((cols) => (
                          <button
                            key={cols}
                            type="button"
                            onClick={() =>
                              updateBlock(block.id, { galleryColumns: cols })
                            }
                            className={`px-2.5 py-1 text-xs border ${
                              (block.galleryColumns || 2) === cols
                                ? 'bg-neutral-900 text-white border-neutral-900'
                                : 'border-neutral-300 text-neutral-600'
                            }`}
                          >
                            {cols} colonne
                          </button>
                        ))}
                      </div>

                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setPickerTarget({ kind: 'gallery', blockId: block.id })
                          }
                          className="px-3 py-1.5 border border-neutral-300 text-xs font-medium text-neutral-800 hover:bg-neutral-50"
                        >
                          + Scegli da libreria
                        </button>
                        <label className="px-3 py-1.5 border border-neutral-300 text-xs font-medium text-neutral-800 hover:bg-neutral-50 cursor-pointer inline-flex items-center gap-1">
                          <Upload className="w-3.5 h-3.5" />
                          Carica foto
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f) {
                                void handleUploadImage(f, (dataUrl) =>
                                  addGalleryPhoto(block.id, {
                                    url: dataUrl,
                                    caption: '',
                                  }),
                                );
                              }
                            }}
                          />
                        </label>
                      </div>
                    </div>

                    {(block.galleryItems || []).length === 0 ? (
                      <p className="text-xs text-neutral-400 italic py-4 text-center border border-dashed border-neutral-200">
                        Aggiungi da 2 a 6 foto per comporre una galleria fotografica nell&apos;articolo.
                      </p>
                    ) : (
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                        {(block.galleryItems || []).map((item, gIdx) => (
                          <div
                            key={`${block.id}_g_${gIdx}`}
                            className="border border-neutral-200 p-2 space-y-2 relative"
                          >
                            <div className="aspect-[4/3] bg-neutral-100 overflow-hidden">
                              <SafeImage
                                src={item.url}
                                alt={item.caption || `Foto ${gIdx + 1}`}
                                className="w-full h-full object-cover"
                              />
                            </div>
                            <button
                              type="button"
                              onClick={() => removeGalleryPhoto(block.id, gIdx)}
                              className="absolute top-3 right-3 p-1 bg-black/75 text-white hover:bg-black"
                            >
                              <X className="w-3 h-3" />
                            </button>
                            <input
                              type="text"
                              value={item.caption || ''}
                              onChange={(e) => {
                                const updated = [...(block.galleryItems || [])];
                                updated[gIdx] = { ...item, caption: e.target.value };
                                updateBlock(block.id, { galleryItems: updated });
                              }}
                              placeholder="Didascalia..."
                              className="w-full text-[11px] px-2 py-1 border border-neutral-200"
                            />
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {block.type === 'video' && (
                  <div className="space-y-3">
                    <div className="flex flex-wrap gap-2">
                      <input
                        type="text"
                        value={block.url || ''}
                        onChange={(e) => updateBlock(block.id, { url: e.target.value })}
                        placeholder="URL YouTube, Vimeo oppure link diretto .mp4 / .webm"
                        className="flex-1 min-w-[200px] px-3 py-2 border border-neutral-300 text-xs text-neutral-900 focus:outline-none focus:border-neutral-900"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setPickerTarget({
                            kind: 'block',
                            blockId: block.id,
                            mediaType: 'video',
                          })
                        }
                        className="px-3 py-2 border border-neutral-300 text-xs font-medium text-neutral-800 hover:bg-neutral-50"
                      >
                        Scegli video salvato
                      </button>
                    </div>

                    {block.url && (
                      <VideoPlayer
                        url={block.url}
                        title={block.caption || 'Anteprima video'}
                        aspectClass={
                          block.aspectRatio === '4:3' ? 'aspect-[4/3]' : 'aspect-video'
                        }
                      />
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <input
                        type="text"
                        value={block.caption || ''}
                        onChange={(e) =>
                          updateBlock(block.id, {
                            caption: e.target.value.slice(0, CMS_LIMITS.CAPTION_MAX),
                          })
                        }
                        placeholder="Didascalia del servizio video..."
                        className="sm:col-span-2 px-3 py-2 border border-neutral-200 text-xs text-neutral-800 focus:outline-none"
                      />
                      <select
                        value={block.aspectRatio || '16:9'}
                        onChange={(e) =>
                          updateBlock(block.id, {
                            aspectRatio: e.target.value as '16:9' | '4:3',
                          })
                        }
                        className="px-3 py-2 border border-neutral-200 text-xs bg-white text-neutral-800"
                      >
                        <option value="16:9">Formato 16:9</option>
                        <option value="4:3">Formato 4:3</option>
                      </select>
                    </div>
                  </div>
                )}

                {block.type === 'html' && (
                  <div className="space-y-3">
                    {(() => {
                      const activeHtmlMode =
                        htmlPreviewModes[block.id] ||
                        (block.url?.trim() && !block.content.trim()
                          ? 'url'
                          : 'code');
                      return (
                        <>
                          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-neutral-100">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  setHtmlPreviewModes((prev) => ({
                                    ...prev,
                                    [block.id]: 'code',
                                  }))
                                }
                                className={`px-2.5 py-1 text-xs font-medium border ${
                                  activeHtmlMode === 'code'
                                    ? 'bg-neutral-900 text-white border-neutral-900'
                                    : 'border-neutral-300 text-neutral-700 hover:bg-neutral-50'
                                }`}
                              >
                                Codice HTML
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setHtmlPreviewModes((prev) => ({
                                    ...prev,
                                    [block.id]: 'url',
                                  }))
                                }
                                className={`px-2.5 py-1 text-xs font-medium border ${
                                  activeHtmlMode === 'url'
                                    ? 'bg-neutral-900 text-white border-neutral-900'
                                    : 'border-neutral-300 text-neutral-700 hover:bg-neutral-50'
                                }`}
                              >
                                File in public / URL
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setHtmlPreviewModes((prev) => ({
                                    ...prev,
                                    [block.id]: 'preview',
                                  }))
                                }
                                className={`px-2.5 py-1 text-xs font-medium border inline-flex items-center gap-1 ${
                                  activeHtmlMode === 'preview'
                                    ? 'bg-neutral-900 text-white border-neutral-900'
                                    : 'border-neutral-300 text-neutral-700 hover:bg-neutral-50'
                                }`}
                              >
                                <Eye className="w-3.5 h-3.5" />
                                Anteprima
                              </button>
                            </div>

                            {activeHtmlMode === 'code' && (
                              <div className="flex items-center gap-3">
                                <span className="text-[11px] font-mono text-neutral-400 tabular-nums">
                                  {block.content.length.toLocaleString('it-IT')} /{' '}
                                  {CMS_LIMITS.HTML_CONTENT_MAX.toLocaleString('it-IT')}
                                </span>
                                <label className="px-3 py-1 border border-neutral-300 text-xs font-medium text-neutral-800 hover:bg-neutral-50 cursor-pointer inline-flex items-center gap-1.5">
                                  <Upload className="w-3.5 h-3.5" />
                                  Carica file .html
                                  <input
                                    type="file"
                                    accept=".html,.htm,text/html"
                                    className="hidden"
                                    onChange={(e) => {
                                      const file = e.target.files?.[0];
                                      if (!file) return;
                                      setError('');
                                      void file.text().then((txt) => {
                                        if (txt.length > CMS_LIMITS.HTML_CONTENT_MAX) {
                                          setError(
                                            `Il file HTML (${txt.length.toLocaleString('it-IT')} caratteri) supera il limite di salvataggio diretto nel database. Metti il file nella cartella public/ e collegalo dalla scheda «File in public / URL» (senza limiti di peso).`,
                                          );
                                          return;
                                        }
                                        updateBlock(block.id, { content: txt, url: '' });
                                      });
                                      e.target.value = '';
                                    }}
                                  />
                                </label>
                              </div>
                            )}
                          </div>

                          {activeHtmlMode === 'preview' ? (
                            <HtmlEmbedViewer
                              html={block.content}
                              srcUrl={block.url}
                              title={block.caption || 'Anteprima HTML'}
                              frameHeight={block.frameHeight || 'medium'}
                              allowFullscreen={false}
                            />
                          ) : activeHtmlMode === 'url' ? (
                            <div className="space-y-2 bg-neutral-50 border border-neutral-200 p-3.5">
                              <label className="block text-xs font-medium text-neutral-800">
                                Percorso in <code className="font-mono">public/</code> oppure URL esterno (ideale per file pesanti con audio o immagini base64)
                              </label>
                              <input
                                type="text"
                                value={block.url || ''}
                                onChange={(e) =>
                                  updateBlock(block.id, {
                                    url: e.target.value.slice(0, CMS_LIMITS.VIDEO_URL_MAX),
                                    content: '',
                                  })
                                }
                                placeholder="Es. /pagine/mio-documento.html oppure https://tuosito.netlify.app/pagine/mio-documento.html"
                                className="w-full px-3 py-2 border border-neutral-300 bg-white text-xs font-mono text-neutral-900 focus:outline-none focus:border-neutral-900"
                              />
                              <p className="text-[11px] text-neutral-500 leading-relaxed">
                                Mettendo il file nella cartella <code className="font-mono">public/</code> prima del deploy su Netlify non c&apos;è alcun limite di peso (anche file da diversi MB).
                              </p>
                            </div>
                          ) : (
                            <div className="space-y-1.5">
                              <textarea
                                value={block.content}
                                onChange={(e) =>
                                  updateBlock(block.id, {
                                    content: e.target.value.slice(
                                      0,
                                      CMS_LIMITS.HTML_CONTENT_MAX,
                                    ),
                                    url: '',
                                  })
                                }
                                rows={11}
                                spellCheck={false}
                                autoFocus={lastAddedBlockId === block.id}
                                placeholder="Incolla qui HTML e CSS statici (fino a 750.000 caratteri). Se la pagina genera il contenuto tramite JavaScript o supera il limite di peso, usa «File in public / URL»..."
                                className="w-full p-3 border border-neutral-200 bg-neutral-50/50 font-mono text-xs text-neutral-900 leading-relaxed focus:outline-none focus:border-neutral-900 resize-y"
                              />
                              <p className="text-[11px] text-neutral-500">
                                Nota: nel codice incollato vengono rimossi gli script; se la tua pagina HTML mostra i contenuti tramite JavaScript, caricala in <code className="font-mono">public/</code> e collegala da <strong>File in public / URL</strong>.
                              </p>
                            </div>
                          )}
                        </>
                      );
                    })()}

                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                      <input
                        type="text"
                        value={block.caption || ''}
                        onChange={(e) =>
                          updateBlock(block.id, {
                            caption: e.target.value.slice(
                              0,
                              CMS_LIMITS.CAPTION_MAX,
                            ),
                          })
                        }
                        placeholder="Titolo / didascalia HTML (opzionale)"
                        className="sm:col-span-2 px-3 py-2 border border-neutral-200 text-xs text-neutral-800 focus:outline-none"
                      />
                      <select
                        value={block.layout || 'standard'}
                        onChange={(e) =>
                          updateBlock(block.id, {
                            layout: e.target.value as
                              | 'standard'
                              | 'wide'
                              | 'full',
                          })
                        }
                        className="px-3 py-2 border border-neutral-200 text-xs bg-white text-neutral-800"
                      >
                        <option value="standard">Larghezza colonna</option>
                        <option value="wide">Larghezza ampia</option>
                        <option value="full">Tutta pagina</option>
                      </select>
                      <select
                        value={block.frameHeight || 'medium'}
                        onChange={(e) =>
                          updateBlock(block.id, {
                            frameHeight: e.target.value as
                              | 'compact'
                              | 'medium'
                              | 'tall'
                              | 'full',
                          })
                        }
                        className="px-3 py-2 border border-neutral-200 text-xs bg-white text-neutral-800"
                      >
                        <option value="compact">Altezza compatta (380px)</option>
                        <option value="medium">Altezza standard (580px)</option>
                        <option value="tall">Altezza ampia (820px)</option>
                        <option value="full">Altezza estesa (1080px)</option>
                      </select>
                    </div>
                  </div>
                )}

                {block.type === 'divider' && (
                  <div className="py-4 flex items-center justify-center gap-3">
                    <span className="h-px flex-1 bg-neutral-300" />
                    <span className="text-xs tracking-widest text-neutral-400">
                      ♦ ♦ ♦
                    </span>
                    <span className="h-px flex-1 bg-neutral-300" />
                  </div>
                )}
              </div>
            ))}

            {/* Rich Block Insertion Bar */}
            <div className="bg-neutral-100 border border-dashed border-neutral-300 p-4 flex flex-wrap items-center justify-center gap-2">
              <span className="text-xs font-medium text-neutral-500 mr-1">
                Aggiungi blocco:
              </span>
              {(
                [
                  { type: 'paragraph', label: 'Testo', icon: Type },
                  { type: 'heading', label: 'Titolo', icon: Heading2 },
                  { type: 'list', label: 'Elenco', icon: List },
                  { type: 'image', label: 'Immagine', icon: ImageIcon },
                  { type: 'gallery', label: 'Galleria', icon: Images },
                  { type: 'video', label: 'Video', icon: Film },
                  { type: 'html', label: 'HTML', icon: Code2 },
                  { type: 'quote', label: 'Citazione', icon: Quote },
                  { type: 'callout', label: 'Scheda', icon: FileSpreadsheet },
                  { type: 'divider', label: 'Separatore', icon: Minus },
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.type}
                    type="button"
                    onClick={() => addBlock(item.type)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-neutral-300 text-xs font-medium text-neutral-800 hover:border-neutral-900"
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Editorial Options Sidebar */}
        <aside className="lg:col-span-4 space-y-5">
          {/* Placement & Order Control */}
          <div className="bg-white border border-neutral-200 p-5 space-y-4">
            <h3 className="text-sm font-semibold text-neutral-900">
              Posizione &amp; Impaginazione
            </h3>

            <div>
              <label className="block text-xs font-medium text-neutral-700 mb-1.5">
                Zona in Prima Pagina
              </label>
              <select
                value={placementZone}
                onChange={(e) => setPlacementZone(e.target.value as PlacementZone)}
                className="w-full px-3 py-2 border border-neutral-300 text-xs bg-white text-neutral-900 focus:outline-none focus:border-neutral-900"
              >
                {PLACEMENT_ZONE_META.map((z) => (
                  <option key={z.id} value={z.id}>
                    {z.label}
                  </option>
                ))}
              </select>
              <p className="text-[11px] text-neutral-500 mt-1">
                {PLACEMENT_ZONE_META.find((z) => z.id === placementZone)?.description}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 items-end">
              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1.5">
                  Priorità ordine (0–9999)
                </label>
                <input
                  type="number"
                  min={0}
                  max={9999}
                  value={layoutOrder}
                  onChange={(e) => setLayoutOrder(Number(e.target.value))}
                  className="w-full px-3 py-2 border border-neutral-300 text-xs tabular-nums"
                />
              </div>
              <label className="flex items-center gap-2 py-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showDropCap}
                  onChange={(e) => setShowDropCap(e.target.checked)}
                  className="w-4 h-4 accent-neutral-900"
                />
                <span className="text-xs text-neutral-800">Capolettera iniziale</span>
              </label>
            </div>
          </div>

          {/* Dynamic Category & Editorial Metadata */}
          <div className="bg-white border border-neutral-200 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-neutral-900">
                Categoria, Lancio &amp; Tag
              </h3>
              <button
                type="button"
                onClick={() => setQuickCatOpen((p) => !p)}
                className="text-xs font-medium text-red-900 hover:underline inline-flex items-center gap-1"
              >
                <Plus className="w-3 h-3" />
                Nuova
              </button>
            </div>

            {quickCatOpen && (
              <div className="p-3 bg-neutral-50 border border-neutral-200 space-y-2">
                <input
                  type="text"
                  value={quickCatName}
                  onChange={(e) => setQuickCatName(e.target.value)}
                  placeholder="Nome nuova categoria..."
                  className="w-full px-2.5 py-1.5 border border-neutral-300 text-xs bg-white"
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handleQuickCreateCategory}
                    className="px-3 py-1 bg-neutral-900 text-white text-xs font-medium"
                  >
                    Crea e seleziona
                  </button>
                  <button
                    type="button"
                    onClick={() => setQuickCatOpen(false)}
                    className="px-2 py-1 text-xs text-neutral-600"
                  >
                    Chiudi
                  </button>
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-neutral-700 mb-1.5">
                Categoria dinamica *
              </label>
              {categories.length === 0 ? (
                <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 p-2.5">
                  Nessuna categoria disponibile. Clicca &quot;Nuova&quot; qui sopra per crearne una subito.
                </p>
              ) : (
                <select
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="w-full px-3 py-2 border border-neutral-300 text-sm bg-white text-neutral-900 focus:outline-none focus:border-neutral-900"
                >
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-neutral-700 mb-1.5">
                Etichetta di lancio / Barra Flash
              </label>
              <input
                type="text"
                value={breakingLabel}
                onChange={(e) =>
                  setBreakingLabel(e.target.value.slice(0, CMS_LIMITS.BREAKING_LABEL_MAX))
                }
                placeholder="Es. Esclusiva, Ultim'ora, Inchiesta..."
                className="w-full px-3 py-2 border border-neutral-300 text-xs text-neutral-900 mb-2"
              />
              <div className="flex flex-wrap gap-1.5">
                {BREAKING_SUGGESTIONS.map((lbl) => (
                  <button
                    key={lbl}
                    type="button"
                    onClick={() =>
                      setBreakingLabel(breakingLabel === lbl ? '' : lbl)
                    }
                    className={`px-2 py-0.5 text-[11px] border ${
                      breakingLabel === lbl
                        ? 'bg-red-900 text-white border-red-900'
                        : 'border-neutral-200 text-neutral-600 hover:border-neutral-400'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-neutral-700 mb-1.5">
                Parole chiave / Tag ({tags.length}/{CMS_LIMITS.MAX_TAGS})
              </label>
              <div className="flex gap-1.5 mb-2">
                <input
                  type="text"
                  value={tagInput}
                  onChange={(e) => setTagInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addTag();
                    }
                  }}
                  placeholder="Aggiungi tag..."
                  className="flex-1 px-2.5 py-1.5 border border-neutral-300 text-xs"
                />
                <button
                  type="button"
                  onClick={addTag}
                  className="px-3 py-1.5 bg-neutral-900 text-white text-xs"
                >
                  +
                </button>
              </div>
              {tags.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {tags.map((tg) => (
                    <span
                      key={tg}
                      className="inline-flex items-center gap-1 px-2 py-0.5 bg-neutral-100 border border-neutral-200 text-[11px] text-neutral-700"
                    >
                      #{tg}
                      <button
                        type="button"
                        onClick={() =>
                          setTags((prev) => prev.filter((item) => item !== tg))
                        }
                        className="text-neutral-400 hover:text-red-700"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1">
                  Firma autore
                </label>
                <input
                  type="text"
                  value={authorName}
                  onChange={(e) =>
                    setAuthorName(e.target.value.slice(0, CMS_LIMITS.AUTHOR_NAME_MAX))
                  }
                  className="w-full px-2.5 py-1.5 border border-neutral-300 text-xs text-neutral-900"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1">
                  Qualifica / Ruolo
                </label>
                <input
                  type="text"
                  value={authorRole}
                  onChange={(e) =>
                    setAuthorRole(e.target.value.slice(0, CMS_LIMITS.AUTHOR_ROLE_MAX))
                  }
                  placeholder="Es. Inviato speciale"
                  className="w-full px-2.5 py-1.5 border border-neutral-300 text-xs text-neutral-900"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-neutral-700 mb-1">
                Slug articolo
              </label>
              <input
                type="text"
                value={slug}
                onChange={(e) => {
                  setSlugEdited(true);
                  setSlug(slugify(e.target.value, CMS_LIMITS.ARTICLE_SLUG_MAX));
                }}
                className="w-full px-3 py-1.5 border border-neutral-300 text-xs font-mono text-neutral-800"
              />
            </div>
          </div>

          {/* Cover Image */}
          <div className="bg-white border border-neutral-200 p-5 space-y-3">
            <h3 className="text-sm font-semibold text-neutral-900">
              Immagine di Copertina
            </h3>

            {coverImage && (
              <div className="aspect-video bg-neutral-100 border border-neutral-200 overflow-hidden relative">
                <SafeImage
                  src={coverImage}
                  alt="Copertina"
                  className="w-full h-full object-cover"
                />
                <button
                  type="button"
                  onClick={() => setCoverImage('')}
                  className="absolute top-2 right-2 p-1 bg-black/70 text-white hover:bg-black"
                  title="Rimuovi immagine"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <input
              type="text"
              value={coverImage}
              onChange={(e) => setCoverImage(e.target.value)}
              placeholder="URL immagine oppure scegli/carica..."
              className="w-full px-3 py-2 border border-neutral-300 text-xs text-neutral-900"
            />

            <div className="flex gap-2">
              <input
                ref={coverFileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) {
                    void handleUploadImage(f, (dataUrl) => setCoverImage(dataUrl));
                  }
                }}
              />
              <button
                type="button"
                onClick={() => coverFileInputRef.current?.click()}
                className="flex-1 py-2 px-3 border border-neutral-300 text-xs font-medium text-neutral-800 hover:bg-neutral-50 inline-flex items-center justify-center gap-1.5"
              >
                <Upload className="w-3.5 h-3.5" />
                Carica
              </button>
              <button
                type="button"
                onClick={() => setPickerTarget({ kind: 'cover' })}
                className="flex-1 py-2 px-3 border border-neutral-300 text-xs font-medium text-neutral-800 hover:bg-neutral-50"
              >
                Scegli media
              </button>
            </div>

            <input
              type="text"
              value={coverCaption}
              onChange={(e) =>
                setCoverCaption(e.target.value.slice(0, CMS_LIMITS.CAPTION_MAX))
              }
              placeholder="Didascalia copertina (opzionale)"
              className="w-full px-3 py-2 border border-neutral-200 text-xs text-neutral-800"
            />
          </div>

          {/* Featured Video */}
          <div className="bg-white border border-neutral-200 p-5 space-y-3">
            <h3 className="text-sm font-semibold text-neutral-900">
              Video Principale (Opzionale)
            </h3>
            <p className="text-[11px] text-neutral-500">
              Inserisci un link YouTube, Vimeo o MP4 per includere l&apos;articolo nella sezione Video.
            </p>
            <input
              type="text"
              value={featuredVideoUrl}
              onChange={(e) =>
                setFeaturedVideoUrl(e.target.value.slice(0, CMS_LIMITS.VIDEO_URL_MAX))
              }
              placeholder="https://www.youtube.com/watch?v=..."
              className="w-full px-3 py-2 border border-neutral-300 text-xs text-neutral-900"
            />
            {featuredVideoUrl.trim() && (
              <VideoPlayer url={featuredVideoUrl} title="Anteprima video principale" />
            )}
          </div>
        </aside>
      </div>

      {/* Media Picker Modal */}
      {pickerTarget && (
        <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4">
          <div className="bg-white border border-neutral-200 max-w-4xl w-full max-h-[85vh] flex flex-col">
            <div className="px-6 py-4 border-b border-neutral-200 flex items-center justify-between">
              <h3 className="text-base font-semibold text-neutral-900">
                Seleziona dalla Libreria Media
              </h3>
              <button
                type="button"
                onClick={() => setPickerTarget(null)}
                className="p-1 text-neutral-500 hover:text-neutral-900"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 overflow-y-auto space-y-6">
              {pickerTarget.kind !== 'block' || pickerTarget.mediaType === 'image' ? (
                <div>
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-neutral-500 mb-3">
                    Fotografie Editoriali di Redazione
                  </h4>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {EDITORIAL_GALLERY_ASSETS.map((asset) => (
                      <button
                        key={asset.id}
                        type="button"
                        onClick={() => {
                          if (pickerTarget.kind === 'cover') {
                            setCoverImage(asset.url);
                            if (!coverCaption) setCoverCaption(asset.caption);
                          } else if (pickerTarget.kind === 'gallery') {
                            addGalleryPhoto(pickerTarget.blockId, {
                              url: asset.url,
                              caption: asset.caption,
                            });
                          } else {
                            updateBlock(pickerTarget.blockId, {
                              url: asset.url,
                              caption: asset.caption,
                            });
                          }
                          setPickerTarget(null);
                        }}
                        className="border border-neutral-200 hover:border-neutral-900 text-left group"
                      >
                        <div className="aspect-[4/3] overflow-hidden bg-neutral-100">
                          <SafeImage
                            src={asset.url}
                            alt={asset.title}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                          />
                        </div>
                        <p className="p-2 text-[11px] font-medium text-neutral-800 line-clamp-1">
                          {asset.title}
                        </p>
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}

              <div>
                <h4 className="text-xs font-semibold uppercase tracking-wider text-neutral-500 mb-3">
                  Archivio Personale
                </h4>
                {media.filter((m) =>
                  pickerTarget.kind === 'cover' || pickerTarget.kind === 'gallery'
                    ? m.mediaType === 'image'
                    : m.mediaType === pickerTarget.mediaType,
                ).length === 0 ? (
                  <p className="text-xs text-neutral-500">
                    Nessun elemento compatibile salvato nell&apos;archivio personale.
                  </p>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                    {media
                      .filter((m) =>
                        pickerTarget.kind === 'cover' || pickerTarget.kind === 'gallery'
                          ? m.mediaType === 'image'
                          : m.mediaType === pickerTarget.mediaType,
                      )
                      .map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            if (pickerTarget.kind === 'cover') {
                              setCoverImage(item.url);
                              if (!coverCaption && item.caption) {
                                setCoverCaption(item.caption);
                              }
                            } else if (pickerTarget.kind === 'gallery') {
                              addGalleryPhoto(pickerTarget.blockId, {
                                url: item.url,
                                caption: item.caption || item.title,
                              });
                            } else {
                              updateBlock(pickerTarget.blockId, {
                                url: item.url,
                                caption: item.caption || item.title,
                              });
                            }
                            setPickerTarget(null);
                          }}
                          className="border border-neutral-200 hover:border-neutral-900 text-left p-2"
                        >
                          {item.mediaType === 'image' ? (
                            <div className="aspect-video bg-neutral-100 overflow-hidden mb-2">
                              <SafeImage
                                src={item.url}
                                alt={item.title}
                                className="w-full h-full object-cover"
                              />
                            </div>
                          ) : (
                            <div className="aspect-video bg-neutral-900 text-white flex items-center justify-center mb-2">
                              <Film className="w-6 h-6" />
                            </div>
                          )}
                          <p className="text-xs font-medium text-neutral-900 truncate">
                            {item.title}
                          </p>
                        </button>
                      ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
