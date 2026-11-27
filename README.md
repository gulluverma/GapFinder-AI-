# GapFinder AI

**Find what you don't know. Learn what matters.** An independent educational diagnostic assessment project by Gulshan Verma.

GapFinder AI processes student-supplied notes, retrieves relevant source evidence, generates diagnostic MCQs with verified citations, scores answers, identifies knowledge gaps, and creates an evidence-based revision schedule.

## Features

- Responsive dashboard, student registration and sign-in with Supabase Auth.
- TXT, text-based PDF and pasted notes ingestion; page-aware chunks.
- Voyage AI embeddings, 256-dimensional user-owned vector records and exact cosine similarity.
- Groq-generated MCQs with exact source quote validation and a separate question review.
- Server-scored assessments, mastery categories, revision tasks and progress history.
- Source-grounded study assistant. The assistant displays only verified source excerpts; missing provider credentials are explicit errors.

## Architecture

```mermaid
flowchart TD
    UI[Next.js interface] --> API[Server route handlers]
    API --> Auth[Supabase Auth]
    API --> Store[Postgres student state]
    API --> Extract[PDF or TXT extraction]
    Extract --> Voyage[Voyage embeddings]
    Voyage --> Store
    Store --> Retrieve[Cosine retrieval]
    Retrieve --> Groq[Groq generation]
    Groq --> Verify[Exact quote and question validation]
    Verify --> UI
```

Next.js provides Vercel-compatible Node.js route handlers. Supabase Auth validates each protected request, using HttpOnly session cookies. The server-only Supabase service role accesses the per-user state table; optimistic revision checks prevent concurrent overwrite. The state includes documents, vectors, assessments, attempts, and revision records. No answer keys are returned before submission. The small-scale vector store uses JSONB and exact cosine scanning, not pgvector/ANN.

## Local installation

Requirements: Node.js 24 and npm, Supabase project, Groq API key, Voyage AI API key.

```bash
npm ci
cp .env.example .env.local
npm run dev
```

Open http://localhost:3000. Set the variables in `.env.local` before using real authentication or AI services.

### Environment configuration

| Name | Purpose |
| --- | --- |
| SUPABASE_URL | Supabase project URL |
| SUPABASE_ANON_KEY | Supabase anonymous/publishable client key |
| SUPABASE_SERVICE_ROLE_KEY | Server-only data access; never expose |
| GROQ_API_KEY | Live Groq generation |
| VOYAGE_API_KEY | Live document/query embeddings |
| APP_URL | Exact environment origin used for auth redirect and request checks |
| GROQ_MODEL | Optional model override |
| EMBEDDING_MODEL | Optional embedding model override; re-index after change |
| RETRIEVAL_THRESHOLD | Optional cosine cutoff |

Never commit actual keys or put the service role key in a public frontend variable.

## Database setup

Apply `supabase/migrations/001_student_state.sql` to the selected Supabase project. The table has RLS enabled and no anonymous/authenticated direct access; only server-side service-role operations are granted. Set the Supabase Auth Site URL to the Vercel production origin and allow its root redirect URL. Add the local origin only for development. Use the normal email confirmation settings and SMTP configuration for your project.

Provision a dedicated evaluator account through Supabase Auth, with a unique password distributed privately. Sign in on the application using that account. Do not hardcode credentials, seed a fake login, or publish a shared account password in this repository. The evaluator account must be independently verified after deployment.

## Tests and production build

```bash
npm run lint
npm test
npm run build
npm start
```

The tests parse real TXT and PDF fixtures and cover the RAG processing flow, citation rejection, server scoring, account boundaries, and scheduling. External provider responses and data stores are test doubles, not evidence of live API success. Read [AUDIT.md](AUDIT.md) for the earlier audit findings. The Vercel port now uses Supabase PostgreSQL rather than the Sites R2 binding.

## Vercel deployment

Import this repository into a Vercel project with the Next.js preset and Node.js 24. Set production variables securely, apply the database migration, configure Supabase redirect URLs, and deploy. Use the actual production URL as APP_URL; redeploy if it changes. Verify registration, login, document extraction/indexing, grounded quiz generation, answer submission, revision planner, chat and progress with a real evaluator account before sharing.

The source is prepared for Vercel. GitHub/Vercel URLs and evaluator access are not confirmed until the repository, production deployment, and live credentials have been verified.

## Constraints

To try sample data, sign in, open **Study Materials**, and import Java, DBMS or Data Science Fundamentals. Each independent kit includes three original educational documents (syllabus, notes and synthetic practice paper). Build the corresponding topic map and map the practice questions; generate a real diagnostic quiz from the notes. Demo imports never seed scores or fabricate AI output.

- Text-based PDF up to 4 MB/50 pages; scanned PDFs require OCR outside the application.
- Classify uploads as syllabus, notes, or past question papers. Build a cited syllabus hierarchy on the Topic Map page and map actual extracted past-paper questions to the closest syllabus topic using embedding similarity; low-similarity questions are marked unmapped. Syllabus and paper analysis currently accepts up to 20 chunks per file; split longer materials into units.
- A document-title diagnosis remains available when no syllabus map has been built. Quiz generation for a mapped topic retrieves relevant passages from notes, automatically indexing a selected older unindexed document.
- Mastery uses the most recent assessment for each topic; historical scores remain visible. Study plans prioritize recent gaps and mapped exam frequency, fit daily minute limits, and automatically reschedule unfinished work after another assessment while preserving completed tasks.
- The assistant deliberately uses exact evidence rather than unverified free-form completions.
- Separate Supabase data is not automatically migrated from the older Sites deployment.
- Live AI validation requires actual Groq and Voyage credentials.
