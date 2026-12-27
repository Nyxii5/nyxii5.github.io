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

## Profit estimates and my company

The public runner reads /v2/torn/companies once a day for stock costs and RRP. It publishes days/market/catalogue.json and a 30-date panel.json.gz built from public files only. Entries are grouped by company ID, and each row contains date index, stars, headcount, daily sales, customers and company age. Missing days stay missing. A catalogue outage retains the previous prices and their date. No employer-specific selection is ever requested by Actions.

[Profit](https://nyxii5.github.io/scarlet-watch/profit.html) computes per-company means over matching observations, then the median across eligible companies. Assumed replacement cost is gross sales times weighted cost divided by weighted RRP, adjusted by the purchased share and price multiplier. A zero listed purchase price does not prove a business has no other expenses. Product weights apply to one industry. The page subtracts wages, bonus provision, advertising and other assumed costs to estimate daily operating net. Setup costs, director benefits and train income are excluded. The default is ten or more staff and at least seven days at 7 stars.

[My company](https://nyxii5.github.io/scarlet-watch/company.html) uses a separate tab-memory key supplied directly to Torn. A Limited key or appropriate Custom permissions enable the most detail. Permissions depend on role. The tab checks the current employer on every refresh, with no company ID supplied by the visitor. It requests job, jobpoints and workstats, company profile and employees, stock, up to 100 recent news entries, applications and director income chart where available. Missing data is labelled. The access report exposes the read-only responses for inspection in the tab. The final company ID must match before results are used. GitHub only serves two fixed public files with no key or employer parameter.

Private storage is off by default. An opt-in daily observation is keyed by UTC date and separated by employer and API key, with a maximum of 365 saved dates. The browser encrypts summaries using Web Crypto AES-GCM with an HKDF-derived key. No key, employee roster, application, news body or individual wages are persisted. Use a trusted device and erase stored history before retiring the API key. Clearing site data also removes this history. Refresh at 18:30 UTC requires a visible, connected tab. Private collection does not continue on GitHub. Public daily collection remains independent. The existing Actions secret must stay Public.

Run all offline tests from the checkout with python3 -B .github/scarlet/test_watch.py and node --test .github/scarlet/test*.cjs.

## Chat export

Export chat .txt downloads one timestamped UTF-8 summary. Overview, Profit and My company share the same renderer. The default combines public company totals, recent promotions, young shops, staffing checks, watched companies and 7★ / 10★ industry estimates. Profit uses the active filters and product weights instead. Watched archive milestones are included when available on the main page. Daily detail adds rows for the watched shops and any selected employer over the public panel period. Missing days and partial totals are labelled. Public files must refer to the same snapshot date. No additional Torn requests are made by exporting.

My company offers a separate unchecked option to include private company totals, estimated costs, the company name and ID, JP and recent saved totals. Downloaded files are plain text, including these optional figures. No credentials, individual staff records, applicants, news or recruitment lists are exported. Review before sharing. Clearing the session cancels pending downloads and revokes the temporary link. It does not delete an already downloaded file.

Run node --test .github/scarlet/test_chat.cjs for the export tests.
