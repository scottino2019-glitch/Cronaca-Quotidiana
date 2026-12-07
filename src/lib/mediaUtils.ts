export interface VideoEmbedDescriptor {
  kind: 'youtube' | 'vimeo' | 'direct' | 'invalid';
  embedUrl?: string;
  thumbnailUrl?: string;
  label?: string;
}

export function parseVideoUrl(rawUrl: string): VideoEmbedDescriptor {
  const trimmed = rawUrl.trim();
  if (!trimmed) return { kind: 'invalid' };

  try {
    const parsed = new URL(trimmed);
    if (!['http:', 'https:'].includes(parsed.protocol)) {
      return { kind: 'invalid' };
    }

    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();

    // YouTube standard, shorts, youtu.be, embed
    if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtube-nocookie.com') {
      let videoId = parsed.searchParams.get('v') || '';
      if (!videoId && parsed.pathname.startsWith('/shorts/')) {
        videoId = parsed.pathname.split('/')[2] || '';
      }
      if (!videoId && parsed.pathname.startsWith('/embed/')) {
        videoId = parsed.pathname.split('/')[2] || '';
      }
      if (/^[a-zA-Z0-9_-]{6,20}$/.test(videoId)) {
        return {
          kind: 'youtube',
          embedUrl: `https://www.youtube-nocookie.com/embed/${videoId}?rel=0`,
          thumbnailUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
          label: 'YouTube',
        };
      }
    }

    if (host === 'youtu.be') {
      const videoId = parsed.pathname.replace(/^\//, '').split('/')[0] || '';
      if (/^[a-zA-Z0-9_-]{6,20}$/.test(videoId)) {
        return {
          kind: 'youtube',
          embedUrl: `https://www.youtube-nocookie.com/embed/${videoId}?rel=0`,
          thumbnailUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
          label: 'YouTube',
        };
      }
    }

    // Vimeo
    if (host === 'vimeo.com' || host === 'player.vimeo.com') {
      const segments = parsed.pathname.split('/').filter(Boolean);
      const vimeoId = segments[segments.length - 1] || '';
      if (/^\d{5,15}$/.test(vimeoId)) {
        return {
          kind: 'vimeo',
          embedUrl: `https://player.vimeo.com/video/${vimeoId}`,
          label: 'Vimeo',
        };
      }
    }

    // Direct HTML5 video streams (.mp4, .webm, .ogg, .mov)
    if (/\.(mp4|webm|ogg|mov)(\?.*)?$/i.test(parsed.pathname)) {
      return {
        kind: 'direct',
        embedUrl: parsed.toString(),
        label: 'Video MP4',
      };
    }

    return { kind: 'invalid' };
  } catch {
    return { kind: 'invalid' };
  }
}

export async function compressImageFile(
  file: File,
  maxWidth = 1100,
  maxChars = 240000,
): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Seleziona un file immagine valido (JPEG, PNG o WebP).');
  }

  const imageUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Impossibile leggere l'immagine selezionata."));
      el.src = imageUrl;
    });

    const scale = img.width > maxWidth ? maxWidth / img.width : 1;
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas non supportato dal browser.');
    ctx.drawImage(img, 0, 0, width, height);

    let quality = 0.82;
    let dataUrl = canvas.toDataURL('image/webp', quality);
    if (!dataUrl.startsWith('data:image/webp')) {
      dataUrl = canvas.toDataURL('image/jpeg', quality);
    }

    while (dataUrl.length > maxChars && quality > 0.35) {
      quality -= 0.12;
      dataUrl = canvas.toDataURL('image/jpeg', quality);
    }

    if (dataUrl.length > maxChars) {
      throw new Error("L'immagine è troppo pesante anche dopo la compressione. Usa un URL esterno o un file più piccolo.");
    }

    return dataUrl;
  } finally {
    URL.revokeObjectURL(imageUrl);
  }
}

export interface EditorialAssetPreset {
  id: string;
  title: string;
  url: string;
  caption: string;
}

export const EDITORIAL_GALLERY_ASSETS: EditorialAssetPreset[] = [
  {
    id: 'asset_city',
    title: 'Piazza metropolitana al crepuscolo',
    url: '/src/assets/images/editorial_city_architecture_1796409916833.jpg',
    caption: 'Veduta serale del centro storico tra architettura e vita cittadina.',
  },
  {
    id: 'asset_newsroom',
    title: 'Scrivania di redazione giornalistica',
    url: '/src/assets/images/editorial_newsroom_press_1796409917601.jpg',
    caption: 'Bozze tipografiche e macchina fotografica sul tavolo della redazione.',
  },
  {
    id: 'asset_cinema',
    title: 'Sala cinematografica storica',
    url: '/src/assets/images/editorial_cinema_stage_1796409917470.jpg',
    caption: 'Proiezione serale in una storica sala cinematografica europea.',
  },
  {
    id: 'asset_science',
    title: 'Laboratorio di ricerca costiera',
    url: '/src/assets/images/editorial_science_lab_1796409919179.jpg',
    caption: 'Analisi di campioni marini presso il laboratorio di ricerca.',
  },
];
