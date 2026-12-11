import { useEffect, useMemo, useState } from 'react';
import { Code2, ExternalLink, Maximize2, X } from 'lucide-react';
import {
  normalizeHtmlPageUrl,
  sanitizeHtmlDocument,
} from '../lib/htmlSanitizer';

interface HtmlEmbedViewerProps {
  html: string;
  srcUrl?: string;
  title?: string;
  frameHeight?: 'compact' | 'medium' | 'tall' | 'full';
  allowFullscreen?: boolean;
}

const HEIGHT_CLASS_MAP: Record<
  NonNullable<HtmlEmbedViewerProps['frameHeight']>,
  string
> = {
  compact: 'h-[380px]',
  medium: 'h-[580px]',
  tall: 'h-[820px]',
  full: 'h-[1080px]',
};

export function HtmlEmbedViewer({
  html,
  srcUrl,
  title = 'Documento HTML incorporato',
  frameHeight = 'medium',
  allowFullscreen = true,
}: HtmlEmbedViewerProps) {
  const [expanded, setExpanded] = useState(false);

  const safeUrl = useMemo(
    () => (srcUrl ? normalizeHtmlPageUrl(srcUrl) : ''),
    [srcUrl],
  );
  const safeDoc = useMemo(
    () => (safeUrl ? '' : sanitizeHtmlDocument(html)),
    [html, safeUrl],
  );

  useEffect(() => {
    if (!expanded) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setExpanded(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [expanded]);

  if (!safeUrl && !safeDoc) {
    return (
      <div className="border border-stone-200 bg-stone-50 p-6 text-center text-xs text-stone-500">
        <Code2 className="w-5 h-5 mx-auto mb-2 text-stone-400" />
        Nessun contenuto HTML o collegamento valido da visualizzare.
      </div>
    );
  }

  const heightClass = HEIGHT_CLASS_MAP[frameHeight] || HEIGHT_CLASS_MAP.medium;
  const iframeProps = safeUrl
    ? { src: safeUrl }
    : { srcDoc: safeDoc };
  // Never combine allow-scripts with allow-same-origin: keeps opaque null origin isolation
  const sandboxPolicy = safeUrl
    ? 'allow-scripts allow-popups allow-popups-to-escape-sandbox'
    : 'allow-popups allow-popups-to-escape-sandbox';

  return (
    <>
      <div className="relative border border-stone-300 bg-white overflow-hidden">
        {(allowFullscreen || safeUrl) && (
          <div className="absolute top-2.5 right-2.5 z-10 flex items-center gap-1.5">
            {safeUrl && (
              <a
                href={safeUrl}
                target="_blank"
                rel="noopener noreferrer"
                title="Apri file HTML in una nuova scheda"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-stone-900/85 text-white text-[11px] font-medium hover:bg-stone-900 transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Apri scheda</span>
              </a>
            )}
            {allowFullscreen && (
              <button
                type="button"
                onClick={() => setExpanded(true)}
                title="Apri documento HTML a schermo intero"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-stone-900/85 text-white text-[11px] font-medium hover:bg-stone-900 transition-colors"
              >
                <Maximize2 className="w-3.5 h-3.5" />
                <span>Schermo intero</span>
              </button>
            )}
          </div>
        )}

        <iframe
          {...iframeProps}
          title={title}
          sandbox={sandboxPolicy}
          loading="lazy"
          className={`w-full ${heightClass} border-0 bg-white block`}
        />
      </div>

      {expanded && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={title}
          className="fixed inset-0 z-50 bg-stone-950/90 backdrop-blur-xs flex flex-col"
        >
          <div className="flex items-center justify-between px-5 py-3 border-b border-white/15 text-white">
            <span className="text-xs font-medium truncate">{title}</span>
            <div className="flex items-center gap-2">
              {safeUrl && (
                <a
                  href={safeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-white/25 text-xs hover:bg-white/10"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Apri scheda</span>
                </a>
              )}
              <button
                type="button"
                onClick={() => setExpanded(false)}
                aria-label="Chiudi schermo intero"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-white/25 text-xs hover:bg-white/10"
              >
                <X className="w-3.5 h-3.5" />
                <span>Chiudi</span>
              </button>
            </div>
          </div>
          <div className="flex-1 p-3 sm:p-6 min-h-0">
            <iframe
              {...iframeProps}
              title={title}
              sandbox={sandboxPolicy}
              className="w-full h-full border border-white/15 bg-white"
            />
          </div>
        </div>
      )}
    </>
  );
}
