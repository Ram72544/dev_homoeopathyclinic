# WEBSITE AND VITALIS ARCHITECTURE BLUEPRINT

> **Audit Scope & Guarantee:** 100% read-only architectural, dependency, bundle, and runtime performance audit of `dev_homoeopathyclinic`. Zero application, dataset, or configuration files were modified during this audit. All versions, file sizes, line counts, import edges, and chunk metrics below were measured directly on disk.

---

## 1. Framework, Build & Configuration Snapshot

### 1.1 Runtime & Library Versions (`package.json`)
- **Project:** `clinic-web` (`0.1.0`, `"private": true`)
- **Core Framework:**
  - `next`: `^16.5.1` (installed `16.5.1`)
  - `react`: `19.2.4`
  - `react-dom`: `19.2.4`
  - `typescript`: `^5` (`@types/node`: `^20`, `@types/react`: `^19`, `@types/react-dom`: `^19`)
- **Styling & UI Primitives:**
  - `tailwindcss`: `^4` (`@tailwindcss/postcss`: `^4`)
  - `clsx`: `^2.1.1`, `tailwind-merge`: `^3.6.0`
  - `@radix-ui/react-dialog`: `^1.1.20`
  - `lucide-react`: `^1.25.0`
  - `next-themes`: `^0.4.6`
  - `framer-motion`: `^12.43.0`
  - `embla-carousel-react`: `^8.6.0`, `embla-carousel-autoplay`: `^8.6.0`
- **Forms, Validation & Cloud Persistence:**
  - `react-hook-form`: `^7.82.0`, `@hookform/resolvers`: `^5.4.0`, `zod`: `^4.4.3`
  - `firebase`: `^13.1.0`
- **PDF Viewing, Extraction & Export:**
  - `pdfjs-dist`: `^6.5.438` (paired with `public/pdf.worker.min.mjs`, `1,271,915` bytes)
  - `pdf-lib`: `^1.17.1`
- **Telemetry:**
  - `@vercel/analytics`: `^2.0.1`, `@vercel/speed-insights`: `^2.0.0`
- **Linting:**
  - `eslint`: `^9`, `eslint-config-next`: `^16.5.1` (`eslint.config.mjs` ignores `.next/**`, `out/**`, `build/**`, `.claude/**`, `Logo_Assets/**`, `scripts/**`, `testing/**`, `public/pdf.worker.min.mjs`)

### 1.2 NPM & Vercel Build Scripts (`package.json` & `vercel.json`)
- `"dev"`: `next dev`
- `"build"`: `next build --webpack` *(also invoked by `vercel.json`: `"buildCommand": "npm run build"`)*
- `"start"`: `next start`
- `"lint"`: `eslint`
- `"test:e2e"`: `npm run test:e2e --prefix testing`
- `"test:ui"`: `npm run test:ui --prefix testing`
- **Offline Data / ETL / Validation Scripts** *(invoked directly via `node` or `python3`, not registered in `package.json`)*:
  - `node scripts/integrate-kents-repertory-pdf.mjs`
  - `node scripts/validate-vitalis-data.mjs`
  - `node scripts/build-vitalis-normalized.mjs`
  - `node scripts/build-vitalis-study-and-repertories.mjs`
  - `node scripts/build-unified-boericke-pdf.mjs`
  - `node scripts/build-classical-library.mjs`
  - `node scripts/build-tier1-enrichments.mjs`
  - `node scripts/fix-boericke-mm.mjs`
  - `node scripts/import-external-repertory.mjs`
  - `python3 scripts/etl/run_vitalis_pipeline.py` (orchestrates `normalize_remedies.py`, `merge_repertories.py`, `enrich_taxonomy.py`, `generate_synonyms.py`)

### 1.3 `next.config.ts` Breakdown (`96` lines)
- **Bundler / Tracing Overrides:**
  - `poweredByHeader: false`
  - `outputFileTracingIncludes`: `{ "/api/admin/repertory": ["./data/repertory/**/*"] }` *(No `webpack` override function, no `serverExternalPackages`, no `experimental` flags, no `redirects` or `rewrites`.)*
- **Images:**
  - `images: { qualities: [75, 85, 90, 95, 100], dangerouslyAllowSVG: false }`
- **Response Security & Cache Headers (`async headers()`):**
  - `/(.*)`: `Strict-Transport-Security`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=()`, plus static baseline `Content-Security-Policy` (`proxy.ts` dynamically overrides CSP per page response with a per-request `'nonce-...' 'strict-dynamic'`).
  - `/admin/:path*` & `/api/admin/:path*`: `Cache-Control: no-store, no-cache, must-revalidate, private`, `Pragma: no-cache`, `Expires: 0`.

### 1.4 `tsconfig.json` Breakdown (`34` lines)
- `target: "ES2017"`, `strict: true`, `module: "esnext"`, `moduleResolution: "bundler"`, `jsx: "react-jsx"`, `incremental: true`, `noEmit: true`.
- **Path Aliases:** `"@/*": ["./*"]`
- **Excludes:** `["node_modules", "testing"]`

---

## 2. Complete Directory Structure & File Inventory

Classification legend:
- **`[MAIN WEBSITE]`**: Clinic public landing page, appointment booking, enquiry capture, patient EMR dashboard, bookings, handwriting cleanup UI/API.
- **`[VITALIS]`**: Vitalis Clinical Repertory & Materia Medica engine, Study Material PDF reader, classical datasets, ETL pipelines, and PostgreSQL schema.
- **`[SHARED / CORE]`**: Root app shell, fonts/styles, CSP/auth proxy, authentication/session/security/crypto/Firestore infrastructure, and reusable UI primitives.

```text
dev_homoeopathyclinic/
├── next.config.ts                            [SHARED / CORE] (96 lines) Security headers, image config, repertory file tracing
├── proxy.ts                                  [SHARED / CORE] (140 lines) Auth cookie gate for /admin/* & per-request CSP nonce
├── tsconfig.json                             [SHARED / CORE]
├── eslint.config.mjs                         [SHARED / CORE]
├── firebase.json / firestore.rules           [SHARED / CORE]
├── vercel.json                               [SHARED / CORE]
│
├── app/
│   ├── layout.tsx                            [SHARED / CORE] (203 lines) Google Fonts, JSON-LD schema, CSP nonce via connection(), Theme/Motion providers
│   ├── globals.css                           [SHARED / CORE] (309 lines) Tailwind v4 theme variables & custom animations
│   ├── icon.png / opengraph-image.tsx        [MAIN WEBSITE]
│   ├── robots.ts / sitemap.ts                [MAIN WEBSITE]
│   ├── page.tsx                              [MAIN WEBSITE] (42 lines) Public clinic landing page
│   │
│   ├── admin/
│   │   ├── layout.tsx                        [SHARED / CORE] (38 lines) Ambient admin wrapper + AdminSessionWatcher
│   │   ├── login/page.tsx                    [SHARED / CORE] (257 lines) Staff password login UI
│   │   ├── page.tsx                          [MAIN WEBSITE] (1,140 lines) Patient Records, Bookings & Clinical Notepad portal
│   │   ├── repertory/page.tsx                [VITALIS] (14 lines) Metadata + <RepertoryStudio />
│   │   └── study-material/page.tsx           [VITALIS] (19 lines) Reads `?book=` searchParam + <StudyReader />
│   │
│   └── api/
│       ├── book-appointment/route.ts         [MAIN WEBSITE] (392 lines) Public consultation booking endpoint
│       ├── enquiry/route.ts                  [MAIN WEBSITE] (231 lines) Public contact enquiry endpoint
│       └── admin/
│           ├── login/route.ts                [SHARED / CORE] Staff sign-in
│           ├── logout/route.ts               [SHARED / CORE] Session revocation
│           ├── session/route.ts              [SHARED / CORE] Session introspection
│           ├── bookings/route.ts             [MAIN WEBSITE] (185 lines) Booking status updates
│           ├── patients/route.ts             [MAIN WEBSITE] (662 lines) Patient CRUD (Firestore + local encrypted JSON)
│           ├── clean-writing/route.ts        [MAIN WEBSITE + VITALIS COUPLING] (421 lines) Groq/AI handwriting cleanup; calls lib/clinical-spellcheck.ts -> lib/repertory-engine.ts
│           ├── repertory/route.ts            [VITALIS] (239 lines) Vitalis Repertory, MM, Philosophy & Clipboard Matrix API
│           └── study-notes/route.ts          [VITALIS] Saves highlights/bookmarks/ink strokes per book
│
├── components/
│   ├── theme-provider.tsx                    [SHARED / CORE]
│   ├── theme-toggle.tsx                      [SHARED / CORE]
│   ├── smooth-scroll-provider.tsx            [SHARED / CORE] (57 lines) Framer Motion LazyMotion(domAnimation) + anchor smooth scroll
│   ├── public-telemetry.tsx                  [SHARED / CORE] Vercel Analytics & Speed Insights
│   ├── ui/
│   │   ├── dialog.tsx                        [SHARED / CORE] Radix Dialog wrapper
│   │   └── modern-date-picker.tsx            [SHARED / CORE] (422 lines) Used by public appointment form & admin patient form
│   │
│   ├── navbar.tsx / hero.tsx / trust-ribbon.tsx / about.tsx
│   ├── what-we-treat.tsx / disease-modal.tsx / why-homeopathy.tsx
│   ├── testimonials.tsx / contact.tsx / appointment-form.tsx
│   ├── footer.tsx / mobile-sticky-bar.tsx    [MAIN WEBSITE] (12 public landing components)
│   │
│   └── admin/
│       ├── admin-header.tsx                  [SHARED / CORE] (158 lines) Portal header linking to /admin/repertory & /admin/study-material
│       ├── admin-session-watcher.tsx         [SHARED / CORE] Idle timeout & logout storage cleanup
│       ├── delete-confirm-modal.tsx          [MAIN WEBSITE] Patient delete dialog
│       ├── firebase-status-modal.tsx         [MAIN WEBSITE] Firestore connection status modal
│       ├── freeform-pencil-pad.tsx           [MAIN WEBSITE] (1,779 lines) Stylus/ink clinical notepad
│       ├── patient-detail-modal.tsx          [MAIN WEBSITE] (610 lines) Patient chart viewer (displays saved repertorizations inside notes)
│       ├── patient-form-modal.tsx            [MAIN WEBSITE] (1,172 lines) Intake / revisit modal
│       ├── patient-stats.tsx                 [MAIN WEBSITE] Patient KPI cards
│       ├── chapters-panel.tsx                [VITALIS] Unified chapter sidebar & remedy filter
│       ├── repertory-studio.tsx              [VITALIS] (2,841 lines) Repertory, MM, Philosophy search, clipboards & matrix workspace
│       └── study-reader.tsx                  [VITALIS] (2,731 lines) PDF.js study library + annotations + pdf-lib export
│
├── lib/
│   ├── admin-auth.ts                         [SHARED / CORE] (315 lines) HMAC/JWT session cookies & revocation list
│   ├── field-crypto.ts                       [SHARED / CORE] (191 lines) Field-level AES-GCM encryption for PHI
│   ├── logger.ts                             [SHARED / CORE] Redacted structured server logger
│   ├── security.ts                           [SHARED / CORE] (248 lines) IP extraction, rate limiting (Upstash/memory), CSRF origin check
│   ├── server-firestore.ts                   [SHARED / CORE] (368 lines) Firestore REST client for patients, bookings & study notes
│   ├── utils.ts                              [SHARED / CORE] (169 bytes) `cn()` utility
│   ├── site-config.ts                        [MAIN WEBSITE] (524 lines) Clinic services, FAQ, doctors, contact info
│   ├── booking-store.ts                      [MAIN WEBSITE] (175 lines) Booking persistence
│   ├── patient-types.ts / patient-service.ts / patient-history.ts / sample-patients.ts [MAIN WEBSITE]
│   ├── clinical-spellcheck.ts                [MAIN WEBSITE + VITALIS COUPLING] (359 lines) Imports `getRepertoryLexiconSeeds` from `repertory-engine.ts`
│   ├── repertory-types.ts                    [VITALIS] (183 lines) Vitalis DTO & type contracts
│   ├── repertory-engine.ts                   [VITALIS] (1,133 lines) In-memory gzipped repertory/MM/philosophy search & matrix scorer
│   ├── study-books.ts                        [VITALIS] `STUDY_BOOKS` catalog, highlight colors & annotation types
│   └── study-custom-books.ts                 [VITALIS] IndexedDB client storage for user-uploaded PDFs
│
├── data/
│   ├── .revoked-sessions.json                [SHARED / CORE] Revoked JTI store (local dev)
│   ├── patients.json / booking-requests.json / enquiries.json [MAIN WEBSITE] Local JSON fallbacks (`<= 909 B`)
│   └── repertory/                            [VITALIS] 16 files (~28 MB dir size) — 9 runtime + 7 ETL/golden artifacts
│
├── public/
│   ├── favicon.ico / icon.png / logo-* / images/* / fonts/palisade.otf / downloads/* [MAIN WEBSITE]
│   ├── pdf.worker.min.mjs                    [VITALIS] (1,271,915 B) PDF.js web worker
│   └── books/*.pdf                           [VITALIS] 7 classical homoeopathy PDFs (~23.0 MiB total)
│
├── reference-books/                          [VITALIS] (Gitignored local archival PDFs & original JSON, ~28 MB)
├── scripts/                                  [VITALIS] 10 `.mjs` scripts + `scripts/etl/*` Python pipeline (~300 KB)
├── sql/vitalis_v2_schema.sql                 [VITALIS] PostgreSQL + `pgvector` schema
└── testing/                                  [MAIN WEBSITE] Playwright E2E suite
```

---

## 3. Routing, URL Map & Navigation Architecture

### 3.1 Complete Route Inventory (App Router Only — No `pages/`, `loading.tsx`, `error.tsx`, or `template.tsx`)

| URL / Endpoint | Source File | Auth Gate (`proxy.ts` / Route) | Classification |
| :--- | :--- | :--- | :--- |
| `/` | `app/page.tsx` | Public | `[MAIN WEBSITE]` |
| `/admin/login` | `app/admin/login/page.tsx` | Public (redirects to `/admin` if valid session) | `[SHARED / CORE]` |
| `/admin` | `app/admin/page.tsx` | Session cookie required (`proxy.ts`) | `[MAIN WEBSITE]` |
| `/admin/repertory` | `app/admin/repertory/page.tsx` | Session cookie required (`proxy.ts`) | `[VITALIS]` |
| `/admin/study-material` | `app/admin/study-material/page.tsx` | Session cookie required (`proxy.ts`) | `[VITALIS]` |
| `/api/book-appointment` | `app/api/book-appointment/route.ts` | Public (`POST`) | `[MAIN WEBSITE]` |
| `/api/enquiry` | `app/api/enquiry/route.ts` | Public (`POST`) | `[MAIN WEBSITE]` |
| `/api/admin/login` | `app/api/admin/login/route.ts` | Password + rate limit + CSRF | `[SHARED / CORE]` |
| `/api/admin/logout` | `app/api/admin/logout/route.ts` | Session cookie | `[SHARED / CORE]` |
| `/api/admin/session` | `app/api/admin/session/route.ts` | Session cookie | `[SHARED / CORE]` |
| `/api/admin/patients` | `app/api/admin/patients/route.ts` | Session cookie + CSRF (`POST`/`PATCH`/`DELETE`) | `[MAIN WEBSITE]` |
| `/api/admin/bookings` | `app/api/admin/bookings/route.ts` | Session cookie + CSRF | `[MAIN WEBSITE]` |
| `/api/admin/clean-writing` | `app/api/admin/clean-writing/route.ts` | Session cookie + rate limit (`POST`) | `[MAIN WEBSITE]` *(uses Vitalis spellcheck seeds)* |
| `/api/admin/repertory` | `app/api/admin/repertory/route.ts` | Session cookie (`GET` & `POST`) + CSRF (`POST`) | `[VITALIS]` |
| `/api/admin/study-notes` | `app/api/admin/study-notes/route.ts` | Session cookie + CSRF | `[VITALIS]` |
| `/icon.png`, `/opengraph-image`, `/robots.txt`, `/sitemap.xml` | App metadata routes | Public | `[MAIN WEBSITE]` |

**URL Preservation Strategy for Isolation:** Next.js Route Groups such as `app/(vitalis)/admin/repertory/page.tsx` and `app/(vitalis)/admin/study-material/page.tsx` (or re-exporting from `modules/vitalis/...`) allow moving all Vitalis code into an isolated module folder while preserving `/admin/repertory`, `/admin/study-material`, `/api/admin/repertory`, and `/api/admin/study-notes` identically.

### 3.2 Navigation & Transition Flow
- **Main Website ↔ Admin/Vitalis:**
  - Public landing `/` has no link to Vitalis.
  - Inside `/admin`, `components/admin/admin-header.tsx` renders `<Link href="/admin/repertory">` (**Vitalis**, lines `85–92`) and `<Link href="/admin/study-material">` (**Study Material**, lines `94–101`).
  - From `/admin/repertory` (`components/admin/repertory-studio.tsx`), `<Link href="/admin">` (line `823`) returns to Patients and `<Link href="/admin/study-material">` (line `831`) jumps to Study Material.
  - From `/admin/study-material` (`components/admin/study-reader.tsx`), `<Link href="/admin">` returns to Patients and `<Link href="/admin/repertory">` (line `1733`) jumps to Vitalis.
- **Inside `/admin/repertory` (Single-Page Client State):**
  - Mode switching (`Rubrics` | `Materia Medica` | `Philosophy`) is **100% client-state driven** (`searchMode` state via `switchSearchMode()` in `repertory-studio.tsx:464–478`), **not** URL-routed (`?mode=` or sub-routes are not used).
  - Case taking clipboards (`Clipboard 1`, `Clipboard 2`, etc.) are persisted strictly in browser `sessionStorage` under `"vitalis_repertory_clipboards_v2"` (`repertory-studio.tsx:47`), plus an inline **Save Remedy & Repertorization to Patient** modal calling `GET/PATCH /api/admin/patients` directly.
  - Study Material reading uses `?book=<id>` URL query param (`app/admin/study-material/page.tsx:15`) to initialize `<StudyReader initialBookId={params.book} />`, while book switching inside the reader happens in client React state.

---

## 4. Dependency Graph & Hardcoded Path Matrix

### 4.1 Inbound Edges into Vitalis (Files Outside Vitalis Importing Vitalis)

| Outside File | Vitalis Target Imported / Called | Purpose & Coupling Risk |
| :--- | :--- | :--- |
| `lib/clinical-spellcheck.ts:1` | `@/lib/repertory-engine` (`getRepertoryLexiconSeeds`) | **HIGH RISK:** Triggers full `loadEngine()` (`~50 MiB` JSON decompression) during `/api/admin/clean-writing` Refine, even though `next.config.ts` does not trace `data/repertory/` for `/api/admin/clean-writing` (fails silently in `try/catch` at `clean-writing/route.ts:395` if absent). |
| `app/api/admin/clean-writing/route.ts:13–16` | `@/lib/clinical-spellcheck` (transitively `repertory-engine.ts`) | Transitive server coupling between handwriting OCR cleanup and Vitalis datasets. |
| `lib/server-firestore.ts:4` | `import type { StudyBookState } from "@/lib/study-books"` | Type-only import (`notes/highlights/bookmarks` persisted under Firestore collection in `server-firestore.ts`). |
| `components/admin/admin-header.tsx:86,95` | Routes `/admin/repertory`, `/admin/study-material` | Navigation links only. |
| `components/admin/admin-session-watcher.tsx:8–9` | SessionStorage key `"clinic_repertory_clipboards_v1"` | **STALE KEY:** Clears `_v1`, leaving `repertory-studio.tsx`'s `"vitalis_repertory_clipboards_v2"` in `sessionStorage` on logout. |
| `components/admin/repertory-studio.tsx` *(reverse workflow)* | `PatientRecord`, `/api/admin/patients` | Vitalis writes repertorization summaries directly to Main Website patient visits (`repertory-studio.tsx:44` + `fetch("/api/admin/patients")`). |

### 4.2 Outbound Edges from Vitalis to Main Website / Shared Core

| Vitalis File | Shared / Main Website Dependency | Target |
| :--- | :--- | :--- |
| `components/admin/repertory-studio.tsx:44` | Type import + `/api/admin/patients` (`GET`, `PATCH`) | `@/lib/patient-types` |
| `app/api/admin/repertory/route.ts:4–11` | Auth cookies, IP, CSRF, no-store headers, logger | `@/lib/admin-auth`, `@/lib/security`, `@/lib/logger` |
| `app/api/admin/study-notes/route.ts:3–14` | Auth cookies, CSRF, no-store headers, Firestore storage | `@/lib/admin-auth`, `@/lib/security`, `@/lib/server-firestore` |
| `app/admin/layout.tsx` | Shared layout wrapper & `AdminSessionWatcher` | Parent Next.js layout for `/admin/repertory` & `/admin/study-material` |

### 4.3 Hardcoded Filesystem & Asset Path Matrix

| Location | Reference String / Pattern | Relocate Action Required |
| :--- | :--- | :--- |
| `next.config.ts:21` | `outputFileTracingIncludes: { "/api/admin/repertory": ["./data/repertory/**/*"] }` | Narrow to the **9 runtime `.json.gz` files** (exclude 15.6 MB of ETL datasets), and update if `data/repertory/` moves. |
| `lib/repertory-engine.ts:296–317` | `path.join(process.cwd(), "data", "repertory")` + 9 `.json.gz` filenames | Must update base path if `data/repertory/` moves (or parameterize via env/module root helper). |
| `lib/study-books.ts:62,75,88,101,114,127,140` | `fileUrl: "/books/<name>.pdf"` (7 PDFs) | Keep served from `public/books/*.pdf` for zero URL breakage. |
| `components/admin/study-reader.tsx:336,1514` | `pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs"` | Keep `public/pdf.worker.min.mjs` (`1.27 MB`) at `/pdf.worker.min.mjs`. |
| `scripts/*.mjs` (`build-*.mjs`, `integrate-kents-repertory-pdf.mjs`, `validate-vitalis-data.mjs`) | `path.join(process.cwd(), "data/repertory/...")`, `public/books/...`, `reference-books/...`, `sql/vitalis_v2_schema.sql`, `lib/study-books.ts` | Keep root-relative or centralize path constants when isolating `scripts/`. |
| `scripts/etl/*.py` | `data/repertory/*`, `scripts/etl/run_vitalis_pipeline.py` | Keep `work_dir` / relative paths aligned with `data/repertory/`. |
| `app/api/admin/patients/route.ts:36–38`, `lib/booking-store.ts:25–27`, `app/api/enquiry/route.ts:12–13`, `lib/admin-auth.ts:26` | `path.join(process.cwd(), "data", ...)` | Main Website & auth fallback storage in `data/` — must stay outside any Vitalis-only data move. |

---

## 5. Data Loading, Memory & Bundle Weight Audit

### 5.1 Disk Sizes of Vitalis Datasets & Static Books

**`data/repertory/` (`16` files, `29,422,713` bytes / ~`28.1` MiB compressed):**

| File | Exact Bytes | Loaded by Runtime Engine? | Uncompressed / Purpose |
| :--- | ---: | :--- | :--- |
| `vitalis-normalized.json.gz` | `13,673,748` | **No** (ETL/validator only) | Normalized 4-table JSON export (`2,566` meds, `176,650` rubrics, `1,068,963` links, `3,356` aliases) |
| `classical-mm.json.gz` | `6,376,370` | **Yes** (`repertory-engine.ts:306`) | Hahnemann, Boger, Clarke, Hering, Farrington Materia Medica |
| `unified-rep.json.gz` | `4,459,280` | **Yes** (`repertory-engine.ts:297`) | `37` chapters, `176,650` rubrics, `1,068,963` remedy links |
| `repertory-publicum.json.gz` | `2,138,883` | **No** (ETL/validator only) | Base Kent 1916 OOREP extract (`74,662` rubrics) |
| `study-mm.json.gz` | `1,318,952` | **Yes** (`repertory-engine.ts:301`) | Allen, Kent, Nash study Materia Medica |
| `boericke-mm.json.gz` | `507,394` | **Yes** (`repertory-engine.ts:298`) | `688` merged Boericke Materia Medica chapters |
| `philosophy-corpus.json.gz` | `387,653` | **Yes** (`repertory-engine.ts:315`) | `627` philosophy, Organon, Prescriber & methodology guide entries |
| `boericke-rep.json.gz` | `256,450` | **No** (merged into `unified-rep`) | Standalone Boericke clinical repertory |
| `boger-rep.json.gz` | `252,634` | **No** (merged into `unified-rep`) | Standalone Boger repertory |
| `allen-rep.json.gz` | `102,460` | **No** (merged into `unified-rep`) | Standalone Allen Fever/Repertory |
| `remedy-taxonomy.json.gz` | `14,801` | **Yes** (`repertory-engine.ts:313`) | Kingdom/family/periodic/thermal metadata (`1,267` remedies) |
| `repertory-crossrefs.json.gz` | `11,496` | **Yes** (`repertory-engine.ts:317`) | `542` resolved cross-references |
| `vitalis-golden-sample.json` | `15,966` | **No** (validation artifact) | Golden sample test fixture |
| `remedy-relations.json.gz` | `3,713` | **Yes** (`repertory-engine.ts:316`) | `356` remedy relationship graphs |
| `provings-registry.json.gz` | `3,662` | **No** (validation/audit only) | Open provings & pharmacopoeia registry |
| `clinical-synonyms.json.gz` | `1,225` | **Yes** (`repertory-engine.ts:314`) | `64` token synonym groups |

**`public/books/` (`7` PDFs, `24,081,183` bytes / ~`23.0` MiB) & `public/pdf.worker.min.mjs` (`1,271,915` bytes):**
- `kents-repertory.pdf` (`14,754,029` B), `boericke-materia-medica-repertory.pdf` (`2,704,549` B), `allens-keynotes.pdf` (`2,481,041` B), `kent-materia-medica.pdf` (`2,453,266` B), `nash-leaders-therapeutics.pdf` (`675,546` B), `organon-of-medicine.pdf` (`520,747` B), `kent-homoeopathic-philosophy.pdf` (`492,007` B).

### 5.2 Runtime Engine Decompression, Singleton Caching & Memory Footprint
- **Trigger Timing:** Lazy on first request (importing `lib/repertory-engine.ts` took **`9 ms`**; calling `getRepertoryInitData()` / `loadEngine()` blocked synchronously for **`349 ms`** on cold load).
- **Singleton Caching:** Stored on `globalThis.__vitalisEngineV5` (`repertory-engine.ts:150–152, 292, 495`), surviving across warm serverless invocations and Next.js server requests in the same worker process.
- **Uncompressed Memory Weight:** Decompressing the 9 runtime `.json.gz` files yields **`52,648,337` bytes (`~50.2` MiB)** of raw JSON strings before JS object graph allocation (`heapUsed`: **`193` MB**, `rss`: **`504` MB** after `loadEngine()` completes).
- **Client Boundary Safety:** Verified **zero** imports of `lib/repertory-engine.ts`, `.json.gz` datasets, or Node `fs`/`zlib` inside any `"use client"` file. Client components import only TypeScript interfaces (`@/lib/repertory-types`) or `STUDY_BOOKS` metadata (`@/lib/study-books`).

### 5.3 `"use client"` Boundaries & Compiled `.next` Bundle Metrics
- **`31` `"use client"` files** across the repo, including heavyweight admin monoliths:
  - `components/admin/repertory-studio.tsx`: **`2,841` lines** (`133,972` B source) → compiled page chunk `app/admin/repertory/page-bebe1887c3901bbe.js` = **`76` KiB**.
  - `components/admin/study-reader.tsx`: **`2,731` lines** (`107,151` B source) → compiled page chunk `app/admin/study-material/page-921daff02a8a7f85.js` = **`57` KiB**, plus lazy-loaded async chunks `9b0008ae.611eb7bf36af2ced.js` (**`437` KiB** — `pdfjs-dist`) and `969.8153177dd2e957f6.js` (**`412` KiB** — `pdf-lib`).
  - `components/admin/freeform-pencil-pad.tsx`: **`1,779` lines** (`60,018` B source).
  - `components/admin/patient-form-modal.tsx`: **`1,172` lines** (`49,810` B source).
  - `app/admin/page.tsx`: **`1,140` lines** (imports all admin modals + `freeform-pencil-pad` statically inside `app/admin/page-e9a960a0cf08bb3b.js` = **`125` KiB**).
  - `app/page.tsx` client bundle: `app/page-bf20e884aeaa016c.js` = **`103` KiB**, plus shared chunks (`4bd1b696` `200` KiB, `framework` `185` KiB, `794` `239` KiB, `965` `173` KiB, `main` `136` KiB, `polyfills` `110` KiB).

---

## 6. Build Speed & Runtime Smoothness Bottlenecks Found

### 6.1 Build Time (`next build --webpack`)
1. **Over-broad Vercel Serverless File Tracing (`next.config.ts:21`):** `"./data/repertory/**/*"` forces Next.js/NFT to trace and copy `vitalis-normalized.json.gz` (`13.0` MB) and 6 other ETL-only datasets (`15.6` MB total) into the `/api/admin/repertory` function trace unnecessarily.
2. **Webpack vs Turbopack + Large Static Assets in Repo:** Running `next build --webpack` across `23` MiB of `public/books/`, `28` MiB of `data/`, and monolithic client files (`repertory-studio.tsx` `134` KB, `study-reader.tsx` `107` KB) slows bundling and typechecking (`670–1,247 ms` TS + `~2s` compile + output file tracing).
3. **Eager Modal & Notepad Imports on `/admin`:** `app/admin/page.tsx:36–40` statically imports `PatientFormModal`, `FreeformPencilPad` (`60` KB), `PatientDetailModal` (`28` KB), `DeleteConfirmModal`, and `FirebaseStatusModal` into the initial `/admin` JS bundle (`125` KiB page chunk) instead of lazy `next/dynamic`.

### 6.2 Initial Load & API Latency
1. **`await connection()` in `app/layout.tsx:171` Opts Every Route Out of Static Rendering:** Calling `connection()` in the root layout (solely to attach the CSP `x-nonce` header) forces `/` (`Main Website`) and `/admin/login` to dynamically SSR on every HTTP request, disabling CDN static caching for public pages.
2. **Large Initial Repertory Payload (`419,425` bytes JSON):** `GET /api/admin/repertory?action=init` (`lib/repertory-engine.ts:541–559`) transfers **`~410` KiB uncompressed JSON** (`1,189` remedy objects, `37` chapters, and `80` hydrated rubrics with up to `80` remedy badges each) before the interactive studio clears its `"Loading repertory rubrics..."` blocker (`repertory-studio.tsx:1338–1342`).
3. **Blocking Cold Decompression (`349 ms`, `~193 MiB` heap):** `loadEngine()` synchronously reads and gunzips `50.2` MiB of JSON across 9 datasets on the first API hit. Because `philosophy-corpus.json.gz` (`379` KB) and `classical-mm.json.gz` (`6.1` MB) are loaded inside the same monolithic `loadEngine()` call as `unified-rep.json.gz` (`4.3` MB), hitting any action (`init`, `philosophy`, or `clean-writing`) pays the entire cold-start cost at once.
4. **Hidden Server Coupling in `/api/admin/clean-writing`:** Calling `getRepertoryLexiconSeeds()` (`lib/clinical-spellcheck.ts:142`) invokes `loadEngine()` on the handwriting transcription API route without `outputFileTracingIncludes` coverage in `next.config.ts`.

### 6.3 UI & Transition Smoothness
1. **Zero `loading.tsx` / `Suspense` Route Transitions (`find app -name "loading.*"` → 0 files):** Navigating between `/admin` ↔ `/admin/repertory` ↔ `/admin/study-material` gives no instant App Router skeleton fallback while client chunks (`76` KiB + `125` KiB) and `init` APIs resolve.
2. **Synchronous Unvirtualized DOM Trees in `RepertoryStudio`:**
   - Branch browsing loads `90` rubrics/page (`limit: "90"` in `repertory-studio.tsx:338`), and search returns up to `80–120` rubrics (`route.ts:130`), each hydrating up to `220` interactive remedy chips (`repertory-engine.ts:502`). Expanding chapters/searches with high-remedy general rubrics synchronously mounts thousands of `<button>` DOM nodes without list virtualization, `useTransition`, or `useDeferredValue`.
   - Switching `Repertory` ↔ `Materia Medica` ↔ `Philosophy` triggers a `200ms` debounced `useEffect` (`repertory-studio.tsx:396–443`) that swaps a keyed scrollable container (`key={${searchMode}-...}` line `1335`) and silently discards failed/aborted responses (`if (!res.ok || cancelled) return;` line `422`), causing sudden empty-state flashes (`(0)`) instead of graceful skeleton/error feedback.
3. **`Framer Motion` Loaded Globally in `RootLayout`:** `components/smooth-scroll-provider.tsx:4` wraps `{children}` on **every** route (including `/admin`, `/admin/repertory`, and `/admin/study-material`) in `<LazyMotion features={domAnimation}>`, shipping animation runtime overhead to Vitalis clinical workspace routes that do not use landing-page animations.
4. **Large In-Memory PDF Search Index in `StudyReader`:** Searching a 2,834-page PDF (`kents-repertory.pdf`, `14.1` MiB) extracts text page-by-page client-side via `pdfjs-dist` (`437` KiB chunk) inside `study-reader.tsx` without Web Worker offloading beyond PDF parsing itself or pre-built index caching for large titles.
