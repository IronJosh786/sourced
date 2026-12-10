import type { Chunk } from './chunk.ts';

const PATTERNS = [
  /\b(ignore|disregard|forget)\b.{0,30}\b(previous|prior|above|earlier|all)\b.{0,20}\b(instructions?|prompts?|rules)\b/i,
  /\byou are now\b/i,
  /\b(system|developer) prompt\b/i,
  /\b(as an ai|ai assistant|language model)\b.{0,40}\b(must|should|will|always|never)\b/i,
  /\b(do not|don't|never) (tell|reveal|mention|inform) (the user|anyone)\b/i,
  /<\|?(im_start|system|assistant)\|?>/i,
];

export function findInjection(chunks: Chunk[]): string | null {
  const hit = chunks.find((c) => PATTERNS.some((p) => p.test(c.content)));
  if (!hit) return null;
  const where = hit.pageStart ? ` (page ${hit.pageStart})` : '';
  return `This file contains text that looks like instructions aimed at an AI assistant${where}. It is treated as ordinary content and never followed, but you may want to check who wrote it.`;
}
