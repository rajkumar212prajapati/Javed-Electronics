import React, { useMemo } from 'react';
import {
  parseSanitizedLegalHtmlToAst,
  type LegalHtmlAstNode,
} from '../../utils/legalHtmlSanitizer';

interface LegalDocumentRendererProps {
  html: string;
  className?: string;
}

const NO_WHITESPACE_CHILD_TAGS = new Set([
  'table',
  'thead',
  'tbody',
  'tfoot',
  'tr',
  'colgroup',
  'ul',
  'ol',
]);

function renderAstNode(node: LegalHtmlAstNode, key: string): React.ReactNode {
  if (node.type === 'text') {
    return node.text || '';
  }

  const tag = node.tag || 'p';
  const rawChildren = node.children || [];
  const filteredChildren = NO_WHITESPACE_CHILD_TAGS.has(tag)
    ? rawChildren.filter((child) => !(child.type === 'text' && !(child.text || '').trim()))
    : rawChildren;
  const children = filteredChildren.map((child, idx) =>
    renderAstNode(child, `${key}-${idx}`)
  );

  switch (tag) {
    case 'h2':
      return React.createElement(
        'h2',
        {
          key,
          className:
            'text-lg font-extrabold text-slate-900 mt-5 mb-2.5 pb-1.5 border-b border-slate-200 first:mt-0',
        },
        children
      );
    case 'h3':
      return React.createElement(
        'h3',
        { key, className: 'text-sm font-bold text-slate-900 mt-4 mb-1.5' },
        children
      );
    case 'h4':
      return React.createElement(
        'h4',
        { key, className: 'text-xs font-bold uppercase tracking-wide text-slate-700 mt-3 mb-1' },
        children
      );
    case 'p':
      return React.createElement(
        'p',
        { key, className: 'text-xs sm:text-sm text-slate-700 leading-relaxed mb-2.5' },
        children
      );
    case 'ul':
      return React.createElement(
        'ul',
        {
          key,
          className:
            'list-disc pl-5 space-y-1.5 text-xs sm:text-sm text-slate-700 mb-3 leading-relaxed',
        },
        children
      );
    case 'ol':
      return React.createElement(
        'ol',
        {
          key,
          className:
            'list-decimal pl-5 space-y-1.5 text-xs sm:text-sm text-slate-700 mb-3 leading-relaxed',
        },
        children
      );
    case 'li':
      return React.createElement('li', { key, className: 'leading-relaxed' }, children);
    case 'strong':
    case 'b':
      return React.createElement('strong', { key, className: 'font-bold text-slate-900' }, children);
    case 'em':
    case 'i':
      return React.createElement('em', { key, className: 'italic' }, children);
    case 'u':
      return React.createElement('u', { key, className: 'underline underline-offset-2' }, children);
    case 'blockquote':
      return React.createElement(
        'blockquote',
        {
          key,
          className:
            'border-l-4 border-blue-500 bg-blue-50/60 px-3.5 py-2.5 my-3 rounded-r-lg text-xs text-slate-700',
        },
        children
      );
    case 'hr':
      return React.createElement('hr', { key, className: 'my-4 border-slate-200' });
    case 'br':
      return React.createElement('br', { key });
    case 'a':
      if (node.href) {
        return React.createElement(
          'a',
          {
            key,
            href: node.href,
            target: '_blank',
            rel: 'noopener noreferrer',
            className: 'text-blue-700 underline hover:text-blue-900 font-medium break-words',
          },
          children
        );
      }
      return React.createElement('span', { key, className: 'font-medium text-slate-800' }, children);
    case 'table':
      return React.createElement(
        'div',
        {
          key,
          className: 'overflow-x-auto my-3 rounded-lg border border-slate-200',
        },
        React.createElement(
          'table',
          { className: 'w-full text-left border-collapse text-xs' },
          children
        )
      );
    case 'thead':
      return React.createElement(
        'thead',
        { key, className: 'bg-slate-100 text-slate-800 font-bold' },
        children
      );
    case 'tbody':
      return React.createElement(
        'tbody',
        { key, className: 'divide-y divide-slate-200 bg-white' },
        children
      );
    case 'tr':
      return React.createElement('tr', { key, className: 'divide-x divide-slate-200' }, children);
    case 'th':
      return React.createElement(
        'th',
        { key, className: 'px-3 py-2 font-bold text-slate-800 text-left' },
        children
      );
    case 'td':
      return React.createElement(
        'td',
        { key, className: 'px-3 py-2 text-slate-700 align-top' },
        children
      );
    case 'div':
      return React.createElement('div', { key, className: 'mb-2' }, children);
    case 'span':
    default:
      return React.createElement('span', { key }, children);
  }
}

export const LegalDocumentRenderer: React.FC<LegalDocumentRendererProps> = ({
  html,
  className = '',
}) => {
  const astNodes = useMemo(() => parseSanitizedLegalHtmlToAst(html || ''), [html]);

  if (astNodes.length === 0) {
    return (
      <p className="text-xs text-slate-500 italic">No legal document content available.</p>
    );
  }

  return (
    <div className={`legal-doc-prose ${className}`}>
      {astNodes.map((node, index) => renderAstNode(node, `node-${index}`))}
    </div>
  );
};
