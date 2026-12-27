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
        request = urllib.request.Request(
            "https://api.torn.com/v2/company/" + path + "?" + query,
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
                        if code == 6:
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
    shops = {}
    for row in reader:
        if row["type"].strip().lower() not in (TYPE, "candle shop"):
            continue
        if None in row:
            raise Failed("Malformed snapshot row.")
        record = {}
        for key in FIELDS:
            value = row[key]
            if key == "name":
                record[key] = value
            elif key == "applications_allowed":
                record[key] = {"1": True, "true": True, "0": False, "false": False}.get(str(value).lower())
            else:
                record[key] = int(value)
        ident = str(record["id"])
        if ident in shops or not 0 <= record["rating"] <= 10 or record["id"] <= 0:
            raise Failed("Invalid or duplicate company.")
        shops[ident] = record
    if not shops:
        raise Failed("No Candle Shops returned. Keeping previous results.")
    return shops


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


def run(root, api, day):
    # Daily files are append-only. Store the minimum public subset, never raw API responses.
    history = root / "days"
    history.mkdir(parents=True, exist_ok=True)
    dest = root / "latest.json"
    previous = json.loads(dest.read_bytes()) if dest.exists() else {}
    if previous.get("date", "") > str(day):
        raise Failed("Refusing to publish an older report.")
    snapshots = {}
    for i in range(28):
        date = day - DAY * i
        path = history / f"{date}.json.gz"
        if path.exists():
            snapshots[date] = json.loads(gzip.decompress(path.read_bytes()))
            continue
        stamp = int(dt.datetime.combine(date, dt.time(0, 5), tzinfo=UTC).timestamp())
        try:
            rows = parse(api.fetch("snapshot", timestamp=stamp))
        except Missing:
            if not i:
                raise Failed("Today's snapshot is unavailable. Retry the workflow later.")
            print("No file for", date)
            continue
        snapshots[date] = rows
        path.write_bytes(gzip.compress(packed(rows), mtime=0))
        print(date, len(rows), "shops")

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
    print(len(shops), "shops,", len(moves), "observed changes,", len(roles), "role summaries")


if __name__ == "__main__":
    try:
        today = (dt.datetime.now(UTC) - dt.timedelta(minutes=30)).date()
        run(Path.cwd(), Torn(os.environ.get("TORN_API_KEY", "").strip()), today)
    except Failed as exc:
        sys.exit(str(exc))
    except Exception as exc:
        sys.exit("Collection failed (" + type(exc).__name__ + "). Check the Torn schema and saved data.")
