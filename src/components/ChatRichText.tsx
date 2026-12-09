import React, { useMemo } from 'react';
import ReactMarkdown, { type Components } from 'react-markdown';
import { AlertTriangle, ExternalLink, Info, Sparkles } from 'lucide-react';
import {
  enhanceChatMarkdown,
  isSafeHref,
  splitMarkdownBlocks,
} from '../lib/chatRichText';

export interface ChatRichTextProps {
  content: string;
  compact?: boolean;
  className?: string;
}

const WARNING_CALLOUT_RE =
  /(catatan penting|perhatian|peringatan|penting|penyimpangan|darurat|119|igd|segera konsultasi)/i;

const TIP_CALLOUT_RE = /(tips|rekomendasi|tindak lanjut|saran tindak lanjut)/i;

const SEMANTIC_TOKEN_RE =
  /(\[(?:Gerak Kasar|Gerak Halus|Bicara dan Bahasa|Sosialisasi dan Kemandirian)\]|Kemungkinan Penyimpangan|Perkembangan Meragukan|Perkembangan Sesuai Usia|\bSesuai Usia\b|\b(?:10|[0-9])\/10\b)/g;

function extractPlainText(node: React.ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(extractPlainText).join('');
  if (React.isValidElement<{ children?: React.ReactNode }>(node)) {
    return extractPlainText(node.props.children);
  }
  return '';
}

function renderSemanticString(text: string, keyPrefix: string): React.ReactNode {
  const parts = text.split(SEMANTIC_TOKEN_RE);
  if (parts.length === 1) return text;

  return parts.map((part, idx) => {
    if (!part) return null;
    const key = `${keyPrefix}-${idx}`;

    if (part === 'Kemungkinan Penyimpangan') {
      return (
        <span
          key={key}
          className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11.5px] font-semibold text-rose-800 align-baseline dark:border-rose-800/70 dark:bg-rose-950/70 dark:text-rose-200"
        >
          <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-rose-500" />
          {part}
        </span>
      );
    }

    if (part === 'Perkembangan Meragukan') {
      return (
        <span
          key={key}
          className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11.5px] font-semibold text-amber-800 align-baseline dark:border-amber-800/70 dark:bg-amber-950/70 dark:text-amber-200"
        >
          <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-amber-500" />
          {part}
        </span>
      );
    }

    if (part === 'Perkembangan Sesuai Usia' || part === 'Sesuai Usia') {
      return (
        <span
          key={key}
          className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11.5px] font-semibold text-emerald-800 align-baseline dark:border-emerald-800/70 dark:bg-emerald-950/70 dark:text-emerald-200"
        >
          <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
          {part}
        </span>
      );
    }

    if (part.startsWith('[') && part.endsWith(']')) {
      return (
        <span
          key={key}
          className="mr-1 inline-flex items-center rounded-md border border-teal-200/90 bg-teal-50 px-1.5 py-0.5 text-[11px] font-semibold text-teal-800 align-baseline dark:border-teal-800/70 dark:bg-teal-950/70 dark:text-teal-200"
        >
          {part.slice(1, -1)}
        </span>
      );
    }

    const scoreMatch = part.match(/^(\d{1,2})\/10$/);
    if (scoreMatch) {
      const score = Number(scoreMatch[1]);
      const tone =
        score >= 9
          ? 'bg-emerald-50 text-emerald-800 ring-emerald-200 dark:bg-emerald-950/70 dark:text-emerald-200 dark:ring-emerald-800/70'
          : score >= 7
            ? 'bg-amber-50 text-amber-800 ring-amber-200 dark:bg-amber-950/70 dark:text-amber-200 dark:ring-amber-800/70'
            : 'bg-rose-50 text-rose-800 ring-rose-200 dark:bg-rose-950/70 dark:text-rose-200 dark:ring-rose-800/70';

      return (
        <span
          key={key}
          className={`inline-flex items-center rounded-md px-1.5 py-px text-[12px] font-bold tabular-nums ring-1 align-baseline ${tone}`}
        >
          {part}
        </span>
      );
    }

    return part;
  });
}

function enhanceNodes(nodes: React.ReactNode, prefix = 'n'): React.ReactNode {
  return React.Children.map(nodes, (child, idx) => {
    if (typeof child === 'string') {
      return renderSemanticString(child, `${prefix}-${idx}`);
    }
    if (React.isValidElement<{ children?: React.ReactNode }>(child)) {
      // Do not alter code blocks or inline code elements
      if (child.type === 'code' || child.type === 'pre') {
        return child;
      }
      if (child.props.children != null) {
        return React.cloneElement(child, {
          children: enhanceNodes(child.props.children, `${prefix}-${idx}`),
        });
      }
    }
    return child;
  });
}

export default function ChatRichText({ content, compact = false, className = '' }: ChatRichTextProps) {
  const blocks = useMemo(() => {
    const enhanced = enhanceChatMarkdown(content);
    return splitMarkdownBlocks(enhanced);
  }, [content]);

  const textSize = compact ? 'text-[13px] leading-relaxed' : 'text-[14px] sm:text-[14.5px] leading-relaxed';

  const components = useMemo<Components>(
    () => ({
      h1: ({ children }) => (
        <h3 className="mt-3 mb-1.5 first:mt-0 flex items-center gap-2 text-[15px] font-bold tracking-tight text-slate-900 dark:text-white">
          <span aria-hidden="true" className="h-4 w-1 rounded-full bg-teal-600 dark:bg-teal-400 shrink-0" />
          <span>{enhanceNodes(children, 'h1')}</span>
        </h3>
      ),
      h2: ({ children }) => (
        <h3 className="mt-3 mb-1.5 first:mt-0 flex items-center gap-2 text-[14.5px] font-bold tracking-tight text-slate-900 dark:text-white">
          <span aria-hidden="true" className="h-3.5 w-1 rounded-full bg-teal-600 dark:bg-teal-400 shrink-0" />
          <span>{enhanceNodes(children, 'h2')}</span>
        </h3>
      ),
      h3: ({ children }) => (
        <h4 className="mt-2.5 mb-1 first:mt-0 flex items-center gap-1.5 text-[13.5px] font-bold text-teal-900 dark:text-teal-200">
          <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-teal-500 shrink-0" />
          <span>{enhanceNodes(children, 'h3')}</span>
        </h4>
      ),
      h4: ({ children }) => (
        <h5 className="mt-2 mb-1 first:mt-0 text-[13px] font-bold text-slate-800 dark:text-slate-100">
          {enhanceNodes(children, 'h4')}
        </h5>
      ),
      p: ({ children }) => (
        <p className={`my-2 first:mt-0 last:mb-0 break-words text-slate-700 dark:text-slate-200 ${textSize}`}>
          {enhanceNodes(children, 'p')}
        </p>
      ),
      strong: ({ children }) => (
        <strong className="font-semibold text-slate-900 dark:text-white">
          {enhanceNodes(children, 'strong')}
        </strong>
      ),
      em: ({ children }) => (
        <em className="italic text-slate-600 dark:text-slate-300">{enhanceNodes(children, 'em')}</em>
      ),
      ul: ({ children }) => (
        <ul className="kinar-rich-ul my-2 first:mt-0 last:mb-0 space-y-1.5 pl-0 list-none">
          {children}
        </ul>
      ),
      ol: ({ children }) => (
        <ol className="kinar-rich-ol my-2 first:mt-0 last:mb-0 space-y-2 pl-0 list-none">
          {children}
        </ol>
      ),
      li: ({ children }) => (
        <li className={`kinar-rich-li break-words text-slate-700 dark:text-slate-200 ${textSize}`}>
          {enhanceNodes(children, 'li')}
        </li>
      ),
      blockquote: ({ children }) => {
        const plain = extractPlainText(children);
        const isWarning = WARNING_CALLOUT_RE.test(plain);
        const isTip = !isWarning && TIP_CALLOUT_RE.test(plain);

        const toneClasses = isWarning
          ? 'border-amber-400 bg-amber-50/90 text-amber-950 dark:border-amber-500/80 dark:bg-amber-950/45 dark:text-amber-100'
          : isTip
            ? 'border-teal-500 bg-teal-50/85 text-teal-950 dark:border-teal-400/80 dark:bg-teal-950/45 dark:text-teal-100'
            : 'border-sky-400 bg-sky-50/80 text-slate-800 dark:border-sky-500/80 dark:bg-sky-950/40 dark:text-slate-100';

        const iconColor = isWarning
          ? 'text-amber-600 dark:text-amber-300'
          : isTip
            ? 'text-teal-700 dark:text-teal-300'
            : 'text-sky-600 dark:text-sky-300';

        return (
          <div
            className={`my-2.5 first:mt-0 last:mb-0 flex items-start gap-2.5 rounded-xl border border-l-4 px-3 py-2.5 text-[13px] leading-relaxed ${toneClasses}`}
          >
            {isWarning ? (
              <AlertTriangle className={`mt-0.5 h-4 w-4 shrink-0 ${iconColor}`} aria-hidden="true" />
            ) : isTip ? (
              <Sparkles className={`mt-0.5 h-4 w-4 shrink-0 ${iconColor}`} aria-hidden="true" />
            ) : (
              <Info className={`mt-0.5 h-4 w-4 shrink-0 ${iconColor}`} aria-hidden="true" />
            )}
            <div className="min-w-0 flex-1 [&>p]:my-0 [&>p]:text-inherit [&>p]:text-[13px]">
              {enhanceNodes(children, 'bq')}
            </div>
          </div>
        );
      },
      a: ({ href, children }) => {
        if (!isSafeHref(href)) {
          return <span className="font-medium text-teal-800 dark:text-teal-300">{children}</span>;
        }
        const external = href?.startsWith('http://') || href?.startsWith('https://');
        return (
          <a
            href={href}
            target={external ? '_blank' : undefined}
            rel={external ? 'noopener noreferrer' : undefined}
            className="inline-flex items-center gap-0.5 font-semibold text-teal-700 underline decoration-teal-400/70 underline-offset-2 hover:text-teal-900 hover:decoration-teal-700 dark:text-teal-300 dark:decoration-teal-500/60 dark:hover:text-teal-200 break-all"
          >
            <span>{children}</span>
            {external && <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />}
          </a>
        );
      },
      code: ({ className: codeClassName, children }) => {
        const isBlock = Boolean(codeClassName?.includes('language-'));
        if (isBlock) {
          return (
            <code className="block font-mono text-[12px] leading-relaxed text-slate-100">
              {children}
            </code>
          );
        }
        return (
          <code className="rounded-md bg-teal-50 px-1.5 py-0.5 font-mono text-[12px] font-medium text-teal-800 ring-1 ring-teal-200/80 dark:bg-teal-950/70 dark:text-teal-200 dark:ring-teal-800/70 break-words">
            {children}
          </code>
        );
      },
      pre: ({ children }) => (
        <pre className="my-2.5 overflow-x-auto rounded-xl bg-slate-900 p-3 text-slate-100 ring-1 ring-slate-700/70 dark:bg-slate-950">
          {children}
        </pre>
      ),
      hr: () => <hr className="my-3 border-slate-200/90 dark:border-slate-700/80" />,
    }),
    [textSize],
  );

  return (
    <div className={`kinar-rich-text min-w-0 ${className}`}>
      {blocks.map((block, index) => {
        if (block.type === 'table') {
          return (
            <div
              key={`table-${index}`}
              className="my-2.5 overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900/70"
            >
              <table className="w-full border-collapse text-left text-[12.5px]">
                <thead>
                  <tr className="border-b border-slate-200 bg-teal-50/80 dark:border-slate-700 dark:bg-teal-950/50">
                    {block.headers.map((header, hIdx) => (
                      <th
                        key={hIdx}
                        className="px-2.5 py-2 font-semibold text-teal-950 dark:text-teal-100 whitespace-nowrap"
                      >
                        <ReactMarkdown components={components}>{header}</ReactMarkdown>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {block.rows.map((row, rIdx) => (
                    <tr
                      key={rIdx}
                      className="odd:bg-white even:bg-slate-50/60 dark:odd:bg-transparent dark:even:bg-slate-800/40"
                    >
                      {block.headers.map((_, cIdx) => (
                        <td
                          key={cIdx}
                          className="px-2.5 py-2 align-top text-slate-700 dark:text-slate-200"
                        >
                          <ReactMarkdown components={components}>{row[cIdx] ?? ''}</ReactMarkdown>
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }

        return (
          <ReactMarkdown key={`md-${index}`} components={components}>
            {block.content}
          </ReactMarkdown>
        );
      })}
    </div>
  );
}
