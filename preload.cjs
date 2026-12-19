const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('atlas',{
  window:(action,arg)=>ipcRenderer.invoke('window-action',action,arg),
  api:(resource,params)=>ipcRenderer.invoke('api',resource,params),
  onMode:cb=>ipcRenderer.on('mode',(_,v)=>cb(v)),
  onPinned:cb=>ipcRenderer.on('pinned',(_,v)=>cb(v)),
  getCatalog:()=>ipcRenderer.invoke('catalog-current'),
  importCatalog:()=>ipcRenderer.invoke('catalog-import'),
  source:(kind,id)=>ipcRenderer.invoke('source-link',kind,id),
  openExternal:url=>ipcRenderer.invoke('open-external',url),
  onOpenTab:cb=>ipcRenderer.on('open-tab',(_,v)=>cb(v)),
  onClickThrough:cb=>ipcRenderer.on('clickthrough',(_,v)=>cb(v)),
  onOpacity:cb=>ipcRenderer.on('opacity',(_,v)=>cb(v)),
  onFocusSearch:cb=>ipcRenderer.on('focus-search',()=>cb())
});
