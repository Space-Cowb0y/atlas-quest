(function(root,factory){const m=factory();if(typeof module!=='undefined')module.exports=m;else root.AtlasModel=m})(typeof globalThis!=='undefined'?globalThis:this,function(){
  const arr=v=>Array.isArray(v)?v:[];
  const num=v=>typeof v==='number'&&Number.isFinite(v);
  const norm=v=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  const loc=v=>typeof v==='object'&&v? v.pt||v.en||v.fr||'':String(v??'');
  const types={item:'Item',monster:'Monstro',npc:'NPC',quest:'Quest',dungeon:'Donjon',map:'Mapa',achievement:'Conquista',recipe:'Receita'};
  const refs=o=>Array.from(String(o?.text||'').matchAll(/\{([\w-]+),(\d+)\}/g),m=>({kind:m[1],id:+m[2]}));
  function index(c){
    const quests=new Map(c.quests.map(q=>[q.id,q])),cats=new Map(c.categories.map(k=>[k.id,k])),reverse=new Map();
    const add=(kind,id,q,relation,oid)=>{if(!num(id)||id<=0)return;const key=kind+':'+id;const v=reverse.get(key)||[];if(!v.some(x=>x.qid===q.id&&x.relation===relation&&x.oid===oid))v.push({qid:q.id,relation,oid});reverse.set(key,v)};
    for(const q of c.quests){
      for(const id of arr(q.need?.quests))add('quest',id,q,'Pré-requisito');
      for(const id of arr(q.need?.items))add('item',id,q,'Pré-requisito');
      for(const id of arr(q.need?.achievements))add('achievement',id,q,'Pré-requisito');
      for(const st of arr(q.start)){add('npc',st.npcId,q,'Início');add('map',st.mapId,q,'Início')}
      for(const s of q.steps){
        for(const o of arr(s.objectives)){
          for(const r of refs(o))add(r.kind,r.id,q,'Objetivo',o.id);
          for(const id of [...arr(o.need?.items),...arr(o.need?.itemToUse)])add('item',id,q,'Objetivo',o.id);
          for(const id of arr(o.need?.dungeons))add('dungeon',id,q,'Objetivo',o.id);
        }
        for(const r of arr(s.rewards)){for(const id of arr(r.itemsRewardIds))add('item',id,q,'Recompensa');}
      }
    }
    return {quests,cats,reverse};
  }
  const objectiveList=q=>q.steps.flatMap(s=>arr(s.objectives));
  const pQuest=(p,q)=>p.progress[String(q.id)]||{done:false,active:false,blocked:false,favorite:false,objectives:{},notes:''};
  const critQuestIds=q=>Array.from(String(q?.criterion||'').matchAll(/QF[=>]\s*(\d+)/gi),m=>+m[1]).filter(num);
  const allPrereqs=q=>[...new Set([...arr(q?.need?.quests),...critQuestIds(q)])];
  function status(p,q,ix){
    const s=pQuest(p,q);if(s.done)return 'done';if(s.blocked)return 'blocked';if(s.active||Object.values(s.objectives||{}).some(Boolean))return 'active';
    if(q.level>p.level||allPrereqs(q).some(id=>!p.progress[String(id)]?.done))return 'locked';
    return 'ready';
  }
  function completed(p,q){return pQuest(p,q).done?objectiveList(q).length:objectiveList(q).filter(o=>pQuest(p,q).objectives?.[o.id]).length}
  function required(q,p){
    const rec=new Map(),st=pQuest(p,q);
    const add=(id,qty,scope)=>{if(!num(id)||id<=0)return;const v=rec.get(id)||{id,qty:0,unknown:false,scope:[]};if(num(qty)&&qty>0)v.qty+=qty;else v.unknown=true;if(!v.scope.includes(scope))v.scope.push(scope);rec.set(id,v)};
    for(const o of objectiveList(q)){
      if(st.done||st.objectives?.[o.id])continue;
      const ids=arr(o.need?.items),quantities=arr(o.need?.quantities);
      ids.forEach((id,i)=>add(id,quantities[i],'Objetivo'));
      for(const id of arr(o.need?.itemToUse))if(!ids.includes(id))add(id,null,'Usar');
      for(const {kind,id} of refs(o)){
        if(kind!=='item'||ids.includes(id)||arr(o.need?.itemToUse).includes(id))continue;
        const ps=o.params||{};const qty=o.kind.includes('BringItemToNpc')&&ps.parameter1===id?ps.parameter2:o.kind.includes('Item')&&ps.parameter0===id?ps.parameter1:null;
        add(id,qty,'Objetivo');
      }
    }
    if(!st.done)arr(q.need?.items).forEach((id,i)=>{if(!rec.has(id))add(id,arr(q.need?.quantities)[i],'Pré-requisito')});
    return [...rec.values()];
  }
  function setObjective(p,q,oid,value){
    let s=p.progress[q.id]||{objectives:{}};s.objectives||={};s.objectives[oid]=!!value;s.active=true;s.done=false;
    if(objectiveList(q).length&&objectiveList(q).every(o=>s.objectives[o.id])){s.done=true;s.active=false;s.blocked=false}
    p.progress[q.id]=s;return s;
  }
  function setDone(p,q,value){const s=p.progress[q.id]||{objectives:{}};s.objectives=Object.fromEntries(objectiveList(q).map(o=>[o.id,!!value]));s.done=!!value;s.active=!value;s.blocked=false;p.progress[q.id]=s}
  function plan(ids,ix,p){
    const sorted=[],seen=new Set(),visiting=new Set(),missing=new Set(),cycles=new Set();
    const visit=id=>{if(seen.has(id))return;if(visiting.has(id)){cycles.add(id);return;}const q=ix.quests.get(id);if(!q){missing.add(id);return;}visiting.add(id);for(const pre of allPrereqs(q))visit(pre);visiting.delete(id);seen.add(id);sorted.push(q)};
    for(const id of ids)visit(id);return {sorted,missing:[...missing],cycles:[...cycles]};
  }
  function pendingQuests(qs,p,includeBlocked=false){
    return arr(qs).filter(q=>{const s=pQuest(p,q);if(s.done)return false;if(s.blocked&&!includeBlocked)return false;return true});
  }
  function materials(qs,p){
    const r=new Map();
    for(const q of qs)for(const v of required(q,p)){let x=r.get(v.id)||{id:v.id,qty:0,unknown:false,quests:[],scope:[]};x.qty+=v.qty;x.unknown||=v.unknown;x.quests.push(q.id);for(const scope of arr(v.scope))if(!x.scope.includes(scope))x.scope.push(scope);r.set(v.id,x)}
    return [...r.values()];
  }
  return {arr,num,norm,loc,types,refs,index,objectiveList,pQuest,critQuestIds,allPrereqs,status,completed,required,setObjective,setDone,plan,pendingQuests,materials};
});
