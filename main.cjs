const { app, BrowserWindow, ipcMain, globalShortcut, clipboard, screen, shell, dialog } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
let win, pinned = true, compact = false, normalBounds, saveTimer, state={};
const statePath = () => path.join(app.getPath('userData'), 'window.json');
function save() {
  if (!win || win.isDestroyed()) return;
  clearTimeout(saveTimer);
  saveTimer=setTimeout(()=>{try{fs.writeFileSync(statePath(),JSON.stringify({bounds:win.getBounds(),compact,pinned,normalBounds}));}catch{}},250);
}
function safeBounds(bounds) {
  if (!bounds || !['x','y','width','height'].every(k=>Number.isFinite(bounds[k]))) return null;
  const d=screen.getDisplayMatching(bounds).workArea;
  return {x:Math.max(d.x,Math.min(bounds.x,d.x+d.width-250)),y:Math.max(d.y,Math.min(bounds.y,d.y+d.height-150)),width:Math.max(330,Math.min(bounds.width,d.width)),height:Math.max(390,Math.min(bounds.height,d.height))};
}
function switchCompact(value){
  if (!win) return;
  if (value===compact) return;
  if(value){ normalBounds=win.getBounds(); const b=win.getBounds();win.setMinimumSize(330,390);win.setBounds(safeBounds({...b,width:440,height:720})); }
  else{win.setMinimumSize(330,390);win.setBounds(safeBounds(normalBounds)||{...win.getBounds(),width:1150,height:780});}
  compact=value;win.webContents.send('mode',compact);save();
}
function createWindow(){
  try{state=JSON.parse(fs.readFileSync(statePath(),'utf8'))}catch{}
  pinned=state.pinned!==false; compact=!!state.compact; normalBounds=state.normalBounds;
  const b=safeBounds(state.bounds);
  win=new BrowserWindow({
    width:1160,height:790,minWidth:330,minHeight:390,...(b||{}),
    show:false,frame:false,backgroundColor:'#101722',alwaysOnTop:pinned,
    webPreferences:{preload:path.join(__dirname,'preload.cjs'),contextIsolation:true,nodeIntegration:false,sandbox:true}
  });
  win.loadFile(path.join(__dirname,'app','index.html'));
  win.once('ready-to-show',()=>{win.show();win.webContents.send('mode',compact)});
  win.on('move',save);win.on('resize',save);
  win.webContents.setWindowOpenHandler(()=>({action:'deny'}));
  win.webContents.on('will-navigate',e=>e.preventDefault());
  win.on('closed',()=>{win=null});
}
app.whenReady().then(()=>{
  createWindow();
  app.on('activate',()=>{if(!win)createWindow()});
  globalShortcut.register('CommandOrControl+Shift+O',()=>{ if(!win)return; if(win.isVisible())win.hide();else{win.show();win.focus()} });
  globalShortcut.register('CommandOrControl+Shift+M',()=>{if(win){win.show();switchCompact(!compact)}});
  globalShortcut.register('CommandOrControl+Shift+P',()=>{if(win){pinned=!pinned;win.setAlwaysOnTop(pinned);win.webContents.send('pinned',pinned);save()}});
});
app.on('will-quit',()=>globalShortcut.unregisterAll());
app.on('window-all-closed',()=>{if(process.platform!=='darwin')app.quit()});
ipcMain.handle('window-action',(_,action,arg)=>{
  if(!win)return;
  if(action==='close')win.close();
  if(action==='minimize')win.minimize();
  if(action==='pin'){pinned=!!arg;win.setAlwaysOnTop(pinned);save();}
  if(action==='compact')switchCompact(!!arg);
  if(action==='opacity')win.setOpacity(Math.min(1,Math.max(.55,Number(arg)||1)));
  if(action==='state')return {compact,pinned};
  if(action==='copy')clipboard.writeText(String(arg).slice(0,1000));
});
const allowed=new Set(['quests','items','monsters','npcs','dungeons','recipes','map-positions','quest-categories','achievements','treasure-hunt','transport-from-maps','almanax']);
ipcMain.handle('api',async(_,resource,params)=>{
  if(!allowed.has(resource)||typeof params!=='object'||!params)return null;
  const url=new URL('https://api.dofusdb.fr/'+resource);
  for(const [key,val] of Object.entries(params)){
    if(!['id','id[$in][]','$limit','$skip','$sort','x','y','direction','date','name.pt[$regex]','name.en[$regex]','name.fr[$regex]','name.pt[$options]','name.en[$options]','name.fr[$options]','$select[]','resultId'].includes(key))continue;
    for(const v of Array.isArray(val)?val:[val])url.searchParams.append(key,String(v).slice(0,200));
  }
  try{const r=await fetch(url,{signal:AbortSignal.timeout(18000)});if(!r.ok)throw Error('HTTP '+r.status);return await r.json()}catch(e){return {error:String(e.message)}}
});
ipcMain.handle('source-link',(_,kind,id)=>{if(!['item','monster','quest','npc','dungeon'].includes(kind)||!Number.isInteger(id))return; shell.openExternal('https://dofusdb.fr/pt/database/'+({item:'item',monster:'monster',quest:'quest',npc:'npc',dungeon:'dungeon'}[kind])+'/'+id)});
ipcMain.handle('open-external',(_,url)=>{if(typeof url!=='string'||!url.startsWith('https://dofusdb.fr/'))return; shell.openExternal(url)});

const catalogPath=()=>path.join(app.getPath('userData'),'catalog-update.json');
ipcMain.handle('catalog-current',()=>{try{return JSON.parse(fs.readFileSync(catalogPath(),'utf8'))}catch{return null}});
ipcMain.handle('catalog-import',async()=>{
  const result=await dialog.showOpenDialog(win,{title:'Importar catálogo Atlas',properties:['openFile'],filters:[{name:'Catálogo JSON',extensions:['json']}]});
  if(result.canceled)return {canceled:true};
  try{
    const f=result.filePaths[0];if(fs.statSync(f).size>100*1024*1024)throw Error('Arquivo muito grande.');
    const raw=fs.readFileSync(f,'utf8'),data=JSON.parse(raw);
    if(!Array.isArray(data.quests)||!data.quests.length||!Array.isArray(data.categories)||!data.meta||!data.quests.every(q=>Number.isInteger(q.id)&&typeof q.name==='string'&&Array.isArray(q.steps)))throw Error('Catálogo inválido.');
    const dest=catalogPath(),tmp=dest+'.tmp';fs.writeFileSync(tmp,raw);fs.renameSync(tmp,dest);return {data};
  }catch(e){return {error:e.message}}
});
