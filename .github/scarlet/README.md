# Scarlet Watch

This read-only dashboard compares Torn Candle Shops. It runs on GitHub-hosted runners, with no server or PC to maintain. Only a maintainer sets up a key. Visitors never enter one.

| Torn API disclosure | How Scarlet Watch works |
| --- | --- |
| Data storage | Selected public Candle Shop fields and position counts persist in the public scarlet-data branch and its history. |
| Sharing | Anyone can view or download this data. Employee identities, director IDs and raw API responses are discarded. |
| Purpose | Statistical analysis of shop revenue, staffing patterns and star changes for competitive planning. |
| Key storage | GitHub Actions repository secret TORN_API_KEY, used by the scheduled job to authenticate to api.torn.com. No key in the website or data branch. Repository maintainers who can change workflows must be trusted. |
| Access | Dedicated Public key for GET /v2/company/snapshot and GET /v2/company/{id}/employees. |

1. Create a separate [Torn Public key](https://www.torn.com/preferences.php#tab=api). Set it as [TORN_API_KEY](https://github.com/Nyxii5/nyxii5.github.io/settings/secrets/actions/new) in repository Actions secrets.
2. Select [Scarlet Watch](https://github.com/Nyxii5/nyxii5.github.io/actions/workflows/scarlet-watch.yml), then Run workflow on main, or wait for 00:43 UTC. Schedules may run late. If no key exists, the workflow runs tests and skips the update.
3. Visit [the dashboard](https://nyxii5.github.io/scarlet-watch/). Allow a few minutes for GitHub's caches. The date at the top shows the newest snapshot available.

A refresh fills missing days from the last 28 dates. Earlier daily files remain in the data branch. Each snapshot includes all company types in transit. We keep only type 8. Roster counts come from separate live reads, starting with 10-star companies and staggering other checks over a week. The initial run can take several minutes. No historical rosters are inferred. Multiple tools share the same Torn quota, so disable the previous local collector if migrating.

The workflow can write repository contents. It only pushes fast-forward commits to scarlet-data. Code for the collector is copied from main before switching branches. The Pages site continues publishing from the existing main branch. For a failed run, check the Actions log, correct any key or permission issue and rerun. Do not disable branch protections on main. To pause, disable this workflow in Actions. Deleting the secret stops collection but does not remove historical publications.

Run the offline tests with Python 3.10+ using `python3 .github/scarlet/test_watch.py`. See [Torn API rules](https://www.torn.com/api.html) and [OpenAPI](https://www.torn.com/swagger/openapi.json).
