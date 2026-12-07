# Changelog

## Unreleased

### Breaking changes

- Adopt published CDOP v3.0.0 across all 18 pods, discovery, validation, OpenAPI and Atlas. The `/v2` API prefix stays unchanged; document fields and joins follow v3.
- Preserve global project identity separately from native registry IDs; nest audit records and migrate methodology, standard, estimation and label paths.
- Report missing assessment and audit evidence explicitly. Preserve historical fixtures and add the reproducible CAD Trust v3 mapping review.


All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org). Releases are cut with `pnpm release` (`commit-and-tag-version`), which appends to this file from the conventional commit history.

The API major version (`/v2`) and the vendored CDOP schema version (`X-CDOP-Schema-Version`) are tracked separately; see the README.

## 0.1.0 (unreleased)

Milestone M1: a shareable, read-only reference API over a synthetic dataset.

### Added

- Separately pinned standard-track Additionality draft (`daab3d5`): schema, hypothetical worked example, validator, project documents, Atlas row and TWG review guide. Project exports contain known facts only; schema validity is explicitly distinguished from an additionality assessment. Published and fast-track schema pins are unchanged.

- Versioned TWG proposal 0.1.0 for FB-010 and FB-012–015, with stable demo project identity across registry transfers, separate lifecycle/hold/native status, issuance preconditions and ordered audit histories. Includes HAL/raw JSON/schema/validation routes, an Atlas version selector, deterministic WCC/Peatland/VCS/transfer fixtures and regression checks.
- Reproducible review of the October 26 Registry and November 6 Verification attachments, with draft feedback and a VAE recommendation in `docs/reviews/round2-2026-11-13.md`.

- Round 2 draft pods: Registry Metadata, Validation Metadata and Verification Metadata, vendored with their examples from the upstream `R2P-FT-Testing` branch at `39ac535` and pinned in `UPSTREAM-ROUND2.json` (ADR 0013). Served at `/v2/projects/{id}/cdop/{registry-metadata|validation-metadata|verification-metadata}` with `X-CDOP-Schema-Version: round2-draft+39ac535`, listed as drafts in `/v2/schemas`, titled "(Round 2 draft)" in `cdop:document` links, embedded as `cdop.round2.*` in OpenAPI, and available to the MCP tools. `cdop:sync` and `cdop:drift` take `--round2`. The conformance suite sweeps the three pods for every seeded project, and register entries `CDOP-FB-030` to `CDOP-FB-041` record the drafts' gaps.

- Repository scaffold: pnpm workspace, Node 24, TypeScript strict, ESLint with type-checked rules, Prettier, commitlint and husky, `commit-and-tag-version`.
- `packages/cdop-schemas`: CDOP v2.0 schemas and examples vendored at upstream commit `eff6ca3` with per-file SHA-256 pins (`UPSTREAM.json`); field registry with `x-cdop-*` annotations; enum lookup; Ajv 2020-12 validator with the `x-cdop-*` vocabulary; schema lint; `verify`, `sync`, `drift` commands.
- SQL migrations 0001 to 0008 in `supabase/migrations/` (schema and helpers, vocabulary, parties, project core, assessment, ledger, documents and commercial, events and infrastructure), runnable by the in-repo runner, `supabase start` and `supabase db push`.
- Lifecycle vocabularies: canonical project ladder, canonical unit machine, WCC and Peatland Code native state machines, simplified VCS, Gold Standard, ACR, Plan Vivo and Puro machines, and the CDOP and CAD Trust cross-walks.
- HTTP building blocks: HAL and HAL-FORMS types, `Linker`, cursor pagination, strong and weak ETags, RFC 9457 problem details with a problem catalogue.
- Deterministic seeding primitives (FNV-1a and mulberry32, tag-addressed) and business-hours time helpers.
- Docker: multi-stage `node:24-bookworm-slim` image, `docker-compose.yml` (API + Postgres 17) and `docker-compose.dokploy.yml` (API behind Traefik).
- GitHub Actions: CI (verify, lint, typecheck, migrate and seed, test, OpenAPI check, Spectral, Docker build), image publish to GHCR with a Dokploy deploy webhook, weekly upstream schema drift check.
- Documentation: README, CONTRIBUTING, SECURITY, CODE_OF_CONDUCT, the schema-feedback register, the CDOP API profile proposal, ADRs 0001 to 0007, link relation pages, the HATEOAS tour, the MCP guide, the Dokploy runbook and the projection map.

- Synthetic data generator (`pnpm seed`): per-standard project factories for the Woodland Carbon Code, the Peatland Code and the ex-post standards (VCS in full; Gold Standard, ACR, Plan Vivo and Puro as thin variants), driven by each standard's native state machine so every status row is a legal transition. The default mix, which the hosted demo seeds, is 370 projects across all seven standards (WCC 79, VCS 79, PC 53, Gold Standard 53, ACR 42, Plan Vivo 32, Puro 32); the full mix of 500 projects across 7 standards is `FULL_COUNTS`. Histories, validations, verifications, estimations with vintage curves, documents, milestones, site geometry, WCC group schemes, PIU issuance and conversion, ex-post issuance, transfers, retirements and buffer pool entries, with historical events backfilled.
- Dataset invariants (`src/seed/invariants.ts`), checked before anything is written: legal transitions only, one current row per history, histories in time order on weekday business hours, conservation of issued units, disjoint serial ranges, cumulative sums, the ex-ante buffer split, every enum string a CDOP value, and no invented name colliding with a real organisation.
- Read-only routes: root, projects with facets and status history, units, issuances, accounts, reference lists, schemas, state machines, the identifier resolver, `POST /v2/validate` and every `cdop/{pod}` document, with cursors, ETags and problem details.
- OpenAPI 3.1 artefact with the CDOP schemas embedded verbatim, a self-hosted Scalar API reference at `/docs` (with "Connect MCP" for this API's `/mcp`), hal-explorer at `/explorer`.
- `/atlas`, a visual explorer linked from the `/docs` introduction and the root: projects and registry accounts on a Mapbox map, drill-throughs into a project's status history, issuances, units, documents and CDOP documents (with their conformance), unit blocks and accounts, flow lines from projects to the countries of the accounts holding their units, and charts of projects by standard and stage and of units by vintage and status. It is a HAL client of the public API and lists the calls behind each view. The map needs a public token in `MAPBOX_API_KEY`; Mapbox GL JS loads from Mapbox's CDN with Subresource Integrity, under a Content-Security-Policy scoped to that page (ADR 0010).
- Project index rows carry `centroid`, and `GET /v2/projects` accepts `developer_account_id`, which the account resource's `cdop:projects` link already used.
- MCP at `/mcp`: 12 read tools, 2 prompts, and the schemas, OpenAPI document and feedback register as resources.
- `THIRD-PARTY-NOTICES.md`, served at `/licenses` and linked from the `/docs` introduction: the MIT licence texts for Scalar, HAL Explorer and the vendored CDOP schemas, and a note on Mapbox GL JS. `/docs/scalar.js` starts with Scalar's copyright notice and `/explorer/` names HAL Explorer's author and licence; neither upstream build carried its notice, and the `/docs` credits no longer name Scalar.
- `X-CDOP-Conformance` cites the register entry behind every validation error (`src/http/conformance.ts`), for example `invalid; errors=4; ref=CDOP-FB-005,CDOP-FB-020,CDOP-FB-028`.
- Tests: generator determinism and invariants up to the full mix; conformance of every seeded project through every pod in both modes, failing on any error no register entry explains; HTTP behaviour through `app.request()` against a seeded database (skipped when none is reachable); the upstream examples recorded as expected failures.
- Register entries `CDOP-FB-028` (the UK codes are missing from the program and methodology enums) and `CDOP-FB-029` (`unit_level[]` requires an accreditation and a compliance eligibility on every entry), both found by the conformance sweep.

### Changed

- Published schema baseline updated to CDOP v2.1.0 (`363b194`), with all twelve upstream examples validating. Removed malformed-key and misspelled VCS workarounds, moved field 242 to `crediting_program`, and omitted empty optional compliance-market membership. The separately pinned October Round 2 drafts remain explicit.

- `/docs` is now a documentation site built with Zudoku (`apps/docs`, ADR 0012) in place of the Scalar API reference: the guides from `docs/` and the schema feedback register beside the API reference, with a playground, the MCP endpoint's install steps and search across both. It is served from this origin: the API removes Zudoku's preconnect to its CDN, allows each page's inline scripts by hash, and writes in its own `PUBLIC_BASE_URL`. `/docs/licenses.txt` lists the licences of the libraries the site bundles. `analytics.js` counts the site's History API page views.
- Scalar is now 1.74.0 (from 1.72.3). 1.74 shows "Generate SDK" buttons on local hosts that open a sales dialog for Scalar's hosted products, with a Cal.com booking embed and an upload of the spec to Scalar's API, and no setting turns them off. The API pins that check off when it serves the bundle (ADR 0009).

### Fixed

- Images built from a working copy shipped the developer's `apps/api/.env` as `/app/.env`: `.dockerignore` excluded `.env` files only at the repository root. They are now excluded at any depth. Images built in CI, from a clean checkout, never held one.
- The Docker image held a second copy of `public/`, `openapi/` and `schemas/` inside each (`/app/public/public` and so on): `pnpm deploy` already copies the API package's directories, and the Dockerfile copied them again. Each now appears once, and the build fails if `public/` or `openapi/` is missing.
- On the hosted demo, collection `self`, `next` and `first` links, and a project's `units` self link, were `http://`: they were copied from the request, which reaches the API over plain HTTP behind Traefik. Browsers on the HTTPS pages block them as mixed content, so paging failed in HAL Explorer. They are now built from `PUBLIC_BASE_URL`, like every other link.
- `/v2/units` and `/v2/issuances` stopped after their first page, and any collection sorted by `modified_at` or `created_at` could skip rows. Cursors carried timestamps to the millisecond while Postgres keeps microseconds, so rows sharing the cursor row's millisecond matched neither side of the comparison. Timestamp sort keys now sort and compare at millisecond precision.
- Unit-level labels claimed a CCP accreditation on every labelled unit, including units with only CORSIA eligibility. Each entry now carries only the half that applies (`CDOP-FB-029`).
- `credit_block[]` lacked `block_start`, so no Unit Description document validated (`CDOP-FB-003` already described the intended behaviour).
- Ex-post sale tranches could be dated before the tranche they followed, and a PIU assignment could be dated after the verification that converted the vintage.
- Documents meant to be uploaded one to five business days before the status move they support were uploaded the same day, sometimes after it.
- The ledger looked for a validation type that is not a CDOP value; it now uses `Validation of Project Design Document`.
- Methodology names for Gold Standard, Plan Vivo and Puro did not match the CDOP enum verbatim. The `UK ETS` label claimed a CDOP enum value that does not exist.
- Gold Standard developers could be drawn from a country with no name fragments, which crashed generation on some seeds. An improved forest management project name contained the name of a real developer.
- The root advertised `cdop:events`, `monitor` and `cdop:webhooks` links whose routes arrive in M2 and answered 404. They return with their routes.
- `pnpm lint` could not parse tests, scripts or vitest configs; tests were never typechecked; the repository had never been formatted. `pnpm typecheck` now covers tests and scripts.
- README and tour snippets used `_embedded.item` and `?state=`; the API embeds collections under their own name and filters units on `lifecycle_state`.

- `/docs` made every visitor download an unpinned Scalar bundle from a public CDN, with telemetry on by default and Scalar cloud features in the UI. It now serves Scalar's browser bundle from an exactly pinned dependency, with its font CDN, telemetry, hosted AI agent and hosted-client link switched off (ADR 0008, ADR 0009). HAL Explorer fetched its themes from `bootswatch.com`; the API serves them itself. Both UIs carry a `default-src 'self'` Content-Security-Policy, and a test fails if either references another origin (ADR 0008).
