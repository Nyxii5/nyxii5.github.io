# Scarlet Watch

This read-only dashboard compares Torn Candle Shops. It runs on GitHub-hosted runners, with no server or PC to maintain. The public market dashboard does not require visitors to supply a key.

| Torn API disclosure | How Scarlet Watch works |
| --- | --- |
| Data storage | Selected public company fields across every industry and Candle Shop position counts persist in the public scarlet-data branch and its history. |
| Sharing | Anyone can view or download this data. Employee identities, director IDs and raw API responses are discarded. |
| Purpose | Statistical analysis of company revenue and star changes, plus Candle Shop staffing patterns for competitive planning. |
| Key storage | GitHub Actions repository secret TORN_API_KEY, used by the scheduled job to authenticate to api.torn.com. No key in the website or data branch. Repository maintainers who can change workflows must be trusted. |
| Access | Dedicated Public key for GET /v2/company/snapshot, GET /v2/torn/companies (public stock catalogue) and GET /v2/company/{id}/employees (Candles only). The initial migration also validated the recruitment feature with GET /v2/user/snapshot and one public profile/job check. Only aggregate counts and schema success went to the run log. The scheduled runner only reads public market data and public Candle Shop positions. No candidate records are saved or shared. |

1. Create a separate [Torn Public key](https://www.torn.com/preferences.php#tab=api). Set it as [TORN_API_KEY](https://github.com/Nyxii5/nyxii5.github.io/settings/secrets/actions/new) in repository Actions secrets.
2. Select [Scarlet Watch](https://github.com/Nyxii5/nyxii5.github.io/actions/workflows/scarlet-watch.yml), then Run workflow on main, or wait for 00:43 UTC. Schedules may run late. If no key exists, the workflow runs tests and skips the update.
3. Visit [the dashboard](https://nyxii5.github.io/scarlet-watch/). Allow a few minutes for GitHub's caches. The date at the top shows the newest snapshot available.

A refresh fills missing dates within Torn’s 30-day retention window. The source CSV is read once per missing date. All company types are retained in days/market/YYYY-MM-DD.json.gz, keyed by company ID. The market index contains daily totals by type and missing dates in the retrieval window. The original Candle Shop files remain separate and unchanged. The dashboard keeps a 28-day overview alongside the longer archive. Roster counts come from separate live reads, starting with 10-star companies and staggering other checks over a week. The initial run can take several minutes. No historical rosters are inferred. Multiple tools share the same Torn quota, so disable the previous local collector if migrating.

The workflow can write repository contents. It only pushes fast-forward commits to scarlet-data. Code for the collector is copied from main before switching branches. The Pages site continues publishing from the existing main branch. For a failed run, check the Actions log, correct any key or permission issue and rerun. Do not disable branch protections on main. To pause, disable this workflow in Actions. Deleting the secret stops collection but does not remove historical publications.

Run the offline tests with Python 3.10+ using `python3 .github/scarlet/test_watch.py`. See [Torn API rules](https://www.torn.com/api.html) and [OpenAPI](https://www.torn.com/swagger/openapi.json).

## Research views

The runner rebuilds `days/months/YYYY-MM.json.gz` from all saved daily observations, including backfilled days outside the recent chart. Each download contains a last-known name per ID and date-indexed rows of ID, age, stars, employees hired, daily sales, rolling weekly sales and optionally role counts observed that day. The archive manifest in `latest.json` lists the month, revision and number of dates. The dashboard checks revisions before combining files.

Cumulative revenue adds daily income once per company ID and UTC date. A complete record starts at reported age zero and has no missing calendar dates through the observation. Age can repeat or skip. Missing listings keep their last observation and do not count as zero sales. Open Young shops and choose Any age, Seen at day zero and Include missing to study the entire cohort. Individual profiles include the full ledger and first observed staffing and star milestones. Sunday reviews pair consecutive Sunday and Monday files. All comparison filters apply to Sunday, including the cumulative total through Sunday. Multiple reviews may represent one shop.

The collector prioritises shops up to 30 days old and those up to 180 days old with eight or more employees. It aims for checks every three days in those groups and weekly elsewhere, subject to availability and a maximum of 350 roster checks per run. Changes compare consecutive observed role counts, with no inferred switch dates. The earlier check’s trailing weekly revenue is compared with the trailing week seven dates after the later check. Watchlist IDs live in the visitor’s browser only. The list does not change the public collection schedule.

Run the browser accounting tests with `node --test .github/scarlet/test_history.cjs` from the main checkout.


## Recruitment

The separate [recruitment page](https://nyxii5.github.io/scarlet-watch/recruit.html) reads Torn directly with a visitor-supplied Public key. It sends credentials in the Authorization header only to api.torn.com. Keys and candidate lists exist only in that tab’s memory. The daily active-player snapshot is filtered on both job and company. An empty company alone can also mean a city job. The daily snapshot has no exact last-action field. Only a manual public profile and job check can mark a candidate verified. That state expires after ten minutes or when activity ages out of the 24-hour window. The batch control checks up to ten filtered candidates. Requests are sequential, at least 4.1 seconds apart, and stop on errors. No invitations, messages, profile scraping or background API polls are performed.

Run offline tests with `node --test .github/scarlet/test_recruit.cjs`. The Industries tab reads the public daily summaries. The full company directory loads only on request for a single date. No candidate data belongs in the data branch.
