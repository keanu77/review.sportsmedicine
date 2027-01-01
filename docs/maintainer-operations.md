# Maintainer operations

[Public quickstart](../README.md#run-locally) · [Data sources](data-sources.md) · [Security](../SECURITY.md)

This document keeps data-generation and owner-workbench operations separate from the public contributor setup. Commands below describe repository workflows; they do not assert that a deployment, scheduled run, model provider, or private service is currently healthy. Use dated verification records and direct checks for those claims.

## Public index and data updates

The public React/Vite application consumes checked-in JSON. The complete upstream catalog-generation pipeline is maintained outside this repository. Do not put a durable correction only in `reviews-index.json`: a subsequent upstream sync can replace it.

[Monthly data sync](../.github/workflows/sync-data.yml) checks daily at 03:17 Asia/Taipei, with an additional attempt at 12:17 on day 1. It accepts the expected monthly batch and skips expensive checks and publication once that month is synced. If upstream is late, day 1 waits; from day 2 onward the run fails visibly while preserving the current index, and the next daily run retries automatically. Verification or publication failures also leave the old batch eligible for the next daily attempt. GitHub may delay scheduled starts. Each update is validated and published through a separate constrained job. Manual runs default to verification without publication (`apply_updates=false`).

To catch up immediately after inspecting a failed run, dispatch the workflow on `main` with `apply_updates=true`. All data and application checks still run before publication. Confirm the publish job succeeded, then compare the deployed `/data/reviews-index.json` date and content with the upstream source; a successful maintenance run or a skipped sync is not a literature update.

[Monthly website maintenance](../.github/workflows/monthly-maintenance.yml) runs on day 2 at 03:00 Asia/Taipei. It tests compatible dependency changes and records a separate maintenance report. Check the actual workflow and [dated maintenance reports](maintenance/) before interpreting a scheduled outcome. A configured schedule alone is not evidence of a successful run.

Data sync blocks publication on moderate or higher findings in production dependencies (`npm audit --omit=dev --audit-level=moderate`). It still installs the build tools and runs the application and browser tests. [Application verification](../.github/workflows/verify.yml) on pull requests and pushes to `main`, and monthly maintenance, audit the full dependency tree at the same threshold.

To produce the new-items comparison, keep the previous snapshot before replacing the index:

```sh
node scripts/build-new-items.mjs <previous-index.json> public/data/reviews-index.json public/data/new-items.json
```

The comparison identifies additions to a rolling catalog, not publication dates. Do not overwrite a useful previous comparison with an empty “new” batch when the source has not changed.

## Bibliography, summaries, tags, and feed

These are maintainer commands, not requirements for running the public site:

```sh
node --import tsx scripts/build-bibliography.ts --limit 25
node --import tsx scripts/build-readiness.ts
```

The bibliography builder queries Europe PMC, preserves matched source provenance, and records unresolved items. `--refresh` bypasses its response cache; `--reprocess` reapplies the current parser to cached responses. The source cache is outside the repository; `BIBLIOGRAPHY_CACHE_DIR` can select another external cache location. Do not commit raw source-response caches or locally retained full abstract text merely because it was accessible through an API.

For verified publisher URLs and Crossref-only records, check the original page and [catalog links](../data/catalog-links.json) separately. The Europe PMC refresh deliberately skips these sources. If a DOI or title changes, compare the original source, DOI registration, and identifiers before updating a binding. Check that old paper routes still resolve after an identity change.

Automated Chinese summary generation requires a running local Ollama-compatible service. Set `OLLAMA_HOST` if it is not at the script's default local address; select an installed model with `--model`:

```sh
node --import tsx scripts/build-summaries.mjs --limit 25 --model <installed-model>
node --import tsx scripts/build-readiness.ts
npm run feed
```

The full-source cache from the bibliography step supports generation when the public overlay contains only an excerpt. The generator requires matched source material, records missing/failed attempts, and applies mechanical checks before saving. These checks do not constitute clinical review. `--all` rebuilds into a candidate and replaces the existing summary file only after the required run conditions pass; inspect the candidate and reported failures.

Summaries and tags are bound to a DOI, PMID or PMCID. A shared title never carries a summary to another paper. Entries that cannot be bound stay under `unbound` for manual review.

### Publication notices, monthly source report and summary findings

```sh
npm run data:notices
npm run data:report
```

`data:notices` queries PubMed for corrections, expressions of concern and retractions, then refreshes [publication notices](../data/publication-notices.json). An incomplete response or an identity mismatch stops the update and keeps the previous snapshot. The monthly sync runs it before publishing. Correction details shown on the site come from `CORRECTION_SCOPES` in [publication-notices.mjs](../shared/publication-notices.mjs). Add an entry only after reading the notice itself.

`data:report` writes the monthly Markdown report plus `<month>-summary-gaps.json` and `<month>-source-checks.json`. The gap file separates missing summaries, letters with a reading guide only, rejected sources and summaries flagged for review. The two JSON files are run artifacts and are not published.

[Summary findings](../data/summary-findings.json) hold proposed wording for existing summaries. After the owner approves one:

1. Compare the wording with the source again. Send changed wording back to the owner.
2. Write the text to `public/data/summaries.json` under the paper's DOI, PMID or PMCID. Upstream summaries live in `reviews-index.json`, which the next sync may replace, so their replacements also belong in this overlay.
3. Record the source in `provenance` with a `sourceEdit` date and reason, and drop `trace`. Use `pmc-text` only when the open full text was read.
4. Move the note to [summary revisions](../data/summary-revisions.json) with the earlier sentence.

`npm run summaries -- --all` keeps every entry that has a `sourceEdit`. To regenerate one, remove its marker first. A test fails if a rejected sentence returns.

The separate new-items and tag workflows remain available:

```sh
npm run summarize
npm run tags
npm run tags -- --tag pediatric
npm run audit:summaries
```

`npm run summarize` generates new-item summaries using a local model and then updates the feed. Tags are an overlay on the upstream categories; review their source criteria and false matches. Generate the feed after the relevant summary update so it carries the intended text. Inspect every generated-data diff and preserve source/license boundaries described in [data sources](data-sources.md).

## Validation

```sh
npm run typecheck
npm run test:frontend
npm run build
npm run preview
```

For the broader application checks, install Chromium and make `ffmpeg` available first:

```sh
npx playwright install chromium
npm test
npm run test:renderer
npm run test:integration
npm run test:smoke -- --workers=2
npm run test:local-api
```

`test:smoke` builds a fresh `dist/` and starts its own preview server on port 4180; it does not reuse an existing preview. The other suites cover different boundaries: worker/API fixtures, real browser rendering, local workerd/D1/R2, and worker-to-API integration. None alone establishes production access, real provider behavior, clinical quality, or a natural scheduled run. The current full CI command set is in [verify.yml](../.github/workflows/verify.yml).

The public site is deployed through the repository's Cloudflare Pages integration. Verify the intended commit and build, then check the public UI and relevant routes after a deployment. Cloning the repository does not grant access to the existing Cloudflare resources.

## Owner-only workbench

The repository includes the private literature-to-social-draft workflow, but the hosted `/workbench` and its private APIs are restricted to the configured owner. Public use of the index does not grant workbench access or access to a model subscription, source document, draft, or storage bucket.

- [Worker setup and activation](worker-setup.md): local CLI prerequisites, background worker, cloud bindings, and service checks.
- [Worker credential management](worker-credentials.md): credential setup, rotation, rollback, and local file requirements.
- [Security boundaries](../SECURITY.md): owner authentication, worker authorization, and secret handling.
- [Initial verification](verification-2026-09-21.md), [follow-up improvements](verification-improvements-2026-09-22.md), and [review-version gate verification](verification-2026-09-26-review-gate.md): dated historical evidence, not claims of current health.

```sh
npm run worker:doctor
```

The doctor checks local prerequisites; it does not prove the production queue or every configured provider works. The Mac worker must be awake, connected, and running for queued work to progress. Its private artifacts and originals stay separate from publicly exported social assets. Drafting, review, rendering, and downloading do not automatically publish to social networks.

Do not place real credentials in the checkout, commands, frontend bundle, screenshots, or issue reports. Keep private setup outside public quickstart instructions, and follow the linked setup documentation rather than treating deployment-specific configuration as portable defaults.
