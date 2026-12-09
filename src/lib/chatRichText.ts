export type RichTextBlock =
  | { type: 'markdown'; content: string }
  | { type: 'table'; headers: string[]; rows: string[][] };

const CALLOUT_LINE_RE =
  /^(?:[-*•]\s+)?(?:\*\*)?(Catatan penting|Perhatian|Peringatan|Penting|Tindak lanjut|Saran tindak lanjut|Rekomendasi|Tips|Info)(?:\*\*)?:\s*(.+)$/i;

const UNORDERED_LABEL_RE = /^(\s*[-*]\s+)([^:\n]{2,64}?)(:\s+)(.+)$/;
const ORDERED_LABEL_RE = /^(\s*\d+\.\s+)([^:\n]{2,64}?)(:\s+)(.+)$/;
const LIST_ITEM_RE = /^\s*(?:[-*•]|\d+\.)\s+/;
const TABLE_SEPARATOR_RE = /^\s*\|?\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)+\|?\s*$/;

export function isSafeHref(href?: string): boolean {
  if (!href) return false;
  const trimmed = href.trim();
  return (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('mailto:') ||
    trimmed.startsWith('tel:') ||
    trimmed.startsWith('/')
  );
}

function autoLinkInlineText(line: string): string {
  const segments = line.split(/(`[^`]+`)/g);
  return segments
    .map((segment, index) => {
      if (index % 2 === 1) return segment;

      let out = segment.replace(
        /(^|[\s(])((?:https?:\/\/)[^\s<>()]+[^\s<>().,;:!?'"])/g,
        (match, prefix: string, url: string, offset: number, full: string) => {
          const before = full.slice(Math.max(0, offset - 2), offset + prefix.length);
          if (before.endsWith('](') || before.endsWith('[')) return match;
          const display = url.replace(/^https?:\/\//, '').replace(/\/$/, '');
          return `${prefix}[${display}](${url})`;
        },
      );

      out = out.replace(
        /(^|[\s(])(\/[a-z][a-z0-9/_-]{2,})(?=[\s).,;:!?]|$)/g,
        (match, prefix: string, route: string, offset: number, full: string) => {
          const before = full.slice(Math.max(0, offset - 10), offset + prefix.length);
          if (/https?:\/\/\S*$/.test(before) || before.endsWith('](')) return match;
          return `${prefix}\`${route}\``;
        },
      );

      return out;
    })
    .join('');
}

function shouldAutoBoldLabel(label: string): boolean {
  if (label.includes('**') || label.includes('`') || label.includes('[')) return false;
  if (/https?:\/\//i.test(label)) return false;
  if (label.split(/\s+/).length > 9) return false;
  return true;
}

/**
 * Enhances plain structured text (e.g., deterministic FAQ / screening summaries)
 * and normalizes AI-generated Markdown so every chatbot reply renders with rich
 * visual hierarchy, clean lists, bold labels, clickable links, and callouts.
 */
export function enhanceChatMarkdown(raw: string): string {
  if (!raw) return '';
  const normalized = raw.replace(/\r\n?/g, '\n').trim();
  const rawLines = normalized.split('\n');
  const out: string[] = [];
  let inFence = false;

  for (let i = 0; i < rawLines.length; i++) {
    const rawLine = rawLines[i];
    const trimmed = rawLine.trim();

    if (/^```/.test(trimmed)) {
      inFence = !inFence;
      out.push(rawLine);
      continue;
    }

    if (inFence) {
      out.push(rawLine);
      continue;
    }

    if (!trimmed) {
      out.push('');
      continue;
    }

    if (/^>\s?/.test(trimmed) || /^#{1,6}\s+/.test(trimmed)) {
      out.push(autoLinkInlineText(rawLine));
      continue;
    }

    const calloutMatch = trimmed.match(CALLOUT_LINE_RE);
    if (calloutMatch) {
      const label = calloutMatch[1];
      const body = autoLinkInlineText(calloutMatch[2].trim());
      if (out.length > 0 && out[out.length - 1] !== '') {
        out.push('');
      }
      out.push(`> **${label}:** ${body}`);
      const nextLine = rawLines[i + 1]?.trim() ?? '';
      if (nextLine) {
        out.push('');
      }
      continue;
    }

    let line = rawLine.replace(/^(\s*)•\s+/, (_, spaces: string) =>
      spaces.length >= 2 ? '  - ' : '- ',
    );

    if (LIST_ITEM_RE.test(line) && out.length > 0) {
      const prev = out[out.length - 1];
      if (prev !== '' && !LIST_ITEM_RE.test(prev) && !/^>\s?/.test(prev.trim())) {
        const prevTrimmed = prev.trim();
        if (
          prevTrimmed.endsWith(':') &&
          prevTrimmed.length <= 95 &&
          !prevTrimmed.includes('**') &&
          !/^#{1,6}\s+/.test(prevTrimmed) &&
          !/[.!?]\s+/.test(prevTrimmed.slice(0, -1))
        ) {
          out[out.length - 1] = `**${prevTrimmed}**`;
        }
        out.push('');
      }
    }

    const ulMatch = line.match(UNORDERED_LABEL_RE);
    if (ulMatch && shouldAutoBoldLabel(ulMatch[2])) {
      line = `${ulMatch[1]}**${ulMatch[2]}:** ${ulMatch[4]}`;
    } else {
      const olMatch = line.match(ORDERED_LABEL_RE);
      if (olMatch && shouldAutoBoldLabel(olMatch[2])) {
        line = `${olMatch[1]}**${olMatch[2]}:** ${olMatch[4]}`;
      }
    }

    out.push(autoLinkInlineText(line));
  }

  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

function parseTableRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  return trimmed.split('|').map((cell) => cell.trim());
}

/**
 * Splits Markdown pipe tables into dedicated table blocks so tables render
 * cleanly without requiring external remark-gfm plugins.
 */
export function splitMarkdownBlocks(markdown: string): RichTextBlock[] {
  const lines = markdown.split('\n');
  const blocks: RichTextBlock[] = [];
  let buffer: string[] = [];
  let inFence = false;

  const flushMarkdown = () => {
    const joined = buffer.join('\n').trim();
    if (joined) {
      blocks.push({ type: 'markdown', content: joined });
    }
    buffer = [];
  };

  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (/^\s*```/.test(line)) {
      inFence = !inFence;
      buffer.push(line);
      i++;
      continue;
    }

    if (
      !inFence &&
      line.includes('|') &&
      i + 1 < lines.length &&
      TABLE_SEPARATOR_RE.test(lines[i + 1])
    ) {
      const headers = parseTableRow(line);
      if (headers.length >= 2) {
        flushMarkdown();
        i += 2;
        const rows: string[][] = [];
        while (i < lines.length && lines[i].trim() && lines[i].includes('|')) {
          rows.push(parseTableRow(lines[i]));
          i++;
        }
        blocks.push({ type: 'table', headers, rows });
        continue;
      }
    }

    buffer.push(line);
    i++;
  }

  flushMarkdown();
  return blocks;
}
