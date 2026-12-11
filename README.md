# Sourced

Ask questions about your own documents and see where every answer comes from.

You upload PDFs (or Word, PowerPoint, Excel, Markdown, text), ask something in plain language, and get an answer with numbered citations. Click a citation and you see the exact passage it came from, with a link to that page of the PDF. If the documents don't actually say it, Sourced tells you that instead of making something up.

It all runs locally with Docker. No API keys, no external services, your files never leave your machine.

## Running it

You need Git and Docker (Docker Desktop on Windows/macOS) with around 8 GB of memory available to it and about 25 GB of free disk. You don't need Node or `npm install` to run it; everything is built inside Docker.

```bash
git clone https://github.com/IronJosh786/sourced.git
cd sourced
docker compose up -d
```

Open http://localhost:3000 and create an account.

The first start pulls the images and the two models (roughly 20 GB in total), so give it some time. You can sign in and upload while that's happening; a banner shows when the models aren't ready yet and uploads get processed as soon as they are.

To stop it: `docker compose down`. To wipe everything, including accounts, documents and downloaded models: `docker compose down -v`.

Since everything runs locally on the CPU, it isn't instant. Long PDFs take a few minutes to process, and answers take a while to write. The sources for a question show up right away, so you can start reading while the answer is written.

### Settings

All optional, set them as environment variables before `docker compose up`:

| Variable | Default | |
|---|---|---|
| `CHAT_MODEL` | `qwen2.5:3b` | Ollama model used to write answers. Bigger is better but slower on CPU. |
| `PORT` | `3000` | Port for the web app. |

## How it works

```
Browser ──► Next.js (web) ──/api──► Express (api) ──► Postgres + pgvector
                                         │
                                         ├──► Docling   (document parsing, tables, OCR)
                                         └──► Ollama    (nomic-embed-text + qwen2.5:3b)
```

**Uploading.** Files are checked by their actual content (not just the extension), saved to a Docker volume and put on a queue. The queue is just a Postgres table.

**Reading.** A background worker sends each PDF to Docling one page at a time and gets Markdown back. Tables stay tables and scanned pages go through OCR. Doing it page by page keeps memory use flat on big files and keeps page numbers exact.

**Splitting.** The Markdown is split along headings into passages of about 1,600 characters. Each passage remembers its page and heading so it can be cited. Tables are split between rows, never in the middle of one, and every piece of a table repeats the header row so the numbers still make sense on their own.

**Search.** Every passage gets an embedding plus a Postgres full-text index. A question is searched both ways, by meaning and by exact words (handy for clause numbers, names and figures), and the two result lists are merged.

**Answering.** If nothing relevant turns up, the model isn't called and you get "I couldn't find this in your documents". Otherwise the top 5 passages go to the model, which is told to answer only from them and cite each sentence.

**Checking.** Before an answer is shown, the server checks that it cites at least one passage, that every citation points at a passage the model was actually given, and that every number in the answer appears in the passages it cites. If any of that fails you get "I couldn't verify an answer" along with the passages, so you can read them yourself. I'd rather it say nothing than say something wrong.

**New versions.** Upload a file with the same name and it asks whether it's a new version. The old one keeps answering until the new one is fully processed, then the switch happens in a single transaction and the old version's passages and file are deleted. You never get answers mixing the two.

**Deleting.** Deleting a document or your account removes the database rows (everything cascades) and the files on disk. Chats aren't stored anywhere, so there's no leftover copy of what your documents said.

## Privacy and security

- Every table that holds document data uses Postgres row-level security, keyed to the signed-in user. The app connects as a normal (non-superuser) role and sets the user per transaction, so a query that forgets to filter by user still can't return someone else's data.
- Parsing and the models run locally, so document text never goes to a third party.
- Logs only contain ids and error messages, never document text, questions or answers.
- Document text is treated as data, not instructions. The model has no tools, and answers are rendered as plain text (no links or images). If a document contains text that looks like it's trying to instruct an AI, it gets a warning in the document list.
- Passwords are hashed with scrypt. Sessions are random tokens stored hashed, in an httpOnly cookie. Login and signup are rate-limited.

The database passwords in `docker-compose.yml` are local defaults that only work inside the Docker network. If you ever run this somewhere other than your own machine, set real ones (`POSTGRES_PASSWORD`, `APP_DB_PASSWORD`) and serve it over HTTPS with `COOKIE_SECURE=true`.

## Project layout

```
apps/api      Express API, ingestion worker, retrieval and answer checks
apps/web      Next.js + Tailwind front end
db/           Postgres init script (creates the app role and database)
eval/         Question set and script for measuring answer quality
```

## Tests

The tests run on your machine, outside Docker, so for these you need Node 24 and an `npm install` first.

```bash
npm install
npm test                                     # unit tests
E2E_URL=http://localhost:3000/api npm test   # also runs the end-to-end test against the running app
npm run eval                                 # answer quality, see below
```

The end-to-end test creates two accounts and checks that neither can see, open, replace, delete or search the other's documents, that a new version replaces the old one, and that deleting leaves nothing behind.

`npm run eval` uploads whatever is in `eval/docs/` to a fresh account, asks the questions in `eval/questions.json` and scores the answers, including questions the documents can't answer, which it should refuse. The documents aren't in the repo. I use IRS Publication 15 (2026) and the Common Paper Mutual NDA (CC BY 4.0); both are free to download.

## Known limitations

- It's slow on CPU. A GPU would help a lot, but I haven't set that up or tested it.
- The 3B model sometimes cites the passage next to the right one. The check then refuses an answer that was actually correct. That's annoying but safe.
- The check catches made-up sources and numbers, but not a sentence that misreads a passage it cites correctly. Click through on anything important.
- Charts and images inside documents aren't read, only text and tables.
- Each question stands on its own: no follow-ups like "what about the second one?".
- Chats disappear when you refresh the page.
- No password reset, since there's no email setup.
