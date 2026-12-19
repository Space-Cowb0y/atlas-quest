"""Fetch Almanax yearly offerings and soul-capture monster lists from DofusDB."""
import datetime
import json
import pathlib
import time
import urllib.parse
import urllib.request
import concurrent.futures as cf

BASE = 'https://api.dofusdb.fr/'
HERE = pathlib.Path(__file__).parent


def api(path, **params):
    url = BASE + path + '?' + urllib.parse.urlencode(params, doseq=True)
    for i in range(5):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': 'AtlasQuest/1.1 (personal tracker)'})
            with urllib.request.urlopen(req, timeout=45) as r:
                return json.load(r)
        except Exception:
            if i == 4:
                raise
            time.sleep(2 ** i)


def lang(v):
    if not isinstance(v, dict):
        return v or ''
    return v.get('pt') or v.get('en') or v.get('fr') or ''


def bulk(path, ids, fields, key='id'):
    ids = sorted({int(i) for i in ids if isinstance(i, int) and i > 0})
    chunks = [ids[i:i + 45] for i in range(0, len(ids), 45)]

    def get(chunk):
        return api(path, **{key + '[$in][]': chunk, '$limit': 50, '$select[]': fields})['data']

    with cf.ThreadPoolExecutor(max_workers=6) as ex:
        rows = [r for page in ex.map(get, chunks) for r in page]
    return rows


def sync_almanax():
    dates = [datetime.date(2026, 1, 1) + datetime.timedelta(days=i) for i in range(365)]

    def get_day(d):
        iso = d.isoformat()
        obj = api('almanax', date=iso)
        if isinstance(obj, list):
            obj = obj[0] if obj else None
        if not obj:
            return d.strftime('%m-%d'), None
        items = {it['id']: it for it in obj.get('items') or [] if isinstance(it, dict)}
        entries = []
        for idx, iid in enumerate(obj.get('itemIds') or []):
            it = items.get(iid, {})
            qty = (obj.get('quantities') or [None])[idx] if idx < len(obj.get('quantities') or []) else None
            entries.append({
                'id': iid,
                'qty': qty,
                'iconId': it.get('iconId'),
                'name': lang(it.get('name')),
                'level': it.get('level'),
            })
        npc = obj.get('npc') or {}
        return d.strftime('%m-%d'), {
            'd': d.strftime('%m-%d'),
            'items': entries,
            'types': obj.get('types') or [],
            'npcId': obj.get('npcId') or npc.get('id'),
            'npc': lang(npc.get('name')) or None,
            'meridia': lang(obj.get('name')),
            'bonus': lang(obj.get('desc')),
            'questIds': obj.get('questIds') or [],
        }

    result = {}
    with cf.ThreadPoolExecutor(max_workers=6) as ex:
        for key, val in ex.map(get_day, dates):
            if val:
                result[key] = val
    print('almanax days:', len(result), flush=True)
    payload = {'source': BASE, 'year': 2026, 'days': result}
    (HERE / 'almanax.json').write_text(json.dumps(payload, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    (HERE / 'almanax.js').write_text('window.ATLAS_ALMANAX=' + json.dumps(payload, ensure_ascii=False, separators=(',', ':')) + ';\n', encoding='utf-8')
    return result


def sync_souls():
    cat_path = HERE / 'catalog.json'
    catalog = json.loads(cat_path.read_text(encoding='utf-8'))
    q439 = next(q for q in catalog['quests'] if q['id'] == 439)
    ochre_info = {}
    for step_idx, step in enumerate(q439['steps']):
        for o in step['objectives']:
            if o.get('kind') != 'QuestObjectiveBringSoulToNpcData':
                continue
            mid = (o.get('params') or {}).get('parameter1')
            if not mid:
                continue
            qty = (o.get('params') or {}).get('parameter2') or 1
            ochre_info[mid] = {
                'objId': o['id'],
                'step': step_idx + 1,
                'stepName': step.get('name') or '',
                'qty': qty,
                'dungeons': (o.get('need') or {}).get('dungeons') or [],
            }
    fields = ['id', 'name', 'gfxId', 'isBoss', 'isMiniBoss', 'soulCaptureForbidden', 'subareas', 'grades.level']
    mini = api('monsters', isMiniBoss='true', **{'$limit': 500, '$select[]': fields})['data']
    bosses = api('monsters', isBoss='true', **{'$limit': 500, '$select[]': fields})['data']
    by_id = {m['id']: m for m in mini + bosses}
    missing = set(ochre_info) - set(by_id)
    for r in bulk('monsters', missing, fields):
        by_id[r['id']] = r

    subarea_ids = {sid for m in by_id.values() for sid in (m.get('subareas') or []) if isinstance(sid, int)}
    subarea_names = {}
    for r in bulk('subareas', subarea_ids, ['id', 'name']):
        subarea_names[r['id']] = lang(r.get('name'))

    dungeon_ids = {did for info in ochre_info.values() for did in info['dungeons']}
    dungeon_names = {d['id']: lang(d.get('name')) for d in bulk('dungeons', dungeon_ids, ['id', 'name']) if isinstance(d, dict)}
    for did, d in (catalog.get('meta', {}).get('dungeon') or {}).items():
        dungeon_names.setdefault(int(did), lang(d.get('name')))

    out = []
    for mid, m in by_id.items():
        if m.get('soulCaptureForbidden'):
            continue
        och = ochre_info.get(mid)
        levels = [g.get('level') for g in (m.get('grades') or []) if isinstance(g, dict) and isinstance(g.get('level'), (int, float))]
        zones = [subarea_names[s] for s in (m.get('subareas') or []) if s in subarea_names and subarea_names[s]][:3]
        dungeons = [dungeon_names[d] for d in (och['dungeons'] if och else []) if d in dungeon_names and dungeon_names[d]]
        out.append({
            'id': mid,
            'name': lang(m.get('name')),
            'en': (m.get('name') or {}).get('en') or '',
            'fr': (m.get('name') or {}).get('fr') or '',
            'gfxId': m.get('gfxId'),
            'isBoss': bool(m.get('isBoss')),
            'isArch': bool(m.get('isMiniBoss')) and not bool(m.get('isBoss')),
            'isMiniBoss': bool(m.get('isMiniBoss')),
            'ochre': bool(och),
            'level': min(levels) if levels else None,
            'zones': zones,
            'dungeons': dungeons,
            'ochreStep': och['step'] if och else None,
            'ochreObjId': och['objId'] if och else None,
            'qty': och['qty'] if och else 1,
        })
    out.sort(key=lambda x: (not x['isArch'], x['name'].lower()))
    counts = {
        'total': len(out),
        'arch': sum(1 for x in out if x['isArch']),
        'boss': sum(1 for x in out if x['isBoss']),
        'ochre': sum(1 for x in out if x['ochre']),
    }
    print('souls:', counts, flush=True)
    payload = {'source': BASE, 'counts': counts, 'monsters': out}
    (HERE / 'souls.json').write_text(json.dumps(payload, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    (HERE / 'souls.js').write_text('window.ATLAS_SOULS=' + json.dumps(payload, ensure_ascii=False, separators=(',', ':')) + ';\n', encoding='utf-8')
    return counts


if __name__ == '__main__':
    sync_almanax()
    sync_souls()
