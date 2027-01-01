// Original media are stored by immutable ID, never by position in a list.
const MEDIA_DB='autorozsudek-inspection-media-v2';
function openMediaDb(){
  return new Promise((resolve,reject)=>{
    const q=indexedDB.open(MEDIA_DB,1);
    q.onupgradeneeded=()=>q.result.createObjectStore('files');
    q.onsuccess=()=>resolve(q.result);
    q.onerror=()=>reject(q.error);
  });
}
async function mediaOperation(mode,operation){
  const db=await openMediaDb();
  try{return await new Promise((resolve,reject)=>{
    const tx=db.transaction('files',mode), req=operation(tx.objectStore('files'));
    tx.oncomplete=()=>resolve(req.result);
    tx.onerror=()=>reject(tx.error);
    tx.onabort=()=>reject(tx.error||new Error('Úložiště příloh'));
  })}finally{db.close()}
}
const storeOriginal=(id,file)=>mediaOperation('readwrite',s=>s.put(file,id));
const readOriginal=id=>mediaOperation('readonly',s=>s.get(id));
function matchesOriginal(meta,file){
  return file instanceof Blob && typeof meta==='object' && file.size===meta.size &&
    file.type===(meta.type||'') && (!file.name || file.name===meta.name);
}
