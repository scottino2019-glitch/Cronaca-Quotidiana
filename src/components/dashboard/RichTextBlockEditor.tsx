import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  Bold,
  Eraser,
  Highlighter,
  Italic,
  Link2,
  Underline,
  Unlink,
} from 'lucide-react';
import {
  InlineNode,
  normalizeLinkUrl,
  parseInlineAst,
} from '../../lib/richText';

const HIGHLIGHT_BG = 'rgb(254, 240, 138)';

interface RichTextBlockEditorProps {
  value: string;
  onChange: (nextValue: string) => void;
  placeholder?: string;
  minHeightClass?: string;
  editorClassName?: string;
  align?: 'left' | 'justify' | 'center';
  onAlignChange?: (align: 'left' | 'justify' | 'center') => void;
  showAlignControls?: boolean;
  autoFocus?: boolean;
}

interface FormatState {
  bold: boolean;
  italic: boolean;
  underline: boolean;
  highlight: boolean;
  link: boolean;
}

function isNonTransparentBg(bg: string | null | undefined): boolean {
  if (!bg) return false;
  const clean = bg.replace(/\s+/g, '').toLowerCase();
  return (
    clean !== '' &&
    clean !== 'transparent' &&
    clean !== 'initial' &&
    clean !== 'inherit' &&
    clean !== 'rgba(0,0,0,0)' &&
    clean !== 'rgb(255,255,255)'
  );
}

function appendAstNodesToDom(parent: Node, nodes: InlineNode[]) {
  for (const node of nodes) {
    if (node.type === 'text') {
      parent.appendChild(document.createTextNode(node.text));
      continue;
    }
    let el: HTMLElement;
    if (node.type === 'bold') {
      el = document.createElement('strong');
    } else if (node.type === 'italic') {
      el = document.createElement('em');
    } else if (node.type === 'underline') {
      el = document.createElement('u');
    } else if (node.type === 'highlight') {
      el = document.createElement('span');
      el.setAttribute('data-rich-mark', 'true');
      el.style.backgroundColor = HIGHLIGHT_BG;
      el.style.color = '#0c0a09';
      el.style.padding = '0 2px';
    } else {
      const anchor = document.createElement('a');
      anchor.href = node.url;
      anchor.target = '_blank';
      anchor.rel = 'noopener noreferrer';
      el = anchor;
    }
    appendAstNodesToDom(el, node.children);
    parent.appendChild(el);
  }
}

function populateDomFromMarkup(root: HTMLElement, markup: string) {
  root.replaceChildren();
  if (!markup) return;

  const lines = markup.split('\n');
  lines.forEach((line, idx) => {
    if (idx > 0) {
      root.appendChild(document.createElement('br'));
    }
    if (line.length > 0) {
      const ast = parseInlineAst(line);
      appendAstNodesToDom(root, ast);
    } else if (idx === lines.length - 1 && lines.length > 1) {
      // Ensure a trailing empty line remains visible and focusable
      const emptyDiv = document.createElement('div');
      emptyDiv.appendChild(document.createElement('br'));
      root.appendChild(emptyDiv);
    }
  });
}

function wrapLinesWith(text: string, prefix: string, suffix: string): string {
  if (!text) return '';
  return text
    .split('\n')
    .map((segment) => (segment.length > 0 ? `${prefix}${segment}${suffix}` : ''))
    .join('\n');
}

function serializeChildNodes(parent: Node, isRoot: boolean): string {
  let out = '';
  const children = Array.from(parent.childNodes);

  for (let i = 0; i < children.length; i++) {
    const child = children[i];

    if (child.nodeType === Node.TEXT_NODE) {
      const raw = (child.textContent || '')
        .replace(/\u200B/g, '')
        .replace(/\u00A0/g, ' ');
      out += raw;
      continue;
    }

    if (child.nodeType !== Node.ELEMENT_NODE) continue;
    const el = child as HTMLElement;
    const tag = el.tagName;

    if (tag === 'BR') {
      // Ignore browser's placeholder <br> inside an otherwise empty block/root
      const isSoleEmptyChild =
        children.length === 1 && !(parent.textContent || '').replace(/\u200B/g, '');
      if (isSoleEmptyChild) {
        continue;
      }
      // If <br> is the very last node of root immediately after a DIV block, ignore duplicate sentinel
      if (
        isRoot &&
        i === children.length - 1 &&
        i > 0 &&
        children[i - 1].nodeType === Node.ELEMENT_NODE &&
        ['DIV', 'P'].includes((children[i - 1] as HTMLElement).tagName)
      ) {
        continue;
      }
      out += '\n';
      continue;
    }

    if (tag === 'DIV' || tag === 'P' || tag === 'LI') {
      if (i > 0) {
        out += '\n';
      }
      out += serializeChildNodes(el, false);
      continue;
    }

    let inner = serializeChildNodes(el, false);
    if (!inner) continue;

    if (tag === 'A') {
      const safeUrl = normalizeLinkUrl(el.getAttribute('href') || '');
      if (safeUrl) {
        inner = inner
          .split('\n')
          .map((seg) => (seg.trim() ? `[${seg}](${safeUrl})` : seg))
          .join('\n');
      }
      out += inner;
      continue;
    }

    const style = el.style;
    const isBold =
      tag === 'STRONG' ||
      tag === 'B' ||
      style.fontWeight === 'bold' ||
      Number(style.fontWeight) >= 600;
    const isItalic =
      tag === 'EM' || tag === 'I' || style.fontStyle === 'italic';
    const isUnderline =
      tag === 'U' ||
      style.textDecoration.includes('underline') ||
      style.textDecorationLine.includes('underline');
    const isHighlight =
      tag === 'MARK' ||
      el.getAttribute('data-rich-mark') === 'true' ||
      isNonTransparentBg(style.backgroundColor);

    // Apply inner-to-outer so nested markers stay unambiguous
    if (isItalic) inner = wrapLinesWith(inner, '*', '*');
    if (isBold) inner = wrapLinesWith(inner, '**', '**');
    if (isUnderline) inner = wrapLinesWith(inner, '__', '__');
    if (isHighlight) inner = wrapLinesWith(inner, '==', '==');

    out += inner;
  }

  return out;
}

function serializeDomToMarkup(root: HTMLElement): string {
  const result = serializeChildNodes(root, true);
  if (!result.replace(/\n/g, '').trim() && result.length <= 1) {
    return result.includes('\n') ? '' : result;
  }
  return result;
}

function getClosestAnchor(node: Node | null, root: HTMLElement): HTMLAnchorElement | null {
  let curr: Node | null = node;
  while (curr && curr !== root) {
    if (curr instanceof HTMLAnchorElement) return curr;
    curr = curr.parentNode;
  }
  return null;
}

function isNodeHighlighted(node: Node | null, root: HTMLElement): boolean {
  let curr: Node | null = node;
  while (curr && curr !== root) {
    if (curr instanceof HTMLElement) {
      if (
        curr.tagName === 'MARK' ||
        curr.getAttribute('data-rich-mark') === 'true' ||
        isNonTransparentBg(curr.style.backgroundColor)
      ) {
        return true;
      }
    }
    curr = curr.parentNode;
  }
  return false;
}

function unwrapElement(el: HTMLElement) {
  const parent = el.parentNode;
  if (!parent) return;
  while (el.firstChild) {
    parent.insertBefore(el.firstChild, el);
  }
  parent.removeChild(el);
}

export const RichTextBlockEditor = React.memo(function RichTextBlockEditor({
  value,
  onChange,
  placeholder = 'Scrivi qui il testo...',
  minHeightClass = 'min-h-[140px]',
  editorClassName = 'prose-editorial text-base text-neutral-900 leading-relaxed',
  align = 'left',
  onAlignChange,
  showAlignControls = false,
  autoFocus = false,
}: RichTextBlockEditorProps) {
  const editorRef = useRef<HTMLDivElement | null>(null);
  const savedRangeRef = useRef<Range | null>(null);
  const lastSyncedValueRef = useRef<string>(value);
  const linkUrlInputRef = useRef<HTMLInputElement | null>(null);

  const [isFocused, setIsFocused] = useState(false);
  const [formatState, setFormatState] = useState<FormatState>({
    bold: false,
    italic: false,
    underline: false,
    highlight: false,
    link: false,
  });

  const [linkPopoverOpen, setLinkPopoverOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState('');
  const [linkLabel, setLinkLabel] = useState('');
  const [hasSelectionForLink, setHasSelectionForLink] = useState(false);
  const [editingAnchor, setEditingAnchor] = useState<HTMLAnchorElement | null>(null);

  const saveCurrentRange = useCallback(() => {
    const el = editorRef.current;
    const sel = window.getSelection();
    if (!el || !sel || sel.rangeCount === 0) return;
    const range = sel.getRangeAt(0);
    if (el.contains(range.commonAncestorContainer)) {
      savedRangeRef.current = range.cloneRange();
    }
  }, []);

  const refreshFormatState = useCallback(() => {
    const el = editorRef.current;
    if (!el) return;
    const sel = window.getSelection();
    const anchorNode = sel && sel.rangeCount > 0 ? sel.anchorNode : null;
    const insideEditor = Boolean(anchorNode && el.contains(anchorNode));

    if (!insideEditor) {
      setFormatState({
        bold: false,
        italic: false,
        underline: false,
        highlight: false,
        link: false,
      });
      return;
    }

    let bold = false;
    let italic = false;
    let underline = false;
    try {
      bold = document.queryCommandState('bold');
      italic = document.queryCommandState('italic');
      underline = document.queryCommandState('underline');
    } catch {
      // Ignore browser command state errors
    }

    const highlight = isNodeHighlighted(anchorNode, el);
    const link = Boolean(getClosestAnchor(anchorNode, el));

    setFormatState({ bold, italic, underline, highlight, link });
  }, []);

  const syncValueFromDom = useCallback(() => {
    const el = editorRef.current;
    if (!el) return;
    const next = serializeDomToMarkup(el);
    lastSyncedValueRef.current = next;
    onChange(next);
  }, [onChange]);

  // Initial mount population
  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    populateDomFromMarkup(el, value);
    lastSyncedValueRef.current = value;

    if (autoFocus) {
      el.focus({ preventScroll: true });
      const range = document.createRange();
      range.selectNodeContents(el);
      range.collapse(false);
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(range);
      savedRangeRef.current = range.cloneRange();
    }
    // Only run on mount; external updates handled below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync external prop changes only when editor is NOT actively focused by the user
  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    if (value === lastSyncedValueRef.current) return;
    if (document.activeElement === el) return;
    populateDomFromMarkup(el, value);
    lastSyncedValueRef.current = value;
  }, [value]);

  // Keep saved range & toolbar active states updated while cursor moves inside this editor
  useEffect(() => {
    const handleSelectionChange = () => {
      const el = editorRef.current;
      if (!el || document.activeElement !== el) return;
      saveCurrentRange();
      refreshFormatState();
    };
    document.addEventListener('selectionchange', handleSelectionChange);
    return () => {
      document.removeEventListener('selectionchange', handleSelectionChange);
    };
  }, [refreshFormatState, saveCurrentRange]);

  const ensureEditorSelection = useCallback(() => {
    const el = editorRef.current;
    if (!el) return;
    if (document.activeElement !== el) {
      el.focus({ preventScroll: true });
    }
    const sel = window.getSelection();
    if (!sel) return;

    const currentValid =
      sel.rangeCount > 0 &&
      el.contains(sel.getRangeAt(0).commonAncestorContainer);

    if (!currentValid) {
      if (
        savedRangeRef.current &&
        el.contains(savedRangeRef.current.commonAncestorContainer)
      ) {
        sel.removeAllRanges();
        sel.addRange(savedRangeRef.current);
      } else {
        const range = document.createRange();
        range.selectNodeContents(el);
        range.collapse(false);
        sel.removeAllRanges();
        sel.addRange(range);
        savedRangeRef.current = range.cloneRange();
      }
    }
  }, []);

  const applyExecFormat = (cmd: 'bold' | 'italic' | 'underline') => {
    ensureEditorSelection();
    try {
      document.execCommand('styleWithCSS', false, 'false');
    } catch {
      // Ignore if unsupported
    }
    document.execCommand(cmd, false);
    saveCurrentRange();
    syncValueFromDom();
    refreshFormatState();
  };

  const toggleHighlight = () => {
    const el = editorRef.current;
    if (!el) return;
    ensureEditorSelection();

    const sel = window.getSelection();
    const anchorNode = sel && sel.rangeCount > 0 ? sel.anchorNode : null;
    const currentlyHighlighted = isNodeHighlighted(anchorNode, el);

    try {
      document.execCommand('styleWithCSS', false, 'true');
    } catch {
      // Ignore if unsupported
    }

    if (currentlyHighlighted) {
      document.execCommand('hiliteColor', false, 'transparent');
      if (sel && sel.rangeCount > 0) {
        const range = sel.getRangeAt(0);
        // Unwrap any legacy <mark> if browser left it intact
        let node: Node | null = range.commonAncestorContainer;
        while (node && node !== el) {
          if (
            node instanceof HTMLElement &&
            (node.tagName === 'MARK' ||
              node.getAttribute('data-rich-mark') === 'true')
          ) {
            unwrapElement(node);
            break;
          }
          node = node.parentNode;
        }
      }
    } else {
      document.execCommand('hiliteColor', false, HIGHLIGHT_BG);
    }

    saveCurrentRange();
    syncValueFromDom();
    refreshFormatState();
  };

  const clearFormatting = () => {
    const el = editorRef.current;
    if (!el) return;
    ensureEditorSelection();
    document.execCommand('removeFormat', false);
    document.execCommand('unlink', false);
    // Clean any <mark> or data-rich-mark spans inside selection
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0) {
      const range = sel.getRangeAt(0);
      const marks = Array.from(
        el.querySelectorAll('mark, span[data-rich-mark="true"]'),
      ) as HTMLElement[];
      for (const mk of marks) {
        if (range.intersectsNode(mk)) {
          unwrapElement(mk);
        }
      }
    }
    saveCurrentRange();
    syncValueFromDom();
    refreshFormatState();
  };

  const openLinkPopover = () => {
    const el = editorRef.current;
    if (!el) return;
    ensureEditorSelection();

    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return;

    const range = sel.getRangeAt(0);
    savedRangeRef.current = range.cloneRange();

    const anchor = getClosestAnchor(range.commonAncestorContainer, el);
    const selected = range.toString();

    setEditingAnchor(anchor);
    setHasSelectionForLink(Boolean(selected.trim()) || Boolean(anchor));
    setLinkUrl(anchor?.getAttribute('href') || '');
    setLinkLabel(anchor ? anchor.textContent || '' : selected);
    setLinkPopoverOpen(true);

    requestAnimationFrame(() => {
      linkUrlInputRef.current?.focus();
    });
  };

  const restoreSavedSelectionAndFocus = () => {
    const el = editorRef.current;
    if (!el) return;
    el.focus({ preventScroll: true });
    const sel = window.getSelection();
    if (
      sel &&
      savedRangeRef.current &&
      el.contains(savedRangeRef.current.commonAncestorContainer)
    ) {
      sel.removeAllRanges();
      sel.addRange(savedRangeRef.current);
    }
  };

  const handleApplyLink = () => {
    const el = editorRef.current;
    if (!el) return;
    const safeUrl = normalizeLinkUrl(linkUrl);
    if (!safeUrl) {
      setLinkPopoverOpen(false);
      restoreSavedSelectionAndFocus();
      return;
    }

    if (editingAnchor && el.contains(editingAnchor)) {
      editingAnchor.setAttribute('href', safeUrl);
      if (linkLabel.trim() && editingAnchor.textContent !== linkLabel.trim()) {
        editingAnchor.textContent = linkLabel.trim();
      }
      setLinkPopoverOpen(false);
      setEditingAnchor(null);
      restoreSavedSelectionAndFocus();
      syncValueFromDom();
      refreshFormatState();
      return;
    }

    restoreSavedSelectionAndFocus();
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0) {
      const range = sel.getRangeAt(0);
      if (!range.collapsed) {
        document.execCommand('createLink', false, safeUrl);
        const anchorAfter = getClosestAnchor(sel.anchorNode, el);
        if (anchorAfter) {
          anchorAfter.target = '_blank';
          anchorAfter.rel = 'noopener noreferrer';
        }
      } else {
        const anchor = document.createElement('a');
        anchor.href = safeUrl;
        anchor.target = '_blank';
        anchor.rel = 'noopener noreferrer';
        anchor.textContent = linkLabel.trim() || safeUrl;
        range.insertNode(anchor);
        const trailingSpace = document.createTextNode(' ');
        anchor.after(trailingSpace);
        const nextRange = document.createRange();
        nextRange.setStartAfter(trailingSpace);
        nextRange.collapse(true);
        sel.removeAllRanges();
        sel.addRange(nextRange);
        savedRangeRef.current = nextRange.cloneRange();
      }
    }

    setLinkPopoverOpen(false);
    setEditingAnchor(null);
    syncValueFromDom();
    refreshFormatState();
  };

  const handleRemoveLink = () => {
    const el = editorRef.current;
    if (!el) return;
    if (editingAnchor && el.contains(editingAnchor)) {
      unwrapElement(editingAnchor);
      setEditingAnchor(null);
      setLinkPopoverOpen(false);
      restoreSavedSelectionAndFocus();
      syncValueFromDom();
      refreshFormatState();
      return;
    }
    restoreSavedSelectionAndFocus();
    document.execCommand('unlink', false);
    setLinkPopoverOpen(false);
    syncValueFromDom();
    refreshFormatState();
  };

  const handleCancelLink = () => {
    setLinkPopoverOpen(false);
    setEditingAnchor(null);
    restoreSavedSelectionAndFocus();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const isMod = e.ctrlKey || e.metaKey;
    if (!isMod) return;
    const key = e.key.toLowerCase();
    if (key === 'b') {
      e.preventDefault();
      applyExecFormat('bold');
    } else if (key === 'i') {
      e.preventDefault();
      applyExecFormat('italic');
    } else if (key === 'u') {
      e.preventDefault();
      applyExecFormat('underline');
    } else if (key === 'k') {
      e.preventDefault();
      openLinkPopover();
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    e.preventDefault();
    const plain = e.clipboardData.getData('text/plain');
    if (!plain) return;
    if (!document.execCommand('insertText', false, plain)) {
      const sel = window.getSelection();
      if (sel && sel.rangeCount > 0) {
        const range = sel.getRangeAt(0);
        range.deleteContents();
        const textNode = document.createTextNode(plain);
        range.insertNode(textNode);
        range.setStartAfter(textNode);
        range.collapse(true);
        sel.removeAllRanges();
        sel.addRange(range);
      }
    }
    saveCurrentRange();
    syncValueFromDom();
  };

  const alignClass =
    align === 'justify'
      ? 'text-justify'
      : align === 'center'
        ? 'text-center'
        : 'text-left';

  const toolbarBtnClass = (active: boolean) =>
    `p-1.5 border transition-colors ${
      active
        ? 'bg-neutral-900 text-white border-neutral-900'
        : 'border-neutral-200 text-neutral-700 hover:bg-neutral-100'
    }`;

  return (
    <div className="space-y-2.5">
      {/* Formatting Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-neutral-100">
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => applyExecFormat('bold')}
            title="Grassetto (Ctrl+B)"
            className={toolbarBtnClass(formatState.bold)}
          >
            <Bold className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => applyExecFormat('italic')}
            title="Corsivo (Ctrl+I)"
            className={toolbarBtnClass(formatState.italic)}
          >
            <Italic className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => applyExecFormat('underline')}
            title="Sottolineato (Ctrl+U)"
            className={toolbarBtnClass(formatState.underline)}
          >
            <Underline className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={toggleHighlight}
            title="Evidenzia testo"
            className={toolbarBtnClass(formatState.highlight)}
          >
            <Highlighter className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={openLinkPopover}
            title="Inserisci o modifica link (Ctrl+K)"
            className={toolbarBtnClass(formatState.link || linkPopoverOpen)}
          >
            <Link2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={clearFormatting}
            title="Rimuovi formattazione dalla selezione"
            className={toolbarBtnClass(false)}
          >
            <Eraser className="w-3.5 h-3.5" />
          </button>
        </div>

        {showAlignControls && onAlignChange && (
          <div className="flex items-center gap-1">
            {(
              [
                { id: 'left', icon: AlignLeft, label: 'Sinistra' },
                { id: 'justify', icon: AlignJustify, label: 'Giustificato' },
                { id: 'center', icon: AlignCenter, label: 'Centrato' },
              ] as const
            ).map((al) => {
              const Icon = al.icon;
              const active = align === al.id;
              return (
                <button
                  key={al.id}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    onAlignChange(al.id);
                    requestAnimationFrame(() => {
                      restoreSavedSelectionAndFocus();
                    });
                  }}
                  title={`Allineamento ${al.label}`}
                  className={toolbarBtnClass(active)}
                >
                  <Icon className="w-3.5 h-3.5" />
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Inline Link Popover (no browser prompt) */}
      {linkPopoverOpen && (
        <div className="bg-neutral-50 border border-neutral-300 p-3 flex flex-wrap items-center gap-2">
          {!hasSelectionForLink && (
            <input
              type="text"
              value={linkLabel}
              onChange={(e) => setLinkLabel(e.target.value)}
              placeholder="Testo del link (opzionale)"
              className="px-2.5 py-1.5 border border-neutral-300 bg-white text-xs text-neutral-900 min-w-[160px] focus:outline-none focus:border-neutral-900"
            />
          )}
          <input
            ref={linkUrlInputRef}
            type="url"
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleApplyLink();
              } else if (e.key === 'Escape') {
                e.preventDefault();
                handleCancelLink();
              }
            }}
            placeholder="https://esempio.it/articolo"
            className="flex-1 min-w-[200px] px-2.5 py-1.5 border border-neutral-300 bg-white text-xs text-neutral-900 focus:outline-none focus:border-neutral-900"
          />
          <button
            type="button"
            onClick={handleApplyLink}
            className="px-3 py-1.5 bg-neutral-900 text-white text-xs font-medium hover:bg-neutral-800"
          >
            Applica link
          </button>
          {editingAnchor && (
            <button
              type="button"
              onClick={handleRemoveLink}
              title="Rimuovi link"
              className="px-2.5 py-1.5 border border-red-200 text-red-700 text-xs hover:bg-red-50 inline-flex items-center gap-1"
            >
              <Unlink className="w-3.5 h-3.5" />
              Scollega
            </button>
          )}
          <button
            type="button"
            onClick={handleCancelLink}
            className="px-2.5 py-1.5 text-xs text-neutral-600 hover:text-neutral-900"
          >
            Annulla
          </button>
        </div>
      )}

      {/* Rich Editable Surface */}
      <div
        className={`relative border transition-colors ${
          isFocused
            ? 'border-neutral-900 bg-white'
            : 'border-neutral-200 bg-neutral-50/30 hover:border-neutral-300'
        }`}
      >
        {!value && (
          <div
            aria-hidden="true"
            className={`pointer-events-none select-none absolute inset-0 px-3.5 py-3 ${editorClassName} ${alignClass} text-neutral-400`}
          >
            {placeholder}
          </div>
        )}

        <div
          ref={editorRef}
          data-rich-editor="true"
          contentEditable
          suppressContentEditableWarning
          role="textbox"
          aria-multiline="true"
          onFocus={() => {
            setIsFocused(true);
            refreshFormatState();
          }}
          onBlur={() => {
            setIsFocused(false);
            saveCurrentRange();
            syncValueFromDom();
          }}
          onInput={() => {
            saveCurrentRange();
            syncValueFromDom();
            refreshFormatState();
          }}
          onKeyUp={() => {
            saveCurrentRange();
            refreshFormatState();
          }}
          onMouseUp={() => {
            saveCurrentRange();
            refreshFormatState();
          }}
          onKeyDown={handleKeyDown}
          onPaste={handlePaste}
          onClick={(e) => {
            if ((e.target as HTMLElement).closest('a')) {
              e.preventDefault();
            }
          }}
          className={`relative z-10 w-full px-3.5 py-3 focus:outline-none ${minHeightClass} ${editorClassName} ${alignClass} [&_a]:underline [&_a]:text-red-800 [&_a]:underline-offset-2`}
        />
      </div>
    </div>
  );
});
