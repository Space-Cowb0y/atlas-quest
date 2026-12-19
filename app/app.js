'use strict';
const M=window.AtlasModel,$=id=>document.getElementById(id), A=window.atlas;
const C=window.ATLAS_CATALOG||{quests:[],categories:[],meta:{},updated:null};
let catalog=C,ix=M.index(catalog),state,tab='quests',selected=null,query='',category='all',filter='all',level='all',guide='all',compact=false,pinned=true,remote=[],remoteLoading=false,remoteQuery='',limit=150,history=[],toastTimer,searchTimer;
const STATUS={done:'Concluída',active:'Em andamento',blocked:'Bloqueada',locked:'Pré-requisitos / nível',ready:'Disponível'};
const PLURAL={items:'item',monsters:'monster',dungeons:'dungeon',npcs:'npc'};
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const a=M.arr,n=M.norm,loc=M.loc;
const mkProfile=(name,level=200)=>({id:Date.now().toString(36)+Math.random().toString(36).slice(2,7),name,level,progress:{},owned:{}});
function load(){try{const s=JSON.parse(localStorage.getItem('atlas-progress-v1'));if(s?.profiles?.length&&s.profiles.every(p=>p.progress&&p.id))return s}catch{}const p=mkProfile('Meu personagem');return {profiles:[p],active:p.id}}
state=load();
function profile(){return state.profiles.find(p=>p.id===state.active)||state.profiles[0]}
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
function listQuest(q){const p=profile(),st=M.status(p,q,ix);return '<button class="list-row '+(selected?.kind==='quest'&&selected.id===q.id?'selected':'')+'" data-open="quest:'+q.id+'"><span class="status-dot '+st+'"></span><span class="body"><strong>'+esc(q.name)+'</strong><small>Nv. '+(q.level||'—')+' · '+esc(ix.cats.get(q.category)?.name||'Outras')+'</small></span>'+(M.pQuest(p,q).favorite?'<span class="star">★</span>':'')+'</button>'}
function related(kind,id){return ix.reverse.get(kind+':'+id)||[]}
function buildGuides(p){
 const dofus=a(catalog.dofusGuides).map(g=>({...g,group:'dofus',mainQuestIds:a(g.questIds),qs:M.plan(a(g.questIds),ix,p).sorted}));
 const other=[
  {id:'all',name:'Guia completo',group:'other',qs:catalog.quests},
  {id:'active',name:'Minha rota ativa',group:'other',qs:catalog.quests.filter(q=>M.status(p,q,ix)==='active'||M.pQuest(p,q).favorite)},
  ...catalog.categories.map(c=>({id:'cat-'+c.id,name:c.name,group:'region',qs:catalog.quests.filter(q=>q.category===c.id)}))
 ];
 return [...dofus,...other];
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
   const dofus=gs.filter(g=>g.group==='dofus'&&matches(g)),personal=gs.filter(g=>g.group==='other'&&matches(g)),regions=gs.filter(g=>g.group==='region'&&matches(g));
   rows=[...dofus,...personal,...regions];
   html=(dofus.length?'<div class="guide-section-label">Dofus</div>'+dofus.map(g=>guideRow(g,p)).join(''):'')+
    (personal.length?'<div class="guide-section-label">Meus roteiros</div>'+personal.map(g=>guideRow(g,p)).join(''):'')+
    (regions.length?'<div class="guide-section-label">Regiões e categorias</div>'+regions.map(g=>guideRow(g,p)).join(''):'');
   window.atlasGuides=gs;
 } else if(PLURAL[tab]){
   const kind=PLURAL[tab];title={items:'Itens',monsters:'Monstros',dungeons:'Donjons',npcs:'NPCs'}[tab];
   let local=Object.values(catalog.meta?.[kind]||{}).map(x=>({...x,kind}));
   if(query)local=local.filter(x=>n(loc(x.name)+' '+x.id).includes(n(query)));
   const set=new Set(local.map(x=>x.id));rows=local.concat(remote.filter(x=>x.kind===kind&&!set.has(x.id))).sort((x,y)=>loc(x.name).localeCompare(loc(y.name),'pt-BR'));
   head='<div class="muted">Catálogo local de entidades vinculadas a quests. Busca online disponível.</div>'+(query?'<button class="secondary small" data-act="online" '+(remoteLoading?'disabled':'')+'>'+(remoteLoading?'Buscando…':'Buscar em toda a base online')+'</button>':'');
   html=rows.slice(0,limit).map(x=>'<button class="list-row '+(selected?.kind===kind&&selected.id===x.id?'selected':'')+'" data-open="'+kind+':'+x.id+'">'+(image(kind,x)||'<span class="list-symbol">'+({item:'◈',monster:'♜',dungeon:'▦',npc:'◉'}[kind])+'</span>')+'<span class="body"><strong>'+esc(loc(x.name)||('#'+x.id))+'</strong><small>'+esc(x.level?'Nv. '+x.level+' · ':'')+related(kind,x.id).length+' relações com quests</small></span></button>').join('');
 } else if(tab==='materials'){
   title='Materiais pendentes'; rows=M.materials(catalog.quests.filter(q=>M.pQuest(p,q).active||M.pQuest(p,q).favorite),p).filter(x=>!query||n(name('item',x.id)).includes(n(query)));
   html=rows.map(x=>'<button class="list-row" data-open="item:'+x.id+'">'+(image('item',entity('item',x.id)||{})||'<span class="list-symbol">◈</span>')+'<span class="body"><strong>'+esc(name('item',x.id))+'</strong><small>'+x.quests.length+' quests · '+(x.unknown?'Qtd. parcial':'Qtd. conhecida')+'</small></span><span class="num">'+Math.max(0,x.qty-(p.owned?.[x.id]||0))+(x.unknown?'+?':'')+'</span></button>').join('');
   head='<div class="muted">Quests em andamento e favoritas, sem objetivos já concluídos.</div>';
 } else {title='Preferências';rows=[1];html='<button class="list-row selected" data-act="settings"><span class="list-symbol">⚙</span><span class="body"><strong>Configurações</strong><small>Overlay, perfis e dados</small></span></button>'}
 $('sideHeader').innerHTML='<div class="side-title"><strong>'+title+'</strong><span class="count">'+rows.length.toLocaleString('pt-BR')+'</span></div>'+head;
 $('list').innerHTML=html||'<div class="empty">Nenhum resultado encontrado.</div>';
 if(rows.length>limit&&tab!=='guides')$('list').insertAdjacentHTML('beforeend','<button class="secondary" data-act="more">Mostrar mais '+Math.min(150,rows.length-limit)+'</button>');
 for(const [id,handler] of [['category',e=>{category=e.target.value;limit=150;renderList()}],['levels',e=>{level=e.target.value;limit=150;renderList()}],['filter',e=>{filter=e.target.value;limit=150;renderList()}]])if($(id))$(id).onchange=handler;
}
function backButton(){return '<button class="secondary mobile-back" data-act="back">‹ Voltar para lista</button>'}
function renderQuest(q){
 const p=profile(),st=M.pQuest(p,q),all=M.objectiveList(q),done=M.completed(p,q),status=M.status(p,q,ix),cat=ix.cats.get(q.category)?.name||'Outras';
 const need=M.required(q,p),req=a(q.need?.quests),ach=a(q.need?.achievements);
 let html=backButton()+'<section class="hero"><div class="hero-top"><span class="crumb">'+esc(cat)+'</span><span>#'+q.id+' · Nv. '+(q.level||'—')+'</span></div><h1>'+esc(q.name)+'</h1><div class="inline"><span class="tag '+(status==='done'?'green':'gold')+'">'+STATUS[status]+'</span>'+(q.dungeon?'<span class="tag">Donjon</span>':'')+(q.event?'<span class="tag">Evento</span>':'')+'</div><div class="side-progress"><span>Objetivos concluídos</span><strong>'+done+' / '+all.length+'</strong></div>'+bar(done,all.length)+'<div class="actions"><button class="primary" data-act="done">'+(st.done?'Reabrir quest':'✓ Concluir quest')+'</button><button class="secondary" data-act="active">'+(st.active?'Pausar':'▶ Acompanhar')+'</button><button class="secondary" data-act="favorite">'+(st.favorite?'★ Favorita':'☆ Favoritar')+'</button><button class="secondary" data-act="blocked">'+(st.blocked?'Desbloquear':'Marcar bloqueada')+'</button></div></section>';
 const trail=[...history].reverse().find(x=>x.kind==='guide');if(trail){const g=(window.atlasGuides||[]).find(x=>x.id===trail.id);if(g){const route=M.plan(g.qs.map(x=>x.id),ix,p).sorted;let i=route.findIndex(x=>x.id===q.id);if(i>=0)html+='<div class="route-nav"><button class="secondary small" data-route="'+(route[i-1]?.id||0)+'" '+(i===0?'disabled':'')+'>‹ Anterior</button><span class="muted">'+(i+1)+' / '+route.length+'</span><button class="secondary small" data-route="'+(route[i+1]?.id||0)+'" '+(i===route.length-1?'disabled':'')+'>Próxima ›</button></div>'}}
 if(req.length||ach.length||q.criterion)html+='<section class="section"><div class="section-title"><h2>Pré-requisitos</h2></div><div class="panel">'+req.map(id=>'<div class="line"><span>'+ref('quest',id)+'</span><span class="tag '+(p.progress[id]?.done?'green':'')+'">'+(p.progress[id]?.done?'Concluída':'Pendente')+'</span></div>').join('')+ach.map(id=>'<div class="line">'+ref('achievement',id)+'<span class="tag">Conquista</span></div>').join('')+(q.criterion?'<details class="small muted"><summary>Condições brutas do jogo (podem incluir regras adicionais)</summary><code>'+esc(q.criterion)+'</code></details>':'')+'</div></section>';
 if(need.length)html+='<section class="section"><div class="section-title"><h2>Itens a preparar</h2><span class="muted">Objetivos pendentes</span></div><div class="panel">'+need.map(x=>'<div class="line"><div>'+ref('item',x.id)+'<div class="muted">'+esc(x.scope.join(' · '))+'</div></div><span class="num">'+(x.qty||'')+(x.unknown?' + ?':'')+'</span></div>').join('')+'</div></section>';
 if(a(q.start).length)html+='<section class="section"><div class="section-title"><h2>Onde começar</h2></div><div class="panel">'+q.start.map(s=>'<div class="line"><span>'+ref('npc',s.npcId)+'</span>'+coord(mapxy(s.mapId))+'</div>').join('')+'</div></section>';
 html+='<section class="section"><div class="section-title"><h2>Passo a passo</h2><span class="muted">Clique nos links e coordenadas</span></div>';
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
 const p=profile(),plan=M.plan(g.qs.map(q=>q.id),ix,p),qs=plan.sorted,done=qs.filter(q=>M.pQuest(p,q).done).length;
 const mainIds=new Set(a(g.mainQuestIds||g.questIds)),allMaterials=M.materials(qs,{progress:{},owned:{}}).sort((x,y)=>name('item',x.id).localeCompare(name('item',y.id),'pt-BR'));
 let next=qs.find(q=>M.status(p,q,ix)==='ready'||M.status(p,q,ix)==='active');
 let html=backButton()+'<section class="hero"><div class="hero-top"><span class="crumb">'+(g.group==='dofus'?'Sequência de Dofus':'Roteiro de progressão')+'</span>'+(g.achievement?'<span>'+esc(g.achievement)+'</span>':'')+'</div><h1>'+esc(g.name)+'</h1><div class="grid"><div class="metric"><strong>'+qs.length+'</strong><span>Quests na rota</span></div><div class="metric"><strong>'+done+'</strong><span>Concluídas</span></div><div class="metric"><strong>'+percent(done,qs.length)+'%</strong><span>Progresso</span></div></div><div class="side-progress"><span>Progresso do perfil</span><span>'+done+' / '+qs.length+'</span></div>'+bar(done,qs.length)+(next?'<div class="actions"><button class="primary" data-open="quest:'+next.id+'">Continuar: '+esc(next.name)+'</button></div>':'')+'</section>';
 html+='<div class="alert">A ordem usa as conquistas e os pré-requisitos declarados pelo jogo. Ramificações obrigatórias entram antes da quest que as exige; a ordem não é otimizada por distância. '+(plan.missing.length?'Há '+plan.missing.length+' pré-requisitos não encontrados.':'')+(plan.cycles.length?' Dependências cíclicas detectadas.':'')+'</div>';
 if(allMaterials.length)html+='<section class="section"><div class="section-title"><h2>Itens para toda a sequência</h2><span class="count">'+allMaterials.length+' tipos</span></div><p class="muted">Total consolidado de todas as quests e pré-requisitos desta rota, inclusive as já concluídas. A lista pode conter itens obtidos durante a própria sequência; abra o item ou a quest relacionada antes de comprar. “+ ?” indica que o jogo não informou uma quantidade segura.</p><details class="sequence-materials" open><summary>Ver lista completa</summary><div class="panel">'+allMaterials.map(x=>{const owned=p.owned?.[x.id]||0,remaining=Math.max(0,x.qty-owned);return '<div class="line material-line"><div>'+ref('item',x.id)+'<div class="muted">'+esc(a(x.scope).join(' · '))+' · usado em '+x.quests.length+' quest'+(x.quests.length===1?'':'s')+'</div></div><div class="material-amount"><span class="muted">Total</span><strong class="num">'+(x.qty||0)+(x.unknown?' + ?':'')+'</strong><span class="muted">Tenho</span><input type="number" min="0" max="999999" data-owned="'+x.id+'" value="'+owned+'" aria-label="Quantidade possuída de '+esc(name('item',x.id))+'"><span class="muted">Falta</span><strong class="num">'+remaining+(x.unknown?' + ?':'')+'</strong></div></div>'}).join('')+'</div></details></section>';
 html+='<section class="section"><div class="section-title"><h2>Sequência de quests</h2><button class="secondary small" data-act="toggle-guide">'+(guide==='pending'?'Mostrar todas':'Ocultar concluídas')+'</button></div><div class="quest-tree">'+qs.filter(q=>guide!=='pending'||!M.pQuest(p,q).done).map((q,i)=>'<div class="quest-node '+(mainIds.has(q.id)?'main-quest':'prerequisite')+'"><span class="quest-index">'+(i+1)+'</span><span class="status-dot '+M.status(p,q,ix)+'"></span><span class="quest-node-body">'+ref('quest',q.id)+'<span class="muted">Nv. '+(q.level||'—')+'</span></span><span class="tag '+(mainIds.has(q.id)?'gold':'')+'">'+(mainIds.has(q.id)?'Quest do Dofus':'Pré-requisito')+'</span></div>').join('')+'</div></section>';return html
}
function entityDetail(kind,id){
 let e=entity(kind,id),rels=related(kind,id),title=name(kind,id);
 let html=backButton()+'<section class="hero"><div class="hero-top"><span class="crumb">'+esc(M.types[kind]||kind)+'</span><span>#'+id+'</span></div><div class="entity-info">'+(e?image(kind,e,'entity-picture'):'')+'<div><h1>'+esc(title)+'</h1>'+(e?.level?'<span class="tag">Nv. '+e.level+'</span>':'')+(e?.typeName?'<span class="tag">'+esc(e.typeName)+'</span>':'')+'</div></div></section>';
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
 let p=profile();return backButton()+'<section class="hero"><div class="hero-top"><span class="crumb">Atlas Quest</span><span>v1.1</span></div><h1>Configurações</h1><p class="muted">Progresso salvo localmente. Nenhum acesso ao cliente do jogo.</p></section>'+
 '<section class="section"><div class="section-title"><h2>Perfil ativo</h2></div><div class="panel"><div class="settings-row"><div>Nome</div><input id="profileName" value="'+esc(p.name)+'" maxlength="50"></div><div class="settings-row"><div>Nível <small>Usado para sugerir quests disponíveis</small></div><input id="profileLevel" type="number" min="1" max="200" value="'+p.level+'" style="width:80px"></div><div class="inline"><button class="primary" data-act="save-profile">Salvar</button><button class="danger" data-act="delete-profile">Excluir perfil</button><button data-act="team">Criar perfis do meu time</button></div></div></section>'+
 '<section class="section"><div class="section-title"><h2>Overlay</h2></div><div class="panel"><div class="settings-row"><div>Sempre no topo<small>Janela independente, sem injeção no jogo</small></div><button data-act="pin">'+(pinned?'Ativado':'Desativado')+'</button></div><div class="settings-row"><div>Modo compacto</div><button data-act="compact">'+(compact?'Expandir':'Compactar')+'</button></div><div class="settings-row"><div>Opacidade</div><input id="opacity" type="range" min="55" max="100" value="'+(state.opacity||100)+'"></div><div class="settings-row"><div>Mostrar / ocultar</div><kbd>Ctrl Shift O</kbd></div><div class="settings-row"><div>Alternar tamanho</div><kbd>Ctrl Shift M</kbd></div><div class="settings-row"><div>Alternar sempre no topo</div><kbd>Ctrl Shift P</kbd></div></div></section>'+
 '<section class="section"><div class="section-title"><h2>Dados e backup</h2></div><div class="panel"><div class="line"><span>Quests no catálogo</span><strong>'+catalog.quests.length+'</strong></div><div class="line"><span>Última coleta</span><span class="muted">'+(catalog.updated?esc(new Date(catalog.updated).toLocaleString('pt-BR')):'Desconhecida')+'</span></div><div class="inline"><button data-act="export">Exportar progresso</button><button data-act="import">Importar progresso</button><button data-act="import-catalog">Importar catálogo atualizado</button><input type="file" accept=".json" id="importFile" hidden></div><p class="muted">Execute atualizar-dados.bat no pacote de código-fonte e importe o arquivo data/catalog.json aqui. Dados externos consultados sob demanda não substituem automaticamente a base local.</p></div></section>';
}
function dashboard(){
 const p=profile(),qs=catalog.quests,done=qs.filter(q=>M.pQuest(p,q).done).length,active=qs.filter(q=>M.status(p,q,ix)==='active'),next=baseList().find(q=>M.status(p,q,ix)==='ready');
 return '<section class="hero"><div class="hero-top"><span class="crumb">Meu diário</span><span>Nv. '+p.level+'</span></div><h1>Olá, '+esc(p.name)+'</h1><p class="muted">Seu progresso fica com você, em qualquer quest.</p><div class="grid"><div class="metric"><strong>'+done+'</strong><span>Concluídas</span></div><div class="metric"><strong>'+active.length+'</strong><span>Em andamento</span></div><div class="metric"><strong>'+qs.length+'</strong><span>Catálogo</span></div></div><div class="side-progress"><span>Progresso geral</span><span>'+percent(done,qs.length)+'%</span></div>'+bar(done,qs.length)+'</section>'+(active.length?'<section class="section"><div class="section-title"><h2>Continuar de onde parei</h2></div><div class="panel">'+active.slice(0,12).map(q=>'<div class="line">'+ref('quest',q.id)+'</div>').join('')+'</div></section>':'')+(next?'<section class="section"><div class="section-title"><h2>Próxima quest sugerida</h2></div><div class="panel"><div class="line"><div><strong>'+esc(next.name)+'</strong><div class="muted">Nv. '+next.level+'</div></div><button class="primary" data-open="quest:'+next.id+'">Abrir</button></div></div></section>':'')+'<div class="muted">Selecione uma quest, um guia ou uma entidade para ver seus detalhes.</div>';
}
function materialsDetail(){
 let rows=M.materials(catalog.quests.filter(q=>M.pQuest(profile(),q).active||M.pQuest(profile(),q).favorite),profile());
 return backButton()+'<section class="hero"><div class="hero-top"><span class="crumb">Lista de preparação</span></div><h1>Materiais do meu personagem</h1><p class="muted">Soma das quantidades conhecidas nas quests marcadas para acompanhar. Quantidades indefinidas são mostradas separadamente.</p></section><div class="panel">'+(rows.length?rows.map(x=>'<div class="line"><span>'+ref('item',x.id)+'<div class="muted">Necessário: '+x.qty+(x.unknown?' + ?':'')+'</div></span><input style="width:80px" type="number" min="0" data-owned="'+x.id+'" aria-label="Quantidade possuída" value="'+(profile().owned?.[x.id]||0)+'"><span class="num">'+Math.max(0,x.qty-(profile().owned?.[x.id]||0))+(x.unknown?' + ?':'')+'</span></div>').join(''):'<div class="empty">Acompanhe ou favorite quests para reunir os materiais aqui.</div>')+'</div>';
}
function renderDetail(keep=false){
 const prev=$('detail').scrollTop;let html;
 if(selected?.kind==='quest'&&ix.quests.has(selected.id))html=renderQuest(ix.quests.get(selected.id));
 else if(selected?.kind==='guide')html=guideDetail((window.atlasGuides||[]).find(g=>g.id===selected.id)||{name:'Guia completo',qs:catalog.quests});
 else if(selected?.kind==='settings')html=settingsDetail();
 else if(selected?.kind==='materials')html=materialsDetail();
 else if(selected)html=entityDetail(selected.kind,selected.id);
 else html=dashboard();
 $('detail').innerHTML=html;if(keep)$('detail').scrollTop=prev;else $('detail').scrollTop=0;
 if($('notes'))$('notes').oninput=e=>{let p=profile(),s=p.progress[selected.id]||{objectives:{}};s.notes=e.target.value;p.progress[selected.id]=s;persist()};
 if($('opacity'))$('opacity').oninput=e=>{state.opacity=+e.target.value;persist();A?.window('opacity',state.opacity/100)};
 if($('importFile'))$('importFile').onchange=importProgress;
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
function render(keep=false){renderProfiles();if(tab==='search')renderSearch();else renderList();renderDetail(keep);document.querySelectorAll('[data-tab]').forEach(b=>b.classList.toggle('active',b.dataset.tab===tab));$('status').textContent=catalog.quests.length.toLocaleString('pt-BR')+' quests · DofusDB · '+profile().name;$('windowStatus').textContent=pinned?'Sobreposição ativa':'Sobreposição desativada';$('pin').classList.toggle('on',pinned);$('compact').classList.toggle('on',compact)}
function open(kind,id){if(selected)history.push({...selected});selected={kind,id:kind==='guide'?id:Number(id)};document.body.classList.add('detail-open');render(false)}
function back(){if(history.length){selected=history.pop();render(false)}else{selected=null;document.body.classList.remove('detail-open');render(false)}}
function changeTab(newTab){tab=newTab;selected=null;history=[];limit=150;remote=[];remoteQuery='';document.body.classList.remove('detail-open');if(newTab==='settings'||newTab==='materials'){selected={kind:newTab,id:0};document.body.classList.add('detail-open')}render(false)}
async function copy(s){try{if(A)await A.window('copy',s);else await navigator.clipboard.writeText(s);toast('Copiado: '+s)}catch{toast('Não foi possível copiar: '+s)}}
async function api(kind,params){const endpoint={item:'items',monster:'monsters',npc:'npcs',dungeon:'dungeons',recipe:'recipes',map:'map-positions',achievement:'achievements',quest:'quests'}[kind];if(!endpoint)return {error:'Entidade não suportada'};if(A)return await A.api(endpoint,params);try{const u=new URL('https://api.dofusdb.fr/'+endpoint);Object.entries(params).forEach(([k,v])=>u.searchParams.set(k,v));const r=await fetch(u,{signal:AbortSignal.timeout(18000)});return r.ok?await r.json():{error:'HTTP '+r.status}}catch(e){return {error:e.message}}}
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
 if(b.dataset.route){const id=+b.dataset.route;if(id){selected={kind:'quest',id};render(false)}return}
 if(b.dataset.open){const [k,id]=b.dataset.open.split(':');open(k,+id);return}
 if(b.dataset.guide){open('guide',b.dataset.guide);return}
 if(b.dataset.copy){copy(b.dataset.copy);return}
 if(b.dataset.tab){changeTab(b.dataset.tab);return}
 const act=b.dataset.act;if(!act)return;
 const p=profile(),q=selected?.kind==='quest'?ix.quests.get(selected.id):null,s=q?(p.progress[q.id]||{objectives:{}}):null;
 if(['done','active','favorite','blocked'].includes(act)&&q){p.progress[q.id]=s;if(act==='done')M.setDone(p,q,!s.done);else if(act==='active'){s.active=!s.active;if(s.active){s.done=false;s.blocked=false}}else if(act==='favorite')s.favorite=!s.favorite;else if(act==='blocked'){s.blocked=!s.blocked;if(s.blocked)s.done=false}persist();render(true);return}
 switch(act){
 case 'back':back();break;
 case 'more':limit+=150;renderList();break;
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
 case 'export':exportProgress();break;
 case 'import':$('importFile').click();break;
 case 'import-catalog':if(!A){toast('Disponível na versão desktop');break}A.importCatalog().then(r=>{if(r?.error)toast(r.error);else if(r?.data){catalog=r.data;ix=M.index(catalog);render(false);toast('Catálogo atualizado, progresso preservado')}});break;
 }
});
document.addEventListener('change',e=>{
 let input=e.target;if(input.dataset.objective&&selected?.kind==='quest'){M.setObjective(profile(),ix.quests.get(selected.id),+input.dataset.objective,input.checked);persist();render(true)}
 if(input.dataset.owned){profile().owned||={};profile().owned[input.dataset.owned]=Math.max(0,Number(input.value)||0);persist();render(true)}
});
$('profile').onchange=e=>{state.active=e.target.value;persist();render(true)};
$('newProfile').onclick=newProfile;
$('pin').onclick=changePin;$('compact').onclick=changeCompact;
$('min').onclick=()=>A?A.window('minimize'):toast('Disponível no app desktop');
$('close').onclick=()=>A?A.window('close'):toast('Feche a aba do navegador');
$('search').oninput=e=>{query=e.target.value.trim();remote=[];limit=150;clearTimeout(searchTimer);searchTimer=setTimeout(()=>{if(query&&tab!=='search'){tab='search';document.querySelectorAll('[data-tab]').forEach(b=>b.classList.remove('active'))}if(!query&&tab==='search')tab='quests';document.body.classList.remove('detail-open');if(tab==='search')renderSearch();else renderList()},100)};
document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();$('search').focus();$('search').select()}if(e.key==='Escape'&&document.activeElement!==$('search')&&!$('modal').open)back()});
A?.onMode(v=>{compact=v;document.body.classList.toggle('compact',v);render(true)});
A?.onPinned(v=>{pinned=v;render(true)});
if(A)A.getCatalog().then(c=>{if(c?.quests?.length){catalog=c;ix=M.index(catalog);render(false)}});
if(A)A.window('state').then(s=>{pinned=s?.pinned??true;compact=s?.compact??false;document.body.classList.toggle('compact',compact);if(state.opacity)A.window('opacity',state.opacity/100);render(true)});
document.addEventListener('error',e=>{if(e.target.tagName==='IMG')e.target.style.display='none'},true);
render();
