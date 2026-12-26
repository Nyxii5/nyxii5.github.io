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

    def test_invalid(self):
        for txt in ('', 'id,name\n', HEADER, '{"error":{"code":2}}'):
            with self.assertRaises(collect.Failed):
                collect.parse(txt)
        with self.assertRaises(collect.Failed):
            collect.Torn('')


if __name__ == "__main__":
    unittest.main()
