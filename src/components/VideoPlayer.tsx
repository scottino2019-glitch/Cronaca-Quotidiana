import { Film } from 'lucide-react';
import { parseVideoUrl } from '../lib/mediaUtils';

interface VideoPlayerProps {
  url: string;
  title?: string;
  aspectClass?: string;
}

export function VideoPlayer({
  url,
  title = 'Video editoriale',
  aspectClass = 'aspect-video',
}: VideoPlayerProps) {
  const parsed = parseVideoUrl(url);

  if (parsed.kind === 'invalid' || !parsed.embedUrl) {
    return (
      <div
        className={`${aspectClass} w-full bg-stone-900 border border-stone-800 flex flex-col items-center justify-center p-6 text-center text-stone-300`}
      >
        <Film className="w-7 h-7 mb-2 text-stone-400" strokeWidth={1.5} />
        <p className="text-sm font-medium">Formato video non riconosciuto</p>
        <p className="text-xs text-stone-400 mt-1 max-w-sm">
          Inserisci un collegamento YouTube, Vimeo oppure un file video diretto (.mp4, .webm).
        </p>
      </div>
    );
  }

  if (parsed.kind === 'direct') {
    return (
      <div className={`${aspectClass} w-full bg-black overflow-hidden`}>
        <video
          src={parsed.embedUrl}
          controls
          preload="metadata"
          className="w-full h-full object-contain"
        >
          Il tuo browser non supporta la riproduzione video HTML5.
        </video>
      </div>
    );
  }

  return (
    <div className={`${aspectClass} w-full bg-black overflow-hidden`}>
      <iframe
        src={parsed.embedUrl}
        title={title}
        className="w-full h-full border-0"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
        allowFullScreen
        loading="lazy"
      />
    </div>
  );
}
