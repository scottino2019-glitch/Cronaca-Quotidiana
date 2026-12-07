import React from 'react';

export type InlineNode =
  | { type: 'text'; text: string }
  | { type: 'bold'; children: InlineNode[] }
  | { type: 'italic'; children: InlineNode[] }
  | { type: 'underline'; children: InlineNode[] }
  | { type: 'highlight'; children: InlineNode[] }
  | { type: 'link'; url: string; children: InlineNode[] };

export function normalizeLinkUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^(javascript|data|vbscript):/i.test(trimmed)) return '';
  if (/^(https?:\/\/|mailto:|\/)/i.test(trimmed)) {
    return trimmed;
  }
  return `https://${trimmed}`;
}

function findClosingDoubleMarker(
  input: string,
  marker: '**' | '__' | '==',
  fromIndex: number,
  lineEnd: number,
): number {
  const idx = input.indexOf(marker, fromIndex);
  if (idx === -1 || idx >= lineEnd) return -1;
  // Handle *** closing where bold wraps an italic tail: **text *italic***
  const markerChar = marker[0];
  if (
    idx + 2 < lineEnd &&
    input[idx + 2] === markerChar &&
    idx + 1 < lineEnd
  ) {
    return idx + 1;
  }
  return idx;
}

function findClosingSingleItalic(
  input: string,
  fromIndex: number,
  lineEnd: number,
): number {
  let j = fromIndex;
  while (j < lineEnd) {
    if (input.startsWith('***', j)) {
      // Triple star closes both inner bold and outer italic
      return j + 2;
    }
    if (input.startsWith('**', j)) {
      const closeBold = input.indexOf('**', j + 2);
      if (closeBold !== -1 && closeBold < lineEnd) {
        j = closeBold + 2;
        continue;
      }
      j += 2;
      continue;
    }
    if (input[j] === '*') {
      return j;
    }
    j += 1;
  }
  return -1;
}

export function parseInlineAst(input: string, depth = 0): InlineNode[] {
  if (!input) return [];
  if (depth > 5) return [{ type: 'text', text: input }];

  const nodes: InlineNode[] = [];
  let plainBuf = '';
  let i = 0;

  const flushPlain = () => {
    if (plainBuf) {
      nodes.push({ type: 'text', text: plainBuf });
      plainBuf = '';
    }
  };

  while (i < input.length) {
    const nlIdx = input.indexOf('\n', i);
    const lineEnd = nlIdx === -1 ? input.length : nlIdx;

    // 1. Link: [label](url)
    if (input[i] === '[') {
      const slice = input.slice(i, lineEnd);
      const linkMatch = slice.match(
        /^\[([^\]]+)\]\(((?:https?:\/\/|mailto:|\/)[^\s)]+)\)/,
      );
      if (linkMatch) {
        const safeUrl = normalizeLinkUrl(linkMatch[2]);
        if (safeUrl) {
          flushPlain();
          nodes.push({
            type: 'link',
            url: safeUrl,
            children: parseInlineAst(linkMatch[1], depth + 1),
          });
          i += linkMatch[0].length;
          continue;
        }
      }
    }

    // 2. Bold + Italic: ***text***
    if (input.startsWith('***', i)) {
      const closeIdx = input.indexOf('***', i + 3);
      if (closeIdx !== -1 && closeIdx < lineEnd && closeIdx > i + 3) {
        const inner = input.slice(i + 3, closeIdx);
        if (inner.trim().length > 0) {
          flushPlain();
          nodes.push({
            type: 'bold',
            children: [
              {
                type: 'italic',
                children: parseInlineAst(inner, depth + 1),
              },
            ],
          });
          i = closeIdx + 3;
          continue;
        }
      }
    }

    // 3. Bold: **text**
    if (input.startsWith('**', i)) {
      const closeIdx = findClosingDoubleMarker(input, '**', i + 2, lineEnd);
      if (closeIdx !== -1 && closeIdx > i + 2) {
        const inner = input.slice(i + 2, closeIdx);
        if (inner.trim().length > 0) {
          flushPlain();
          nodes.push({
            type: 'bold',
            children: parseInlineAst(inner, depth + 1),
          });
          i = closeIdx + 2;
          continue;
        }
      }
    }

    // 4. Underline: __text__
    if (input.startsWith('__', i)) {
      const closeIdx = findClosingDoubleMarker(input, '__', i + 2, lineEnd);
      if (closeIdx !== -1 && closeIdx > i + 2) {
        const inner = input.slice(i + 2, closeIdx);
        if (inner.trim().length > 0) {
          flushPlain();
          nodes.push({
            type: 'underline',
            children: parseInlineAst(inner, depth + 1),
          });
          i = closeIdx + 2;
          continue;
        }
      }
    }

    // 5. Highlight: ==text==
    if (input.startsWith('==', i)) {
      const closeIdx = findClosingDoubleMarker(input, '==', i + 2, lineEnd);
      if (closeIdx !== -1 && closeIdx > i + 2) {
        const inner = input.slice(i + 2, closeIdx);
        if (inner.trim().length > 0) {
          flushPlain();
          nodes.push({
            type: 'highlight',
            children: parseInlineAst(inner, depth + 1),
          });
          i = closeIdx + 2;
          continue;
        }
      }
    }

    // 6. Italic: *text*
    if (input[i] === '*' && !input.startsWith('**', i)) {
      const closeIdx = findClosingSingleItalic(input, i + 1, lineEnd);
      if (closeIdx !== -1 && closeIdx > i + 1) {
        const inner = input.slice(i + 1, closeIdx);
        if (inner.trim().length > 0) {
          flushPlain();
          nodes.push({
            type: 'italic',
            children: parseInlineAst(inner, depth + 1),
          });
          i = closeIdx + 1;
          continue;
        }
      }
    }

    plainBuf += input[i];
    i += 1;
  }

  flushPlain();
  return nodes;
}

function renderAstNodes(nodes: InlineNode[], prefix: string): React.ReactNode[] {
  return nodes.map((node, idx) => {
    const key = `${prefix}_${idx}`;
    switch (node.type) {
      case 'text':
        return <React.Fragment key={key}>{node.text}</React.Fragment>;
      case 'bold':
        return (
          <strong key={key} className="font-semibold">
            {renderAstNodes(node.children, key)}
          </strong>
        );
      case 'italic':
        return (
          <em key={key} className="italic">
            {renderAstNodes(node.children, key)}
          </em>
        );
      case 'underline':
        return (
          <u key={key} className="underline underline-offset-2">
            {renderAstNodes(node.children, key)}
          </u>
        );
      case 'highlight':
        return (
          <mark
            key={key}
            className="bg-amber-200/80 text-stone-950 px-1 rounded-xs"
          >
            {renderAstNodes(node.children, key)}
          </mark>
        );
      case 'link':
        return (
          <a
            key={key}
            href={node.url}
            target="_blank"
            rel="noopener noreferrer"
            className="underline decoration-red-800/70 underline-offset-4 hover:text-red-800 transition-colors"
          >
            {renderAstNodes(node.children, key)}
          </a>
        );
    }
  });
}

export function renderInlineRichText(text: string): React.ReactNode[] {
  if (!text) return [];
  const ast = parseInlineAst(text);
  return renderAstNodes(ast, 'rt');
}
