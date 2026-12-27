# M2 Global Knowledge & Intelligence System (Foundation v1.0.0)
**Module Extension:** M2 Alpha Library (`MOD-13`)
**Mode:** Architecture Extension + Implementation
**Report Date:** 2026-11-24

---

## 1. Phase 1 — Integration Map (Zero Duplication Architecture)

| Existing M2 Subsystem | Location | How Reused / Extended |
|---|---|---|
| **M2 Alpha Library Engine (`MOD-13`)** | `src/core/library-engine.ts` | Preserved Nursery/Primary/Secondary syllabus catalog, chapter reader, progress, and missing-book notifications. Extended via `fetchGlobalKnowledge(...)` and single-click publishing of verified research briefs into the school textbook catalog. |
| **M2 Alpha Library UI** | `src/modules/library/M2AlphaLibraryModule.tsx` | Added a 5-tab navigation strip (`Syllabus Textbooks` \| `Global Knowledge Research` \| `40+ Domains & Connectors` \| `Knowledge Memory Vault` \| `Architecture & Verification`) mounting `GlobalKnowledgeWorkspace.tsx`. |
| **AI Core (`@google/genai`)** | `server.ts`, `src/server/global-knowledge-service.ts` | Reuses the server-side `GoogleGenAI` client (`gemini-4-hydrogen`) exclusively behind School Admin & Super Admin RBAC (`403` for Teacher/Student/Bursar), adding live `tools: [{ googleSearch: {} }]` grounding extraction. |
| **Universal Connectivity Driver** | `src/core/connectivity-driver.ts` | Registered `knowledge:research_completed`, `knowledge:memory_indexed`, and `knowledge:domain_registered` events on the zero-delay cross-module bus. |
| **Security Audit & Auth** | `src/core/audit-engine.ts`, `src/server/auth-service.ts`, `server.ts` | Reused cookie session validation (`getAuthenticatedUserFromRequest`), `requireCsrf`, tenant checks, and `SecurityAuditEngine` logging across all `/api/library/knowledge/*` endpoints. |

---

## 2. Phase 2 & Phase 7 — Global Domain Registry & 7 Specialized Intelligence Modules

- **40 Core Knowledge Domains (`DOM-01` through `DOM-40`)** implemented in `src/core/global-domain-registry.ts`, covering Medicine & Healthcare (`DOM-01`), Nursing & Midwifery (`DOM-02`), Public Health (`DOM-03`), Pharmaceutical Sciences (`DOM-04`), Law & International Law (`DOM-05`), Sharia & Islamic Jurisprudence (`DOM-06`), Government & Public Administration (`DOM-07`), Politics & International Relations (`DOM-08`), National & Global Security (`DOM-09`), Cybersecurity & Digital Forensics (`DOM-10`), AI (`DOM-11`), Computer Science (`DOM-12`), Engineering (`DOM-13`), Physics & Astronomy (`DOM-14`), Chemistry & Biology (`DOM-15`), Mathematics & Statistics (`DOM-16`), Agriculture & Veterinary (`DOM-17`), Economics & Finance (`DOM-18`), Business (`DOM-19`), Education (`DOM-20`), Psychology (`DOM-21`), Sociology (`DOM-22`), History & Archaeology (`DOM-23`), Geography & Geopolitics (`DOM-24`), Environment & Climate (`DOM-25`), Religion & Comparative Theology (`DOM-26`), Nutrition (`DOM-27`), Human Development & Ageing (`DOM-28`), Transportation (`DOM-29`), Communication (`DOM-30`), Architecture (`DOM-31`), Energy (`DOM-32`), Disaster Management (`DOM-33`), Humanitarian Affairs (`DOM-34`), Sports (`DOM-35`), Arts/Literature/Languages (`DOM-36`), Philosophy & Ethics (`DOM-37`), Space & Satellite (`DOM-38`), Employment & Labour (`DOM-39`), and General Human Life & Society (`DOM-40`).
- **Unlimited Dynamic Future Domain Registration:** `POST /api/library/knowledge/domains` dynamically assigns sequential IDs (`DOM-41+`), links them to one of the 7 Specialized Intelligence Modules, and applies safety/verification templates immediately.
- **7 Specialized Intelligence Modules:** `health`, `legal_sharia`, `government`, `political`, `security`, `scientific`, and `human_life` — each enforcing strict non-impersonation disclaimers (never impersonating a licensed doctor, attorney, government authority, or mufti/religious scholar) and escalation rules.

---

## 3. Phase 3 — Source Connector Registry & Live Endpoint Verification

All external repository connectors live in `src/core/global-source-connectors.ts` with sliding-window rate limits, TTL response caching, bounded retries, and strict SSRF host allowlisting.

**Live Connector Probe Summary (`2026-11-24T18:17:16Z`):**

| Connector ID | Category | Live Status | Samples Returned | Latency | Observed Note |
|---|---|---|---|---|---|
| `pubmed` | `HEALTH` | Operational | 2 | 639 ms | Live NCBI Entrez search + summary |
| `europe_pmc` | `HEALTH` | Unavailable (Upstream Timeout) | 0 | 14354 ms | Real upstream `www.ebi.ac.uk` timeout/503 handled cleanly |
| `who_gho` | `HEALTH` | Operational | 2 | 36 ms | Live WHO OData indicator query |
| `openalex` | `SCIENCE` | Operational | 2 | 497 ms | Live scholarly works + abstract inversion |
| `crossref` | `SCIENCE` | Operational | 2 | 1315 ms | Live DOI registry lookup |
| `arxiv` | `SCIENCE` | Operational | 2 | 17 ms | Live Atom XML preprint feed |
| `semantic_scholar` | `SCIENCE` | Unavailable (Upstream Rate Limit) | 0 | 708 ms | Real upstream `HTTP 429` reported honestly |
| `world_bank` | `INTERNATIONAL` | Operational | 2 | 243 ms | Live World Bank WDS archives |
| `federal_register` | `GOVERNMENT` | Operational | 2 | 512 ms | Live U.S. Federal Register gazette API |
| `alquran_cloud` | `RELIGION` | Operational | 2 | 53 ms | Live Surah:Ayah search & citation |
| `wikipedia` | `GENERAL_KNOWLEDGE` | Operational | 2 | 525 ms | Multilingual Wikimedia search API |
| `wikidata` | `GENERAL_KNOWLEDGE` | Operational | 2 | 314 ms | Structured entity graph lookup |
| `gemini_google_search` | `GOVERNMENT` | Configured | 0 (Key Probe) | 1 ms | Server `GEMINI_API_KEY` verified active |

---

## 4. Phase 4 & Phase 5 — 15-Step Research Workflow & 9-Tier Evidence Verification

- **9 Research Depth Modes:** `quick`, `deep`, `comparative`, `historical`, `scientific`, `legal`, `investigative`, `technical`, `multidisciplinary`.
- **15-Step Pipeline Trace:** Recorded transparently in every `GlobalResearchReport` (`pipelineSteps`), including language detection, domain classification, worldwide jurisdiction evaluation, currency check, strategy planning, internal memory lookup, parallel `Promise.allSettled` external connector queries, metadata normalization, 9-tier evidence classification, contradiction detection, optional admin-only AI grounded synthesis, uncertainty reporting, safety policy enforcement, adaptive 4-level answer formatting (`beginner`, `intermediate`, `advanced`, `expert`), and memory indexing.
- **9 Verification Categories:** `verified_official`, `peer_reviewed`, `multiple_source_corroboration`, `single_source`, `historical`, `expert_interpretation`, `unverified_claim`, `conflicting_evidence`, `ai_generated_inference`. Numeric confidence percentages and synthetic citations are strictly prohibited.

---

## 5. Phase 6, 8, 9, 10 — Multilingual Honesty, 5-Bucket Memory & Worldwide Context

- **Multilingual Registry:** Tested languages (`en`, `ha`, `ar`, `fr`, `es`, `yo`, `ig`, `sw`, `pt`, `zh`, `hi`, `ur`, `de`, `ja`) vs explicitly marked untested regional/endangered languages (`ff` Fulfulde, `kr` Kanuri, `nv` Navajo) where `languageTestingPassed: false` automatically appends an honesty warning instead of claiming fluency.
- **5 Separated Memory Buckets:** `permanent_reference`, `official_external_records`, `uploaded_documents`, `temporary_research`, `conversation_memory`.
  - Unverified AI outputs (`ai_generated_inference`, `unverified_claim`, `verifiedKnowledge: false`) are programmatically rejected (`400`) from `permanent_reference`.
  - Long documents support paragraph-boundary chunking (`longDocumentMode: true`), SHA-style `contentHash` deduplication, and versioned corrections (`v1 -> v2 -> ...`).
- **Worldwide Context Engine:** Identifies country, jurisdiction, and target timeframe; triggers clarifying jurisdiction prompts for legal, Sharia, government, or labour questions lacking country/school context.

---

## 6. Phase 11 & Security Verification

- **Server-Only Secrets:** `GEMINI_API_KEY` remains strictly server-side in `server.ts`.
- **RBAC & CSRF:** Unauthenticated requests return `401`. Domain registration/listing (`POST /domains`), connector diagnostics (`GET /connectors`, `POST /connectors/:id/test`), architecture/telemetry reports (`GET /reports`), and all Knowledge Memory Vault endpoints (`GET/POST/PATCH/DELETE /api/library/knowledge/memory*`) are restricted exclusively to `super_admin` (`403` for `school_admin`, `teacher`, `student`, `bursar`, etc.), and hidden from non-Super Admin UI tabs. Language registration (`POST /languages`), textbook publishing (`alpha-ai/recommend`, `books`), and AI grounded research (`useAiSynthesis: true`) return `403` for Teachers, Students, and Bursars. All write endpoints enforce `requireCsrf`.
- **SSRF Protection:** `assertSafeConnectorUrl` blocks non-`https:` protocols, localhost, private/loopback IP literals, and non-allowlisted hostnames (`400`).
- **Defensive-Only Security Boundary:** Offensive malware/exploit queries are automatically blocked and redirected toward defensive standards (NIST CSF / OWASP ASVS).

---

## 7. Phase 13 Test Execution Results

1. **`scripts/test-global-knowledge-system.ts`** (20 scenarios + domain/module registry + 13 live connector probes): **28 PASSED, 0 FAILED**.
2. **`scripts/test-alpha-ai-library-workflow.ts`** (existing Nursery/Primary/Secondary M2 Alpha Library RBAC & notifications): **41 PASSED, 0 FAILED**.
3. **Frontend & Server Compilation (`npm run build` / `compile_applet`)**: **Succeeded**.

---

## 8. Known Upstream Limitations & Recommended Next Steps

- **Upstream Rate Limits & Transient Availability:** External public endpoints (`europe_pmc` on `www.ebi.ac.uk`, `semantic_scholar` without dedicated API key, and upstream `gemini-4-hydrogen` under peak load) can intermittently return `429`, `503`, or timeouts. The system logs these honestly in `sourcesNotConsulted` and falls back to responsive operational repositories without inventing citations.
- **Next Steps:**
  1. Persist `GlobalKnowledgeMemoryEngine` records and custom domains in PostgreSQL (`src/db/`) alongside existing school tables if cross-restart persistence is desired beyond runtime memory.
  2. Configure optional polite API keys (`SEMANTIC_SCHOLAR_API_KEY` / `NCBI_API_KEY`) in server environment secrets to raise upstream rate ceilings.
  3. Expand native-speaker fluency evaluations for registered regional languages (`ff`, `kr`, `nv`) before flipping `languageTestingPassed` to `true`.
