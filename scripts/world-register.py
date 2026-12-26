"""Build the real player register from Cricsheet (ODC-By 1.0).
Run python3 scripts/world-register.py /path/to/archives from the project root.
Inputs include https://cricsheet.org/downloads/t20s_json.zip,
plus files from https://cricsheet.org/register/{people,names}.csv and
https://cricsheet.org/downloads/{2023,2024,2025,2026,sma}_male_json.zip.
"""
import csv
import json
import re
import sys
import unicodedata
import zipfile
from collections import Counter, defaultdict
from pathlib import Path

root = Path(sys.argv[1])
data = Path('data')


def read(file):
    return json.loads((data / (file + '.json')).read_text())


def key(name):
    return re.sub('[^a-z]', '', unicodedata.normalize('NFKD', name.lower()))


def alias(name):
    parts = name.split()
    return key(parts[0][0] + parts[-1]) if len(parts) > 1 else key(name)


ipl = read('ipl-2027-auction-data')
existing = ipl['auctionPlayers'] + [p for t in ipl['teams'] for p in t['retainedPlayers']]
for source in ['real-newcomers.v1', 'real-indian-additions.v1', 'real-youth.v1', 'world-cricketers.v1']:
    existing.extend(read(source)['players'])
existing.extend(read('domestic-results'))
existing.extend(read('eras'))
existing.extend(p for tour in read('circuits') for p in tour['players'])
used_ids = {p.get('id') for p in existing}
used_names = {key(p['name']) for p in existing}
initials = {alias(p['name']) for p in existing}
# Some lists prepend regional initials or omit a second given name.
def forms(n):
    parts = n.split()
    if not parts:
        return set()
    return {key(n), key(' '.join(parts[-2:])), key(parts[0] + parts[-1])} - {''}


blocked = set().union(*(forms(p['name']) for p in existing))
variants = defaultdict(set)
names = {}
for path in ['people.csv', 'names.csv']:
    with (root / path).open(encoding='utf-8-sig') as file:
        for row in csv.DictReader(file):
            variants[row['identifier']].add(row['name'])
            names.setdefault(row['identifier'], row['name'])

stats = defaultdict(Counter)
sources = defaultdict(Counter)
countries = {}
latest = {}
seen = set()
caps = set()
for year in [2023, 2024, 2025, 2026, 'sma']:
    with zipfile.ZipFile(root / f'{year}_male_json.zip') as archive:
        for name in sorted(archive.namelist()):
            if name in seen or not name.endswith('.json'):
                continue
            seen.add(name)
            game = json.loads(archive.read(name))
            info = game['info']
            date = info['dates'][0]
            if info['gender'] != 'male' or not '2023' <= date <= '2026-12-21':
                continue
            ids = info['registry']['people']
            event = info.get('event', {}).get('name', 'Domestic T20')
            international = info['team_type'] == 'international'
            for team, players in info.get('players', {}).items():
                for player in players:
                    uid = ids[player]
                    variants[uid].add(player)
                    if international:
                        caps.add(uid)
                    if international or event == 'Syed Mushtaq Ali Trophy':
                        countries[uid] = max(countries.get(uid, ('', '')), (date, team if international else 'India'))
                    if info['match_type'] == 'T20':
                        latest[uid] = max(latest.get(uid, ('', '')), (date, name[:-5]))
                        stats[uid]['games'] += 1
                        sources[uid]['T20I' if international else event] += 1
            if info['match_type'] != 'T20':
                continue
            for innings in game['innings']:
                if innings.get('super_over'):
                    continue
                for over in innings['overs']:
                    for d in over['deliveries']:
                        bat, bowl = stats[ids[d['batter']]], stats[ids[d['bowler']]]
                        bat['runs'] += d['runs']['batter']
                        bat['balls'] += 'wides' not in d.get('extras', {})
                        bowl['delivered'] += 1
                        bowl['middle'] += 6 <= over['over'] < 15
                        for w in d.get('wickets', []):
                            if w['kind'] in {'caught', 'bowled', 'lbw', 'stumped', 'caught and bowled', 'hit wicket'}:
                                bowl['wickets'] += 1
                            if w['kind'] == 'stumped':
                                for f in w.get('fielders', []):
                                    if f.get('name') in ids:
                                        stats[ids[f['name']]]['keeper'] += 1

# Use early international appearances to avoid estimating a veteran as a prospect.
debut = {}
with zipfile.ZipFile(root / 't20s_json.zip') as archive:
    for name in archive.namelist():
        if not name.endswith('.json'):
            continue
        info = json.loads(archive.read(name))['info']
        if info['gender'] != 'male' or info['dates'][0] > '2026-12-21':
            continue
        for players in info.get('players', {}).values():
            for n in players:
                uid = info['registry']['people'][n]
                debut[uid] = min(debut.get(uid, 2027), int(info['dates'][0][:4]))

rows = []
for uid in sorted(stats, key=lambda x: (-stats[x]['games'], x)):
    s = stats[uid]
    if uid not in latest or uid not in names or uid in used_ids or latest[uid][0] < '2025':
        continue
    if s['games'] < 2 or s['balls'] + s['delivered'] < 18:
        continue
    if any(forms(n) & blocked or key(n) in used_names or alias(n) in initials for n in variants[uid]):
        continue
    label = names[uid]
    if label.split()[0].isupper():
        full = sorted(n for n in variants[uid] if not n.split()[0].isupper() and alias(n) == alias(label))
        if full:
            label = full[0]
    if not key(label):
        continue
    used_names.update(key(n) for n in variants[uid])
    country = countries.get(uid, ('', ''))[1]
    source = sources[uid].most_common(1)[0][0]
    if source == 'Indian Premier League':
        continue
    bowls = s['delivered'] >= s['games'] * 6
    spin = s['middle'] > s['delivered'] * .62
    role = ('WK' if s['keeper'] and not bowls else 'BAT' if not bowls else 'AR' if s['balls'] >= 7*s['games']
            else 'SPIN' if spin else 'PACE')
    rows.append(dict(id=uid, name=label, country=country, event=source, capped=uid in caps, first=debut.get(uid, 0), role=role, games=s['games'],
                     runs=s['runs'], wickets=s['wickets'], match=latest[uid][1]))

with (data / 'world-register.json').open('w') as out:
    out.write('[\n' + ',\n'.join(json.dumps(p, ensure_ascii=False, separators=(',', ':')) for p in rows) + '\n]\n')
print(len(rows), 'players', Counter(p['country'] for p in rows))
