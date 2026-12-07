import { useEffect, useState } from 'react';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';

export interface LightboxImageItem {
  id: string;
  url: string;
  caption?: string;
  credit?: string;
  articleTitle?: string;
  articleSlug?: string;
}

interface ImageLightboxProps {
  items: LightboxImageItem[];
  activeIndex: number | null;
  onChangeIndex: (index: number) => void;
  onClose: () => void;
  onOpenArticle?: (slug: string) => void;
}

export function ImageLightbox({
  items,
  activeIndex,
  onChangeIndex,
  onClose,
  onOpenArticle,
}: ImageLightboxProps) {
  const [zoomed, setZoomed] = useState(false);

  const isOpen =
    activeIndex !== null && activeIndex >= 0 && activeIndex < items.length;
  const current = isOpen ? items[activeIndex] : null;
  const hasMultiple = items.length > 1;

  useEffect(() => {
    setZoomed(false);
  }, [activeIndex]);

  useEffect(() => {
    if (!isOpen) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowLeft' && hasMultiple && activeIndex !== null) {
        e.preventDefault();
        onChangeIndex((activeIndex - 1 + items.length) % items.length);
      } else if (e.key === 'ArrowRight' && hasMultiple && activeIndex !== null) {
        e.preventDefault();
        onChangeIndex((activeIndex + 1) % items.length);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, hasMultiple, activeIndex, items.length, onChangeIndex, onClose]);

  if (!isOpen || !current || activeIndex === null) {
    return null;
  }

  const goPrev = () => {
    onChangeIndex((activeIndex - 1 + items.length) % items.length);
  };

  const goNext = () => {
    onChangeIndex((activeIndex + 1) % items.length);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={current.caption || 'Immagine ingrandita'}
      className="fixed inset-0 z-50 bg-stone-950/92 backdrop-blur-xs flex flex-col justify-between select-none"
      onClick={onClose}
    >
      {/* Top Bar */}
      <div
        className="flex items-center justify-between px-4 sm:px-6 py-4 text-stone-200 border-b border-white/10"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 text-xs tabular-nums text-stone-300">
          {hasMultiple && (
            <span>
              {activeIndex + 1} / {items.length}
            </span>
          )}
          {current.articleTitle && (
            <span className="hidden sm:inline text-stone-400 truncate max-w-md">
              {current.articleTitle}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setZoomed((z) => !z)}
            title={zoomed ? 'Adatta allo schermo' : 'Ingrandisci dettaglio'}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-white/20 text-xs font-medium text-white hover:bg-white/10 transition-colors"
          >
            {zoomed ? (
              <>
                <ZoomOut className="w-3.5 h-3.5" />
                <span>Adatta</span>
              </>
            ) : (
              <>
                <ZoomIn className="w-3.5 h-3.5" />
                <span>Zoom</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Chiudi ingrandimento"
            className="p-2 border border-white/20 text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Main Image Viewport */}
      <div className="relative flex-1 min-h-0 flex items-center justify-center px-4 sm:px-14 py-4 overflow-auto">
        {hasMultiple && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              goPrev();
            }}
            aria-label="Immagine precedente"
            className="fixed left-3 sm:left-5 top-1/2 -translate-y-1/2 z-10 p-2.5 bg-black/70 border border-white/20 text-white hover:bg-black transition-colors"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
        )}

        <img
          src={current.url}
          alt={current.caption || 'Immagine articolo'}
          referrerPolicy="no-referrer"
          onClick={(e) => {
            e.stopPropagation();
            setZoomed((z) => !z);
          }}
          className={
            zoomed
              ? 'max-w-none max-h-none w-auto h-auto min-w-[75vw] cursor-zoom-out shadow-2xl'
              : 'max-w-full max-h-full object-contain cursor-zoom-in shadow-2xl'
          }
        />

        {hasMultiple && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              goNext();
            }}
            aria-label="Immagine successiva"
            className="fixed right-3 sm:right-5 top-1/2 -translate-y-1/2 z-10 p-2.5 bg-black/70 border border-white/20 text-white hover:bg-black transition-colors"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Bottom Caption & Credit Bar */}
      {(current.caption || current.credit || (current.articleSlug && onOpenArticle)) && (
        <div
          className="px-4 sm:px-6 py-4 border-t border-white/10 bg-black/50 text-stone-200"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="max-w-5xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              {current.caption && (
                <p className="prose-editorial text-sm sm:text-base text-white leading-snug">
                  {current.caption}
                </p>
              )}
              {current.credit && (
                <p className="text-xs text-stone-400 mt-1">
                  Foto: {current.credit}
                </p>
              )}
            </div>

            {current.articleSlug && onOpenArticle && (
              <button
                type="button"
                onClick={() => {
                  const targetSlug = current.articleSlug!;
                  onClose();
                  onOpenArticle(targetSlug);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-white/25 text-xs font-medium text-white hover:bg-white/10 shrink-0 self-start sm:self-center"
              >
                <span>Leggi l&apos;articolo</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
