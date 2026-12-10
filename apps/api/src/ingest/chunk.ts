export type Page = { page: number | null; markdown: string };

export type Chunk = {
  pageStart: number | null;
  pageEnd: number | null;
  heading: string | null;
  content: string;
};

type Block = { page: number | null; kind: 'heading' | 'table' | 'text'; text: string };

const TARGET_CHARS = 1600;
const MIN_CHARS = 400;

function toBlocks(pages: Page[]): Block[] {
  const blocks: Block[] = [];
  for (const { page, markdown } of pages) {
    let lines: string[] = [];
    let kind: Block['kind'] = 'text';
    const flush = () => {
      const text = lines.join('\n').trim();
      if (text) blocks.push({ page, kind, text });
      lines = [];
    };
    for (const line of markdown.replace(/<!--\s*image\s*-->/g, '').split('\n')) {
      const trimmed = line.trim();
      if (!trimmed) {
        flush();
      } else if (/^#{1,6}\s/.test(trimmed)) {
        flush();
        blocks.push({ page, kind: 'heading', text: trimmed.replace(/^#+\s*/, '') });
      } else {
        const lineKind = trimmed.startsWith('|') ? 'table' : 'text';
        if (lines.length && lineKind !== kind) flush();
        kind = lineKind;
        lines.push(trimmed);
      }
    }
    flush();
  }
  return blocks;
}

function splitTable(table: string): string[] {
  const rows = table.split('\n');
  const hasHeader = rows.length > 2 && /^\|[\s:|-]+\|$/.test(rows[1]);
  const header = hasHeader ? rows.slice(0, 2) : [];
  const body = hasHeader ? rows.slice(2) : rows;
  const pieces: string[] = [];
  let group: string[] = [];
  const size = () => [...header, ...group].join('\n').length;
  for (const row of body) {
    if (group.length && size() + row.length > TARGET_CHARS) {
      pieces.push([...header, ...group].join('\n'));
      group = [];
    }
    group.push(row);
  }
  if (group.length) pieces.push([...header, ...group].join('\n'));
  return pieces;
}

function splitText(text: string): string[] {
  const pieces: string[] = [];
  let current = '';
  for (const sentence of text.split(/(?<=[.!?])\s+/)) {
    for (let i = 0; i < sentence.length; i += TARGET_CHARS) {
      const part = sentence.slice(i, i + TARGET_CHARS);
      if (current && current.length + part.length + 1 > TARGET_CHARS) {
        pieces.push(current);
        current = '';
      }
      current = current ? `${current} ${part}` : part;
    }
  }
  if (current) pieces.push(current);
  return pieces;
}

export function chunkPages(pages: Page[]): Chunk[] {
  const chunks: Chunk[] = [];
  let heading: string | null = null;
  let parts: string[] = [];
  let chunkHeading: string | null = null;
  let pageStart: number | null = null;
  let pageEnd: number | null = null;
  const size = () => parts.join('\n\n').length;

  const flush = () => {
    if (parts.length) chunks.push({ pageStart, pageEnd, heading: chunkHeading, content: parts.join('\n\n') });
    parts = [];
  };

  const append = (text: string, page: number | null) => {
    if (!parts.length) {
      chunkHeading = heading;
      pageStart = page;
    }
    parts.push(text);
    pageEnd = page;
  };

  for (const block of toBlocks(pages)) {
    if (block.kind === 'heading') {
      if (size() >= MIN_CHARS) flush();
      heading = block.text;
      append(`## ${block.text}`, block.page);
      continue;
    }
    const pieces = block.text.length <= TARGET_CHARS ? [block.text] : block.kind === 'table' ? splitTable(block.text) : splitText(block.text);
    for (const piece of pieces) {
      if (parts.length && size() + piece.length > TARGET_CHARS) flush();
      append(piece, block.page);
    }
  }
  flush();
  return chunks.filter((c) => c.content.replace(/^## .*$/gm, '').trim().length > 0);
}
