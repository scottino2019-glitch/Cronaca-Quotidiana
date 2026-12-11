const FORBIDDEN_TAGS = new Set([
  'SCRIPT',
  'IFRAME',
  'FRAME',
  'FRAMESET',
  'OBJECT',
  'EMBED',
  'APPLET',
  'BASE',
  'META',
  'FORM',
  'INPUT',
  'TEXTAREA',
  'SELECT',
  'OPTION',
  'BUTTON',
  'SVG',
  'MATH',
  'TEMPLATE',
  'SLOT',
  'PORTAL',
]);

const URL_ATTRS = new Set([
  'href',
  'src',
  'poster',
  'action',
  'formaction',
  'xlink:href',
]);

function isSafeHtmlUrl(raw: string, attrName: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;

  // Reject control chars or disguised schemes
  const normalized = trimmed.replace(/[\u0000-\u0020]+/g, '').toLowerCase();
  if (
    normalized.startsWith('javascript:') ||
    normalized.startsWith('vbscript:')
  ) {
    return false;
  }

  if (normalized.startsWith('data:')) {
    // Allow safe raster image and audio data URLs on media src attributes
    if (attrName === 'src' || attrName === 'poster') {
      return (
        /^data:image\/(png|jpeg|jpg|webp|gif|avif);base64,[a-z0-9+/=]+$/i.test(
          normalized,
        ) ||
        (attrName === 'src' &&
          /^data:audio\/(mpeg|mp3|ogg|wav|x-wav|webm|aac|mp4|x-m4a);base64,[a-z0-9+/=]+$/i.test(
            normalized,
          ))
      );
    }
    return false;
  }

  if (
    normalized.startsWith('#') ||
    normalized.startsWith('/') ||
    normalized.startsWith('./') ||
    normalized.startsWith('../')
  ) {
    return true;
  }

  if (
    normalized.startsWith('http://') ||
    normalized.startsWith('https://') ||
    (attrName === 'href' && normalized.startsWith('mailto:'))
  ) {
    return true;
  }

  return false;
}

function sanitizeStyleText(css: string): string {
  return css
    .replace(/<\/\s*style/gi, '')
    .replace(/@import\b[^;]*;?/gi, '')
    .replace(/expression\s*\([^)]*\)/gi, '')
    .replace(/javascript\s*:/gi, '')
    .replace(/vbscript\s*:/gi, '')
    .replace(/behavior\s*:[^;]*;?/gi, '');
}

function sanitizeInlineStyleValue(value: string): string {
  if (/javascript\s*:|vbscript\s*:|expression\s*\(|@import/i.test(value)) {
    return '';
  }
  return value;
}

function sanitizeElementTree(root: ParentNode): void {
  const elements = Array.from(root.querySelectorAll('*'));
  for (const el of elements) {
    const tag = el.tagName.toUpperCase();

    if (FORBIDDEN_TAGS.has(tag)) {
      el.remove();
      continue;
    }

    if (tag === 'LINK') {
      const rel = (el.getAttribute('rel') || '').toLowerCase();
      const href = el.getAttribute('href') || '';
      if (rel !== 'stylesheet' || !/^https?:\/\//i.test(href.trim())) {
        el.remove();
        continue;
      }
    }

    if (tag === 'STYLE') {
      el.textContent = sanitizeStyleText(el.textContent || '');
    }

    for (const attr of Array.from(el.attributes)) {
      const name = attr.name.toLowerCase();

      // Strip all inline JS event handlers
      if (name.startsWith('on') || name === 'srcdoc') {
        el.removeAttribute(attr.name);
        continue;
      }

      if (name === 'style') {
        const cleaned = sanitizeInlineStyleValue(attr.value);
        if (!cleaned) {
          el.removeAttribute(attr.name);
        } else {
          el.setAttribute('style', cleaned);
        }
        continue;
      }

      if (URL_ATTRS.has(name)) {
        if (!isSafeHtmlUrl(attr.value, name)) {
          el.removeAttribute(attr.name);
        }
      }
    }

    if (tag === 'A') {
      const href = el.getAttribute('href') || '';
      if (href && !href.startsWith('#')) {
        el.setAttribute('target', '_blank');
        el.setAttribute('rel', 'noopener noreferrer');
      }
    }
  }
}

export function sanitizeHtmlDocument(rawHtml: string): string {
  const trimmed = rawHtml.trim();
  if (!trimmed) return '';

  const parser = new DOMParser();
  const doc = parser.parseFromString(trimmed, 'text/html');

  sanitizeElementTree(doc.head);
  sanitizeElementTree(doc.body);

  const headHtml = doc.head.innerHTML;
  const bodyHtml = doc.body.innerHTML;
  const bodyStyle = sanitizeInlineStyleValue(
    doc.body.getAttribute('style') || '',
  ).replace(/[<>"']/g, '');
  const bodyClass = (doc.body.getAttribute('class') || '').replace(
    /[^a-zA-Z0-9_\-\s]/g,
    '',
  );

  return [
    '<!DOCTYPE html>',
    '<html lang="it">',
    '<head>',
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<style>html,body{margin:0;padding:0;}body{font-family:system-ui,-apple-system,sans-serif;line-height:1.6;color:#1c1917;background:#ffffff;padding:16px;box-sizing:border-box;}img{max-width:100%;height:auto;}</style>',
    headHtml,
    '</head>',
    `<body${bodyClass ? ` class="${bodyClass}"` : ''}${bodyStyle ? ` style="${bodyStyle}"` : ''}>`,
    bodyHtml,
    '</body>',
    '</html>',
  ].join('\n');
}

export function normalizeHtmlPageUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^(javascript|data|vbscript):/i.test(trimmed)) return '';
  if (trimmed.includes('..')) return '';

  if (trimmed.startsWith('/')) {
    return /^\/[a-zA-Z0-9_./-]+\.html?(\?[^#\s]*)?(#[^\s]*)?$/i.test(trimmed)
      ? trimmed
      : '';
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return '';
  }
  return '';
}

export function extractPlainTextFromHtml(rawHtml: string): string {
  if (!rawHtml.trim()) return '';
  const parser = new DOMParser();
  const doc = parser.parseFromString(rawHtml, 'text/html');
  for (const el of Array.from(doc.querySelectorAll('script, style'))) {
    el.remove();
  }
  return (doc.body.textContent || '').replace(/\s+/g, ' ').trim();
}
