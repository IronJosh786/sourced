import { describe, expect, it } from 'vitest';
import { chunkPages } from '../src/ingest/chunk.ts';

const table = (rows: number) =>
  ['| Region | Revenue |', '|---|---|', ...Array.from({ length: rows }, (_, i) => `| Region ${i} | ${1000 + i} |`)].join('\n');

describe('chunkPages', () => {
  it('keeps page numbers and the nearest heading', () => {
    const chunks = chunkPages([
      { page: 1, markdown: '## Payment terms\n\nInvoices are due within 30 days.' },
      { page: 2, markdown: 'Late payments incur a 2% fee.' },
    ]);
    expect(chunks).toHaveLength(1);
    expect(chunks[0]).toMatchObject({ pageStart: 1, pageEnd: 2, heading: 'Payment terms' });
  });

  it('never splits a table row and repeats the header in every piece', () => {
    const chunks = chunkPages([{ page: 3, markdown: `## Results\n\n${table(200)}` }]);
    expect(chunks.length).toBeGreaterThan(1);
    for (const chunk of chunks) {
      expect(chunk.content).toContain('| Region | Revenue |');
      for (const line of chunk.content.split('\n').filter((l) => l.startsWith('|'))) {
        expect(line).toMatch(/^\|.*\|$/);
      }
    }
    const allRows = chunks.flatMap((c) => c.content.split('\n').filter((l) => /^\| Region \d+ \|/.test(l)));
    expect(allRows).toHaveLength(200);
  });

  it('starts a new chunk at a heading once the current one is big enough', () => {
    const paragraph = 'This clause explains obligations in detail. '.repeat(20);
    const chunks = chunkPages([{ page: 1, markdown: `## First\n\n${paragraph}\n\n## Second\n\n${paragraph}` }]);
    expect(chunks.map((c) => c.heading)).toEqual(['First', 'Second']);
  });

  it('splits very long paragraphs without losing text', () => {
    const sentence = 'The supplier shall maintain insurance coverage at all times. ';
    const chunks = chunkPages([{ page: null, markdown: sentence.repeat(200) }]);
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.every((c) => c.content.length <= 1600)).toBe(true);
    expect(chunks.map((c) => c.content).join(' ').match(/insurance/g)).toHaveLength(200);
  });

  it('drops image placeholders and heading-only chunks', () => {
    expect(chunkPages([{ page: 1, markdown: '## Empty\n\n<!-- image -->' }])).toEqual([]);
  });
});
