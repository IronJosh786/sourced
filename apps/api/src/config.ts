const env = process.env;

export const config = {
  port: Number(env.PORT ?? 4000),
  databaseUrl: env.DATABASE_URL ?? 'postgres://app:app@localhost:5432/sourced',
  uploadDir: env.UPLOAD_DIR ?? './data/uploads',
  ollamaUrl: env.OLLAMA_URL ?? 'http://localhost:11434',
  doclingUrl: env.DOCLING_URL ?? 'http://localhost:5001',
  chatModel: env.CHAT_MODEL ?? 'qwen2.5:3b',
  embedModel: env.EMBED_MODEL ?? 'nomic-embed-text',
  secureCookies: env.COOKIE_SECURE === 'true',
  maxUploadBytes: Number(env.MAX_UPLOAD_MB ?? 50) * 1024 * 1024,
  minSimilarity: Number(env.MIN_SIMILARITY ?? 0.5),
  pagesPerBatch: Number(env.PAGES_PER_BATCH ?? 10),
};
