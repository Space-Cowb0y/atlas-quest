"""Refresh Atlas catalog from the public DofusDB REST API. No game client access."""
import json, re, urllib.request, urllib.parse, concurrent.futures as cf, time, pathlib, datetime
BASE='https://api.dofusdb.fr/'
OUT=pathlib.Path(__file__).with_name('catalog.json')
def api(path,**params):
    url=BASE+path+'?'+urllib.parse.urlencode(params,doseq=True)
    for i in range(4):
        try:
            req=urllib.request.Request(url,headers={'User-Agent':'AtlasQuest/1.0 (personal quest tracker)'})
            with urllib.request.urlopen(req,timeout=45) as r:return json.load(r)
        except Exception:
            if i==3:raise
            time.sleep(2**i)
def pages(path,select=None):
    params={'$limit':50,'$sort[id]':1}
    if select: params['$select[]']=select
    first=api(path,**params)
    size=first['limit']; total=first['total']
    def get(skip):return api(path,**params,**{'$skip':skip})['data']
    with cf.ThreadPoolExecutor(max_workers=6) as ex:
        rows=first['data']+[r for page in ex.map(get,range(size,total,size)) for r in page]
    assert len({r['id'] for r in rows})==total,(path,len(rows),total)
    print(path,len(rows),flush=True)
    return rows
def lang(v):
    if not isinstance(v,dict):return v or ''
    return v.get('pt') or v.get('en') or v.get('fr') or ''
def slim(q):
    def obj(o):
        coords=o.get('coords') or {}; m=o.get('map') or {}
        xy=[coords.get('x'),coords.get('y')] if isinstance(coords,dict) and coords.get('x') is not None else [m.get('posX'),m.get('posY')]
        return dict(id=o['id'],text=lang(o.get('text')),kind=o.get('className',''),params=o.get('parameters',{}),need=(o.get('need') or {}).get('generated',{}),xy=xy if all(isinstance(x,(int,float)) for x in xy) else None,mapId=o.get('mapId') or None)
    steps=[dict(id=s['id'],name=lang(s.get('name')),objectives=[obj(o) for o in s.get('objectives',[])],rewards=[{k:r.get(k) for k in ['id','levelMin','levelMax','itemsReward','itemsRewardIds','experienceRatio','kamasRatio','kamasScaleWithPlayerLevel','emotesReward','jobsReward','spellsReward','titlesReward']} for r in s.get('rewards',[])]) for s in q.get('steps',[])]
    return dict(id=q['id'],name=lang(q.get('name')),aliases=[q.get('name',{}).get(x,'') for x in ('en','fr')],category=q.get('categoryId'),level=q.get('levelMin'),maxLevel=q.get('levelMax'),need=q.get('need') or {},criterion=q.get('startCriterion') or '',start=q.get('startPosition') or [],repeat=q.get('repeatType'),event=q.get('isEvent',False),dungeon=q.get('isDungeonQuest',False),steps=steps)
def bulk(path,ids,fields,key="id"):
    ids=sorted({int(i) for i in ids if isinstance(i,int) and i>0})
    chunks=[ids[i:i+45] for i in range(0,len(ids),45)]
    def get(chunk):return api(path,**{key+'[$in][]':chunk,'$limit':50,'$select[]':fields})['data']
    with cf.ThreadPoolExecutor(max_workers=6) as ex: rows=[r for page in ex.map(get,chunks) for r in page]
    print(path,len(rows),'/',len(ids),flush=True)
    return rows

def dofus_guides():
    """Build Dofus quest lines from the achievement that awards each egg."""
    dofus_items=api('items',typeId=23,**{'$limit':100}).get('data',[])
    achievement_ids={aid for item in dofus_items for aid in item.get('achievementsThatReward',[]) if isinstance(aid,int)}
    achievements=bulk('achievements',achievement_ids,[],key='id') if achievement_ids else []
    by_achievement={a['id']:a for a in achievements}
    pending={dep for a in achievements for dep in a.get('need',{}).get('achievements',[])}-set(by_achievement)
    while pending:
        rows=bulk('achievements',pending,[],key='id')
        by_achievement.update({a['id']:a for a in rows})
        pending={dep for a in rows for dep in a.get('need',{}).get('achievements',[])}-set(by_achievement)

    def expand_achievement(achievement_id,seen=None):
        seen=set() if seen is None else seen
        if achievement_id in seen:return [],[]
        seen.add(achievement_id)
        achievement=by_achievement.get(achievement_id) or {}
        quests=[];achievement_chain=[]
        for dependency in achievement.get('need',{}).get('achievements',[]):
            sub_quests,sub_achievements=expand_achievement(dependency,seen)
            quests.extend(sub_quests);achievement_chain.extend(sub_achievements)
        quests.extend(achievement.get('need',{}).get('quests',[]))
        achievement_chain.append(achievement_id)
        return list(dict.fromkeys(quests)),list(dict.fromkeys(achievement_chain))
    guides=[]
    ignored=('recém-pintado','15 ans','[!]')
    for item in dofus_items:
        item_name=lang(item.get('name'))
        if not item_name or any(token in item_name.lower() for token in ignored):
            continue
        for achievement_id in item.get('achievementsThatReward',[]):
            achievement=by_achievement.get(achievement_id)
            quest_ids,achievement_chain=expand_achievement(achievement_id)
            if item.get('id')==972 and not quest_ids:
                quest_ids=[835] # Dofus Cenouwa: "O ovo ou a cenouwa?"
            if not quest_ids:
                continue
            guides.append(dict(
                id=f'dofus-{item["id"]}',name=item_name,itemId=item['id'],
                achievementId=achievement_id,achievement=lang(achievement.get('name')),
                achievementIds=achievement_chain,level=achievement.get('level'),questIds=quest_ids,
                iconId=item.get('iconId')
            ))
    # The Ochre Dofus is awarded directly by Eternal Harvest and is not linked
    # as an achievement item in the current API snapshot.
    ochre=next((i for i in dofus_items if lang(i.get('name'))=='Dofus Ocre'),None)
    if ochre:
        guides.append(dict(id=f'dofus-{ochre["id"]}',name='Dofus Ocre',itemId=ochre['id'],
                           achievementId=565,achievement='O fim da eternidade',level=200,
                           questIds=[439],iconId=ochre.get('iconId')))
    guides.sort(key=lambda g:((g.get('level') or 999),g['name']))
    print('dofus-guides',len(guides),flush=True)
    return guides
def sync():
    quests=[slim(q) for q in pages('quests')];cats=pages('quest-categories')
    refs={k:set() for k in ['item','monster','npc','dungeon','map','quest','achievement']}
    for q in quests:
        for k in ['items','quests','achievements']:refs[k.rstrip('s')].update(q['need'].get(k) or [])
        for x in q['start']:
            if isinstance(x,dict): refs['map'].add(x.get('mapId'));refs['npc'].add(x.get('npcId'))
        for s in q['steps']:
            for r in s['rewards']:refs['item'].update(r.get('itemsRewardIds') or [])
            for o in s['objectives']:
                for kind,i in re.findall(r'\{(\w+),(\d+)\}',o['text'] or ''):
                    if kind in refs:refs[kind].add(int(i))
                for k in ['items','itemToUse','dungeons']:
                    for x in o['need'].get(k) or []:
                        if isinstance(x,int):refs['dungeon' if k=='dungeons' else 'item'].add(x)
                if o['mapId']:refs['map'].add(o['mapId'])
    meta={}
    for kind,path,fields in [('item','items',['id','name','level','iconId','dropMonsterIds','recipeIds','typeId']),('monster','monsters',['id','name','gfxId','grades.level','drops','subareas']),('npc','npcs',['id','name']),('map','map-positions',['id','posX','posY','subAreaId','worldMap']),('dungeon','dungeons',['id','name','optimalPlayerLevel','entranceMapId']),('achievement','achievements',['id','name','level'])]:
        try:
            rows=bulk(path,refs[kind],fields)
            if kind=='monster': rows=[{**r,'drops':[{k:d.get(k) for k in ['objectId','dropLimit','percentDropForGrade1','percentDropForGrade2','percentDropForGrade3','percentDropForGrade4','percentDropForGrade5']} for d in r.get('drops',[]) if isinstance(d,dict)]} for r in rows]
            for r in rows:
                r.pop('_id',None)
                if 'name' in r:r['name']=lang(r['name'])
                r.pop('img',None)
                if isinstance(r.get('type'),dict):r['typeName']=lang(r['type'].get('name'));r.pop('type',None)
            meta[kind]={r['id']:r for r in rows}
            if kind=='item':
                for r in rows:refs['monster'].update(r.get('dropMonsterIds') or [])
        except Exception as e:
            print('Optional metadata unavailable',kind,e,flush=True);meta[kind]={}
    rec=bulk('recipes',refs['item'],['resultId','ingredientIds','quantities','jobId'],key='resultId')
    meta['recipe']={r['resultId']: {k:r.get(k) for k in ['resultId','ingredientIds','quantities','jobId']} for r in rec}
    ingredient_ids={i for r in rec for i in r.get('ingredientIds',[])}
    ingredient_ids.update(d['objectId'] for m in meta['monster'].values() for d in m.get('drops',[]) if d.get('objectId'))
    for r in bulk('items',ingredient_ids-set(meta['item']),['id','name','level','iconId','dropMonsterIds','recipeIds','typeId']):
        r.pop('_id',None);r.pop('img',None);r['name']=lang(r['name']);r.pop('type',None);meta['item'][r['id']]=r
    result=dict(source=BASE,updated=datetime.datetime.now(datetime.timezone.utc).isoformat(),quests=quests,
                categories=[{'id':c['id'],'name':lang(c.get('name')),'order':c.get('order')} for c in cats],
                dofusGuides=dofus_guides(),meta=meta)
    tmp=OUT.with_suffix('.tmp');tmp.write_text(json.dumps(result,ensure_ascii=False,separators=(',',':')),encoding='utf-8');tmp.replace(OUT)
    OUT.with_suffix('.js').write_text('window.ATLAS_CATALOG='+json.dumps(result,ensure_ascii=False,separators=(',',':'))+';\n',encoding='utf-8')
    print('Saved',OUT,OUT.stat().st_size,flush=True)
if __name__=='__main__':sync()
