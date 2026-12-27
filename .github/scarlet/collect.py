"""Scarlet Watch, Torn v2 public market reporting. See README.md for the data policy."""
import csv
import datetime as dt
import gzip
import hashlib
import io
import json
import os
from pathlib import Path
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from collections import Counter

UTC = dt.timezone.utc
DAY = dt.timedelta(days=1)
FIELDS = ("id name days_old rating employees_hired employees_capacity daily_income "
          "daily_customers weekly_income weekly_customers applications_allowed").split()
TYPE = "8"
PLAN = {"Chandler": 3, "Trainer": 1, "Salesperson": 5, "Quality Controller": 1}
ROLES = set(PLAN) | {"Cleaner", "Bookkeeper", "Unassigned"}


class Failed(Exception):
    pass


class Missing(Exception):
    pass


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


class Torn:
    def __init__(self, key):
        if not key or not key.isascii() or not key.isalnum():
            raise Failed("Set the repository secret TORN_API_KEY to a Torn Public key.")
        self.key = key
        self.open = urllib.request.build_opener(NoRedirect()).open
        self.next_at = 0

    def fetch(self, path, **params):
        query = urllib.parse.urlencode(dict(comment="ScarletWatch", **params))
        endpoint = path if path == "torn/companies" else "company/" + path
        request = urllib.request.Request(
            "https://api.torn.com/v2/" + endpoint + "?" + query,
            headers={"Authorization": "ApiKey " + self.key, "User-Agent": "ScarletWatch/2.0"})
        for attempt in range(3):
            time.sleep(max(0, self.next_at - time.monotonic()))
            self.next_at = time.monotonic() + 4.1
            try:
                with self.open(request, timeout=35) as response:
                    raw = response.read().decode("utf-8-sig")
            except urllib.error.HTTPError as error:
                if error.code == 404:
                    raise Missing from None
                if error.code < 500:
                    raise Failed(f"Torn HTTP {error.code}. Check the key and quota.") from None
            except OSError:
                pass
            else:
                if raw.lstrip().startswith("{"):
                    obj = json.loads(raw)
                    if "error" in obj:
                        code = obj["error"].get("code")
                        if code in (6, 30):
                            raise Missing
                        raise Failed(f"Torn API error {code if isinstance(code, int) else '?'}. Stopping.")
                return raw
            if attempt < 2:
                time.sleep(12 * (attempt + 1))
        raise Failed("Torn is unavailable. The previous publication is unchanged.")


def parse(raw):
    reader = csv.DictReader(io.StringIO(raw, newline=""))
    if not set(FIELDS + ["type"]).issubset(reader.fieldnames or []):
        raise Failed("Unexpected snapshot header.")
    market = {}
    for row in reader:
        if None in row or None in row.values() or not row["type"].strip():
            raise Failed("Malformed snapshot row.")
        kind = row["type"].strip()
        record = {"type": int(kind) if kind.isdecimal() else kind}
        for key in FIELDS:
            value = row[key]
            if key == "name":
                record[key] = value
            elif key == "applications_allowed":
                record[key] = {"1": True, "true": True, "0": False, "false": False}.get(str(value).lower())
            else:
                record[key] = int(value)
        ident = str(record["id"])
        if ident in market or not 0 <= record["rating"] <= 10 or record["id"] <= 0:
            raise Failed("Invalid or duplicate company.")
        market[ident] = record
    if not any(str(r["type"]).lower() in (TYPE, "candle shop") for r in market.values()):
        raise Failed("No Candle Shops returned. Keeping previous results.")
    return market


def role_counts(raw):
    counts = Counter()
    for employee in json.loads(raw)["employees"]:
        role = employee["position"]["name"].strip()
        if role == "Director":
            continue
        if role == "Quality Control":
            role = "Quality Controller"
        counts[role if role in ROLES else "Other"] += 1
    return dict(counts)


def packed(data):
    return json.dumps(data, ensure_ascii=False, separators=(",", ":"), allow_nan=False).encode()


def archive(history, day):
    """Build monthly downloads from the authoritative daily files, including late backfills."""
    folders = history / "months"
    folders.mkdir(exist_ok=True)
    groups = {}
    for path in sorted(history.glob("????-??-??.json.gz")):
        date = path.name[:10]
        if date <= str(day):
            groups.setdefault(date[:7], []).append((date, path))
    manifest = []
    for month, paths in groups.items():
        names, dates = {}, {}
        for date, path in paths:
            rows = json.loads(gzip.decompress(path.read_bytes()))
            check = history / f"{date}.roles.json.gz"
            roles = json.loads(gzip.decompress(check.read_bytes())) if check.exists() else {}
            records = []
            for ident, shop in rows.items():
                names[ident] = shop["name"]
                point = [shop[k] for k in ("id", "days_old", "rating", "employees_hired",
                                            "daily_income", "weekly_income")]
                if ident in roles:
                    point.append(roles[ident])
                records.append(point)
            dates[date] = records
        # The client checks the revision before joining cached files to the current report.
        contents = packed(dict(names=names, dates=dates))
        rev = hashlib.sha256(contents).hexdigest()[:16]
        dest = folders / f"{month}.json.gz"
        dest.write_bytes(gzip.compress(contents, compresslevel=5, mtime=0))
        manifest.append(dict(month=month, rev=rev, count=len(paths)))
    return manifest


def roster_queue(latest, roles, day):
    # Keep weekly coverage. Give new entrants and fast-growing teams earlier checks.
    queue = []
    for ident, shop in latest.items():
        age = shop["days_old"]
        fast = age <= 180 and shop["employees_hired"] >= 8
        seen = roles.get(ident, {}).get("date")
        if seen:
            elapsed = (day - dt.date.fromisoformat(seen)).days
            if elapsed < (3 if fast or age <= 30 else 7):
                continue
            priority = 0 if elapsed >= 7 else 2
        elif age <= 30 or fast or shop["rating"] == 10 or int(ident) % 7 == day.weekday():
            priority = 1
        else:
            continue
        queue.append((priority, seen or "", age, -shop["rating"], ident))
    # Leave room for retries and snapshot requests inside the runner time limit.
    return [r[-1] for r in sorted(queue)[:350]]


def candle_rows(market):
    return {ident: {k: row[k] for k in FIELDS} for ident, row in market.items()
            if str(row["type"]).lower() in (TYPE, "candle shop")}


def market_summary(rows):
    groups = {}
    for row in rows.values():
        bucket = groups.setdefault(str(row["type"]), dict(companies=0, daily_income=0,
                                   weekly_income=0, daily_customers=0, staff=0, ten_star=0))
        bucket["companies"] += 1
        bucket["daily_income"] += row["daily_income"]
        bucket["weekly_income"] += row["weekly_income"]
        bucket["daily_customers"] += row["daily_customers"]
        bucket["staff"] += row["employees_hired"]
        bucket["ten_star"] += int(row["rating"] == 10)
    return groups


def market_days(history, api, day):
    # Re-fetch old Candle-only dates once. One CSV serves both archives thereafter.
    folder = history / "market"
    folder.mkdir(exist_ok=True)
    index = folder / "index.json"
    totals = json.loads(index.read_bytes())["dates"] if index.exists() else {}
    snapshots = {}
    missing = []
    for i in range(30):
        date = day - DAY * i
        label = str(date)
        path = history / f"{date}.json.gz"
        full = folder / path.name
        all_rows = None
        if not full.exists():
            stamp = int(dt.datetime.combine(date, dt.time(0, 5), tzinfo=UTC).timestamp())
            try:
                all_rows = parse(api.fetch("snapshot", timestamp=stamp))
            except Missing:
                if not i:
                    raise Failed("Today's snapshot is unavailable. Retry the workflow later.")
                print("No market file for", date)
                missing.append(label)
                totals.pop(label, None)
            else:
                full.write_bytes(gzip.compress(packed(all_rows), compresslevel=6, mtime=0))
                totals[label] = market_summary(all_rows)
                print(date, len(all_rows), "companies across", len(totals[label]), "types")
        if full.exists() and (label not in totals or not path.exists()):
            if all_rows is None:
                all_rows = json.loads(gzip.decompress(full.read_bytes()))
            if label not in totals:
                totals[label] = market_summary(all_rows)
            if not path.exists():
                path.write_bytes(gzip.compress(packed(candle_rows(all_rows)), mtime=0))
        if i < 28 and path.exists():
            snapshots[date] = json.loads(gzip.decompress(path.read_bytes()))
    index.write_bytes(packed(dict(version=1, date=str(day), dates=dict(sorted(totals.items())),
                                  missing=sorted(missing))))
    return snapshots


def catalogue(raw):
    """Only public costs and recommended prices. No personal company selections."""
    result = {}
    for company in json.loads(raw)["companies"]:
        key = str(company["id"])
        if not key.isdecimal() or key in result:
            raise ValueError("invalid company type")
        items = []
        for row in company["stock"]:
            item = {field: row[field] for field in ("id", "name", "cost", "rrp")}
            if any(type(item[field]) is not int or item[field] < 0 for field in ("cost", "rrp")):
                raise ValueError("invalid stock price")
            items.append(item)
        result[key] = dict(name=company["name"], startup=company["cost"], items=items)
    if TYPE not in result or not result[TYPE]["items"]:
        raise ValueError("empty catalogue")
    return result


def economics(folder, api, day):
    """Rebuild the public rolling panel, without inferring zeroes for absent dates."""
    prices = folder / "catalogue.json"
    old = json.loads(prices.read_bytes()) if prices.exists() else {}
    if old.get("date") != str(day):
        try:
            types = catalogue(api.fetch("torn/companies"))
            info = dict(date=str(day), types=types)
            prices.write_bytes(packed(info))
        except (Failed, Missing, ValueError, TypeError, KeyError) as exc:
            print("::warning::Stock catalogue unavailable. Retaining previous prices.", type(exc).__name__)
    dates = [str(day - i * DAY) for i in reversed(range(30))]
    companies = {}
    gaps = []
    for i, label in enumerate(dates):
        path = folder / (label + ".json.gz")
        if not path.exists():
            gaps.append(label)
            continue
        for ident, c in json.loads(gzip.decompress(path.read_bytes())).items():
            if ident not in companies or companies[ident]["type"] != c["type"]:
                companies[ident] = dict(type=c["type"], days=[])
            company = companies[ident]
            company["name"] = c["name"]
            company["days"].append([i, c["rating"], c["employees_hired"],
                                    c["daily_income"], c["daily_customers"], c["days_old"]])
    raw = packed(dict(version=1, dates=dates, missing=gaps, companies=companies))
    (folder / "panel.json.gz").write_bytes(gzip.compress(raw, compresslevel=5, mtime=0))
    print("Public economics panel:", len(companies), "companies,", len(dates)-len(gaps), "dates")


def run(root, api, day):
    # Daily files are append-only. Store the minimum public subset, never raw API responses.
    history = root / "days"
    history.mkdir(parents=True, exist_ok=True)
    dest = root / "latest.json"
    previous = json.loads(dest.read_bytes()) if dest.exists() else {}
    if previous.get("date", "") > str(day):
        raise Failed("Refusing to publish an older report.")
    snapshots = market_days(history, api, day)
    latest = snapshots[day]
    old = {str(row["id"]): row for row in previous.get("shops", [])}
    roles = {ident: row["roster"] for ident, row in old.items() if row.get("roster") and ident in latest}
    roster_path = history / f"{day}.roles.json.gz"
    checked = json.loads(gzip.decompress(roster_path.read_bytes())) if roster_path.exists() else {}
    for ident, counts in checked.items():
        if ident in latest:
            roles[ident] = {"date": str(day), "counts": counts}
    due = roster_queue(latest, roles, day)
    print(len(due), "rosters due")
    for ident in due:
        try:
            counts = role_counts(api.fetch(f"{ident}/employees"))
        except Missing:
            continue
        roles[ident] = {"date": str(day), "counts": counts}
        checked[ident] = counts
    if checked:
        roster_path.write_bytes(gzip.compress(packed(checked), mtime=0))

    moves = []
    for date, rows in snapshots.items():
        prior = snapshots.get(date - DAY, {})
        for ident, row in rows.items():
            before = prior.get(ident)
            if before and before["rating"] != row["rating"]:
                moves.append([str(date), row["id"], row["name"], before["rating"], row["rating"],
                              before["weekly_income"], row["weekly_income"], row["days_old"]])
    shops = []
    for ident, row in sorted(latest.items(), key=lambda pair: (-pair[1]["weekly_income"], pair[1]["id"])):
        trail = [snapshots.get(day - i * DAY, {}).get(ident, {}).get("weekly_income") for i in range(27, -1, -1)]
        shops.append(dict(row, roster=roles.get(ident), trail=trail))
    payload = packed(dict(version=1, date=str(day), coverage=len(snapshots), shops=shops, moves=moves,
                          archive=archive(history, day)))
    dest.write_bytes(payload)
    economics(history / "market", api, day)
    print(len(shops), "shops,", len(moves), "observed changes,", len(roles), "role summaries")


if __name__ == "__main__":
    try:
        today = (dt.datetime.now(UTC) - dt.timedelta(minutes=30)).date()
        run(Path.cwd(), Torn(os.environ.get("TORN_API_KEY", "").strip()), today)
    except Failed as exc:
        sys.exit(str(exc))
    except Exception as exc:
        sys.exit("Collection failed (" + type(exc).__name__ + "). Check the Torn schema and saved data.")
