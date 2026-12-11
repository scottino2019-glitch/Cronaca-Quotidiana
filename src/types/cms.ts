export type ArticleBlockType =
  | 'paragraph'
  | 'heading'
  | 'list'
  | 'quote'
  | 'callout'
  | 'image'
  | 'gallery'
  | 'video'
  | 'html'
  | 'divider';

export type PlacementZone =
  | 'hero'
  | 'top_grid'
  | 'sidebar_briefs'
  | 'video_spotlight'
  | 'standard'
  | 'archive';

export type ThemePreset =
  | 'atlantico'
  | 'salmone'
  | 'smeraldo'
  | 'bordeaux'
  | 'newsprint'
  | 'midnight';

export interface GalleryPhotoItem {
  url: string;
  caption?: string;
}

export interface ArticleBlock {
  id: string;
  type: ArticleBlockType;
  content: string;
  url?: string;
  caption?: string;
  credit?: string;
  attribution?: string;
  level?: 'h2' | 'h3';
  layout?: 'standard' | 'wide' | 'full';
  align?: 'left' | 'justify' | 'center';
  listStyle?: 'bullet' | 'numbered';
  aspectRatio?: '16:9' | '4:3';
  frameHeight?: 'compact' | 'medium' | 'tall' | 'full';
  galleryColumns?: 2 | 3;
  galleryItems?: GalleryPhotoItem[];
}

export interface SiteSettings {
  siteName: string;
  tagline: string;
  editionLabel: string;
  location: string;
  footerNote: string;
  themePreset?: ThemePreset;
  showBreakingBar?: boolean;
  showSidebarBriefs?: boolean;
  gridColumns?: 2 | 3;
  updatedBy: string;
  updatedAt?: unknown;
}

export interface AdminUser {
  uid: string;
  email: string;
  displayName: string;
  role: 'owner' | 'editor';
  addedBy: string;
  createdAt?: unknown;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  description: string;
  order: number;
  showInMenu: boolean;
  visibility: 'public';
  authorId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Article {
  id: string;
  title: string;
  subtitle: string;
  kicker: string;
  breakingLabel?: string;
  slug: string;
  categoryId: string;
  categoryName: string;
  categorySlug: string;
  coverImage: string;
  coverCaption: string;
  featuredVideoUrl: string;
  hasVideo: boolean;
  blocks: ArticleBlock[];
  tags?: string[];
  authorName: string;
  authorRole?: string;
  authorId: string;
  status: 'draft' | 'published';
  isLead: boolean;
  placementZone?: PlacementZone;
  layoutOrder?: number;
  showDropCap?: boolean;
  readingTimeMinutes: number;
  publishedAt?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MediaItem {
  id: string;
  title: string;
  mediaType: 'image' | 'video';
  url: string;
  caption: string;
  uploadedBy: string;
  createdAt?: unknown;
}

export const PLACEMENT_ZONE_META: {
  id: PlacementZone;
  label: string;
  description: string;
}[] = [
  {
    id: 'hero',
    label: 'Apertura Principale (Prima Pagina)',
    description: 'Notizia di testa a grande formato in cima al giornale.',
  },
  {
    id: 'top_grid',
    label: 'In Primo Piano (Sotto Apertura)',
    description: 'Notizie principali affiancate subito sotto l’apertura.',
  },
  {
    id: 'sidebar_briefs',
    label: 'Colonna Destra (Brevi & Ultime)',
    description: 'Spalla laterale destra con dispacci rapidi e numerati.',
  },
  {
    id: 'video_spotlight',
    label: 'Vetrina Video & Reportage',
    description: 'In evidenza nella fascia multimediale scura.',
  },
  {
    id: 'standard',
    label: 'Flusso Categorie',
    description: 'Posizionato nella propria sezione tematica e nelle colonne di sezione.',
  },
  {
    id: 'archive',
    label: 'Archivio Storico (Nascosto dalla Prima Pagina)',
    description: 'Conservato in archivio e consultabile nella sezione Archivio senza occupare la Prima Pagina.',
  },
];

// Validation constants synchronized with firebase-blueprint.json & firestore.rules
export const CMS_LIMITS = {
  SITE_NAME_MAX: 80,
  TAGLINE_MAX: 180,
  EDITION_MAX: 60,
  LOCATION_MAX: 60,
  FOOTER_NOTE_MAX: 240,
  CATEGORY_NAME_MAX: 60,
  CATEGORY_SLUG_MAX: 80,
  CATEGORY_DESC_MAX: 240,
  ARTICLE_TITLE_MAX: 180,
  ARTICLE_SUBTITLE_MAX: 320,
  ARTICLE_KICKER_MAX: 80,
  BREAKING_LABEL_MAX: 40,
  ARTICLE_SLUG_MAX: 120,
  COVER_IMAGE_MAX: 300000,
  CAPTION_MAX: 220,
  VIDEO_URL_MAX: 500,
  MAX_BLOCKS: 40,
  MAX_TAGS: 8,
  TAG_MAX: 40,
  AUTHOR_NAME_MAX: 100,
  AUTHOR_ROLE_MAX: 80,
  MEDIA_TITLE_MAX: 120,
  MEDIA_URL_MAX: 300000,
  HTML_CONTENT_MAX: 750000,
} as const;

export const BOOTSTRAPPED_OWNER_EMAIL = 'scottino2019@gmail.com';
