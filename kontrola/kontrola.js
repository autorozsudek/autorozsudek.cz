const STORAGE_KEY='autorozsudek-kontrola-v1';
let state=load();
function load(){try{return JSON.parse(localStorage.getItem(STORAGE_KEY))||{}}catch{return {}}}
function get(p){return p.split('.').reduce((o,k)=>o?.[k],state)}
function set(p,v){const k=p.split('.');let o=state;k.slice(0,-1).forEach(x=>o=o[x]??={});o[k.at(-1)]=v;save();updateInvestmentTotal();updateFinalSummary()}
let saveTimer;
function save(){const s=document.querySelector('#saveState');if(s)s.textContent='Ukládám…';clearTimeout(saveTimer);saveTimer=setTimeout(()=>{localStorage.setItem(STORAGE_KEY,JSON.stringify(state));if(s)s.textContent='Uloženo v zařízení'},180)}
function render(){nav();document.querySelector('#dynamicSections').innerHTML=inspectionSections();renderInvestments();bind();restore();document.querySelector('#inspectionId').textContent=state.meta?.id||makeId();renderFiles();updateInvestmentTotal();updateFinalSummary();addDictationButtons()}
function makeId(){const id='AR-'+new Date().getFullYear()+'-00001';set('meta.id',id);return id}
function bind(){document.querySelectorAll('[data-field]').forEach(el=>{const p=el.dataset.field;if(el.type==='checkbox'){el.checked=!!get(p);el.onchange=()=>set(p,el.checked)}else{el.value=get(p)??'';el.oninput=()=>set(p,el.value);el.onchange=()=>set(p,el.value)}});document.querySelectorAll('[data-choice] button').forEach(btn=>btn.onclick=()=>{const row=btn.closest('[data-choice]');set(row.dataset.choice,btn.dataset.value);row.querySelectorAll('button').forEach(b=>b.classList.toggle('active',b===btn))});document.querySelectorAll('[data-media]').forEach(inp=>inp.onchange=e=>{appendFiles(inp.dataset.media,e.target.files);renderMedia()});document.querySelectorAll('.copy-tire-size').forEach(btn=>btn.onclick=()=>{const size=get('wheels.LP.size')||'';if(!size)return;['PP','LZ','PZ'].forEach(pos=>set('wheels.'+pos+'.size',size));['PP','LZ','PZ'].forEach(pos=>{const el=document.querySelector('[data-field="wheels.'+pos+'.size"]');if(el)el.value=size})});document.querySelectorAll('.verdict-picker button').forEach(btn=>btn.onclick=()=>{set('final.verdict',btn.dataset.value);restore()});const add=document.querySelector('#addInvestment');if(add)add.onclick=()=>{const a=get('investments.items')||[];a.push({title:'',note:'',min:'',max:''});set('investments.items',a);renderInvestments();bind();restore();addDictationButtons()};const d=document.querySelector('#diagInput');if(d)d.onchange=e=>{appendFiles('diagnostics.files',e.target.files);renderFiles()};const docs=document.querySelector('#docsInput');if(docs)docs.onchange=e=>{appendFiles('documents.files',e.target.files);renderFiles()};renderMedia();addDictationButtons();updateFinalSummary()}
function restore(){document.querySelectorAll('[data-choice]').forEach(row=>{const v=get(row.dataset.choice);row.querySelectorAll('button').forEach(b=>b.classList.toggle('active',b.dataset.value===v))});const v=get('final.verdict');document.querySelectorAll('.verdict-picker button').forEach(b=>b.classList.toggle('active',b.dataset.value===v))}
const previewFiles={};
const pendingMedia=new Map();
function fileMeta(f){return {id:crypto.randomUUID(),name:f.name,type:f.type||'',size:f.size}}
function fileName(x){return typeof x==='string'?x:(x?.name||'Soubor')}
function appendFiles(path,files){
  const incoming=[...files];if(!incoming.length)return;
  const current=get(path)||[], existing=previewFiles[path]||[];
  const items=incoming.map(file=>{
    const meta=fileMeta(file);
    const pending=storeOriginal(meta.id,file).then(()=>true,()=>false);
    pendingMedia.set(meta.id,pending);
    return {meta,file,url:URL.createObjectURL(file)};
  });
  // Keep old metadata slots in their exact positions, including on reload.
  previewFiles[path]=Array.from({length:current.length},(_,i)=>existing[i]).concat(items);
  set(path,current.concat(items.map(x=>x.meta)));
}
function removeFile(path,index){const a=get(path)||[];a.splice(index,1);set(path,a);const p=previewFiles[path]||[];const removed=p.splice(index,1)[0];if(removed?.url)URL.revokeObjectURL(removed.url);previewFiles[path]=p;renderMedia();renderFiles()}
function mediaPaths(){return [...new Set([...document.querySelectorAll('[data-media-list]')].map(e=>e.dataset.mediaList).concat(['photos.names','diagnostics.files','documents.files']))]}
async function restoreOriginals(){
  await Promise.all(mediaPaths().map(async path=>{
    const items=get(path)||[];
    await Promise.all(items.map(async (meta,i)=>{
      if(!meta?.id)return;
      try{
        const file=await readOriginal(meta.id);
        // User may have removed or reordered the item while this read was pending.
        const index=(get(path)||[]).findIndex(m=>m.id===meta.id);
        if(index<0||!matchesOriginal(meta,file))return;
        const previews=previewFiles[path]??=[];
        if(!previews[index])previews[index]={meta,file,url:URL.createObjectURL(file)};
      }catch(e){}
    }));
  }));
  renderMedia();renderFiles();
}
function fileCard(meta,preview,path,index){const name=fileName(meta),type=(typeof meta==='object'&&meta?.type)||preview?.file?.type||'',url=preview?.url||'',del='<button type="button" class="file-remove" data-remove-path="'+esc(path)+'" data-remove-index="'+index+'" aria-label="Odstranit soubor">×</button>';if(url&&type.startsWith('image/'))return '<div class="file-preview-card">'+del+'<img src="'+url+'" alt=""><span>'+esc(name)+'</span></div>';if(url&&type.startsWith('video/'))return '<div class="file-preview-card">'+del+'<video src="'+url+'" preload="metadata" muted playsinline></video><b class="video-badge">▶ VIDEO</b><span>'+esc(name)+'</span></div>';const ext=(name.split('.').pop()||'SOUBOR').toUpperCase();return '<div class="file-preview-card document-preview">'+del+'<b>'+esc(ext)+'</b><span>'+esc(name)+'</span></div>'}
function prepareVideoPreviews(){document.querySelectorAll('.file-preview-card video').forEach(v=>{const showFrame=()=>{try{if(v.duration&&isFinite(v.duration)){const t=Math.min(.25,Math.max(.01,v.duration*.05));if(Math.abs(v.currentTime-t)>.01)v.currentTime=t}}catch(e){}};if(v.readyState>=1)showFrame();else v.addEventListener('loadedmetadata',showFrame,{once:true});v.addEventListener('seeked',()=>v.pause(),{once:true})})}
function bindFileRemove(){document.querySelectorAll('.file-remove').forEach(b=>b.onclick=()=>removeFile(b.dataset.removePath,+b.dataset.removeIndex));prepareVideoPreviews()}
function renderMedia(){document.querySelectorAll('[data-media-list]').forEach(el=>{const path=el.dataset.mediaList,a=get(path)||[],p=previewFiles[path]||[];el.innerHTML=a.map((m,i)=>fileCard(m,p[i],path,i)).join('')});bindFileRemove()}
function renderInvestments(){const el=document.querySelector('#investmentRows');if(!el)return;const a=get('investments.items')||[];el.innerHTML=investmentRows(a);el.querySelectorAll('.remove-investment').forEach(b=>b.onclick=()=>{const a=get('investments.items')||[];a.splice(+b.dataset.i,1);set('investments.items',a);renderInvestments();bind();restore()});updateInvestmentTotal()}
function money(v){return Number(String(v||'').replace(/\D/g,''))||0}
function formatMoney(v){const n=money(v);return n?n.toLocaleString('cs-CZ')+' Kč':'—'}
function updateFinalSummary(){const p=document.querySelector('#finalAskingPrice');if(p)p.textContent=formatMoney(get('order.askingPrice'))}
function addDictationButtons(){
  document.querySelectorAll('textarea[data-field]').forEach(area=>{
    if(area.parentElement.querySelector('.dictate-btn'))return;
    const b=document.createElement('button');b.type='button';b.className='dictate-btn';b.innerHTML='🎙 Diktovat';b.setAttribute('aria-label','Diktovat text');

    const reset=()=>{b.classList.remove('listening');b.innerHTML='🎙 Diktovat'};
    const insertText=text=>{
      const spoken=String(text||'').trim();
      if(!spoken)return;
      const start=area.selectionStart??area.value.length;
      const end=area.selectionEnd??area.value.length;
      const before=area.value.slice(0,start);
      const after=area.value.slice(end);
      const lead=before && !/\\s$/.test(before)?' ':'';
      area.value=before+lead+spoken+after;
      area.selectionStart=area.selectionEnd=(before+lead+spoken).length;
      area.dispatchEvent(new Event('input',{bubbles:true}));
      area.dispatchEvent(new Event('change',{bubbles:true}));
      area.focus();
    };

    b.onclick=()=>{
      const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
      if(!SR){
        area.focus();
        alert('Tento prohlížeč neposkytuje webu přímé rozpoznávání řeči. Kurzor je připraven v poznámce – použijte mikrofon/diktování klávesnice zařízení.');
        return;
      }

      let gotResult=false;
      let r;
      try{
        r=new SR();
        r.lang='cs-CZ';
        r.interimResults=true;
        r.continuous=false;
        r.maxAlternatives=1;
      }catch(e){
        area.focus();
        alert('Diktování se v tomto prohlížeči nepodařilo spustit. Použijte mikrofon/diktování klávesnice zařízení.');
        return;
      }

      b.classList.add('listening');b.textContent='● Poslouchám…';
      r.onresult=e=>{
        let finalText='';
        for(let i=e.resultIndex;i<e.results.length;i++){
          if(e.results[i].isFinal)finalText+=e.results[i][0].transcript+' ';
        }
        if(finalText.trim()){gotResult=true;insertText(finalText)}
      };
      r.onerror=e=>{
        reset();
        if(e.error==='not-allowed'||e.error==='service-not-allowed'){
          area.focus();
          alert('Pro diktování povolte této stránce přístup k mikrofonu. Pokud prohlížeč rozpoznávání řeči nepodporuje, použijte mikrofon/diktování klávesnice zařízení.');
        }else if(e.error!=='no-speech'&&e.error!=='aborted'){
          area.focus();
          alert('Rozpoznávání řeči se nepodařilo dokončit. Zkuste diktování znovu nebo použijte mikrofon klávesnice zařízení.');
        }
      };
      r.onend=()=>{reset();if(gotResult)area.dispatchEvent(new Event('input',{bubbles:true}))};
      try{r.start()}catch(e){reset();area.focus();alert('Diktování se nepodařilo spustit. Zkuste jej znovu nebo použijte mikrofon/diktování klávesnice zařízení.')}
    };
    area.insertAdjacentElement('afterend',b);
  });
}
function updateInvestmentTotal(){const a=get('investments.items')||[];let min=0,max=0;a.forEach(x=>{min+=money(x.min);max+=money(x.max)});const txt=min.toLocaleString('cs-CZ')+' – '+max.toLocaleString('cs-CZ')+' Kč';const e=document.querySelector('#investmentTotal');if(e)e.textContent=txt;const f=document.querySelector('#finalInvestmentTotal');if(f)f.textContent=txt}
function renderFiles(){[['#photoList','photos.names'],['#diagList','diagnostics.files'],['#docsList','documents.files']].forEach(([sel,path])=>{const el=document.querySelector(sel);if(!el)return;const a=get(path)||[],p=previewFiles[path]||[];el.innerHTML=a.map((m,i)=>fileCard(m,p[i],path,i)).join('')});bindFileRemove()}
function validate(){const missing=[];[['vehicle.make','Značka vozidla'],['vehicle.model','Model vozidla'],['vehicle.vin','VIN'],['vehicle.mileage','Stav km'],['vehicle.originCountry','Země původu'],['final.verdict','Finální rozsudek'],['final.summary','Celkové hodnocení technika']].forEach(([p,n])=>{if(!get(p))missing.push(n)});const el=document.querySelector('#validationResult');if(!el)return;if(missing.length){el.innerHTML='<div class="validation warnbox"><strong>Před vytvořením reportu zkontrolujte:</strong><ul>'+missing.map(x=>'<li>'+x+'</li>').join('')+'</ul><span>NEOVĚŘENO a NERELEVANTNÍ se nepovažují za chybu.</span></div>'}else{el.innerHTML='<div class="validation okbox"><strong>Základní kontrola je kompletní.</strong><span>Připravuji klientský náhled…</span></div>'}}
document.querySelector('#photoInput').onchange=e=>{appendFiles('photos.names',e.target.files);renderFiles()};
document.querySelector('#resetBtn').onclick=()=>{if(confirm('Opravdu vymazat celý lokálně uložený koncept této kontroly?')){localStorage.removeItem(STORAGE_KEY);location.reload()}};
// Copy only fields defined by the approved layout; private technician notes never enter the report.
function reportSnapshot(){
  const snapshot={meta:{id:state.meta?.id},mediaVersion:2,investments:{items:(get('investments.items')||[]).map(()=>({}))}};
  const write=(path,value)=>{
    if(value===undefined)return;
    const keys=path.split('.');let node=snapshot;
    keys.slice(0,-1).forEach(key=>node=node[key]??={});node[keys.at(-1)]=value;
  };
  document.querySelectorAll('[data-field],[data-choice]').forEach(el=>{
    const path=el.dataset.field||el.dataset.choice;
    if(path!=='order.priceNote')write(path,get(path));
  });
  mediaPaths().forEach(path=>write(path,get(path)));
  return snapshot;
}
document.querySelector('#reportBtn').onclick=async()=>{
  validate();
  const required=['vehicle.make','vehicle.model','vehicle.vin','vehicle.mileage','vehicle.originCountry','final.verdict','final.summary'];
  if(required.some(p=>!get(p)))return;
  const button=document.querySelector('#reportBtn');
  button.disabled=true;
  const snapshot=reportSnapshot();
  const snapshotGet=path=>path.split('.').reduce((value,key)=>value?.[key],snapshot);
  try{
    // Do not generate a preview with missing or mismatched media.
    for(const path of mediaPaths())for(const [index,meta] of (snapshotGet(path)||[]).entries()){
      if(meta?.id&&pendingMedia.has(meta.id))await pendingMedia.get(meta.id);
      let file=meta?.id?await readOriginal(meta.id):null;
      if(!matchesOriginal(meta,file)){
        const current=previewFiles[path]?.find(x=>x?.meta?.id===meta?.id)?.file;
        if(meta?.id&&matchesOriginal(meta,current)){await storeOriginal(meta.id,current);file=current}
      }
      if(!matchesOriginal(meta,file))throw new Error('Příloha „'+fileName(meta)+'“ není v zařízení dostupná. Odeberte ji a přidejte znovu.');
    }
    clearTimeout(saveTimer);
    localStorage.setItem(STORAGE_KEY,JSON.stringify(state));
    sessionStorage.setItem('autorozsudek-report-preview-v1',JSON.stringify(snapshot));
    window.location.href='./report.html?preview=1&theme=dark';
  }catch(e){
    alert(e?.message?.startsWith('Příloha')?e.message:'Lokální náhled se nepodařilo připravit. Zkontrolujte úložiště prohlížeče.');
    button.disabled=false;
  }
};
render();
restoreOriginals();
