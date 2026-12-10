# Sourced

Chat with your own documents. Next.js + Tailwind (`apps/web`), Express (`apps/api`), Postgres + pgvector, Ollama, Docling. Everything runs with `docker compose up`.

## Non-negotiables

These are the guarantees the app makes. Every change has to keep them true.

1. **A wrong answer is worse than no answer.** Never show an answer the server hasn't checked. `checkAnswer` in `apps/api/src/chat/answer.ts` is the gate: citations must point at real sources and every figure must appear in a cited passage. If you loosen it, add a test that shows why it's still safe.
2. **Documents are private.** Every query that touches `documents`, `document_versions` or `chunks` goes through `asUser(userId, ...)` in `apps/api/src/db.ts`. Those tables have forced row-level security, so a query without a user context returns nothing. Never connect as a superuser from the app, never add a policy that bypasses `app.user_id`.
3. **Never log document content, questions or answers.** Log ids and error messages only.
4. **Only the newest version answers.** A new version is promoted and older versions are deleted in one transaction (`processJob` in `apps/api/src/ingest/worker.ts`).
5. **Delete means gone.** Deleting a document or account removes rows (cascades) and files. If you add a place that stores derived data, make sure it is deleted by the same cascade.
6. **Document text is untrusted.** It is passed to the model as delimited data and never as instructions. The model has no tools. The UI renders answers as text, never as HTML, links or images.

## Conventions

- TypeScript everywhere. The API runs `.ts` directly on Node 24 (type stripping): use `.ts` import extensions and erasable syntax only (no enums, no parameter properties).
- No ORM. Plain SQL with `pg`, parameterised, always.
- Keep dependencies minimal: prefer Node and the platform (`fetch`, `crypto`, native `<dialog>`).
- Comments only for the reason behind something that the code can't show.
- User-facing text is plain, specific and says what happens next.

## Checking your work

- `npm test` runs the unit tests (chunking, answer checks, injection detection).
- With the stack running: `E2E_URL=http://localhost:3000/api npm test` adds the end-to-end test (privacy between accounts, version replacement, deletion).
- `npm run eval` uploads `eval/docs/*` to a fresh account and scores answers in `eval/questions.json`. Run it after any change to chunking, retrieval, prompts or the model.
- Model behaviour on this hardware is slow (a 3B model reads ~25 tokens/s on a 4-core laptop CPU). Measure before assuming.
