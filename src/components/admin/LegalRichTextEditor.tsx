import React, { useRef, useState } from 'react';
import {
  Bold,
  Eye,
  Heading2,
  Heading3,
  Italic,
  Link2,
  List,
  ListOrdered,
  Pencil,
  Table2,
  Underline,
} from 'lucide-react';
import { isSafeLegalHref, sanitizeLegalHtml } from '../../utils/legalHtmlSanitizer';
import { LegalDocumentRenderer } from '../common/LegalDocumentRenderer';

interface LegalRichTextEditorProps {
  value: string;
  onChange: (nextHtml: string) => void;
  disabled?: boolean;
}

export const LegalRichTextEditor: React.FC<LegalRichTextEditorProps> = ({
  value,
  onChange,
  disabled = false,
}) => {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [mode, setMode] = useState<'edit' | 'split' | 'preview'>('split');

  // Inline hyperlink popover (no window.prompt)
  const [showLinkBox, setShowLinkBox] = useState(false);
  const [linkLabel, setLinkLabel] = useState('');
  const [linkUrl, setLinkUrl] = useState('https://');
  const [linkError, setLinkError] = useState('');

  // Inline table builder popover
  const [showTableBox, setShowTableBox] = useState(false);
  const [tableRows, setTableRows] = useState(3);
  const [tableCols, setTableCols] = useState(3);

  const insertAroundSelection = (before: string, after: string, fallbackText: string) => {
    if (disabled) return;
    const el = textareaRef.current;
    if (!el) {
      onChange(`${value}\n${before}${fallbackText}${after}`);
      return;
    }
    const start = el.selectionStart ?? value.length;
    const end = el.selectionEnd ?? value.length;
    const selected = value.slice(start, end) || fallbackText;
    const updated = `${value.slice(0, start)}${before}${selected}${after}${value.slice(end)}`;
    onChange(updated);
    requestAnimationFrame(() => {
      el.focus();
      const cursor = start + before.length + selected.length + after.length;
      el.setSelectionRange(cursor, cursor);
    });
  };

  const handleInsertList = (ordered: boolean) => {
    const tag = ordered ? 'ol' : 'ul';
    const el = textareaRef.current;
    const start = el?.selectionStart ?? value.length;
    const end = el?.selectionEnd ?? value.length;
    const selected = value.slice(start, end).trim();
    const items = selected
      ? selected
          .split(/\r?\n/)
          .map((line) => line.trim())
          .filter(Boolean)
          .map((line) => `  <li>${line}</li>`)
          .join('\n')
      : '  <li>First clause item</li>\n  <li>Second clause item</li>';
    const snippet = `\n<${tag}>\n${items}\n</${tag}>\n`;
    const updated = `${value.slice(0, start)}${snippet}${value.slice(end)}`;
    onChange(updated);
  };

  const handleConfirmLink = () => {
    const trimmedUrl = linkUrl.trim();
    if (!isSafeLegalHref(trimmedUrl)) {
      setLinkError('Enter a valid https://, http://, mailto:, or tel: link.');
      return;
    }
    const label = linkLabel.trim() || trimmedUrl;
    insertAroundSelection(`<a href="${trimmedUrl}">`, '</a>', label);
    setLinkError('');
    setLinkLabel('');
    setLinkUrl('https://');
    setShowLinkBox(false);
  };

  const handleConfirmTable = () => {
    const rCount = Math.min(12, Math.max(1, Number(tableRows) || 2));
    const cCount = Math.min(8, Math.max(1, Number(tableCols) || 2));
    const headCells = Array.from({ length: cCount }, (_, i) => `      <th>Column ${i + 1}</th>`).join('\n');
    const bodyRows = Array.from({ length: rCount }, (_, rIdx) => {
      const tds = Array.from(
        { length: cCount },
        (_, cIdx) => `      <td>Row ${rIdx + 1} Col ${cIdx + 1}</td>`
      ).join('\n');
      return `    <tr>\n${tds}\n    </tr>`;
    }).join('\n');

    const snippet = `\n<table>\n  <thead>\n    <tr>\n${headCells}\n    </tr>\n  </thead>\n  <tbody>\n${bodyRows}\n  </tbody>\n</table>\n`;
    insertAroundSelection('', snippet, '');
    setShowTableBox(false);
  };

  return (
    <div className="border border-slate-300 rounded-xl overflow-hidden bg-white">
      {/* Formatting Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-slate-50 border-b border-slate-200">
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            disabled={disabled}
            onClick={() => insertAroundSelection('<h2>', '</h2>\n', 'Section Heading')}
            title="Heading 2"
            className="p-1.5 rounded-md text-slate-700 hover:bg-slate-200 disabled:opacity-40"
          >
            <Heading2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => insertAroundSelection('<h3>', '</h3>\n', 'Subheading')}
            title="Subheading (H3)"
            className="p-1.5 rounded-md text-slate-700 hover:bg-slate-200 disabled:opacity-40"
          >
            <Heading3 className="w-4 h-4" />
          </button>
          <span className="w-px h-4 bg-slate-300 mx-0.5" />
          <button
            type="button"
            disabled={disabled}
            onClick={() => insertAroundSelection('<strong>', '</strong>', 'bold text')}
            title="Bold"
            className="p-1.5 rounded-md text-slate-700 hover:bg-slate-200 disabled:opacity-40"
          >
            <Bold className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => insertAroundSelection('<em>', '</em>', 'italic text')}
            title="Italic"
            className="p-1.5 rounded-md text-slate-700 hover:bg-slate-200 disabled:opacity-40"
          >
            <Italic className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => insertAroundSelection('<u>', '</u>', 'underlined text')}
            title="Underline"
            className="p-1.5 rounded-md text-slate-700 hover:bg-slate-200 disabled:opacity-40"
          >
            <Underline className="w-4 h-4" />
          </button>
          <span className="w-px h-4 bg-slate-300 mx-0.5" />
          <button
            type="button"
            disabled={disabled}
            onClick={() => handleInsertList(false)}
            title="Bullet List"
            className="p-1.5 rounded-md text-slate-700 hover:bg-slate-200 disabled:opacity-40"
          >
            <List className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => handleInsertList(true)}
            title="Numbered List"
            className="p-1.5 rounded-md text-slate-700 hover:bg-slate-200 disabled:opacity-40"
          >
            <ListOrdered className="w-4 h-4" />
          </button>
          <span className="w-px h-4 bg-slate-300 mx-0.5" />
          <button
            type="button"
            disabled={disabled}
            onClick={() => {
              setShowTableBox(false);
              setShowLinkBox((prev) => !prev);
            }}
            title="Insert Hyperlink"
            className={`p-1.5 rounded-md disabled:opacity-40 ${
              showLinkBox ? 'bg-blue-100 text-blue-700' : 'text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Link2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => {
              setShowLinkBox(false);
              setShowTableBox((prev) => !prev);
            }}
            title="Insert Table"
            className={`p-1.5 rounded-md disabled:opacity-40 ${
              showTableBox ? 'bg-blue-100 text-blue-700' : 'text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Table2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => insertAroundSelection('<p>', '</p>\n', 'Paragraph text here.')}
            title="Insert Paragraph"
            className="px-2 py-1 rounded-md text-[11px] font-bold text-slate-700 hover:bg-slate-200 disabled:opacity-40"
          >
            P
          </button>
        </div>

        <div className="flex items-center gap-1 bg-white border border-slate-200 rounded-lg p-0.5 text-[11px]">
          <button
            type="button"
            onClick={() => setMode('edit')}
            className={`px-2 py-1 rounded-md font-semibold flex items-center gap-1 ${
              mode === 'edit' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Pencil className="w-3 h-3" /> Edit
          </button>
          <button
            type="button"
            onClick={() => setMode('split')}
            className={`px-2 py-1 rounded-md font-semibold hidden md:inline-flex items-center gap-1 ${
              mode === 'split' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Split
          </button>
          <button
            type="button"
            onClick={() => setMode('preview')}
            className={`px-2 py-1 rounded-md font-semibold flex items-center gap-1 ${
              mode === 'preview' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Eye className="w-3 h-3" /> Preview
          </button>
        </div>
      </div>

      {/* Inline Hyperlink Builder */}
      {showLinkBox && !disabled && (
        <div className="px-3 py-2.5 bg-blue-50/70 border-b border-blue-200 flex flex-wrap items-end gap-2 text-xs">
          <div className="flex-1 min-w-[140px]">
            <label className="block text-[11px] font-semibold text-slate-700 mb-0.5">
              Link Text
            </label>
            <input
              type="text"
              value={linkLabel}
              onChange={(e) => setLinkLabel(e.target.value)}
              placeholder="e.g. Consumer Helpline Portal"
              className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
            />
          </div>
          <div className="flex-1 min-w-[180px]">
            <label className="block text-[11px] font-semibold text-slate-700 mb-0.5">
              URL (https://, mailto:, tel:)
            </label>
            <input
              type="text"
              value={linkUrl}
              onChange={(e) => {
                setLinkUrl(e.target.value);
                setLinkError('');
              }}
              placeholder="https://example.com"
              className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white font-mono"
            />
          </div>
          <button
            type="button"
            onClick={handleConfirmLink}
            className="px-3 py-1.5 bg-blue-700 text-white font-bold rounded-lg hover:bg-blue-800"
          >
            Insert Link
          </button>
          <button
            type="button"
            onClick={() => setShowLinkBox(false)}
            className="px-2.5 py-1.5 bg-white border border-slate-300 text-slate-600 rounded-lg"
          >
            Cancel
          </button>
          {linkError && <p className="w-full text-[11px] text-rose-600 font-semibold">{linkError}</p>}
        </div>
      )}

      {/* Inline Table Builder */}
      {showTableBox && !disabled && (
        <div className="px-3 py-2.5 bg-indigo-50/70 border-b border-indigo-200 flex flex-wrap items-end gap-3 text-xs">
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-0.5">Body Rows</label>
            <input
              type="number"
              min={1}
              max={12}
              value={tableRows}
              onChange={(e) => setTableRows(Number(e.target.value))}
              className="w-20 px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white font-mono"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-0.5">Columns</label>
            <input
              type="number"
              min={1}
              max={8}
              value={tableCols}
              onChange={(e) => setTableCols(Number(e.target.value))}
              className="w-20 px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white font-mono"
            />
          </div>
          <button
            type="button"
            onClick={handleConfirmTable}
            className="px-3 py-1.5 bg-indigo-700 text-white font-bold rounded-lg hover:bg-indigo-800"
          >
            Insert Table
          </button>
          <button
            type="button"
            onClick={() => setShowTableBox(false)}
            className="px-2.5 py-1.5 bg-white border border-slate-300 text-slate-600 rounded-lg"
          >
            Cancel
          </button>
        </div>
      )}

      {/* Editor & Live Sanitized Preview Panes */}
      <div
        className={`grid ${
          mode === 'split' ? 'grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-slate-200' : 'grid-cols-1'
        }`}
      >
        {(mode === 'edit' || mode === 'split') && (
          <div className="flex flex-col">
            <textarea
              ref={textareaRef}
              value={value}
              disabled={disabled}
              onChange={(e) => onChange(e.target.value)}
              rows={14}
              placeholder="<h2>Terms & Conditions</h2>&#10;<p>Write your legal clauses here using the formatting toolbar above...</p>"
              className="w-full p-3.5 text-xs font-mono text-slate-800 bg-white focus:outline-none resize-y min-h-[280px] disabled:bg-slate-50"
            />
            <div className="px-3 py-1.5 bg-slate-50 border-t border-slate-100 text-[11px] text-slate-500 flex items-center justify-between">
              <span>Safe rich-text formatting (scripts & unsafe links are stripped on save)</span>
              <button
                type="button"
                disabled={disabled}
                onClick={() => onChange(sanitizeLegalHtml(value))}
                className="text-blue-700 hover:underline font-semibold disabled:opacity-40"
              >
                Clean Formatting
              </button>
            </div>
          </div>
        )}

        {(mode === 'preview' || mode === 'split') && (
          <div className="p-4 bg-slate-50/40 max-h-[380px] overflow-y-auto">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-2">
              Live Customer View Preview (Sanitized)
            </div>
            <LegalDocumentRenderer html={value} />
          </div>
        )}
      </div>
    </div>
  );
};
