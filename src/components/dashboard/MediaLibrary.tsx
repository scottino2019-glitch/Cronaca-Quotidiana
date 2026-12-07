import { useRef, useState } from 'react';
import { deleteDoc, doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { Film, Image as ImageIcon, Plus, Trash2, Upload } from 'lucide-react';
import { CMS_LIMITS, MediaItem } from '../../types/cms';
import {
  createEntityId,
  db,
  handleFirestoreError,
  OperationType,
} from '../../lib/firebase';
import {
  compressImageFile,
  EDITORIAL_GALLERY_ASSETS,
  parseVideoUrl,
} from '../../lib/mediaUtils';
import { SafeImage } from '../SafeImage';

interface MediaLibraryProps {
  userId: string;
  media: MediaItem[];
  onSelectForPicker?: (item: { url: string; caption: string; mediaType: 'image' | 'video' }) => void;
}

export function MediaLibrary({
  userId,
  media,
  onSelectForPicker,
}: MediaLibraryProps) {
  const [title, setTitle] = useState('');
  const [mediaType, setMediaType] = useState<'image' | 'video'>('image');
  const [url, setUrl] = useState('');
  const [caption, setCaption] = useState('');
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setUploading(true);
    try {
      const compressed = await compressImageFile(file);
      setMediaType('image');
      setUrl(compressed);
      if (!title.trim()) {
        setTitle(file.name.replace(/\.[^/.]+$/, '').slice(0, CMS_LIMITS.MEDIA_TITLE_MAX));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Errore caricamento file.');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleAddMedia = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const cleanTitle = title.trim().slice(0, CMS_LIMITS.MEDIA_TITLE_MAX);
    const cleanUrl = url.trim();
    const cleanCaption = caption.trim().slice(0, CMS_LIMITS.CAPTION_MAX);

    if (!cleanTitle || !cleanUrl) {
      setError('Titolo e URL (o file caricato) sono obbligatori.');
      return;
    }

    if (cleanUrl.length > CMS_LIMITS.MEDIA_URL_MAX) {
      setError('Il contenuto supera la dimensione massima consentita.');
      return;
    }

    if (mediaType === 'video' && parseVideoUrl(cleanUrl).kind === 'invalid') {
      setError('Inserisci un URL valido di YouTube, Vimeo o un file .mp4/.webm.');
      return;
    }

    setSaving(true);
    try {
      const id = createEntityId('med');
      const path = `media/${id}`;
      try {
        await setDoc(doc(db, 'media', id), {
          id,
          title: cleanTitle,
          mediaType,
          url: cleanUrl,
          caption: cleanCaption,
          uploadedBy: userId,
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }

      setTitle('');
      setUrl('');
      setCaption('');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (item: MediaItem) => {
    try {
      await deleteDoc(doc(db, 'media', item.id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `media/${item.id}`);
    }
  };

  return (
    <div className="space-y-8">
      {/* Add New Media Form */}
      <div className="bg-white border border-neutral-200 p-6">
        <h2 className="text-lg font-semibold text-neutral-900 mb-1">
          Aggiungi Immagine o Video alla Libreria
        </h2>
        <p className="text-xs text-neutral-500 mb-5">
          Carica immagini dal dispositivo oppure salva link a fotografie e video (YouTube, Vimeo, MP4).
        </p>

        {error && (
          <div className="mb-4 px-3.5 py-2.5 text-xs bg-red-50 border border-red-200 text-red-900">
            {error}
          </div>
        )}

        <form onSubmit={handleAddMedia} className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-neutral-700 mb-1.5">
              Tipo di media
            </label>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setMediaType('image')}
                className={`flex-1 py-2 px-3 text-xs font-medium border inline-flex items-center justify-center gap-1.5 ${
                  mediaType === 'image'
                    ? 'bg-neutral-900 text-white border-neutral-900'
                    : 'bg-white text-neutral-700 border-neutral-300'
                }`}
              >
                <ImageIcon className="w-3.5 h-3.5" />
                Immagine
              </button>
              <button
                type="button"
                onClick={() => setMediaType('video')}
                className={`flex-1 py-2 px-3 text-xs font-medium border inline-flex items-center justify-center gap-1.5 ${
                  mediaType === 'video'
                    ? 'bg-neutral-900 text-white border-neutral-900'
                    : 'bg-white text-neutral-700 border-neutral-300'
                }`}
              >
                <Film className="w-3.5 h-3.5" />
                Video
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-neutral-700 mb-1.5">
              Titolo archivio *
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value.slice(0, CMS_LIMITS.MEDIA_TITLE_MAX))}
              placeholder="Es. Conferenza stampa in municipio"
              className="w-full px-3 py-2 border border-neutral-300 text-sm text-neutral-900 focus:outline-none focus:border-neutral-900"
              required
            />
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-neutral-700 mb-1.5">
              {mediaType === 'image'
                ? 'URL Immagine oppure carica file dal computer'
                : 'URL Video (YouTube, Vimeo o link diretto .mp4)'}
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder={
                  mediaType === 'image'
                    ? 'https://... oppure carica un file'
                    : 'https://www.youtube.com/watch?v=... oppure https://.../video.mp4'
                }
                className="flex-1 px-3 py-2 border border-neutral-300 text-sm text-neutral-900 focus:outline-none focus:border-neutral-900"
                required
              />
              {mediaType === 'image' && (
                <>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploading}
                    className="px-4 py-2 border border-neutral-300 text-xs font-medium text-neutral-800 hover:bg-neutral-50 inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    {uploading ? 'Compressione...' : 'Carica foto'}
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-neutral-700 mb-1.5">
              Didascalia predefinita
            </label>
            <input
              type="text"
              value={caption}
              onChange={(e) => setCaption(e.target.value.slice(0, CMS_LIMITS.CAPTION_MAX))}
              placeholder="Credito fotografico o descrizione breve..."
              className="w-full px-3 py-2 border border-neutral-300 text-sm text-neutral-900 focus:outline-none focus:border-neutral-900"
            />
          </div>

          <div className="md:col-span-2">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-neutral-900 text-white text-xs font-medium hover:bg-neutral-800 disabled:opacity-50"
            >
              <Plus className="w-3.5 h-3.5" />
              {saving ? 'Salvataggio...' : 'Salva nella libreria'}
            </button>
          </div>
        </form>
      </div>

      {/* Saved Media Grid */}
      <div className="bg-white border border-neutral-200 p-6">
        <h3 className="text-base font-semibold text-neutral-900 mb-4">
          Archivio Media Personale ({media.length})
        </h3>
        {media.length === 0 ? (
          <p className="text-sm text-neutral-500 py-4">
            Nessun elemento salvato nell&apos;archivio personale. Puoi aggiungere file sopra o usare le fotografie editoriali qui sotto.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {media.map((item) => (
              <div
                key={item.id}
                className="border border-neutral-200 bg-neutral-50 flex flex-col"
              >
                <div className="aspect-video bg-neutral-900 overflow-hidden">
                  {item.mediaType === 'image' ? (
                    <SafeImage
                      src={item.url}
                      alt={item.title}
                      fallbackTitle={item.title}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center text-neutral-300 p-4 text-center">
                      <Film className="w-6 h-6 mb-1.5" />
                      <span className="text-xs font-mono truncate max-w-full">
                        {item.url}
                      </span>
                    </div>
                  )}
                </div>
                <div className="p-3.5 flex-1 flex flex-col justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium text-neutral-900 truncate">
                      {item.title}
                    </p>
                    {item.caption && (
                      <p className="text-xs text-neutral-500 line-clamp-2 mt-0.5">
                        {item.caption}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-neutral-200">
                    {onSelectForPicker ? (
                      <button
                        type="button"
                        onClick={() =>
                          onSelectForPicker({
                            url: item.url,
                            caption: item.caption || item.title,
                            mediaType: item.mediaType,
                          })
                        }
                        className="px-3 py-1 bg-neutral-900 text-white text-xs font-medium hover:bg-neutral-800"
                      >
                        Usa questo media
                      </button>
                    ) : (
                      <span className="text-[11px] uppercase tracking-wider text-neutral-500">
                        {item.mediaType === 'image' ? 'Immagine' : 'Video'}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDelete(item)}
                      className="p-1 text-neutral-400 hover:text-red-700"
                      title="Elimina"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Built-in Editorial Photography Presets */}
      <div className="bg-white border border-neutral-200 p-6">
        <h3 className="text-base font-semibold text-neutral-900 mb-1">
          Fotografie Editoriali di Redazione
        </h3>
        <p className="text-xs text-neutral-500 mb-4">
          Immagini fotografiche pronte all&apos;uso per illustrare i tuoi articoli.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {EDITORIAL_GALLERY_ASSETS.map((asset) => (
            <div key={asset.id} className="border border-neutral-200 flex flex-col">
              <div className="aspect-[4/3] bg-neutral-100 overflow-hidden">
                <SafeImage
                  src={asset.url}
                  alt={asset.title}
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-3 flex-1 flex flex-col justify-between gap-2">
                <p className="text-xs font-medium text-neutral-800 line-clamp-2">
                  {asset.title}
                </p>
                {onSelectForPicker ? (
                  <button
                    type="button"
                    onClick={() =>
                      onSelectForPicker({
                        url: asset.url,
                        caption: asset.caption,
                        mediaType: 'image',
                      })
                    }
                    className="w-full py-1.5 bg-neutral-900 text-white text-xs font-medium hover:bg-neutral-800"
                  >
                    Seleziona foto
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setMediaType('image');
                      setTitle(asset.title);
                      setUrl(asset.url);
                      setCaption(asset.caption);
                    }}
                    className="w-full py-1.5 border border-neutral-300 text-neutral-800 text-xs font-medium hover:bg-neutral-50"
                  >
                    Copia nel modulo
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
