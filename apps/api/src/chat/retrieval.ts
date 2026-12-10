import { config } from '../config.ts';
import { type Db, toVector } from '../db.ts';

export type Source = {
  chunkId: string;
  documentId: string;
  versionId: string;
  title: string;
  version: number;
  mimeType: string;
  pageStart: number | null;
  pageEnd: number | null;
  heading: string | null;
  content: string;
  similarity: number;
};

const CANDIDATES = 20;
const RRF_K = 60;
export const MAX_SOURCES = 5;

export function keywordQuery(question: string) {
  const words = [...new Set(question.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [])];
  return words.join(' | ');
}

export async function retrieve(db: Db, question: string, embedding: number[], documentId: string | null) {
  const { rows } = await db.query<Source & { vector_rank: number | null; keyword_rank: number | null }>(
    `with candidates as (
       select c.id, c.version_id, c.page_start, c.page_end, c.heading, c.content, c.embedding, c.tsv,
              v.document_id, v.version, v.mime_type, d.title
       from chunks c
       join document_versions v on v.id = c.version_id and v.status = 'ready'
       join documents d on d.id = v.document_id
       where $3::uuid is null or v.document_id = $3
     ),
     by_vector as (
       select id, 1 - (embedding <=> $1::vector) as similarity,
              row_number() over (order by embedding <=> $1::vector) as rank
       from candidates order by embedding <=> $1::vector limit $4
     ),
     by_keyword as (
       select id, row_number() over (order by ts_rank_cd(tsv, q) desc) as rank
       from candidates, to_tsquery('english', $2) q
       where $2 <> '' and tsv @@ q
       order by ts_rank_cd(tsv, q) desc limit $4
     )
     select c.id::text as "chunkId", c.document_id as "documentId", c.version_id as "versionId", c.title, c.version,
            c.mime_type as "mimeType", c.page_start as "pageStart", c.page_end as "pageEnd", c.heading, c.content,
            coalesce(bv.similarity, 1 - (c.embedding <=> $1::vector)) as similarity,
            bv.rank as vector_rank, bk.rank as keyword_rank
     from candidates c
     left join by_vector bv on bv.id = c.id
     left join by_keyword bk on bk.id = c.id
     where bv.id is not null or bk.id is not null`,
    [toVector(embedding), keywordQuery(question), documentId, CANDIDATES],
  );

  const score = (r: (typeof rows)[number]) =>
    (r.vector_rank ? 1 / (RRF_K + Number(r.vector_rank)) : 0) + (r.keyword_rank ? 1 / (RRF_K + Number(r.keyword_rank)) : 0);
  const ranked = rows.sort((a, b) => score(b) - score(a)).slice(0, MAX_SOURCES);
  const best = Math.max(0, ...rows.map((r) => r.similarity));
  return {
    sources: ranked.map(({ vector_rank: _v, keyword_rank: _k, ...source }) => source),
    confident: best >= config.minSimilarity,
    bestSimilarity: best,
  };
}
