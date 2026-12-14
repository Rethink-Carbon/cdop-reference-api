# CDOP reference API

Explore the [Carbon Data Open Protocol](https://github.com/Carbon-Data-Open-Protocol/Carbon-Data-Open-Protocol) with a working API, synthetic projects and four separate CAD Trust examples. Built by [Rethink Carbon](https://rethinkcarbon.co.uk) for community review. [MIT licence](LICENSE).

**[CDOP home](https://cdop.rethinkcarbon.co.uk/) · [Validation issues](https://cdop.rethinkcarbon.co.uk/atlas/feedback.html#bugs) · [Atlas](https://cdop.rethinkcarbon.co.uk/atlas/) · [CAD Trust comparison](https://cdop.rethinkcarbon.co.uk/atlas/cad-trust/comparison.html) · [API docs](https://cdop.rethinkcarbon.co.uk/docs/) · [Run locally](#quickstart) · [Contribute](CONTRIBUTING.md)**

## Status

**December 2026 · CDOP v3.0.0** — The API serves 17 categories plus the Full List. All 18 published examples validate. The API address stays at `/v2`. [How versioning works](#api-version-is-not-schema-version)

### Walk through the work

Open [review.html](apps/api/public/atlas/review.html) in a browser from your checkout, or visit [the local walkthrough](http://localhost:3000/atlas/review.html) after [starting the API](#quickstart). Use the arrow keys to move between topics. The walkthrough and saved comparison work offline. Atlas and the developer tools need the API.

| Topic                 | What to look for                                                                                                                                                 | Evidence                                                                                                                             |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| 1 · API coverage      | 370 synthetic projects across seven standards. Labelled sample values can be switched off with `examples=0`.                                                     | [Conformance](#conformance) · [Sample data](docs/adr/0017-synthetic-v3-examples.md)                                                  |
| 2 · CAD Trust         | Three issued projects and one registration. Compare credit totals, dates and registry names.                                                                     | [Four projects](examples/cad-trust/0.4.0/) · [CDOP fragment](examples/cad-trust/0.3.0/cdop-fragment.json)                            |
| 3 · Registry transfer | A hypothetical move preserves project identity while the local reference changes. Assignment of global IDs is open.                                              | [Transfer example](https://cdop.rethinkcarbon.co.uk/atlas/examples.html#registry-transfer) · [Proposal](docs/twg-proposal.md)        |
| 4 · Feedback          | 42 items reviewed against v3.0.0 on 14 December. 17 resolved, 15 partial and 10 open.                                                                            | [Filter the findings](https://cdop.rethinkcarbon.co.uk/atlas/feedback.html) · [Register](SCHEMA-FEEDBACK.md) · `pnpm feedback:check` |
| 5 · Next test         | Check the six [Verra serial ranges](https://cdop.rethinkcarbon.co.uk/atlas/cad-trust/verra-1582.html#serials) against the CAD Trust API and verification report. | [Verra mapping report](apps/api/public/atlas/cad-trust/verra-1582.json)                                                              |

## Why this exists

In September 2026 the CDOP Technical Working Group asked for a reference implementation. Rethink Carbon committed to building a working API with OpenAPI documentation and synthetic examples, exploring navigation between linked records and recording [feedback for the schema authors](SCHEMA-FEEDBACK.md). Rethink’s proposals are separate from the published protocol.

**Developer shortcuts** · [curl tour](#a-five-step-tour-with-curl) · [REST, MCP and events](#three-surfaces-one-model) · [Development](#local-development) · [Endpoints](#endpoints) · [Repository layout](#repository-layout) · [Documentation](#documentation)

<details>
<summary>Original milestone plan (September 2026)</summary>

| Milestone | Scope                                                                                                                                                                 | Target            |
| --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------- |
| M1        | Read-only API, all CDOP documents, OpenAPI, Scalar API reference, hal-explorer, MCP read tools, seed of 370 projects across seven standards, schema-feedback register | 27 September 2026 |
| M2        | Ledger (issuances, unit blocks), HAL-FORMS actions with API keys, events (SSE, pull feed, webhooks), simulator, accounts, MCP write tools                             | weeks 2 to 3      |
| M3        | 500 projects across 7 standards, golden fixtures, rate limiting, demo reset, `PUT` of pod documents, client package                                                   | weeks 4 to 5      |
| M4        | TWG iteration, Round 2 pods (Registry, Validation, Verification Metadata), `v1.0.0`                                                                                   | week 6            |

</details>

## Quickstart

You need Docker with Compose. Nothing else.

```bash
git clone https://github.com/rethink-carbon/cdop-reference-api.git
cd cdop-reference-api
docker compose up
```

The first boot applies the migrations and seeds the synthetic dataset (`SEED_ON_START=true`). Then open:

| URL                                     | What                                                        |
| --------------------------------------- | ----------------------------------------------------------- |
| http://localhost:3000/atlas/review.html | Walkthrough of v3, CAD Trust, identity and open questions   |
| http://localhost:3000/atlas             | Visual explorer: map, charts and drill-throughs (see below) |
| http://localhost:3000/docs              | Documentation: guides and the OpenAPI 3.1 reference         |
| http://localhost:3000/explorer          | HAL browser (hal-explorer)                                  |
| http://localhost:3000/v2                | HAL root: follow the links from here                        |
| http://localhost:3000/mcp               | MCP endpoint (Streamable HTTP)                              |
| http://localhost:3000/healthz           | Health check                                                |

`/atlas` shows every project and registry account on a map, with drill-throughs into a project's status history, issuances, units, documents and CDOP documents, and charts of projects by stage and units by vintage. It is a HAL client of this API and lists the calls behind each view. The map needs a public Mapbox token: `MAPBOX_API_KEY=pk.… docker compose up`. Without one, everything but the map works.

If ports 3000 or 5433 are busy on your machine, set `CDOP_PORT` and `CDOP_DB_PORT` before starting:

```bash
CDOP_PORT=3100 CDOP_DB_PORT=5434 docker compose up
```

The [hosted demo](https://cdop.rethinkcarbon.co.uk) follows the deployed version of the API. New walkthrough pages are available locally before deployment.

## A five-step tour with curl

The API is hypermedia. Start at the root and follow links; you never need to construct a URL. Each response carries `_links`, and the `cdop` curie resolves every custom relation to a page under `/rels/`.

Step 1: the root.

```bash
curl -s http://localhost:3000/v2 | jq '._links | keys'
```

Step 2: follow `cdop:projects` to the collection. Collections are compact index rows under `_embedded`, keyed by the collection's name (`projects`, `units`, `documents`), with `total`, `limit` and `next`/`prev`/`first` links. Filters use CDOP field names.

```bash
PROJECTS=$(curl -s http://localhost:3000/v2 | jq -r '._links["cdop:projects"].href')
curl -s "$PROJECTS?standard=wcc&limit=3" | jq '{total, limit, items: [._embedded.projects[] | {id, project_name, lifecycle_stage}]}'
```

Step 3: open one project. The resource uses CDOP field names verbatim, plus `status` (the current status record), `lifecycle_stage` and `registry_status`.

```bash
PROJECT=$(curl -s "$PROJECTS?standard=wcc&limit=1" | jq -r '._embedded.projects[0]._links.self.href')
curl -s "$PROJECT" | jq '{project_name, lifecycle_stage, registry_status, status, documents: [._links["cdop:document"][].name]}'
```

Step 4: fetch the schema-pure Full List document. `cdop:document` is an array of named links, one per CDOP pod. Note the `ETag`, the `Link: rel="describedby"` header and `X-CDOP-Schema-Version`.

```bash
FULL_LIST=$(curl -s "$PROJECT" | jq -r '._links["cdop:document"][] | select(.name == "full-list") | .href')
curl -s -D - "$FULL_LIST" -o full-list.json | grep -iE '^(etag|link|x-cdop)'
```

Step 5: validate it. `POST /v2/validate` runs Ajv (JSON Schema 2020-12) against the vendored CDOP schema.

```bash
curl -s -X POST "http://localhost:3000/v2/validate?schema=full-list" \
  -H 'content-type: application/json' --data @full-list.json | jq '{valid, errors: (.errors | length)}'
```

The synthetic demo exports validate against v3 by default. Missing required values are supplied as explicitly labelled examples, not evidence. The `X-CDOP-Data-Classification: synthetic` header and Atlas labels identify the demo data. Follow the alternate `Link`, or append `?example_data=1`, to inspect every added field with its JSON Pointer and value:

```bash
curl -s "$FULL_LIST?example_data=1" | jq '.example_data'
```

Use `?examples=0` to inspect the original projection and its unresolved evidence gaps. Legacy `strict=1` placeholders are available with `examples=0`; they do not guarantee conformance.

A longer walkthrough, including `If-None-Match`, the URN resolver, HAL-FORMS templates and problem details, is in [docs/hateoas-tour.md](docs/hateoas-tour.md).

## Three surfaces, one model

**REST (HAL + HAL-FORMS).** Every resource carries `_links`. Collections embed compact rows. State-gated actions appear as `_templates` (M2), derived from one transition table per entity, so a retired block never offers `retire`. Errors are RFC 9457 `application/problem+json` with a documented type per problem (`/problems/{slug}`). Custom relations are documented under `/rels/{rel}` and in [docs/rels/](docs/rels/).

**OpenAPI 3.1.** `/v2/openapi.json` describes our routes and embeds each CDOP schema under `components.schemas["cdop.v3.<Pod>"]` without re-expressing it. The documentation site at `/docs` renders it beside the guides, served from this origin (see "Self-hosted UIs and optional external services" below). The artefact is committed at `apps/api/openapi/openapi.json` and CI fails if it drifts from the code.

**MCP.** `/mcp` mounts an MCP server over Streamable HTTP with the same services behind it: `search_projects`, `get_project`, `get_cdop_document` (with an Ajv conformance report), `validate_payload`, `explain_schema`, `list_enum`, `get_state_machine` and more. Results carry HAL links so an agent can keep navigating. See [docs/mcp.md](docs/mcp.md).

**Events (M2).** Every status-record append becomes a CloudEvents 1.0 event of type `org.cdop.<entity>.status.changed`, written to one outbox table. Consume them over SSE (`/v2/events`, resumable with `Last-Event-ID`), as a pull feed (`/v2/changes?since=`), or as signed webhooks (`/v2/webhooks`). A row edited directly in the database produces `org.cdop.row.changed`.

## Conformance

The 18 published schemas and examples are vendored verbatim in `packages/cdop-schemas/schemas/v3/` and `examples/v3/`, pinned to release `v3.0.0` at commit `380aa0e` with per-file SHA-256 hashes in `UPSTREAM.json`. Ajv validates documents and recognises `x-cdop-references` annotations. Schema discovery, OpenAPI, MCP and Atlas use this same pin.

- `pnpm cdop:verify` checks vendored hashes.
- `pnpm cdop:lint` reports upstream schema concerns.
- `pnpm cdop:sync --ref v3.0.0` vendors an explicit release; review changes in a PR.
- `pnpm cdop:drift --ref main` compares upstream main with the served pin. It compares JSON content, ignoring whitespace and object-key order, and excludes non-schema generator reports. The positional form `pnpm cdop:drift main` also works.
- `pnpm cdop:v3:check`, `pnpm cad-trust:check` and `pnpm proposals:check` reproduce the worked examples.

The weekly schema check opens or updates a GitHub issue for changed schema/example JSON, including added or removed files. It keeps published schemas separate from archived Round 2 drafts. An unavailable upstream, invalid JSON or a damaged local pin opens a check-failure issue and fails the workflow. Repeated identical results do not add comments; recovered checks close their error issues, and changes that have been resolved close their drift issues. Results are saved as a workflow artifact. No check automatically updates the served schemas.

All 18 published examples validate. Tests validate all 370 synthetic projects across all applicable pods and every unit block and selected verification event. Demo exports include explicit synthetic additions for missing required fields; these are documented in the alternate manifest and never overwrite existing source values. Pending lifecycle states remain unchanged: illustrative dates and quantities do not establish completed audits. Raw exports (`examples=0`) and the real CAD Trust mapping retain their missing evidence. See [ADR 0017](docs/adr/0017-synthetic-v3-examples.md).

The old v2.1.0 and draft files remain archived for historical reviews, not as separately served contracts. See [projection details](docs/projection.md) and [ADR 0016](docs/adr/0016-published-v3.md) for the breaking document changes and identifier mapping.

## API version is not schema version

The URL prefix `/v2` is the API major version. The CDOP schema version travels separately in a response header on every CDOP document and on the root:

```
X-CDOP-Schema-Version: 3.0.0+380aa0e
X-API-Version: 0.1.0
```

All 18 pods carry the same published schema header. The `/v2` route prefix is retained; clients must use the schema header when interpreting CDOP documents. This release changes document fields and nesting. `X-CDOP-Conformance` reports validation of the document; synthetic provenance is reported separately. Schema validity does not verify the claims.

## Self-hosted UIs and optional external services

The running service talks to its Postgres database and nothing else. `/docs` and `/explorer` are served from the API's own origin and the browser is told to enforce that. Mapbox and operator-configured Rybbit analytics are the scoped exceptions described below.

- `/docs` is a static site built by `apps/docs` with Zudoku (MIT): the guides from `docs/` and `SCHEMA-FEEDBACK.md`, the API reference with a playground, the MCP endpoint with install steps for Claude, ChatGPT, Cursor and VS Code, and Pagefind search, all served from this origin (ADR 0012). Its "powered by" badge, AI-assistant links and default favicon are off. The API removes a preconnect to `cdn.zudoku.dev` that every page carries, allows each page's three inline scripts by their hashes, and writes in its own `PUBLIC_BASE_URL` where the build left a placeholder, so one build serves any deployment. `/docs/licenses.txt` lists the licences of the libraries the site bundles.
- `/explorer` is HAL Explorer (MIT), vendored. Its theme picker is hard-wired to `bootswatch.com`; the API serves the themes itself instead, so every theme is the Bootstrap build already in the bundle.
- By default both carry `Content-Security-Policy: default-src 'self'; script-src 'self'; connect-src 'self'; ...` (on `/docs`, `script-src` adds the page's script hashes and `'wasm-unsafe-eval'` for search). A script, stylesheet, font or request to any other origin is blocked by the browser, not just absent by convention. The test suite fails if either page references another origin.
- Install scripts run only where `pnpm-workspace.yaml` allows them, and the image installs with `--ignore-scripts`.
- `/atlas` draws its basemap with Mapbox, which cannot be self-hosted (ADR 0010). Only when `MAPBOX_API_KEY` holds a public token does the page load Mapbox GL JS from `api.mapbox.com`, at an exact version with a Subresource Integrity hash, and only that page's policy allows `api.mapbox.com`, `*.tiles.mapbox.com` and `events.mapbox.com`. Mapbox then sees each visitor's IP address, this origin as referrer, and their map loads. Without a token the page keeps the self-only policy. Its own scripts and charts are served from this origin, and the image contains no Mapbox code.

- Optional Rybbit analytics (ADR 0011): set both `RYBBIT_ORIGIN` (HTTPS origin, no trailing slash) and `RYBBIT_SITE_ID` to count visitors to `/docs/`, `/explorer/` and `/atlas/`, plus Atlas navigation and actions. Only the configured origin is added to `connect-src`; scripts stay local. Search text, URL queries, API credentials and session replay are excluded. Do Not Track and Global Privacy Control are respected. Unset both to disable it.

## Local development

Prerequisites: Node 24 (`.nvmrc`), pnpm 12 via corepack (`corepack enable`), Docker.

```bash
pnpm install --frozen-lockfile
docker compose up -d db                 # Postgres 17 on localhost:5433
cp .env.example apps/api/.env           # the API scripts read .env from apps/api/
pnpm db:migrate                         # applies supabase/migrations/*.sql with checksums
pnpm seed                               # deterministic synthetic dataset (CDOP_SEED=2026)
pnpm --filter @cdop/docs build          # the documentation site the API serves at /docs
pnpm dev                                # tsx watch on http://localhost:3000
pnpm test
```

`pnpm seed -- --counts wcc=8,pc=6,vcs=6` seeds a smaller mix (this is what CI does). The Supabase CLI works too: `supabase start` runs the same migrations on a local stack (API 54421, database 54422, Studio 54423). `pnpm db:migrate` refuses to run against a database the Supabase CLI already manages, to avoid applying files twice.

Environment variables are documented in [.env.example](.env.example). The API needs only `DATABASE_URL`.

## Endpoints

All API routes live under `/v2`, respond with `application/hal+json`, and use RFC 9457 problem details for errors.

| Method            | Path                                                                                                                | Notes                                                                                                                                                                                                                                                                                                                                                                                   | Milestone         |
| ----------------- | ------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------- |
| GET               | `/v2`                                                                                                               | HAL root: curies, collections, `service-desc`, `service-doc`, schemas                                                                                                                                                                                                                                                                                                                   | M1                |
| GET               | `/v2/projects`, `/v2/projects/{id}`                                                                                 | Filters use CDOP field names (`status`, `country_code`, `registry`, `standard`, `project_type`, `mitigation_type`, `methodology`, `project_identifier`, `current_registry_project_id`, `developer_account_id`, `q`, `modified_since`, `bbox`); `sort`, `limit` (max 100), opaque `cursor`                                                                                               | M1                |
| GET               | `/v2/projects/{id}/status-history`                                                                                  | Status records newest first, with `effective_at`, `recorded_at`, actor and `event_id`                                                                                                                                                                                                                                                                                                   | M1                |
| GET               | `/v2/projects/{id}/{facet}`                                                                                         | `stakeholders`, `crediting-program`, `registry`, `cobenefits`, `buffer-pool`, `labels`, `finance`                                                                                                                                                                                                                                                                                       | M1                |
| GET               | `/v2/projects/{id}/{collection}`                                                                                    | `facilities`, `methodologies`, `validations`, `estimations`, `documents`, `geolocation-files` (+ `/{gid}/content` as `application/geo+json`), `issuances`, `units`                                                                                                                                                                                                                      | M1                |
| GET               | `/v2/projects/{id}/{collection}`                                                                                    | `verifications`, `agreements`, `milestones`; `embed=` allow-list                                                                                                                                                                                                                                                                                                                        | M2                |
| GET               | `/v2/projects/{id}/cdop/{pod}`                                                                                      | Schema-pure CDOP document: `full-list`, `location-details`, `project-approach-details`, `disclosures`, `issuances`, `crediting-period`, `estimations`, `co-benefits`, `durability-permanence`, `project-finance`, `labels-certifications`; also `registry-metadata`, `validation-metadata`, `verification-metadata` (`verification_id`), `additionality`, `methodology-metadata`, `vvb` | M1                |
| GET               | `/v2/units`, `/v2/units/{id}`, `/v2/units/{id}/status-history`, `/v2/units/{id}/cdop/{unit-description\|full-list}` | One resource is one credit block; `limit` max 250                                                                                                                                                                                                                                                                                                                                       | M1                |
| GET               | `/v2/issuances`, `/v2/issuances/{id}`                                                                               |                                                                                                                                                                                                                                                                                                                                                                                         | M1                |
| GET               | `/v2/accounts`, `/v2/accounts/{id}`, `/v2/accounts/{id}/units`                                                      | Registry accounts                                                                                                                                                                                                                                                                                                                                                                       | M1                |
| GET               | `/v2/identifiers/{urn}`                                                                                             | Resolves a CDOP URN with a 303                                                                                                                                                                                                                                                                                                                                                          | M1                |
| GET               | `/v2/reference`, `/v2/reference/{list}`                                                                             | Every enum in the vendored schema                                                                                                                                                                                                                                                                                                                                                       | M1                |
| GET               | `/v2/schemas`, `/v2/schemas/{file}`                                                                                 | The vendored schema files, served intact                                                                                                                                                                                                                                                                                                                                                | M1                |
| GET               | `/v2/state-machines`, `/v2/state-machines/{entity}`                                                                 | Transition tables and lifecycle mapping tables                                                                                                                                                                                                                                                                                                                                          | M1                |
| POST              | `/v2/validate?schema={pod}`                                                                                         | Ajv result for any payload                                                                                                                                                                                                                                                                                                                                                              | M1                |
| POST              | `/v2/{projects\|units\|issuances}/{id}/actions/{action}`                                                            | Transitions from HAL-FORMS templates; `Idempotency-Key`, `If-Match`; API key required                                                                                                                                                                                                                                                                                                   | M2                |
| POST              | `/v2/projects`                                                                                                      | Create from a CDOP Project Approach & Details document                                                                                                                                                                                                                                                                                                                                  | M2                |
| PUT               | `/v2/projects/{id}/cdop/{pod}`                                                                                      | Upsert a pod document                                                                                                                                                                                                                                                                                                                                                                   | M3                |
| GET               | `/v2/events`                                                                                                        | SSE stream; `Last-Event-ID` or `since`, `types`, `project_id`; heartbeat every 15 s                                                                                                                                                                                                                                                                                                     | M2                |
| GET               | `/v2/changes`                                                                                                       | Pull feed of CloudEvents; `since`, `types`, `project_id`, `limit`, `wait` (long-poll up to 30 s)                                                                                                                                                                                                                                                                                        | M2                |
| GET, POST, DELETE | `/v2/webhooks`, `/v2/webhooks/{id}/actions/ping`, `/v2/webhooks/{id}/deliveries`                                    | Standard Webhooks signatures, 8 retries over about 8 hours                                                                                                                                                                                                                                                                                                                              | M2                |
| ALL               | `/mcp`, `/mcp/{token}`                                                                                              | MCP Streamable HTTP, stateless                                                                                                                                                                                                                                                                                                                                                          | M1 read, M2 write |
| GET               | `/v2/openapi.json`, `/docs`, `/explorer`, `/atlas`, `/rels/{rel}`, `/problems/{slug}`, `/healthz`                   |                                                                                                                                                                                                                                                                                                                                                                                         | M1                |
| POST              | `/v2/admin/reset`, `/v2/admin/sim`                                                                                  | Reseed; simulator start, stop and rate (admin key)                                                                                                                                                                                                                                                                                                                                      | M3                |

Reads are anonymous. Writes need `Authorization: Bearer cdop_<keyid>.<64hex>`. Keys are stored as SHA-256 hashes with one of the roles `developer`, `vvb`, `code_admin`, `registry`, `admin`, `sandbox`. `pnpm seed` prints demo keys for a local database. `pnpm keys:new --role <role> --label <text>` stores a new key and prints its token once; `pnpm keys:new` on its own prints a token for `ADMIN_API_KEY`, which is never stored.

## Repository layout

```
apps/api/                 the API, MCP server, seeder and simulator (Hono, Kysely, Ajv)
  public/atlas/           visual explorer, review walkthrough and worked examples
  src/domain/lifecycle/   per-standard state machines and the canonical vocabularies
  src/http/               HAL, HAL-FORMS, problem details, cursors, ETags
  src/db/                 Kysely setup and the SQL migration runner
  src/seed/               deterministic synthetic data generator
  src/routes/ src/mcp/    HTTP routes and MCP server
  src/sim/ src/webhooks/  lifecycle simulator and webhook delivery
  test/                   generator, conformance and HTTP suites
apps/docs/                the documentation site at /docs (Zudoku): guides from docs/ and the API reference
packages/cdop-schemas/    vendored CDOP schemas + examples, field registry, Ajv validator, lint, sync, drift
supabase/migrations/      SQL migrations (run by docker compose, supabase start and supabase db push alike)
supabase/config.toml      local Supabase stack configuration
docs/                     ADRs, link relations, API profile, tours, deployment
docker-compose.yml        API + Postgres 17 for forkers
docker-compose.dokploy.yml  API only, for the hosted demo behind Traefik
.github/workflows/        ci, docker (GHCR + Dokploy webhook), schema-drift
```

## Documentation

- [CAD Trust ↔ CDOP v3 side-by-side comparison](https://cdop.rethinkcarbon.co.uk/atlas/cad-trust/comparison.html) covers the [original 29 fields](examples/cad-trust/0.3.0/mapping-report.json) and [three projects with issued units](examples/cad-trust/0.4.0/). Each new example traces one issuance to its retirement entries. Run `pnpm cad-trust:compare:check` offline to reproduce the comparisons.

- **Historical v2.1.0 material** — [November CAD Trust example](docs/cad-trust/briefing.md), [offline technical appendix](docs/cad-trust/technical-appendix.md) and [three-page briefing](output/pdf/cdop-cad-trust-briefing.pdf). Use the v3 comparison above for current identifier rules.

- [SCHEMA-FEEDBACK.md](SCHEMA-FEEDBACK.md): the numbered register of schema defects, ambiguities and API gaps found while implementing.
- [docs/api-profile.md](docs/api-profile.md): the companion "CDOP API profile" proposal (identifiers, timestamps, pagination, events, lifecycle vocabularies).
- [docs/hateoas-tour.md](docs/hateoas-tour.md): the long curl walkthrough.
- [docs/projection.md](docs/projection.md): how `cdop.*` tables map onto CDOP document sections.
- [docs/mcp.md](docs/mcp.md): connecting Claude Code, Claude Desktop and other MCP clients.
- [docs/deploy-dokploy.md](docs/deploy-dokploy.md): the hosted deployment runbook.
- [docs/adr/](docs/adr/): architecture decision records.
- [docs/rels/](docs/rels/): one page per custom link relation.
- [CONTRIBUTING.md](CONTRIBUTING.md), [SECURITY.md](SECURITY.md), [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md), [CHANGELOG.md](CHANGELOG.md).

## Data

The API dataset and hosted demo are synthetic. Names, places, identifiers, dates and figures are generated deterministically from a seed. The [CAD Trust comparisons](examples/cad-trust/0.4.0/) use dated public observations in static files. These projects are excluded from the synthetic dataset.

## Licence

MIT. See [LICENSE](LICENSE). The CDOP schemas are vendored under their own MIT licence from the upstream repository. [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md) holds the licence texts for the third-party code and data the service serves (Zudoku, HAL Explorer, the CDOP schemas), and the running service serves it at `/licenses`. `/docs/licenses.txt` lists the libraries bundled into the documentation site.
