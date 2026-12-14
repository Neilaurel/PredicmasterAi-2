# Sentinel Security Journal

## 2025-05-18 - Missing Authentication on Gemini Chat & Google Grounding Endpoint
**Vulnerability:** The `/api/gemini/chat` route in `server.ts` was exposed without the `requireAuth` middleware, allowing unauthenticated external callers to trigger resource-intensive Gemini LLM invocations and real-time Google Search Grounding queries.
**Learning:** During feature expansion or rapid prototype creation (e.g. adding dedicated chat agents alongside `/api/gemini/generate`), newly exposed proxy endpoints can inadvertently omit authentication middleware even when preceding endpoints enforce it. This exposed the backend to API quota exhaustion (429 DoS) and compute cost escalation.
**Prevention:** Systematically apply `requireAuth` to all AI proxy and third-party data aggregation endpoints in `server.ts`, pass Firebase ID tokens via client headers (`Authorization: Bearer <token>`), and verify with automated middleware unit tests.
