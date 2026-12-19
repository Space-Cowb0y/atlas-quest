'use strict';
const M=window.AtlasModel,$=id=>document.getElementById(id), A=window.atlas;
const C=window.ATLAS_CATALOG||{quests:[],categories:[],meta:{},updated:null};
const ALMANAX=window.ATLAS_ALMANAX||{days:{}};
const SOULS=window.ATLAS_SOULS||{counts:{},monsters:[]};
let catalog=C,ix=M.index(catalog),state,tab='quests',selected=null,query='',category='all',filter='all',level='all',guide='all',compact=false,pinned=true,remote=[],remoteLoading=false,remoteQuery='',limit=150,history=[],toastTimer,searchTimer;
let matScope='active',soulFilter='arch',soulStatus='all',soulStep='all',huntCandidates=[],huntLoading=false,huntTransport=null,weekOffset=0,huntFilter='',clickThrough=false,closeToTray=true;
const STATUS={done:'Concluída',active:'Em andamento',blocked:'Bloqueada',locked:'Pré-requisitos / nível',ready:'Disponível'};
const PLURAL={items:'item',monsters:'monster',dungeons:'dungeon',npcs:'npc'};
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const plain=v=>esc(String(v??'').replace(/<[^>]+>/g,''));
const a=M.arr,n=M.norm,loc=M.loc;
const mkProfile=(name,level=200)=>({id:Date.now().toString(36)+Math.random().toString(36).slice(2,7),name,level,progress:{},owned:{},souls:{},almanax:{},hunt:null});
function load(){try{const s=JSON.parse(localStorage.getItem('atlas-progress-v1'));if(s?.profiles?.length&&s.profiles.every(p=>p.progress&&p.id)){for(const p of s.profiles){p.souls||={};p.almanax||={};p.owned||={};if(!('hunt' in p))p.hunt=null}return s}}catch{}const p=mkProfile('Meu personagem');return {profiles:[p],active:p.id}}
state=load();
function profile(){return state.profiles.find(p=>p.id===state.active)||state.profiles[0]}
function seedSouls(){catalog.meta||={};catalog.meta.monster||={};for(const m of SOULS.monsters)catalog.meta.monster[m.id]||={id:m.id,name:m.name,gfxId:m.gfxId,level:m.level,isBoss:m.isBoss,isMiniBoss:m.isMiniBoss,kind:'monster'}}
seedSouls();
function persist(){localStorage.setItem('atlas-progress-v1',JSON.stringify(state))}
function toast(t){$('toast').textContent=t;$('toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.remove('show'),2400)}
function entity(kind,id){if(kind==='quest')return ix.quests.get(+id);return catalog.meta?.[kind]?.[id]||remote.find(x=>x.id===+id&&x.kind===kind)}
function name(kind,id){return loc(entity(kind,id)?.name)||((M.types[kind]||kind)+' #'+id)}
function ref(kind,id,label){return '<button class="link" data-open="'+esc(kind)+':'+Number(id)+'">'+esc(label||name(kind,id))+'</button>'}
function linkText(t){let out='',last=0;const s=String(t||'Objetivo sem descrição disponível');for(const m of s.matchAll(/\{([\w-]+),(\d+)\}/g)){out+=esc(s.slice(last,m.index))+ref(m[1],+m[2]);last=m.index+m[0].length}return out+esc(s.slice(last))}
function coord(xy){return Array.isArray(xy)&&xy.every(M.num)?'<button class="chip coords" data-copy="/travel '+xy[0]+','+xy[1]+'" title="Copiar /travel">⌖ ['+xy.join(', ')+']</button>':''}
function mapxy(id){let m=entity('map',id);return m&&M.num(m.posX)&&M.num(m.posY)?[m.posX,m.posY]:null}
function percent(v,total){return total?Math.round(v/total*100):0}
const bar=(v,total)=>'<div class="progress"><span style="width:'+percent(v,total)+'%"></span></div>';
function image(kind,e,cls='list-img'){const id=kind==='item'?e.iconId:kind==='monster'?e.gfxId:null;return id?'<img class="'+cls+'" alt="" src="https://api.dofusdb.fr/img/'+(kind==='item'?'items':'monsters')+'/'+Number(id)+'.png" loading="lazy">':''}
function renderProfiles(){$('profile').innerHTML=state.profiles.map(p=>'<option value="'+esc(p.id)+'" '+(profile().id===p.id?'selected':'')+'>'+esc(p.name)+'</option>').join('')}
function selectOptions(list,value){return list.map(([id,label])=>'<option value="'+esc(id)+'" '+(String(id)===String(value)?'selected':'')+'>'+esc(label)+'</option>').join('')}
function baseList(){
 let qs=catalog.quests.slice(),p=profile();
 if(query)qs=qs.filter(q=>n([q.name,...a(q.aliases),q.id,ix.cats.get(q.category)?.name].join(' ')).includes(n(query)));
 if(category!=='all')qs=qs.filter(q=>String(q.category)===category);
 if(level!=='all'){let [lo,hi]=level.split('-').map(Number);qs=qs.filter(q=>(q.level||0)>=lo&&(q.level||0)<=hi)}
 if(filter==='favorite')qs=qs.filter(q=>M.pQuest(p,q).favorite);
 else if(filter!=='all')qs=qs.filter(q=>M.status(p,q,ix)===filter);
 return qs.sort((x,y)=>(M.pQuest(p,y).favorite?1:0)-(M.pQuest(p,x).favorite?1:0)||(x.level||0)-(y.level||0)||x.name.localeCompare(y.name,'pt-BR'));
}
const QA=[['done','✓','Concluir / reabrir'],['active','▶','Acompanhar / pausar'],['favorite','★','Favoritar / desfavoritar'],['blocked','⊘','Bloquear / desbloquear']];
function quickActions(q){
 const st=M.pQuest(profile(),q);
 return '<span class="quick-actions" role="group" aria-label="Ações rápidas">'+QA.map(([act,icon,tip])=>{
  const on=(act==='done'&&st.done)||(act==='active'&&st.active)||(act==='favorite'&&st.favorite)||(act==='blocked'&&st.blocked);
  return '<button class="qa qa-'+act+(on?' on':'')+'" data-qact="'+act+'" data-qid="'+q.id+'" title="'+tip+'" aria-label="'+tip+': '+esc(q.name)+'" aria-pressed="'+(!!on)+'">'+icon+'</button>';
 }).join('')+'</span>';
}
function listQuest(q){const p=profile(),st=M.status(p,q,ix);return '<div class="list-row quest-list-row '+(selected?.kind==='quest'&&selected.id===q.id?'selected':'')+'"><button class="quest-main" data-open="quest:'+q.id+'"><span class="status-dot '+st+'"></span><span class="body"><strong>'+esc(q.name)+'</strong><small>Nv. '+(q.level||'—')+' · '+esc(ix.cats.get(q.category)?.name||'Outras')+'</small></span>'+(M.pQuest(p,q).favorite?'<span class="star">★</span>':'')+'</button>'+quickActions(q)+'</div>'}
function related(kind,id){return ix.reverse.get(kind+':'+id)||[]}
function planSubset(ids){
 const set=new Set(ids),sorted=[],seen=new Set(),visiting=new Set();
 const visit=id=>{if(!set.has(id)||seen.has(id)||visiting.has(id))return;visiting.add(id);for(const pre of M.allPrereqs(ix.quests.get(id)||{}))if(set.has(pre))visit(pre);visiting.delete(id);seen.add(id);const q=ix.quests.get(id);if(q)sorted.push(q)};
 for(const id of [...set].sort((a,b)=>(ix.quests.get(a)?.level||999)-(ix.quests.get(b)?.level||999)||a-b))visit(id);
 return sorted;
}
const ALIGN_CATS={9:{city:'Bonta',orderRoot:'Aprendizagem: Discípulo'},10:{city:'Brakmar',orderRoot:'Aprendizagem: Discípulo'}};
function buildAlignmentGuides(){
 const guides=[];
 for(const [catId,info] of Object.entries(ALIGN_CATS)){
  const qs=catalog.quests.filter(q=>q.category===Number(catId));
  if(!qs.length)continue;
  const orderRoots=qs.filter(q=>q.name.startsWith(info.orderRoot));
  const allOrderIds=new Set(),orderChains=[];
  for(const root of orderRoots){
   const chain=[root.id];let cur=root;
   while(true){const nx=qs.find(x=>!chain.includes(x.id)&&M.allPrereqs(x).includes(cur.id));if(!nx)break;chain.push(nx.id);cur=nx}
   for(const id of chain)allOrderIds.add(id);
   orderChains.push({root,chain});
  }
  const main=qs.filter(q=>!allOrderIds.has(q.id));
  const base='align-'+catId;
  guides.push({id:base+'-full',name:'Alinhamento '+info.city+' — completo',group:'alignment',city:info.city,qs:planSubset(qs.map(q=>q.id)),localOnly:true});
  guides.push({id:base+'-main',name:'Alinhamento '+info.city+' — linha principal',group:'alignment',city:info.city,qs:planSubset(main.map(q=>q.id)),localOnly:true});
  for(const {root,chain} of orderChains){
   const orderName=root.name.replace(/^Aprendizagem:\s*Discípulo\s*/,'Ordem');
   guides.push({id:base+'-order-'+root.id,name:info.city+' — '+orderName,group:'alignment',city:info.city,qs:planSubset(chain),localOnly:true,orderRoot:root.id});
  }
 }
 return guides;
}
function buildGuides(p){
 const dofus=a(catalog.dofusGuides).map(g=>({...g,group:'dofus',mainQuestIds:a(g.questIds),qs:M.plan(a(g.questIds),ix,p).sorted}));
 const alignment=buildAlignmentGuides();
 const other=[
  {id:'all',name:'Guia completo',group:'other',qs:catalog.quests},
  {id:'active',name:'Minha rota ativa',group:'other',qs:catalog.quests.filter(q=>M.status(p,q,ix)==='active'||M.pQuest(p,q).favorite)},
  ...catalog.categories.map(c=>({id:'cat-'+c.id,name:c.name,group:'region',qs:catalog.quests.filter(q=>q.category===c.id)}))
 ];
 return [...dofus,...alignment,...other];
}
function guideRow(g,p){
 const done=g.qs.filter(q=>M.pQuest(p,q).done).length,item=g.itemId?entity('item',g.itemId):null;
 return '<button class="list-row '+(selected?.kind==='guide'&&selected.id===g.id?'selected':'')+'" data-guide="'+esc(g.id)+'">'+
  (item?image('item',item):'<span class="list-symbol">✦</span>')+
  '<span class="body"><strong>'+esc(g.name)+'</strong><small>'+done+' de '+g.qs.length+' quests'+(g.level?' · Nv. '+g.level:'')+'</small>'+bar(done,g.qs.length)+'</span></button>';
}
function renderList(){
 let title='',html='',head='',rows=[],p=profile();
 if(tab==='quests'){
   rows=baseList();title='Quests';let done=rows.filter(q=>M.pQuest(p,q).done).length;
   head='<div class="filters"><select id="category">'+selectOptions([['all','Todas as categorias'],...catalog.categories.slice().sort((x,y)=>x.name.localeCompare(y.name)).map(c=>[c.id,c.name])],category)+'</select><select id="levels">'+selectOptions([['all','Todos níveis'],['0-50','Nv. 1–50'],['51-100','Nv. 51–100'],['101-150','Nv. 101–150'],['151-199','Nv. 151–199'],['200-999','Nv. 200+']],level)+'</select><select id="filter">'+selectOptions([['all','Todos status'],['ready','Disponíveis'],['active','Em andamento'],['blocked','Bloqueadas'],['done','Concluídas'],['favorite','Favoritas'],['locked','Indisponíveis']],filter)+'</select></div><div class="side-progress"><span>Progresso da seleção</span><span>'+done+' / '+rows.length+'</span></div>'+bar(done,rows.length);
   html=rows.slice(0,limit).map(listQuest).join('');
 } else if(tab==='guides'){
   title='Roteiros de progressão';
   const gs=buildGuides(p),matches=g=>!query||n([g.name,g.achievement].join(' ')).includes(n(query));
   const dofus=gs.filter(g=>g.group==='dofus'&&matches(g)),alignment=gs.filter(g=>g.group==='alignment'&&matches(g)),personal=gs.filter(g=>g.group==='other'&&matches(g)),regions=gs.filter(g=>g.group==='region'&&matches(g));
   rows=[...dofus,...alignment,...personal,...regions];
   html=(dofus.length?'<div class="guide-section-label">Dofus</div>'+dofus.map(g=>guideRow(g,p)).join(''):'')+
    (alignment.length?'<div class="guide-section-label">Alinhamentos — Bonta e Brakmar</div>'+alignment.map(g=>guideRow(g,p)).join(''):'')+
    (personal.length?'<div class="guide-section-label">Meus roteiros</div>'+personal.map(g=>guideRow(g,p)).join(''):'')+
    (regions.length?'<div class="guide-section-label">Regiões e categorias</div>'+regions.map(g=>guideRow(g,p)).join(''):'');
   window.atlasGuides=gs;
 } else if(tab==='souls'){
   title='Captura de almas';rows=soulRows();
   head='<div class="filters"><select id="soulFilter">'+selectOptions([['arch','Arquimonstruos'],['boss','Bosses'],['ochre','Colheita eterna (Ocre)'],['all','Todos']],soulFilter)+'</select><select id="soulStatus">'+selectOptions([['all','Todos'],['pending','Pendentes'],['captured','Capturados'],['bag','Na mochila']],soulStatus)+'</select>'+(soulFilter==='ochre'?'<select id="soulStep">'+selectOptions([['all','Todas etapas'],...[...new Set(SOULS.monsters.filter(m=>m.ochre).map(m=>m.ochreStep))].sort((a,b)=>a-b).map(s=>[s,'Etapa '+s])],soulStep)+'</select>':'')+'</div>';
   const got=rows.filter(m=>soulState(m.id).c).length,total=soulRows({ignoreStatus:true}).length;
   head+='<div class="side-progress"><span>Capturadas nesta visão</span><span>'+got+' / '+total+'</span></div>'+bar(got,total);
   html=rows.slice(0,limit).map(soulRow).join('');
 } else if(tab==='almanax'){
   title='Almanax da semana';
   const days=weekDays();
   rows=days;
   head='<div class="filters"><button class="secondary small" data-act="week-prev">‹ Semana</button><button class="secondary small" data-act="week-today">Hoje</button><button class="secondary small" data-act="week-next">Semana ›</button></div>';
   html=days.map(d=>{const e=almanaxEntry(d),iso=d.toISOString().slice(0,10),delivered=!!profile().almanax[iso];const it=e?.items?.[0];return '<div class="list-row almanax-row'+(isToday(d)?' today':'')+'"><button class="quest-main" data-act="almanax-day" data-iso="'+iso+'"><span class="alm-date">'+d.getDate()+'<small>/'+String(d.getMonth()+1).padStart(2,'0')+'</small></span><span class="body"><strong>'+esc(it?it.name:'Sem oferta')+'</strong><small>'+(it?it.qty+'× · '+(e.meridia||''):'Sem dados para este dia')+'</small></span>'+(delivered?'<span class="tag green">Entregue</span>':'')+'</button></div>'}).join('');
 } else if(tab==='hunt'){
   title='Caça ao Tesouro';
   const hunt=profile().hunt;
   rows=hunt?.steps||[];
   head='<div class="muted">Resolva pistas a partir da sua posição e direção, com dados do DofusDB.</div>'+(hunt?.clue?'<div class="panel hunt-current"><div class="muted">PISTA ATUAL</div><strong>'+esc(hunt.clue.name)+'</strong><div>'+coord([hunt.clue.x,hunt.clue.y])+'</div></div>':'');
   html=(hunt?.steps||[]).map((s,i)=>'<div class="list-row"><span class="quest-index">'+(i+1)+'</span><span class="body"><strong>'+esc(s.name)+'</strong><small>['+s.x+', '+s.y+'] · '+(s.d??0)+' mapas</small></span></div>').join('')||'<div class="empty">Defina sua posição e escolha uma direção para começar.</div>';
 } else if(PLURAL[tab]){
   const kind=PLURAL[tab];title={items:'Itens',monsters:'Monstros',dungeons:'Donjons',npcs:'NPCs'}[tab];
   let local=Object.values(catalog.meta?.[kind]||{}).map(x=>({...x,kind}));
   if(query)local=local.filter(x=>n(loc(x.name)+' '+x.id).includes(n(query)));
   const set=new Set(local.map(x=>x.id));rows=local.concat(remote.filter(x=>x.kind===kind&&!set.has(x.id))).sort((x,y)=>loc(x.name).localeCompare(loc(y.name),'pt-BR'));
   head='<div class="muted">Catálogo local de entidades vinculadas a quests. Busca online disponível.</div>'+(query?'<button class="secondary small" data-act="online" '+(remoteLoading?'disabled':'')+'>'+(remoteLoading?'Buscando…':'Buscar em toda a base online')+'</button>':'');
   html=rows.slice(0,limit).map(x=>'<button class="list-row '+(selected?.kind===kind&&selected.id===x.id?'selected':'')+'" data-open="'+kind+':'+x.id+'">'+(image(kind,x)||'<span class="list-symbol">'+({item:'◈',monster:'♜',dungeon:'▦',npc:'◉'}[kind])+'</span>')+'<span class="body"><strong>'+esc(loc(x.name)||('#'+x.id))+'</strong><small>'+esc(x.level?'Nv. '+x.level+' · ':'')+related(kind,x.id).length+' relações com quests</small></span></button>').join('');
 } else if(tab==='materials'){
   title='Materiais pendentes'; rows=materialsRows().filter(x=>!query||n(name('item',x.id)).includes(n(query)));
   html=rows.map(x=>'<button class="list-row" data-open="item:'+x.id+'">'+(image('item',entity('item',x.id)||{})||'<span class="list-symbol">◈</span>')+'<span class="body"><strong>'+esc(name('item',x.id))+'</strong><small>'+x.quests.length+' quests · '+(x.unknown?'Qtd. parcial':'Qtd. conhecida')+'</small></span><span class="num">'+Math.max(0,x.qty-(p.owned?.[x.id]||0))+(x.unknown?'+?':'')+'</span></button>').join('');
   head='<div class="filters"><select id="matScope">'+selectOptions([['active','Acompanhando + favoritas'],['pending','Todas as pendentes']],matScope)+'</select></div><label class="check-line"><input type="checkbox" id="matBlocked" '+(state.includeBlocked?'checked':'')+'> Incluir quests bloqueadas</label><div class="muted">Concluídas e objetivos já concluídos nunca entram na lista de compras.</div>';
 } else {title='Preferências';rows=[1];html='<button class="list-row selected" data-act="settings"><span class="list-symbol">⚙</span><span class="body"><strong>Configurações</strong><small>Overlay, perfis e dados</small></span></button>'}
 $('sideHeader').innerHTML='<div class="side-title"><strong>'+title+'</strong><span class="count">'+rows.length.toLocaleString('pt-BR')+'</span></div>'+head;
 $('list').innerHTML=html||'<div class="empty">Nenhum resultado encontrado.</div>';
 if(rows.length>limit&&tab!=='guides')$('list').insertAdjacentHTML('beforeend','<button class="secondary" data-act="more">Mostrar mais '+Math.min(150,rows.length-limit)+'</button>');
 for(const [id,handler] of [['category',e=>{category=e.target.value;limit=150;renderList()}],['levels',e=>{level=e.target.value;limit=150;renderList()}],['filter',e=>{filter=e.target.value;limit=150;renderList()}],['matScope',e=>{matScope=e.target.value;renderList();renderDetail(true)}],['soulFilter',e=>{soulFilter=e.target.value;soulStep='all';limit=150;renderList();renderDetail(true)}],['soulStatus',e=>{soulStatus=e.target.value;limit=150;renderList()}],['soulStep',e=>{soulStep=e.target.value;limit=150;renderList()}]])if($(id))$(id).onchange=handler;
 if($('matBlocked'))$('matBlocked').onchange=e=>{state.includeBlocked=e.target.checked;persist();renderList();renderDetail(true)};
}
function backButton(){return '<button class="secondary mobile-back" data-act="back">‹ Voltar para lista</button>'}
function renderQuest(q){
 const p=profile(),st=M.pQuest(p,q),all=M.objectiveList(q),done=M.completed(p,q),status=M.status(p,q,ix),cat=ix.cats.get(q.category)?.name||'Outras';
 const need=M.required(q,p),req=M.allPrereqs(q),ach=a(q.need?.achievements);
 const alignGuide=ALIGN_CATS[q.category]?'align-'+q.category+'-main':null;
 let html=backButton()+'<section class="hero"><div class="hero-top"><span class="crumb">'+esc(cat)+(alignGuide?' · <button class="link" data-guide="'+alignGuide+'">ver sequência</button>':'')+'</span><span>#'+q.id+' · Nv. '+(q.level||'—')+'</span></div><h1>'+esc(q.name)+'</h1><div class="inline"><span class="tag '+(status==='done'?'green':'gold')+'">'+STATUS[status]+'</span>'+(q.dungeon?'<span class="tag">Donjon</span>':'')+(q.event?'<span class="tag">Evento</span>':'')+'</div><div class="side-progress"><span>Objetivos concluídos</span><strong>'+done+' / '+all.length+'</strong></div>'+bar(done,all.length)+'<div class="actions"><button class="primary" data-act="done">'+(st.done?'Reabrir quest':'✓ Concluir quest')+'</button><button class="secondary" data-act="active">'+(st.active?'Pausar':'▶ Acompanhar')+'</button><button class="secondary" data-act="favorite">'+(st.favorite?'★ Favorita':'☆ Favoritar')+'</button><button class="secondary" data-act="blocked">'+(st.blocked?'Desbloquear':'Marcar bloqueada')+'</button></div></section>';
 const trail=[...history].reverse().find(x=>x.kind==='guide');if(trail){const g=(window.atlasGuides||[]).find(x=>x.id===trail.id);if(g){const route=M.plan(g.qs.map(x=>x.id),ix,p).sorted;let i=route.findIndex(x=>x.id===q.id);if(i>=0)html+='<div class="route-nav"><button class="secondary small" data-route="'+(route[i-1]?.id||0)+'" '+(i===0?'disabled':'')+'>‹ Anterior</button><span class="muted">'+(i+1)+' / '+route.length+'</span><button class="secondary small" data-route="'+(route[i+1]?.id||0)+'" '+(i===route.length-1?'disabled':'')+'>Próxima ›</button></div>'}}
 if(req.length||ach.length||q.criterion)html+='<section class="section"><div class="section-title"><h2>Pré-requisitos</h2></div><div class="panel">'+req.map(id=>'<div class="line"><span>'+ref('quest',id)+'</span><span class="tag '+(p.progress[id]?.done?'green':'')+'">'+(p.progress[id]?.done?'Concluída':'Pendente')+'</span></div>').join('')+ach.map(id=>'<div class="line">'+ref('achievement',id)+'<span class="tag">Conquista</span></div>').join('')+(q.criterion?'<details class="small muted"><summary>Condições brutas do jogo (podem incluir regras adicionais)</summary><code>'+esc(q.criterion)+'</code></details>':'')+'</div></section>';
 if(need.length)html+='<section class="section"><div class="section-title"><h2>Itens a preparar</h2><span class="muted">Objetivos pendentes</span></div><div class="panel">'+need.map(x=>'<div class="line"><div>'+ref('item',x.id)+'<div class="muted">'+esc(x.scope.join(' · '))+'</div></div><span class="num">'+(x.qty||'')+(x.unknown?' + ?':'')+'</span></div>').join('')+'</div></section>';
 if(a(q.start).length)html+='<section class="section"><div class="section-title"><h2>Onde começar</h2></div><div class="panel">'+q.start.map(s=>'<div class="line"><span>'+ref('npc',s.npcId)+'</span>'+coord(mapxy(s.mapId))+'</div>').join('')+'</div></section>';
 html+='<section class="section"><div class="section-title"><h2>Passo a passo</h2><span class="muted">Ao concluir um objetivo, o /travel do próximo é copiado</span></div>';
 if(compact){const o=all.find(o=>!st.done&&!st.objectives?.[o.id]);if(o)html+='<div class="next-objective"><div class="muted">PRÓXIMO OBJETIVO</div><div class="objective"><input type="checkbox" aria-label="Concluir próximo objetivo" data-objective="'+o.id+'"><div class="objective-main"><div class="objective-text">'+linkText(o.text)+'</div><div class="links">'+coord(o.xy||mapxy(o.mapId))+'</div></div></div></div>'}
 for(const [i,s] of q.steps.entries()){
  html+='<div class="step"><div class="step-head"><span class="step-no">'+(i+1)+'</span><strong>'+esc(s.name||'Etapa '+(i+1))+'</strong><span class="muted">'+a(s.objectives).filter(o=>st.done||st.objectives?.[o.id]).length+'/'+a(s.objectives).length+'</span></div>'+
  a(s.objectives).map(o=>{let isDone=st.done||st.objectives?.[o.id];const exists=M.refs(o);let refs2=[...a(o.need?.items).map(id=>({kind:'item',id})),...a(o.need?.dungeons).map(id=>({kind:'dungeon',id}))].filter(r=>!exists.some(x=>x.kind===r.kind&&x.id===r.id));return '<div class="objective '+(isDone?'done':'')+'"><input type="checkbox" aria-label="Concluir objetivo" data-objective="'+o.id+'" '+(isDone?'checked':'')+'><div class="objective-main"><div class="objective-text">'+linkText(o.text)+'</div><div class="links">'+coord(o.xy||mapxy(o.mapId))+refs2.map(r=>ref(r.kind,r.id)).join('')+'</div></div></div>'}).join('')+'</div>';
 }
 if(!q.steps.length)html+='<div class="alert">Esta quest não possui etapas estruturadas na base disponível.</div>';
 html+='</section>';
 let rewards=q.steps.flatMap(s=>a(s.rewards).filter(r=>a(r.itemsRewardIds).length||r.kamasRatio||r.experienceRatio||a(r.spellsReward).length||a(r.titlesReward).length||a(r.emotesReward).length));
 if(rewards.length)html+='<section class="section"><div class="section-title"><h2>Recompensas</h2></div>'+rewards.map(r=>'<div class="panel">'+(r.levelMin>=0||r.levelMax>=0?'<div class="muted">Faixa de nível '+r.levelMin+'–'+r.levelMax+'</div>':'')+a(r.itemsRewardIds).map((id,i)=>'<div class="line">'+ref('item',id)+'<span class="num">'+esc(Array.isArray(r.itemsReward?.[i])?r.itemsReward[i][1]:r.itemsReward?.[i]?.quantity||'')+'</span></div>').join('')+(r.experienceRatio?'<span class="tag">XP · variável</span>':'')+(r.kamasRatio?'<span class="tag">Kamas · variável</span>':'')+(a(r.titlesReward).length?'<span class="tag">Título</span>':'')+(a(r.emotesReward).length?'<span class="tag">Emote</span>':'')+'</div>').join('')+'</section>';
 let next=related('quest',q.id).filter(x=>x.relation==='Pré-requisito');
 if(next.length)html+='<section class="section"><div class="section-title"><h2>Continua em</h2></div><div class="panel">'+next.map(r=>'<div class="line">'+ref('quest',r.qid)+'</div>').join('')+'</div></section>';
 html+='<section class="section"><div class="section-title"><h2>Minhas anotações</h2></div><textarea id="notes" placeholder="Anote detalhes, rotas, combates…">'+esc(st.notes||'')+'</textarea><p class="muted">Roteiro montado a partir dos objetivos e relações do jogo. Coordenadas ausentes não são inventadas.</p></section>';
 return html;
}
function guideDetail(g){
 const p=profile(),plan=g.localOnly?{sorted:g.qs,missing:[],cycles:[]}:M.plan(g.qs.map(q=>q.id),ix,p),qs=plan.sorted,done=qs.filter(q=>M.pQuest(p,q).done).length;
 const mainIds=new Set(a(g.mainQuestIds||g.questIds)),blocked=qs.filter(q=>M.pQuest(p,q).blocked).length;
 const pending=M.pendingQuests(qs,p,state.includeBlocked),allMaterials=M.materials(pending,p).sort((x,y)=>name('item',x.id).localeCompare(name('item',y.id),'pt-BR'));
 let next=qs.find(q=>M.status(p,q,ix)==='ready'||M.status(p,q,ix)==='active');
 let html=backButton()+'<section class="hero"><div class="hero-top"><span class="crumb">'+(g.group==='dofus'?'Sequência de Dofus':g.group==='alignment'?'Sequência de alinhamento':'Roteiro de progressão')+'</span>'+(g.achievement?'<span>'+esc(g.achievement)+'</span>':g.city?'<span>'+esc(g.city)+'</span>':'')+'</div><h1>'+esc(g.name)+'</h1><div class="grid"><div class="metric"><strong>'+qs.length+'</strong><span>Quests na rota</span></div><div class="metric"><strong>'+done+'</strong><span>Concluídas</span></div><div class="metric"><strong>'+percent(done,qs.length)+'%</strong><span>Progresso</span></div></div><div class="side-progress"><span>Progresso do perfil</span><span>'+done+' / '+qs.length+'</span></div>'+bar(done,qs.length)+(next?'<div class="actions"><button class="primary" data-open="quest:'+next.id+'">Continuar: '+esc(next.name)+'</button></div>':'')+'</section>';
 html+='<div class="alert">A ordem usa as conquistas e os pré-requisitos declarados pelo jogo (inclusive as condições de conclusão embutidas nos critérios). Ramificações obrigatórias entram antes da quest que as exige; a ordem não é otimizada por distância. '+(plan.missing.length?'Há '+plan.missing.length+' pré-requisitos não encontrados.':'')+(plan.cycles.length?' Dependências cíclicas detectadas.':'')+'</div>';
 if(allMaterials.length)html+='<section class="section"><div class="section-title"><h2>Itens para a sequência pendente</h2><span class="count">'+allMaterials.length+' tipos</span></div><p class="muted">Total consolidado das quests e objetivos ainda pendentes desta rota ('+pending.length+' de '+qs.length+'). Quests concluídas saem da conta'+(blocked?' — '+blocked+' bloqueada(s) também':'' )+'. Itens obtidos durante a própria sequência podem aparecer; abra o item ou a quest relacionada antes de comprar. “+ ?” indica quantidade incerta.</p><label class="check-line"><input type="checkbox" id="matBlocked" '+(state.includeBlocked?'checked':'')+'> Incluir quests bloqueadas na lista</label><details class="sequence-materials" open><summary>Ver lista completa</summary><div class="panel">'+allMaterials.map(x=>{const owned=p.owned?.[x.id]||0,remaining=Math.max(0,x.qty-owned);return '<div class="line material-line"><div>'+ref('item',x.id)+'<div class="muted">'+esc(a(x.scope).join(' · '))+' · usado em '+x.quests.length+' quest'+(x.quests.length===1?'':'s')+'</div></div><div class="material-amount"><span class="muted">Total</span><strong class="num">'+(x.qty||0)+(x.unknown?' + ?':'')+'</strong><span class="muted">Tenho</span><input type="number" min="0" max="999999" data-owned="'+x.id+'" value="'+owned+'" aria-label="Quantidade possuída de '+esc(name('item',x.id))+'"><span class="muted">Falta</span><strong class="num">'+remaining+(x.unknown?' + ?':'')+'</strong></div></div>'}).join('')+'</div></details></section>';
 html+='<section class="section"><div class="section-title"><h2>Sequência de quests</h2><div class="inline"><button class="secondary small" data-act="toggle-guide">'+(guide==='pending'?'Mostrar todas':'Ocultar concluídas')+'</button></div></div><div class="quest-tree">'+qs.filter(q=>guide!=='pending'||!M.pQuest(p,q).done).map((q,i)=>'<div class="quest-node '+(mainIds.has(q.id)?'main-quest':'prerequisite')+'"><span class="quest-index">'+(i+1)+'</span><span class="status-dot '+M.status(p,q,ix)+'"></span><span class="quest-node-body">'+ref('quest',q.id)+'<span class="muted">Nv. '+(q.level||'—')+'</span></span><span class="tag '+(mainIds.has(q.id)?'gold':'')+'">'+(mainIds.has(q.id)?'Quest principal':'Pré-requisito')+'</span>'+quickActions(q)+'</div>').join('')+'</div></section>';return html
}
function entityDetail(kind,id){
 let e=entity(kind,id),rels=related(kind,id),title=name(kind,id);
 let html=backButton()+'<section class="hero"><div class="hero-top"><span class="crumb">'+esc(M.types[kind]||kind)+'</span><span>#'+id+'</span></div><div class="entity-info">'+(e?image(kind,e,'entity-picture'):'')+'<div><h1>'+esc(title)+'</h1>'+(e?.level?'<span class="tag">Nv. '+e.level+'</span>':'')+(e?.typeName?'<span class="tag">'+esc(e.typeName)+'</span>':'')+(e?.isMiniBoss?'<span class="tag gold">Arquimonstro</span>':'')+(e?.isBoss?'<span class="tag">Boss</span>':'')+'</div></div></section>';
 if(kind==='monster')html+=soulSection(id);
 if(!e)html+='<div class="alert">A referência existe, mas os detalhes não foram encontrados no catálogo local.</div>';
 if(['item','monster','npc','dungeon','achievement','map'].includes(kind))html+='<div class="inline"><button class="secondary" data-act="fetch-entity">Consultar dados online</button>'+(kind==='item'&&e?'<button class="secondary" data-act="fetch-recipe">Consultar receita online</button>':'')+'</div>';
 if(kind==='item'){
   let recipe=catalog.meta?.recipe?.[id];
   if(recipe)html+='<section class="section"><div class="section-title"><h2>Receita</h2></div><div class="panel">'+a(recipe.ingredientIds).map((i,k)=>'<div class="line">'+ref('item',i)+'<span class="num">'+esc(recipe.quantities?.[k]??'?')+'×</span></div>').join('')+'</div></section>';
   if(a(e?.dropMonsterIds).length)html+='<section class="section"><div class="section-title"><h2>Monstros que podem dropar</h2></div><div class="panel">'+e.dropMonsterIds.map(i=>'<div class="line">'+ref('monster',i)+'</div>').join('')+'</div></section>';
   let used=M.materials(catalog.quests.filter(q=>M.pQuest(profile(),q).active||M.pQuest(profile(),q).favorite),profile()).find(x=>x.id===id);
   html+='<section class="section"><div class="section-title"><h2>Estoque pessoal</h2></div><div class="panel"><div class="line"><span>Já possuo</span><input type="number" min="0" max="999999" data-owned="'+id+'" value="'+(profile().owned?.[id]||0)+'" style="width:100px"></div>'+(used?'<div class="line"><span>Faltam para quests ativas/favoritas</span><span class="num">'+Math.max(0,used.qty-(profile().owned?.[id]||0))+(used.unknown?' + ?':'')+'</span></div>':'')+'</div></section>';
 }
 if(kind==='monster'&&e){
   let lv=a(e.grades).map(g=>g.level).filter(M.num);if(lv.length)html+='<section class="section"><div class="section-title"><h2>Níveis</h2></div><span class="tag">'+Math.min(...lv)+'–'+Math.max(...lv)+'</span></section>';
   if(a(e.drops).length)html+='<section class="section"><div class="section-title"><h2>Recursos e drops</h2></div><div class="panel">'+e.drops.filter(d=>d.objectId).map(d=>'<div class="line">'+ref('item',d.objectId)+'</div>').join('')+'</div></section>';
 }
 if(kind==='dungeon'&&e)html+='<section class="section"><div class="section-title"><h2>Entrada</h2></div><div class="panel"><div class="line"><span>Nível recomendado</span><span>'+esc(e.optimalPlayerLevel||'—')+'</span></div><div class="line"><span>Posição</span>'+ (coord(mapxy(e.entranceMapId))||ref('map',e.entranceMapId||0))+'</div></div></section>';
 if(kind==='map'&&e)html+='<section class="section"><h2>Localização</h2>'+coord(mapxy(id))+'</section>';
 html+='<section class="section"><div class="section-title"><h2>Quests relacionadas</h2><span class="count">'+rels.length+'</span></div>'+(rels.length?'<div class="panel">'+rels.map(r=>'<div class="line"><span>'+ref('quest',r.qid)+(r.oid?'<div class="muted">Objetivo #'+r.oid+'</div>':'')+'</span><span class="tag">'+esc(r.relation)+'</span></div>').join('')+'</div>':'<div class="empty">Nenhuma relação catalogada.</div>')+'</section>';
 return html;
}
function settingsDetail(){
 let p=profile();return backButton()+'<section class="hero"><div class="hero-top"><span class="crumb">Atlas Quest</span><span>v1.2</span></div><h1>Configurações</h1><p class="muted">Progresso salvo localmente. Nenhum acesso ao cliente do jogo.</p></section>'+
 '<section class="section"><div class="section-title"><h2>Perfil ativo</h2></div><div class="panel"><div class="settings-row"><div>Nome</div><input id="profileName" value="'+esc(p.name)+'" maxlength="50"></div><div class="settings-row"><div>Nível <small>Usado para sugerir quests disponíveis</small></div><input id="profileLevel" type="number" min="1" max="200" value="'+p.level+'" style="width:80px"></div><div class="inline"><button class="primary" data-act="save-profile">Salvar</button><button class="danger" data-act="delete-profile">Excluir perfil</button><button data-act="team">Criar perfis do meu time</button></div></div></section>'+
 '<section class="section"><div class="section-title"><h2>Overlay</h2></div><div class="panel"><div class="settings-row"><div>Sempre no topo<small>Janela independente, sem injeção no jogo</small></div><button data-act="pin">'+(pinned?'Ativado':'Desativado')+'</button></div><div class="settings-row"><div>Modo compacto</div><button data-act="compact">'+(compact?'Expandir':'Compactar')+'</button></div><div class="settings-row"><div>Clique através<small>O overlay ignora o mouse; ideal para clicar no jogo por trás</small></div><button data-act="clickthrough">'+(clickThrough?'Ativado':'Desativado')+'</button></div><div class="settings-row"><div>Fechar para a bandeja<small>O × esconde a janela; saia pelo ícone da bandeja do sistema</small></div><button data-act="close-to-tray">'+(closeToTray?'Ativado':'Desativado')+'</button></div><div class="settings-row"><div>Opacidade</div><input id="opacity" type="range" min="55" max="100" value="'+(state.opacity||100)+'"></div><div class="settings-row"><div>Mostrar / ocultar</div><kbd>Ctrl Shift O</kbd></div><div class="settings-row"><div>Alternar tamanho</div><kbd>Ctrl Shift M</kbd></div><div class="settings-row"><div>Alternar sempre no topo</div><kbd>Ctrl Shift P</kbd></div><div class="settings-row"><div>Alternar clique através</div><kbd>Ctrl Shift T</kbd></div></div></section>'+
 '<section class="section"><div class="section-title"><h2>Dados e backup</h2></div><div class="panel"><div class="line"><span>Quests no catálogo</span><strong>'+catalog.quests.length+'</strong></div><div class="line"><span>Última coleta</span><span class="muted">'+(catalog.updated?esc(new Date(catalog.updated).toLocaleString('pt-BR')):'Desconhecida')+'</span></div><div class="inline"><button data-act="export">Exportar progresso</button><button data-act="import">Importar progresso</button><button data-act="import-catalog">Importar catálogo atualizado</button><input type="file" accept=".json" id="importFile" hidden></div><p class="muted">Execute atualizar-dados.bat no pacote de código-fonte e importe o arquivo data/catalog.json aqui. Dados externos consultados sob demanda não substituem automaticamente a base local.</p></div></section>';
}
function dashboard(){
 const p=profile(),qs=catalog.quests,done=qs.filter(q=>M.pQuest(p,q).done).length,active=qs.filter(q=>M.status(p,q,ix)==='active'),next=baseList().find(q=>M.status(p,q,ix)==='ready');
 const today=almanaxEntry(new Date()),todayItem=today?.items?.[0];
 const soulTotal=SOULS.monsters.filter(m=>m.isArch||m.isBoss),soulGot=soulTotal.filter(m=>soulState(m.id).c).length;
 const hunt=profile().hunt;
 return '<section class="hero"><div class="hero-top"><span class="crumb">Meu diário</span><span>Nv. '+p.level+'</span></div><h1>Olá, '+esc(p.name)+'</h1><p class="muted">Seu progresso fica com você, em qualquer quest.</p><div class="grid"><div class="metric"><strong>'+done+'</strong><span>Concluídas</span></div><div class="metric"><strong>'+active.length+'</strong><span>Em andamento</span></div><div class="metric"><strong>'+qs.length+'</strong><span>Catálogo</span></div></div><div class="side-progress"><span>Progresso geral</span><span>'+percent(done,qs.length)+'%</span></div>'+bar(done,qs.length)+'</section>'+
 '<div class="grid dash-tools">'+
 '<section class="section dash-tool"><div class="section-title"><h2>Almanax de hoje</h2></div><div class="panel">'+(todayItem?'<div class="alm-item">'+(todayItem.iconId?'<img src="https://api.dofusdb.fr/img/items/'+todayItem.iconId+'.png" alt="" class="list-img" loading="lazy">':'')+'<span>'+ref('item',todayItem.id)+' <strong class="num">'+todayItem.qty+'×</strong></span></div><div class="muted">'+esc(today.meridia||'')+(today.npc?' · '+esc(today.npc):'')+'</div>':'<div class="muted">Dados de hoje indisponíveis.</div>')+'<div class="inline"><button class="secondary small" data-tab="almanax">Planejar a semana</button></div></div></section>'+
 '<section class="section dash-tool"><div class="section-title"><h2>Captura de almas</h2></div><div class="panel"><div class="side-progress"><span>Bosses e arquimonstruos</span><span>'+soulGot+' / '+soulTotal.length+'</span></div>'+bar(soulGot,soulTotal.length)+'<div class="inline"><button class="secondary small" data-tab="souls">Abrir tracker</button></div></div></section>'+
 '<section class="section dash-tool"><div class="section-title"><h2>Caça ao Tesouro</h2></div><div class="panel">'+(hunt?.clue?'<div class="line"><div><strong>'+esc(hunt.clue.name)+'</strong><div class="muted">Pista atual da sua caça</div></div>'+coord([hunt.clue.x,hunt.clue.y])+'</div>':'<div class="muted">Nenhuma caça em andamento.</div>')+'<div class="inline"><button class="secondary small" data-tab="hunt">Resolver pistas</button></div></div></section>'+
 '</div>'+
 (active.length?'<section class="section"><div class="section-title"><h2>Continuar de onde parei</h2></div><div class="panel">'+active.slice(0,12).map(q=>'<div class="line">'+ref('quest',q.id)+'</div>').join('')+'</div></section>':'')+(next?'<section class="section"><div class="section-title"><h2>Próxima quest sugerida</h2></div><div class="panel"><div class="line"><div><strong>'+esc(next.name)+'</strong><div class="muted">Nv. '+next.level+'</div></div><button class="primary" data-open="quest:'+next.id+'">Abrir</button></div></div></section>':'')+'<div class="muted">Selecione uma quest, um guia ou uma entidade para ver seus detalhes.</div>';
}
function materialsRows(){
 const p=profile();
 const qs=matScope==='active'?catalog.quests.filter(q=>{const s=M.pQuest(p,q);return (s.active||s.favorite)&&!s.done&&!s.blocked}):M.pendingQuests(catalog.quests,p,state.includeBlocked);
 return M.materials(qs,p).sort((x,y)=>name('item',x.id).localeCompare(name('item',y.id),'pt-BR'));
}
function materialsDetail(){
 const p=profile(),rows=materialsRows();
 return backButton()+'<section class="hero"><div class="hero-top"><span class="crumb">Lista de preparação</span></div><h1>Materiais do meu personagem</h1><p class="muted">Soma das quantidades conhecidas '+(matScope==='active'?'nas quests acompanhadas e favoritas':'em todas as quests pendentes')+'. Concluídas (e bloqueadas, se desativadas) saem da conta; objetivos já concluídos também. “+ ?” indica quantidade incerta.</p></section><div class="panel">'+(rows.length?rows.map(x=>'<div class="line"><span>'+ref('item',x.id)+'<div class="muted">Necessário: '+x.qty+(x.unknown?' + ?':'')+'</div></span><input style="width:80px" type="number" min="0" data-owned="'+x.id+'" aria-label="Quantidade possuída" value="'+(profile().owned?.[x.id]||0)+'"><span class="num">'+Math.max(0,x.qty-(profile().owned?.[x.id]||0))+(x.unknown?' + ?':'')+'</span></div>').join(''):'<div class="empty">Nenhum material pendente neste escopo. Acompanhe ou favorite quests para reunir materiais aqui.</div>')+'</div>';
}
// ---------- Almas (captura de boss / arquimonstro) ----------
const soulById=id=>SOULS.monsters.find(m=>m.id===id);
function soulState(id){const s=profile().souls[id];return {c:!!(s&&(typeof s==='object'?s.c:s)),n:Math.max(0,+(s?.n)||0)}}
function soulRows(o={}){
 let ms=SOULS.monsters.slice();
 if(soulFilter==='arch')ms=ms.filter(m=>m.isArch);
 else if(soulFilter==='boss')ms=ms.filter(m=>m.isBoss);
 else if(soulFilter==='ochre')ms=ms.filter(m=>m.ochre);
 if(soulFilter==='ochre'&&soulStep!=='all')ms=ms.filter(m=>m.ochreStep===+soulStep);
 if(query)ms=ms.filter(m=>n([m.name,m.en,m.fr,(m.zones||[]).join(' '),(m.dungeons||[]).join(' ')].join(' ')).includes(n(query)));
 if(!o.ignoreStatus){
   if(soulStatus==='pending')ms=ms.filter(m=>!soulState(m.id).c);
   else if(soulStatus==='captured')ms=ms.filter(m=>soulState(m.id).c);
   else if(soulStatus==='bag')ms=ms.filter(m=>soulState(m.id).n>0);
 }
 return ms.sort((x,y)=>soulFilter==='ochre'?(x.ochreStep-y.ochreStep||x.name.localeCompare(y.name,'pt-BR')):x.name.localeCompare(y.name,'pt-BR'));
}
function soulRow(m){
 const s=soulState(m.id);
 return '<div class="list-row soul-row'+(selected?.kind==='monster'&&selected.id===m.id?' selected':'')+'"><button class="quest-main" data-open="monster:'+m.id+'">'+(image('monster',m)||'<span class="list-symbol">♜</span>')+'<span class="body"><strong>'+esc(m.name)+'</strong><small>'+(m.isArch?'Arquimonstro':m.isBoss?'Boss':'Colheita eterna')+(m.level?' · Nv. '+m.level:'')+(m.ochre&&soulFilter==='ochre'?' · Etapa '+m.ochreStep:'')+(m.dungeons?.length?' · '+esc(m.dungeons[0]):'')+'</small></span>'+(s.n?'<span class="tag gold">'+s.n+' na mochila</span>':'')+'</button><button class="qa qa-soul'+(s.c?' on':'')+'" data-soulact="toggle" data-mid="'+m.id+'" title="Marcar alma capturada" aria-pressed="'+s.c+'">✓</button></div>';
}
function soulsDetail(){
 const p=profile(),pools=[['arch','Arquimonstruos',m=>m.isArch],['boss','Bosses',m=>m.isBoss],['ochre','Colheita eterna (Dofus Ocre)',m=>m.ochre]];
 let html=backButton()+'<section class="hero"><div class="hero-top"><span class="crumb">Captura de almas</span><span>Inspirado no Metamob</span></div><h1>Minhas almas</h1><p class="muted">Marque quando capturar a alma de um boss ou arquimonstro. Use a contagem da mochila para controlar quantas almas você tem guardadas para entregar ou trocar.</p></section>';
 for(const [key,label,pred] of pools){
  const list=SOULS.monsters.filter(pred),got=list.filter(m=>soulState(m.id).c).length,bag=list.reduce((t,m)=>t+soulState(m.id).n,0);
  html+='<section class="section"><div class="section-title"><h2>'+label+'</h2><span class="muted">'+got+' / '+list.length+' capturadas'+(bag?' · '+bag+' na mochila':'')+'</span></div><div class="side-progress"><span>Progresso</span><span>'+percent(got,list.length)+'%</span></div>'+bar(got,list.length)+'<div class="inline"><button class="secondary small" data-act="souls-view" data-view="'+key+'">Ver lista</button></div>'+(key==='ochre'?'<div class="panel soul-steps">'+[...new Set(SOULS.monsters.filter(m=>m.ochre).map(m=>m.ochreStep))].sort((a,b)=>a-b).map(st=>{const ms=SOULS.monsters.filter(m=>m.ochre&&m.ochreStep===st),g=ms.filter(m=>soulState(m.id).c).length;return '<button class="soul-step" data-act="souls-step" data-step="'+st+'" title="Etapa '+st+': '+g+'/'+ms.length+' capturadas"><span>Etapa '+st+'</span>'+bar(g,ms.length)+'<small>'+g+'/'+ms.length+'</small></button>'}).join('')+'</div>':'')+'</section>';
 }
 html+='<div class="alert">As almas pedidas na quest Colheita eterna (Dofus Ocre) são as 337 marcadas como Ocre; a etapa final “O último Calvário” está na ficha da quest. Capturar a alma não a entrega automaticamente na quest — leve-a ao NPC da Colheita eterna.</div><div class="inline"><button class="secondary" data-open="quest:439">Abrir quest Colheita eterna</button></div>';
 return html;
}
function soulSection(id){
 const m=soulById(id);if(!m)return '';
 const s=soulState(id);
 return '<section class="section"><div class="section-title"><h2>Captura de alma</h2></div><div class="panel"><div class="line"><span>'+(m.isArch?'Arquimonstro':m.isBoss?'Boss':'Monstro')+(m.ochre?' · pedido na Colheita eterna (etapa '+m.ochreStep+')':'')+'</span><button class="qa qa-soul'+(s.c?' on':'')+'" data-soulact="toggle" data-mid="'+id+'" aria-pressed="'+s.c+'">✓ '+(s.c?'Capturada':'Capturar')+'</button></div><div class="line"><span>Almas na mochila</span><span class="inline"><button class="square" data-soulact="minus" data-mid="'+id+'" aria-label="Remover uma alma da mochila">−</button><strong class="num">'+s.n+'</strong><button class="square" data-soulact="plus" data-mid="'+id+'" aria-label="Adicionar uma alma na mochila">+</button></span></div></div></section>';
}
// ---------- Almanax ----------
const DAY_MS=864e5;
function weekStart(){const x=new Date();x.setHours(12,0,0,0);const day=(x.getDay()+6)%7;x.setDate(x.getDate()-day+weekOffset*7);return x}
function weekDays(){const m=weekStart();return Array.from({length:7},(_,i)=>{const d=new Date(m);d.setDate(m.getDate()+i);return d})}
const mmdd=d=>String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const isoDate=d=>d.getFullYear()+'-'+mmdd(d);
function isToday(d){const t=new Date();return isoDate(d)===isoDate(t)}
function almanaxEntry(d){
 const k=mmdd(d),o=state.almanaxOverrides?.[k]||ALMANAX.days?.[k];if(!o)return null;
 return {...o,items:(o.items||[]).map(it=>({...it,name:it.name||name('item',it.id),iconId:it.iconId||entity('item',it.id)?.iconId}))};
}
function almanaxDetail(){
 const p=profile(),days=weekDays(),fmt=d=>d.toLocaleDateString('pt-BR',{day:'2-digit',month:'2-digit'});
 const ignore=state.almanaxIgnoreDelivered!==false;
 let html=backButton()+'<section class="hero"><div class="hero-top"><span class="crumb">Almanax</span><span>Semana de '+fmt(days[0])+' a '+fmt(days[6])+'</span></div><h1>Planejamento de oferendas</h1><p class="muted">Confira os itens de cada dia e marque os já entregues. A lista de compras da semana desconta o que você já tem.</p><div class="actions"><button class="secondary" data-act="week-prev">‹ Semana anterior</button><button class="secondary" data-act="week-today">Semana atual</button><button class="secondary" data-act="week-next">Próxima semana ›</button><button class="secondary" data-act="almanax-refresh">Atualizar dados online</button></div></section>';
 html+='<section class="section"><div class="section-title"><h2>Dias da semana</h2><span class="muted">'+days.filter(d=>p.almanax[isoDate(d)]).length+' / 7 entregues</span></div>'+days.map(d=>{
  const e=almanaxEntry(d),iso=isoDate(d),delivered=!!p.almanax[iso],it=e?.items?.[0];
  return '<div class="alm-card'+(isToday(d)?' today':'')+(delivered?' done':'')+'"><div class="alm-card-head"><strong>'+d.toLocaleDateString('pt-BR',{weekday:'short'}).replace('.','')+' '+fmt(d)+'</strong><label class="check-line"><input type="checkbox" data-almdone="'+iso+'" '+(delivered?'checked':'')+'> Entregue</label></div>'+(e?'<div class="alm-card-body">'+(it?'<div class="alm-item">'+(it.iconId?'<img src="https://api.dofusdb.fr/img/items/'+it.iconId+'.png" alt="" class="list-img" loading="lazy">':'')+'<span>'+ref('item',it.id)+' <strong class="num">'+it.qty+'×</strong></span></div>':'<div class="muted">Sem item neste dia</div>')+(e.meridia?'<div class="muted">'+esc(e.meridia)+(e.npc?' · '+esc(e.npc):'')+'</div>':'')+(e.bonus?'<div class="alm-bonus">'+plain(e.bonus)+'</div>':'')+'</div>':'<div class="muted">Dados deste dia não encontrados no pacote local.</div>')+'</div>';
 }).join('')+'</section>';
 const totals=new Map();
 for(const d of days){if(ignore&&p.almanax[isoDate(d)])continue;for(const it of (almanaxEntry(d)?.items||[])){const cur=totals.get(it.id)||{...it,qty:0};cur.qty+=it.qty||0;totals.set(it.id,cur)}}
 const rows=[...totals.values()].sort((x,y)=>(x.name||'').localeCompare(y.name||'','pt-BR'));
 html+='<section class="section"><div class="section-title"><h2>Compras da semana</h2><div class="inline"><label class="check-line"><input type="checkbox" id="almIgnore" '+(ignore?'checked':'')+'> Ignorar dias já entregues</label><button class="secondary small" data-act="almanax-copy">Copiar lista</button></div></div><div class="panel">'+(rows.length?rows.map(it=>{const owned=p.owned?.[it.id]||0;return '<div class="line"><span>'+ref('item',it.id)+'<div class="muted">Total da semana: '+it.qty+'×</div></span><input style="width:80px" type="number" min="0" data-owned="'+it.id+'" aria-label="Quantidade possuída de '+esc(it.name||'')+'" value="'+owned+'"><span class="num">Falta '+Math.max(0,it.qty-owned)+'</span></div>'}).join(''):'<div class="empty">Nada a comprar nesta semana.</div>')+'</div></section>';
 return html;
}
async function almanaxRefresh(){
 const days=weekDays();toast('Atualizando dados do Almanax…');
 for(const d of days){
  const r=await api('almanax',{date:isoDate(d)});
  const o=Array.isArray(r)?r[0]:r;
  if(o&&!o.error&&o.itemIds){
   state.almanaxOverrides||={};
   state.almanaxOverrides[mmdd(d)]={d:mmdd(d),items:(o.itemIds||[]).map((id,i)=>({id,qty:(o.quantities||[])[i]??1,iconId:(o.items||[])[i]?.iconId,name:loc((o.items||[])[i]?.name),level:(o.items||[])[i]?.level})),types:o.types||[],npcId:o.npcId,npc:loc(o.npc?.name)||null,meridia:loc(o.name),bonus:loc(o.desc),questIds:o.questIds||[]};
  }
 }
 persist();render(false);toast('Almanax atualizado a partir do DofusDB');
}
function almanaxCopy(){
 const days=weekDays(),p=profile(),ignore=state.almanaxIgnoreDelivered!==false,totals=new Map();
 const lines=['Ofertas do Almanax — semana de '+days[0].toLocaleDateString('pt-BR',{day:'2-digit',month:'2-digit'})+' a '+days[6].toLocaleDateString('pt-BR',{day:'2-digit',month:'2-digit'})];
 for(const d of days){const e=almanaxEntry(d),iso=isoDate(d);const mark=p.almanax[iso]?' (entregue)':'';for(const it of e?.items||[]){lines.push(d.getDate()+'/'+String(d.getMonth()+1).padStart(2,'0')+' - '+it.qty+' x '+it.name+mark);if(!(ignore&&p.almanax[iso])){const c=totals.get(it.id)||{...it,qty:0};c.qty+=it.qty||0;totals.set(it.id,c)}}if(!e?.items?.length)lines.push(d.getDate()+'/'+String(d.getMonth()+1).padStart(2,'0')+' - (sem item)'+mark)}
 lines.push('');lines.push('Totais'+ (ignore?' (dias entregues ignorados)':'')+':');
 for(const it of totals.values())lines.push(it.qty+' x '+it.name);
 copy(lines.join('\n'));
}
// ---------- Caça ao Tesouro ----------
const HDIR={6:'Norte',2:'Sul',4:'Oeste',0:'Leste'};
function huntRef(){const p=profile();if(!p.hunt)p.hunt={x:0,y:0,direction:null,clue:null,steps:[]};return p.hunt}
function huntDetail(){
 const h=huntRef(),clue=h.clue;
 let html=backButton()+'<section class="hero"><div class="hero-top"><span class="crumb">Caça ao Tesouro</span><span>Dados do DofusDB</span></div><h1>Caça ao Tesouro</h1><p class="muted">Informe sua posição, escolha a direção da pista e selecione o índice lido no jogo. O /travel é copiado e a posição atualiza automaticamente a cada pista escolhida.</p><div class="actions"><button class="secondary" data-hact="new">Nova caça</button><button class="secondary" data-hact="undo" '+(h.steps.length?'':'disabled')+'>Desfazer etapa</button><button class="secondary" data-hact="dofusdb">Abrir no DofusDB</button></div></section>';
 html+='<section class="section"><div class="section-title"><h2>Sua posição</h2><span class="muted">Mapa atual do jogo</span></div><div class="panel"><div class="hunt-pos"><span class="muted">X</span><button class="square" data-hact="pos-x-minus">−</button><input type="number" data-hunt="x" value="'+h.x+'" aria-label="Coordenada X" style="width:72px"><button class="square" data-hact="pos-x-plus">+</button><span class="muted">Y</span><button class="square" data-hact="pos-y-minus">−</button><input type="number" data-hunt="y" value="'+h.y+'" aria-label="Coordenada Y" style="width:72px"><button class="square" data-hact="pos-y-plus">+</button>'+(clue?'<button class="secondary small" data-hact="goto-clue">Usar posição da pista ['+clue.x+','+clue.y+']</button>':'')+'</div><div class="hunt-compass"><span></span><button class="compass'+(h.direction===6?' on':'')+'" data-hdir="6" '+(huntLoading?'disabled':'')+' aria-label="Buscar pista ao norte">⬆</button><span></span><button class="compass'+(h.direction===4?' on':'')+'" data-hdir="4" '+(huntLoading?'disabled':'')+' aria-label="Buscar pista ao oeste">⬅</button><div class="compass-center">'+(huntLoading?'…':h.direction!=null?HDIR[h.direction]:'Direção')+'</div><button class="compass'+(h.direction===0?' on':'')+'" data-hdir="0" '+(huntLoading?'disabled':'')+' aria-label="Buscar pista ao leste">➡</button><span></span><button class="compass'+(h.direction===2?' on':'')+'" data-hdir="2" '+(huntLoading?'disabled':'')+' aria-label="Buscar pista ao sul">⬇</button><span></span></div><p class="muted">Setas do teclado também funcionam nesta aba.</p></div></section>';
 if(clue){
  html+='<section class="section"><div class="section-title"><h2>Pista atual</h2></div><div class="panel"><div class="line"><div><strong>'+esc(clue.name)+'</strong><div class="muted">Distância da posição anterior: '+(clue.d??'?')+' mapas</div></div>'+coord([clue.x,clue.y])+'</div>'+(huntTransport?'<div class="line"><span class="muted">Transporte mais próximo</span><span>'+esc(huntTransport.name)+' ['+huntTransport.x+', '+huntTransport.y+'] · '+huntTransport.distance+' mapas</span></div>':'')+'<div class="inline"><button class="secondary small" data-hact="clear-clue">Limpar pista</button></div></div></section>';
 }
 const filtered=huntCandidates.filter(c=>!huntFilter||n(c.clue.name).includes(n(huntFilter)));
 html+='<section class="section"><div class="section-title"><h2>Índices na direção '+(h.direction!=null?HDIR[h.direction]:'—')+'</h2><span class="count">'+filtered.length+'</span></div>'+(huntCandidates.length?'<input id="huntFilter" placeholder="Filtrar pelo nome do índice…" value="'+esc(huntFilter)+'" aria-label="Filtrar índices">':'')+'<div class="panel">'+(
  huntLoading?'<div class="empty">Buscando pistas no DofusDB…</div>':
  huntCandidates.length?('<select id="huntPick" aria-label="Escolher índice da pista"><option value="">Escolha o índice lido no jogo…</option>'+filtered.map(c=>c.clue.id===-1?'<option value="-1">Perfuratroz … (sem posição automática)</option>':'<option value="'+c.clue.id+'">'+esc(c.clue.name)+' — ['+c.x+', '+c.y+'] · '+c.d+' mapas</option>').join('')+'</select>'+(filtered.length?'<p class="muted">Ao escolher, o /travel da pista é copiado automaticamente: basta colar no chat do jogo.</p>':'<div class="empty">Nenhum índice com esse filtro.</div>')):'<div class="empty">Escolha uma direção para buscar os índices possíveis a partir da sua posição.</div>')+'</div></section>';
 if(h.steps.length)html+='<section class="section"><div class="section-title"><h2>Etapas desta caça</h2></div><div class="panel">'+h.steps.map((s,i)=>'<div class="line"><span>'+(i+1)+'. '+esc(s.name)+'</span>'+coord([s.x,s.y])+'</div>').join('')+'</div></section>';
 return html;
}
async function huntSearch(direction){
 const h=huntRef();
 if(h.clue&&Number.isFinite(h.clue.x)){h.x=h.clue.x;h.y=h.clue.y;h.clue=null}
 h.direction=direction;if(!h.steps.length)h.start={x:h.x,y:h.y};
 persist();huntLoading=true;huntCandidates=[];huntTransport=null;render(false);
 let all=[],skip=0,total=Infinity,ok=true;
 while(all.length<total&&skip<1000){
  const r=await api('treasure-hunt',{x:h.x,y:h.y,direction,$limit:50,...(skip?{$skip:skip}:{})});
  if(r?.error){ok=false;huntLoading=false;toast('Falha ao consultar o DofusDB: '+r.error+'. Use “Abrir no DofusDB”.');render(false);return}
  const data=a(r?.data);total=typeof r?.total==='number'?r.total:data.length;
  for(const row of data)for(const poi of a(row.pois))all.push({id:row.id,x:row.posX,y:row.posY,d:row.distance??0,clue:{id:poi.id,name:loc(poi.name)||('Índice '+poi.id)}});
  if(data.length===0)break;skip+=data.length;
  if(skip>=total)break;
 }
 const best={};for(const c of all){const prev=best[c.clue.id];if(!prev||c.d<prev.d)best[c.clue.id]=c}
 best[-1]={clue:{id:-1,name:'Perfuratroz …'}};
 huntCandidates=Object.values(best).sort((x,y)=>x.clue.name.localeCompare(y.clue.name,'pt-BR'));
 huntLoading=false;huntFilter='';render(false);
 if(ok&&!huntCandidates.length)toast('Nenhum índice encontrado nessa direção');
}
async function huntSelect(clueId){
 const h=huntRef();
 if(clueId===-1){h.clue=null;persist();toast('Perfuratroz: procure até 10 mapas na direção e atualize a posição manualmente.');render(false);return}
 const cand=huntCandidates.find(c=>c.clue.id===clueId);if(!cand)return;
 h.clue={name:cand.clue.name,x:cand.x,y:cand.y,d:cand.d,mapId:cand.id};
 h.steps.push({name:h.clue.name,x:h.clue.x,y:h.clue.y,d:h.clue.d});
 h.x=h.clue.x;h.y=h.clue.y;
 persist();huntTransport=null;render(false);
 copy('/travel '+h.clue.x+','+h.clue.y);
 const t=await api('transport-from-maps',{id:h.clue.mapId,$sort:'distance',$limit:1});
 const row=t?.data?.[0];
 if(row?.hint){huntTransport={name:loc(row.hint.name),x:row.hint.x,y:row.hint.y,distance:row.distance};render(false)}
}
function huntAction(act){
 const h=huntRef();
 if(act==='new'){if(!confirm('Começar uma nova caça? O histórico de etapas será limpo.'))return;h.steps=[];h.clue=null;h.direction=null;h.start=null;huntCandidates=[];huntFilter='';}
 else if(act==='undo'){const last=h.steps.pop();if(last){h.clue={name:last.name,x:last.x,y:last.y,d:last.d,mapId:null};huntTransport=null;copy('/travel '+last.x+','+last.y)}}
 else if(act==='copy'){if(h.clue)copy('/travel '+h.clue.x+','+h.clue.y)}
 else if(act==='goto-clue'&&h.clue){h.x=h.clue.x;h.y=h.clue.y}
 else if(act==='clear-clue'){h.clue=null}
 else if(act==='dofusdb'){if(A)A.openExternal('https://dofusdb.fr/pt/tools/treasure-hunt');else window.open('https://dofusdb.fr/pt/tools/treasure-hunt','_blank')}
 else if(act==='pos-x-minus')h.x--;else if(act==='pos-x-plus')h.x++;
 else if(act==='pos-y-minus')h.y--;else if(act==='pos-y-plus')h.y++;
 persist();render(false);
}
function renderDetail(keep=false){
 const prev=$('detail').scrollTop;let html;
 if(selected?.kind==='quest'&&ix.quests.has(selected.id))html=renderQuest(ix.quests.get(selected.id));
 else if(selected?.kind==='guide')html=guideDetail((window.atlasGuides||[]).find(g=>g.id===selected.id)||{name:'Guia completo',qs:catalog.quests});
 else if(selected?.kind==='settings')html=settingsDetail();
 else if(selected?.kind==='materials')html=materialsDetail();
 else if(selected?.kind==='souls')html=soulsDetail();
 else if(selected?.kind==='almanax')html=almanaxDetail();
 else if(selected?.kind==='hunt')html=huntDetail();
 else if(selected)html=entityDetail(selected.kind,selected.id);
 else html=dashboard();
 $('detail').innerHTML=html;if(keep)$('detail').scrollTop=prev;else $('detail').scrollTop=0;
 if($('notes'))$('notes').oninput=e=>{let p=profile(),s=p.progress[selected.id]||{objectives:{}};s.notes=e.target.value;p.progress[selected.id]=s;persist()};
 if($('opacity'))$('opacity').oninput=e=>{state.opacity=+e.target.value;persist();A?.window('opacity',state.opacity/100)};
 if($('importFile'))$('importFile').onchange=importProgress;
 if($('huntFilter'))$('huntFilter').oninput=e=>{huntFilter=e.target.value;renderDetail(true);const f=$('huntFilter');f.focus();f.setSelectionRange(f.value.length,f.value.length)};
 if($('huntPick'))$('huntPick').onchange=e=>{const v=+e.target.value;if(v)huntSelect(v)};
}
function renderSearch(){
 let p=profile(),all=[];
 for(const q of catalog.quests.filter(q=>n([q.name,...a(q.aliases),q.id].join(' ')).includes(n(query))).slice(0,80))all.push(listQuest(q));
 for(const kind of ['item','monster','npc','dungeon','achievement']){
   const rows=Object.values(catalog.meta?.[kind]||{}).filter(e=>n(loc(e.name)+' '+e.id).includes(n(query))).slice(0,30);
   for(const e of rows)all.push('<button class="list-row" data-open="'+kind+':'+e.id+'">'+(image(kind,e)||'<span class="list-symbol">◈</span>')+'<span class="body"><strong>'+esc(loc(e.name))+'</strong><small>'+esc(M.types[kind])+' · #'+e.id+'</small></span></button>')
 }
 $('sideHeader').innerHTML='<div class="side-title"><strong>Busca rápida</strong><span class="count">'+all.length+'</span></div><div class="muted">Resultados locais por nome e ID; abra Itens ou Monstros para pesquisar online.</div>';
 $('list').innerHTML=all.join('')||'<div class="empty">Nenhum resultado.</div>';
}
function applyQuick(act,qid){
 const p=profile(),q=ix.quests.get(qid);if(!q)return;
 let s=p.progress[qid]||{objectives:{}};p.progress[qid]=s;
 if(act==='done')M.setDone(p,q,!s.done);
 else if(act==='active'){s.active=!s.active;if(s.active){s.done=false;s.blocked=false}}
 else if(act==='favorite')s.favorite=!s.favorite;
 else if(act==='blocked'){s.blocked=!s.blocked;if(s.blocked)s.done=false}
 persist();
 const keepList=$('list').scrollTop;renderList();$('list').scrollTop=keepList;renderDetail(true);
 const msg={done:s.done?'Quest marcada como concluída':'Quest reaberta',active:s.active?'Acompanhando a quest':'Acompanhamento pausado',favorite:s.favorite?'Quest favoritada':'Quest desfavoritada',blocked:s.blocked?'Quest bloqueada':'Quest desbloqueada'}[act];
 toast(msg+': '+q.name);
 if(act==='active'&&s.active)copyNextObjective(q);
}
function applySoul(act,mid){
 const p=profile();p.souls[mid]||={c:false,n:0};const s=p.souls[mid];
 if(act==='toggle')s.c=!s.c;else if(act==='plus')s.n=Math.min(999,(+s.n||0)+1);else if(act==='minus')s.n=Math.max(0,(+s.n||0)-1);
 persist();
 const keepList=$('list').scrollTop;renderList();$('list').scrollTop=keepList;renderDetail(true);
}
function render(keep=false){renderProfiles();if(tab==='search')renderSearch();else renderList();renderDetail(keep);document.querySelectorAll('[data-tab]').forEach(b=>b.classList.toggle('active',b.dataset.tab===tab));$('status').textContent=catalog.quests.length.toLocaleString('pt-BR')+' quests · DofusDB · '+profile().name;$('windowStatus').textContent=pinned?'Sobreposição ativa':'Sobreposição desativada';$('pin').classList.toggle('on',pinned);$('compact').classList.toggle('on',compact)}
function open(kind,id){if(selected)history.push({...selected});selected={kind,id:kind==='guide'?id:Number(id)};document.body.classList.add('detail-open');render(false)}
function back(){if(history.length){selected=history.pop();render(false)}else{selected=null;document.body.classList.remove('detail-open');render(false)}}
function changeTab(newTab){tab=newTab;state.lastTab=newTab;selected=null;history=[];limit=150;remote=[];remoteQuery='';document.body.classList.remove('detail-open');if(['settings','materials','souls','almanax','hunt'].includes(newTab)){selected={kind:newTab,id:0};document.body.classList.add('detail-open')}persist();render(false)}
function applyPassthroughHint(){
 let el=$('passthroughHint');
 if(clickThrough&&!el){el=document.createElement('div');el.id='passthroughHint';el.textContent='Clique através ativo — Ctrl+Shift+T para desativar';document.body.appendChild(el)}
 else if(!clickThrough&&el)el.remove();
}
async function copy(s){try{if(A)await A.window('copy',s);else await navigator.clipboard.writeText(s);toast('Copiado: '+s)}catch{toast('Não foi possível copiar: '+s)}}
function copyNextObjective(q){const st=M.pQuest(profile(),q),o=M.objectiveList(q).find(o=>!st.done&&!st.objectives?.[o.id]),xy=o&&(o.xy||mapxy(o.mapId));if(xy)copy('/travel '+xy[0]+','+xy[1])}
async function api(kind,params){const endpoint={item:'items',monster:'monsters',npc:'npcs',dungeon:'dungeons',recipe:'recipes',map:'map-positions',achievement:'achievements',quest:'quests','treasure-hunt':'treasure-hunt','transport-from-maps':'transport-from-maps','almanax':'almanax'}[kind];if(!endpoint)return {error:'Entidade não suportada'};if(A)return await A.api(endpoint,params);try{const u=new URL('https://api.dofusdb.fr/'+endpoint);Object.entries(params).forEach(([k,v])=>u.searchParams.set(k,v));const r=await fetch(u,{signal:AbortSignal.timeout(18000)});return r.ok?await r.json():{error:'HTTP '+r.status}}catch(e){return {error:e.message}}}
function normalizeRemote(r,kind){return {...r,name:loc(r.name||r.resultName),kind,id:Number(r.id||r.resultId)}}
async function onlineSearch(){const kind=PLURAL[tab];if(!kind||!query)return; remoteLoading=true;const q=query;renderList();const safe=q.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');let results=await api(kind,{'$limit':50,'name.pt[$regex]':safe,'name.pt[$options]':'i'});remoteLoading=false;if(q!==query||PLURAL[tab]!==kind)return;if(results?.error){toast('Falha na consulta: '+results.error);renderList();return}remote=a(results?.data).map(r=>normalizeRemote(r,kind));for(const r of remote){catalog.meta[kind]||={};catalog.meta[kind][r.id]=r}renderList();toast(remote.length+' resultados online')}
async function fetchEntity(){const {kind,id}=selected;toast('Consultando…');const r=await api(kind,{'id':id,'$limit':1});if(r?.error||!r?.data?.length){toast('Informação indisponível na API');return}catalog.meta[kind]||={};catalog.meta[kind][id]=normalizeRemote(r.data[0],kind);renderDetail(true);toast('Dados atualizados para esta sessão')}
async function fetchRecipe(){const id=selected.id,r=await api('recipe',{'resultId':id,'$limit':1});if(r?.error||!r?.data?.length){toast('Receita não encontrada');return}const rec=r.data[0];catalog.meta.recipe||={};catalog.meta.recipe[id]=rec;for(const e of a(rec.ingredients)){if(e.id){catalog.meta.item[e.id]=normalizeRemote(e,'item')}}renderDetail(true);toast('Receita encontrada')}
function modal(title,label,callback){$('modalForm').innerHTML='<h2>'+esc(title)+'</h2><label>'+esc(label)+'<input id="modalValue" maxlength="60" required autofocus></label><menu><button value="cancel" formnovalidate>Cancelar</button><button class="primary" value="ok">Confirmar</button></menu>';$('modal').showModal();$('modal').onclose=()=>{if($('modal').returnValue==='ok'){const v=$('modalValue').value.trim();if(v)callback(v)}}}
function newProfile(){modal('Novo personagem','Nome do personagem',v=>{const p=mkProfile(v);state.profiles.push(p);state.active=p.id;persist();render(true);toast('Perfil criado')})}
function exportProgress(){const blob=new Blob([JSON.stringify(state,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),el=document.createElement('a');el.href=url;el.download='atlas-quest-progresso.json';el.click();setTimeout(()=>URL.revokeObjectURL(url),1000);toast('Backup gerado')}
async function importProgress(e){try{const s=JSON.parse(await e.target.files[0].text());if(!Array.isArray(s.profiles)||!s.profiles.length||!s.profiles.every(p=>typeof p.id==='string'&&typeof p.name==='string'&&p.progress&&typeof p.progress==='object'))throw Error('Formato inválido');if(!confirm('Substituir o progresso local pelo backup?'))return;state=s;persist();render(false);toast('Backup importado')}catch(err){toast('Importação falhou: '+err.message)}}
function changeCompact(){compact=!compact;document.body.classList.toggle('compact',compact);A?.window('compact',compact);render(true)}
function changePin(){pinned=!pinned;A?.window('pin',pinned);render(true)}
document.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b)return;
 if(b.dataset.qact&&b.dataset.qid){applyQuick(b.dataset.qact,+b.dataset.qid);return}
 if(b.dataset.soulact&&b.dataset.mid){applySoul(b.dataset.soulact,+b.dataset.mid);return}
 if(b.dataset.hdir){huntSearch(+b.dataset.hdir);return}
 if(b.dataset.hsel){huntSelect(+b.dataset.hsel);return}
 if(b.dataset.hact){huntAction(b.dataset.hact);return}
 if(b.dataset.route){const id=+b.dataset.route;if(id){selected={kind:'quest',id};render(false)}return}
 if(b.dataset.open){const [k,id]=b.dataset.open.split(':');open(k,+id);return}
 if(b.dataset.guide){open('guide',b.dataset.guide);return}
 if(b.dataset.copy){copy(b.dataset.copy);return}
 if(b.dataset.tab){changeTab(b.dataset.tab);return}
 const act=b.dataset.act;if(!act)return;
 const p=profile(),q=selected?.kind==='quest'?ix.quests.get(selected.id):null,s=q?(p.progress[q.id]||{objectives:{}}):null;
 if(['done','active','favorite','blocked'].includes(act)&&q){p.progress[q.id]=s;if(act==='done')M.setDone(p,q,!s.done);else if(act==='active'){s.active=!s.active;if(s.active){s.done=false;s.blocked=false}}else if(act==='favorite')s.favorite=!s.favorite;else if(act==='blocked'){s.blocked=!s.blocked;if(s.blocked)s.done=false}persist();render(true);if(act==='active'&&s.active)copyNextObjective(q);return}
 switch(act){
 case 'back':back();break;
 case 'more':limit+=150;renderList();break;
 case 'week-prev':weekOffset--;render(false);break;
 case 'week-today':weekOffset=0;render(false);break;
 case 'week-next':weekOffset++;render(false);break;
 case 'almanax-day':{const el=document.querySelector('[data-almdone="'+b.dataset.iso+'"]')?.closest('.alm-card');el?.scrollIntoView({behavior:'smooth',block:'center'});break}
 case 'almanax-refresh':almanaxRefresh();break;
 case 'almanax-copy':almanaxCopy();break;
 case 'souls-view':soulFilter=b.dataset.view||'all';soulStep='all';limit=150;renderList();renderDetail(true);document.body.classList.remove('detail-open');break;
 case 'souls-step':soulFilter='ochre';soulStep=b.dataset.step||'all';limit=150;renderList();renderDetail(true);document.body.classList.remove('detail-open');break;
 case 'online':onlineSearch();break;
 case 'fetch-entity':fetchEntity();break;
 case 'fetch-recipe':fetchRecipe();break;
 case 'toggle-guide':guide=guide==='pending'?'all':'pending';renderDetail(true);break;
 case 'settings':open('settings',0);break;
 case 'save-profile':{p.name=$('profileName').value.trim()||p.name;p.level=Math.max(1,Math.min(200,Number($('profileLevel').value)||1));persist();render(true);toast('Perfil salvo');break}
 case 'delete-profile':if(state.profiles.length===1)toast('Mantenha pelo menos um perfil');else if(confirm('Excluir este perfil e todo seu progresso?')){state.profiles=state.profiles.filter(x=>x.id!==p.id);state.active=state.profiles[0].id;persist();render(false)}break;
 case 'team':if(confirm('Criar oito perfis adicionais: Panda, Feca, Elio, Eni, Zobal, Sadida, Forjalanca e Cra?')){for(const name of ['Panda','Feca','Elio','Eni','Zobal','Sadida','Forjalanca','Cra'])if(!state.profiles.some(x=>x.name===name))state.profiles.push(mkProfile(name));persist();render(true);toast('Perfis do time criados')}break;
 case 'pin':changePin();break;
 case 'compact':changeCompact();break;
 case 'clickthrough':clickThrough=!clickThrough;A?.window('clickthrough',clickThrough);applyPassthroughHint();render(true);break;
 case 'close-to-tray':closeToTray=!closeToTray;A?.window('close-to-tray',closeToTray);render(true);break;
 case 'export':exportProgress();break;
 case 'import':$('importFile').click();break;
 case 'import-catalog':if(!A){toast('Disponível na versão desktop');break}A.importCatalog().then(r=>{if(r?.error)toast(r.error);else if(r?.data){catalog=r.data;ix=M.index(catalog);seedSouls();render(false);toast('Catálogo atualizado, progresso preservado')}});break;
 }
});
document.addEventListener('change',e=>{
 let input=e.target;if(input.dataset.objective&&selected?.kind==='quest'){const q=ix.quests.get(selected.id);M.setObjective(profile(),q,+input.dataset.objective,input.checked);persist();render(true);if(input.checked)copyNextObjective(q)}
 if(input.dataset.owned){profile().owned||={};profile().owned[input.dataset.owned]=Math.max(0,Number(input.value)||0);persist();render(true)}
 if(input.dataset.almdone){const iso=input.dataset.almdone;profile().almanax[iso]=input.checked||undefined;if(!input.checked)delete profile().almanax[iso];persist();render(true)}
 if(input.id==='almIgnore'){state.almanaxIgnoreDelivered=input.checked;persist();render(true)}
 if(input.dataset.hunt){const h=huntRef();h[input.dataset.hunt]=Number(input.value)||0;persist()}
});
$('profile').onchange=e=>{state.active=e.target.value;persist();render(true)};
$('newProfile').onclick=newProfile;
$('pin').onclick=changePin;$('compact').onclick=changeCompact;
$('min').onclick=()=>A?A.window('minimize'):toast('Disponível no app desktop');
$('close').onclick=()=>A?A.window('close'):toast('Feche a aba do navegador');
$('search').oninput=e=>{query=e.target.value.trim();remote=[];limit=150;clearTimeout(searchTimer);searchTimer=setTimeout(()=>{if(query&&tab!=='search'){tab='search';document.querySelectorAll('[data-tab]').forEach(b=>b.classList.remove('active'))}if(!query&&tab==='search')tab='quests';document.body.classList.remove('detail-open');if(tab==='search')renderSearch();else renderList()},100)};
document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();$('search').focus();$('search').select()}if(e.key==='Escape'&&document.activeElement!==$('search')&&!$('modal').open)back()
 if(tab==='hunt'&&!huntLoading&&!['INPUT','TEXTAREA','SELECT'].includes(document.activeElement?.tagName)){const d={ArrowUp:6,ArrowDown:2,ArrowLeft:4,ArrowRight:0}[e.key];if(d!==undefined){e.preventDefault();huntSearch(d)}}
});
A?.onMode(v=>{compact=v;document.body.classList.toggle('compact',v);render(true)});
A?.onPinned(v=>{pinned=v;render(true)});
A?.onClickThrough(v=>{clickThrough=!!v;applyPassthroughHint();render(true)});
A?.onOpacity(v=>{state.opacity=Math.round(v*100);persist();if($('opacity'))$('opacity').value=state.opacity});
A?.onOpenTab(t=>changeTab(t));
A?.onFocusSearch(()=>{$('search').focus();$('search').select()});
if(A)A.getCatalog().then(c=>{if(c?.quests?.length){catalog=c;ix=M.index(catalog);seedSouls();render(false)}});
if(A)A.window('state').then(s=>{pinned=s?.pinned??true;compact=s?.compact??false;clickThrough=!!s?.clickThrough;closeToTray=s?.closeToTray!==false;document.body.classList.toggle('compact',compact);applyPassthroughHint();if(state.opacity)A.window('opacity',state.opacity/100);render(true)});
if(state.lastTab&&state.lastTab!=='quests'&&['quests','guides','items','monsters','npcs','dungeons','materials','souls','almanax','hunt','settings'].includes(state.lastTab)){tab=state.lastTab;if(['settings','materials','souls','almanax','hunt'].includes(tab)){selected={kind:tab,id:0};document.body.classList.add('detail-open')}}
document.addEventListener('error',e=>{if(e.target.tagName==='IMG')e.target.style.display='none'},true);
render();
