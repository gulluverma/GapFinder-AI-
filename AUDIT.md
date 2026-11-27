# GapFinder AI technical audit — 27 November 2026

## Previous release findings

The original application had original sample Java documents and a fixed 10-question bank. Scores and revision tasks were computed server-side, but the quiz was not generated from a student's uploaded documents. The assistant ranked chunks by keyword overlap and returned excerpts when Groq configuration was absent. It had no embedding API, persisted vectors, independent question-grounding review, or citation validation. PDF extraction was unavailable. Production runtime configuration contained no secrets.

## Remediation

- Multipart upload accepts UTF-8 TXT (200 KB) and text-based PDF (5 MB, at most 50 pages); unpdf parses real PDF bytes, preserves page references, and rejects empty/scanned files. Pasted text is also supported.
- Voyage document/query embeddings use voyage-3.5-lite (256 dimensions), with model identity and vectors persisted alongside overlapping chunks in a user-scoped R2 record. Retrieval performs exact cosine scoring and minimum relevance filtering. This is a small-scale JSON vector store, not pgvector/ANN.
- Groq structured JSON requests use retrieved chunks. Chat displays only selected verbatim evidence after validating source ID and quote against actual retrieved text. Unsupported queries return an explicit refusal.
- Generated MCQs use evidence-backed correct options, validated citations, and a separate Groq grounding review. Correct answers remain server-side until submission; quiz ID and submission status prevent serial replays. Actual answer correctness drives mastery and task scheduling.
- Historical synthetic assessments, plans and unvalidated chats are excluded from active analytics; historical attempt/chat/task records are retained in a legacy field. Existing user documents can be re-indexed.
- Missing credentials or provider failures are surfaced as errors; no fallback fabricated AI result.

## Reproducible evidence

Run `npm ci`, `npm run build`, `npm run validate`, and `node scripts/test-rag.mjs`.

The test suite injects deterministic test doubles **only in tests** for the external embedding and Groq APIs, plus an in-memory R2 adapter. Production code calls the actual HTTPS endpoints. Tests exercise multipart parsing for a real generated PDF and TXT file, vector persistence, query/document request types, cosine retrieval, unsupported query refusal, rejection of unknown citation IDs and invented passage quotes, rejection of unsupported answer keys, independent question review, server-side scoring, replay protection, user isolation, missing configuration handling, and a 140-minute revision schedule. Browser JavaScript syntax is checked. This is not evidence of actual Voyage or Groq response quality or hosted R2 behavior.

## Required live configuration

Use Sites runtime secrets, never browser input or source code:

- `VOYAGE_API_KEY`: valid Voyage AI key.
- `GROQ_API_KEY`: valid Groq API key.
- Optional: `EMBEDDING_MODEL` (default voyage-3.5-lite; changing it requires re-indexing), `GROQ_MODEL` (default llama-3.3-70b-versatile), `RETRIEVAL_THRESHOLD` (default cosine 0.35).

After configuration and redeployment, re-index existing uploads, upload a sample PDF/TXT, ask an answerable and unanswerable question, inspect exact citations, generate a quiz and confirm the answer review, and verify mastery and revision plan. Credentials were absent at audit time; no live-provider test is claimed.

Remaining constraints: scanned PDF OCR is not included; document titles are topic labels rather than an automatically generated syllabus hierarchy. Exact quote validation is strong provenance verification, not a mathematical guarantee of relevance. MCQ semantic grounding is checked by a second model call and is not a formal proof. Concurrent writes to a JSON R2 record are not transactional.
