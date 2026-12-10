function cells(row: string) {
  return row.replace(/^\||\|$/g, '').split('|').map((cell) => cell.trim());
}

function Table({ rows }: { rows: string[] }) {
  const hasHeader = rows.length > 1 && /^\|[\s:|-]+\|$/.test(rows[1]);
  const head = hasHeader ? cells(rows[0]) : null;
  const body = (hasHeader ? rows.slice(2) : rows).map(cells);
  return (
    <div className="scrollbar-thin overflow-x-auto rounded-lg ring-1 ring-zinc-200">
      <table className="w-full text-left text-xs">
        {head && (
          <thead className="bg-zinc-50 text-zinc-600">
            <tr>
              {head.map((cell, i) => (
                <th key={i} className="whitespace-nowrap px-2.5 py-1.5 font-medium">
                  {cell}
                </th>
              ))}
            </tr>
          </thead>
        )}
        <tbody className="divide-y divide-zinc-100">
          {body.map((row, r) => (
            <tr key={r}>
              {row.map((cell, i) => (
                <td key={i} className="px-2.5 py-1.5 align-top text-zinc-700">
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Passage({ content }: { content: string }) {
  const blocks = content.split(/\n{2,}/);
  return (
    <div className="space-y-2.5 text-[13px] leading-relaxed text-zinc-700">
      {blocks.map((block, i) => {
        const lines = block.split('\n');
        if (lines.every((l) => l.trim().startsWith('|'))) return <Table key={i} rows={lines} />;
        if (block.startsWith('## ')) return <p key={i} className="font-semibold text-zinc-900">{block.slice(3)}</p>;
        return (
          <p key={i} className="whitespace-pre-line">
            {block}
          </p>
        );
      })}
    </div>
  );
}
