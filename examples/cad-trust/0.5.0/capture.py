"""Read only. Save a new observer snapshot in a separate directory."""
import argparse
import hashlib
import json
from collections import Counter
from pathlib import Path
from urllib.request import urlopen

BASE = 'https://observer.climateactiondata.org/api/v2/'
REV = '607a7f29c47e7e8e8346cd87810c44387d9d7907'
SCHEMA = f'https://raw.githubusercontent.com/Chia-Network/cadt/{REV}/docs/cadtrust-schema-v2.0.2.json'
INDEX = 'project?page={}&limit=1000&columns=cadTrustProjectId,projectId,projectRegistryName,projectName'
HERE = Path(__file__).resolve().parent


def read(path):
    return json.loads(path.read_bytes())


def collect(get, definition, date):
    if hashlib.sha256(definition).hexdigest() != 'ba2726169218114845f33db00e91e20148b84e2bfa5c8e0b86db2bf8f908555c':
        raise ValueError('CADT definition has changed')
    tables = json.loads(definition)['tables']
    picks = get('governance/meta/pickList')
    rules = {}
    for tab in ['project', 'validation', 'location', 'verification', 'issuance', 'unit', 'methodology']:
        rules[tab] = {f['apiField']: dict(type=f['type'], required=f['required'],
                                         **({'choices': picks[f['apiField']]} if f.get('picklist') else {}))
                      for f in tables[tab]['fields'].values() if f['source'] == 'user_input'}

    def pages(pattern):
        first = get(pattern.format(1))
        items = first['data'][:]
        for page in range(2, first['pageCount'] + 1):
            result = get(pattern.format(page))
            if result['page'] != page or result['pageCount'] != first['pageCount']:
                raise ValueError(f'Unstable pagination on {pattern}')
            items.extend(result['data'])
        return items

    index = pages(INDEX)
    if len({x['cadTrustProjectId'] for x in index}) != len(index):
        raise ValueError('Duplicate project UUIDs. Repeat after observer sync.')
    registries = Counter(x['projectRegistryName'] for x in index)
    source = read(HERE.parent / '0.4.0/observations.json')['projects']
    aci = read(HERE.parent / '0.3.0/cad-trust-source.json')
    targets = [('aci', aci['id'], aci['name'], aci['warehouseProjectId'])]
    targets += [(p['slug'], p['registryId'], p['name'], p['projectUrl'].split('id=')[1].split('&')[0]) for p in source]
    comparisons = {}
    for slug, key, title, old in targets:
        def normal(t):
            return ' '.join(t.casefold().split())
        candidates = [x for x in index if x['projectId'] == key or normal(x['projectName']) == normal(title)]
        hits = [x for x in candidates if x['projectId'] == key and normal(x['projectName']) == normal(title)]
        if len(hits) > 1:
            raise ValueError(f'Ambiguous match for {title}')
        entry = comparisons[slug] = dict(dashboardId=old, registryId=key, title=title,
                                          candidates=candidates, records=None)
        if not hits:
            continue
        pid = hits[0]['cadTrustProjectId']
        project = get('project/' + pid)
        assert all(project[k] == v for k, v in hits[0].items())
        rows = entry['records'] = {'project': [project]}
        org = project['orgUid']
        def owned(table):
            return pages(table + '?page={}&limit=1000&orgUid=' + org)
        for tab in ['project-methodology', 'verification']:
            rows[tab] = pages(tab + '?page={}&limit=100&cadTrustProjectId=' + pid)
            assert all(x['cadTrustProjectId'] == pid for x in rows[tab])
        for tab in ['location', 'stakeholder-projects']:
            rows[tab] = [x for x in owned(tab) if x['cadTrustProjectId'] == pid]
        rows['stakeholder'] = [get('stakeholder/' + x['cadTrustStakeholderId']) for x in rows['stakeholder-projects']]
        rows['validation'] = [get('validation/' + x) for x in project['cadTrustValidationIds']]
        mids = {r['cadTrustMethodologyId'] for r in rows['project-methodology']}
        rows['methodology'] = [x for x in owned('methodology') if x['cadTrustMethodologyId'] in mids]
        vids = set(project['cadTrustVerificationIds'])
        assert vids == {v['cadTrustVerificationId'] for v in rows['verification']}
        rows['issuance'] = [x for x in owned('issuance') if x.get('cadTrustProjectId') == pid or x['cadTrustVerificationId'] in vids]
        ids = {x['cadTrustIssuanceId'] for x in rows['issuance']}
        units = owned('unit')
        assert len(units) == len({u['cadTrustUnitId'] for u in units})
        rows['unit'] = [x for x in units if x.get('cadTrustProjectId') == pid or x['cadTrustIssuanceId'] in ids]
        for u in rows['unit']:
            assert u['cadTrustIssuanceId'] in ids and u.get('cadTrustProjectId') in [pid, None]
            u.pop('unitCurrentOwner', None)  # No account names needed for this comparison.
    return dict(observedOn=date, base=BASE, schema=SCHEMA, index=INDEX, registries=registries,
                projects=comparisons, rules=rules)


if __name__ == '__main__':
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument('output', type=Path)
    args.add_argument('--date', required=True, help='Capture date YYYY-MM-DD')
    options = args.parse_args()
    def fetch(url):
        with urlopen(url, timeout=90) as response:
            return response.read()
    with options.output.open('x', encoding='utf-8') as out:
        json.dump(collect(lambda path: json.loads(fetch(BASE+path)), fetch(SCHEMA), options.date),
                  out, ensure_ascii=False, indent=2)
