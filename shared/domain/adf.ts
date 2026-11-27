// Atlassian Document Format helpers: plain text ⇄ ADF.

export interface AdfNode {
  type: string;
  text?: string;
  attrs?: Record<string, unknown>;
  marks?: Array<{ type: string; attrs?: Record<string, unknown> }>;
  content?: AdfNode[];
}

export interface AdfDoc {
  type: 'doc';
  version: 1;
  content: AdfNode[];
}

const URL_RE = /(https?:\/\/[^\s<>"]+)/g;

function inline(line: string): AdfNode[] {
  const out: AdfNode[] = [];
  let last = 0;
  for (const m of line.matchAll(URL_RE)) {
    const idx = m.index ?? 0;
    if (idx > last) out.push({ type: 'text', text: line.slice(last, idx) });
    out.push({ type: 'text', text: m[0], marks: [{ type: 'link', attrs: { href: m[0] } }] });
    last = idx + m[0].length;
  }
  if (last < line.length) out.push({ type: 'text', text: line.slice(last) });
  return out;
}

function paragraph(text: string, opts: { strong?: boolean; em?: boolean } = {}): AdfNode {
  const lines = text.split('\n');
  const content: AdfNode[] = [];
  lines.forEach((l, i) => {
    if (i > 0) content.push({ type: 'hardBreak' });
    const nodes = inline(l);
    if (opts.strong || opts.em) {
      const marks = [...(opts.strong ? [{ type: 'strong' }] : []), ...(opts.em ? [{ type: 'em' }] : [])];
      nodes.forEach((n) => (n.marks = [...(n.marks ?? []), ...marks]));
    }
    content.push(...nodes);
  });
  return content.length > 0 ? { type: 'paragraph', content } : { type: 'paragraph' };
}

/** Plain text → ADF. Blank lines separate paragraphs, single newlines become hard breaks. */
export function textToAdf(text: string, options: { heading?: string; footer?: string } = {}): AdfDoc {
  const content: AdfNode[] = [];
  if (options.heading) content.push(paragraph(options.heading, { strong: true }));
  const paras = text
    .replace(/\r\n?/g, '\n')
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter((p) => p.length > 0);
  for (const p of paras) content.push(paragraph(p));
  if (options.footer) content.push(paragraph(options.footer, { em: true }));
  if (content.length === 0) content.push({ type: 'paragraph' });
  return { type: 'doc', version: 1, content };
}

function nodeToText(n: AdfNode): string {
  switch (n.type) {
    case 'text':
      return n.text ?? '';
    case 'hardBreak':
      return '\n';
    case 'mention':
      return String(n.attrs?.text ?? '');
    case 'emoji':
      return String(n.attrs?.text ?? n.attrs?.shortName ?? '');
    case 'inlineCard':
      return String(n.attrs?.url ?? '');
    default:
      return (n.content ?? []).map(nodeToText).join('');
  }
}

const BLOCKS = new Set(['paragraph', 'heading', 'blockquote', 'codeBlock', 'panel', 'rule', 'mediaSingle', 'table']);

/** ADF → plain text (paragraphs separated by blank lines). Tolerates unknown nodes. */
export function adfToText(doc: unknown): string {
  if (typeof doc === 'string') return doc;
  if (typeof doc !== 'object' || doc === null) return '';
  const root = doc as AdfNode;
  const blocks: string[] = [];
  const walk = (nodes: AdfNode[] | undefined): void => {
    for (const n of nodes ?? []) {
      if (n.type === 'bulletList' || n.type === 'orderedList') {
        (n.content ?? []).forEach((li, i) => {
          const prefix = n.type === 'bulletList' ? '- ' : `${i + 1}. `;
          blocks.push(prefix + (li.content ?? []).map(nodeToText).join(' ').trim());
        });
      } else if (BLOCKS.has(n.type)) {
        blocks.push(nodeToText(n));
      } else if (n.content) {
        walk(n.content);
      } else {
        blocks.push(nodeToText(n));
      }
    }
  };
  walk(root.content);
  return blocks
    .map((b) => b.replace(/[ \t]+\n/g, '\n').trim())
    .filter((b) => b.length > 0)
    .join('\n\n');
}

/** Whitespace-insensitive normal form used for change detection. */
export function normalizeText(s: string | undefined): string {
  return (s ?? '').replace(/\r\n?/g, '\n').replace(/[ \t]+/g, ' ').replace(/\n{2,}/g, '\n\n').trim();
}
