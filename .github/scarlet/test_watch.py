"""Synthetic offline regression tests. No API calls."""
import datetime as dt
import gzip
import json
from pathlib import Path
import tempfile
import unittest

import collect

HEADER = ('id,name,created_at,days_old,image,type,rating,director_id,employees_hired,'
          'employees_capacity,daily_income,daily_customers,weekly_income,weekly_customers,applications_allowed\n')
TODAY = dt.date(2026, 12, 26)


class Fake:
    def __init__(self):
        self.calls = []

    def fetch(self, path, **params):
        self.calls.append(path)
        if path == "torn/companies":
            return json.dumps({"companies": [{"id":8, "name":"Candle Shop", "cost":500000,
                 "stock":[dict(id=1, name="Candle", cost=2, rrp=4, secret="hidden-name")]}]})
        if path == "snapshot":
            date = dt.datetime.fromtimestamp(params["timestamp"], collect.UTC).date()
            age = (TODAY - date).days
            if age == 2:
                raise collect.Missing
            star = {0: 7, 1: 6}.get(age, 7)
            name = "Old" if age else "New, name"
            return (HEADER + '1,Other,1,81,,10,1,9999999,0,4,0,0,0,0,1\n'
                    + f'2,"{name}",1,120,,8,{star},9999999,0,4,0,0,0,0,1\n'
                    + '3,Example,1,250,,8,10,9999999,10,10,1954031,5125,13536327,35302,0\n')
        return json.dumps({"employees": [
            {"name": "hidden-name", "position": {"name": role}}
            for role in ["Director", "Trainer", "Quality Control"] + ["Chandler"]*3 + ["Salesperson"]*5
        ]})


class Tests(unittest.TestCase):
    def test_history(self):
        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp)
            api = Fake()
            collect.run(folder, api, TODAY)
            file = folder / 'latest.json'
            data = json.loads(file.read_bytes())
            self.assertEqual(data['coverage'], 27)
            self.assertEqual(data['moves'], [[str(TODAY), 2, "New, name", 6, 7, 0, 0, 120]])
            self.assertEqual(len(data['shops']), 2)
            self.assertEqual(data['shops'][0]['roster']['counts'], collect.PLAN)
            self.assertIsNone(data['shops'][0]['trail'][-3])
            for path in folder.rglob('*'):
                if not path.is_file():
                    continue
                content = gzip.decompress(path.read_bytes()) if path.suffix == '.gz' else path.read_bytes()
                for private in (b'hidden-name', b'9999999', b'director_id'):
                    self.assertNotIn(private, content)
            before = file.read_bytes()
            api.calls.clear()
            collect.run(folder, api, TODAY)
            self.assertEqual(api.calls, ['snapshot'])
            self.assertEqual(before, file.read_bytes())
            with self.assertRaises(collect.Failed):
                collect.run(folder, api, TODAY - collect.DAY)

    def test_monthly_archive(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            row = dict(id=42, name="Old", days_old=0, rating=0, employees_hired=3,
                       daily_income=20, weekly_income=99)
            def write(day, obj):
                (root / (day + '.json.gz')).write_bytes(gzip.compress(collect.packed(obj)))
            write("2026-10-31", {"42": row})
            write("2026-12-25", {"42": dict(row, name="New", days_old=55)})
            write("2026-12-25.roles", {"42": {"Salesperson": 3}})
            write("2026-12-27", {"42": row})
            m = collect.archive(root, TODAY)
            self.assertEqual([a['month'] for a in m], ['2026-10', '2026-12'])
            self.assertEqual(m, collect.archive(root, TODAY))
            data = json.loads(gzip.decompress((root/'months/2026-12.json.gz').read_bytes()))
            self.assertEqual(data['names'], {'42': 'New'})
            self.assertEqual(data['dates'], {'2026-12-25': [[42,55,0,3,20,99,{'Salesperson':3}]]})
            write("2026-12-24", {"42": row})
            new = collect.archive(root, TODAY)
            self.assertNotEqual(new[1]['rev'], m[1]['rev'])
            self.assertEqual(new[1]['count'], 2)

    def test_priority(self):
        shops = {'1': dict(days_old=0, rating=0, employees_hired=0),
                 '2': dict(days_old=160, rating=5, employees_hired=9),
                 '3': dict(days_old=500, rating=6, employees_hired=10)}
        seen = {k: {'date':'2026-12-23'} for k in ['2','3']}
        self.assertEqual(collect.roster_queue(shops, seen, TODAY), ['1','2'])
        seen['1'] = {'date':str(TODAY)}
        self.assertEqual(collect.roster_queue(shops, seen, TODAY), ['2'])
        self.assertIn('3', collect.roster_queue(shops, seen, TODAY+4*collect.DAY))

    def test_market_migration(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            history = root / 'days'
            history.mkdir()
            old = history / f'{TODAY}.json.gz'
            row = collect.candle_rows(collect.parse(Fake().fetch("snapshot", timestamp=int(
                dt.datetime.combine(TODAY, dt.time(), tzinfo=collect.UTC).timestamp()))))
            old.write_bytes(gzip.compress(collect.packed(row), mtime=0))
            before = old.read_bytes()
            api = Fake()
            collect.run(root,api,TODAY)
            self.assertEqual(old.read_bytes(), before)
            self.assertEqual(api.calls.count('snapshot'),30)
            self.assertNotIn('1/employees',api.calls)
            market = history / 'market'
            data = json.loads(gzip.decompress((market / old.name).read_bytes()))
            self.assertEqual(set(data), {'1','2','3'})
            self.assertEqual(data['1']['type'],10)
            self.assertEqual(set(data['1']),set(collect.FIELDS+['type']))
            index = json.loads((market/'index.json').read_bytes())
            self.assertEqual(len(index['dates']),29)
            self.assertEqual(index['missing'],[str(TODAY-2*collect.DAY)])
            self.assertEqual(index['dates'][str(TODAY)]['8']['companies'],2)
            self.assertEqual(index['dates'][str(TODAY)]['10']['companies'],1)
            self.assertEqual(index['dates'][str(TODAY)]['8']['daily_income'],1954031)
            panel = json.loads(gzip.decompress((market/"panel.json.gz").read_bytes()))
            self.assertEqual(panel['missing'], index['missing'])
            self.assertEqual(len(panel['companies']['1']['days']), 29)
            self.assertEqual(panel['companies']['3']['days'][-1], [29,10,10,1954031,5125,250])
            prices = json.loads((market/"catalogue.json").read_bytes())
            self.assertEqual(prices['types']['8']['items'], [dict(id=1,name="Candle",cost=2,rrp=4)])
            old.unlink()
            api.calls.clear()
            collect.run(root,api,TODAY)
            self.assertEqual(old.read_bytes(),before)
            self.assertEqual(api.calls,['snapshot'])

    def test_invalid(self):
        for txt in ('', 'id,name\n', HEADER, '{"error":{"code":2}}'):
            with self.assertRaises(collect.Failed):
                collect.parse(txt)
        with self.assertRaises(collect.Failed):
            collect.Torn('')


if __name__ == "__main__":
    unittest.main()
