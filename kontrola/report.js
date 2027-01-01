// The same approved section templates as the technician's form, rendered as text only.
(() => {
  const params=new URLSearchParams(location.search);
  const theme=params.get('theme')==='light'?'light':'dark';
  document.documentElement.dataset.reportTheme=theme;
  for(const [id,value] of [['darkTheme','dark'],['lightTheme','light']]){
    const link=document.getElementById(id);
    const next=new URL(location.href);next.searchParams.set('theme',value);
    link.href=next.href;
    if(theme===value)link.setAttribute('aria-current','page');
  }
  let state=null;
  try {
    if(params.get('preview')==='1')state=JSON.parse(sessionStorage.getItem('autorozsudek-report-preview-v1')||'null');
  }catch(e){}
  const root=document.getElementById('reportContent');
  if(!state||typeof state!=='object'){
    root.querySelectorAll('.card,#dynamicSections,.report-footer').forEach(el=>el.remove());
    document.getElementById('reportIntro').textContent='Zatím není vytvořený report. Nejprve vyplňte kontrolu a vytvořte náhled ve stejném prohlížeči a kartě.';
    root.hidden=false;
    return;
  }
  const get=path=>path.split('.').reduce((value,key)=>value?.[key],state);
  const text=(tag,cls,value)=>{
    const el=document.createElement(tag);if(cls)el.className=cls;el.textContent=value;return el;
  };
  const display=value=>value===undefined||value===null||String(value).trim()===''?'—':String(value);
  document.getElementById('inspectionId').textContent=display(get('meta.id'));
  document.getElementById('reportIntro').textContent='Náhled výsledku kontroly vozidla – pouze pro čtení.';
  nav();
  document.querySelector('#dynamicSections').innerHTML=inspectionSections();
  const items=Array.isArray(get('investments.items'))?get('investments.items'):[];
  document.querySelector('#investmentRows').innerHTML=investmentRows(items);

  // Remove author-only instructions and controls; keep meaningful methodology at the same locations.
  root.querySelectorAll('.upload-box,.mini-upload,.copy-tire-size,.remove-investment,#addInvestment,.safety-note').forEach(e=>e.remove());
  const replaceHint=(selector,value)=>{
    const el=root.querySelector(selector);if(el){if(value)el.textContent=value;else el.remove()}
  };
  replaceHint('#body .subhead:nth-of-type(1) span','Světla jsou zde hodnocena vizuálně; funkčnost je uvedena v bodu 8.');
  const bodyHeads=root.querySelectorAll('#body .subhead span');
  if(bodyHeads[1])bodyHeads[1].textContent='Uvedena je nejvyšší naměřená hodnota, nikoli průměr.';
  replaceHint('#body .check-point .muted','Praskliny, zamlžení, poškození a stav krytů a těles.');
  replaceHint('#wheels > .muted','Pneumatika a disk jsou hodnoceny samostatně. Fotografie patří ke konkrétnímu kolu.');
  replaceHint('#brakes > .muted','Statické hodnocení viditelných částí brzd. Funkční chování brzd je uvedeno ve zkušební jízdě.');
  replaceHint('#underbody > .muted','Hodnoceny jsou pouze skutečně viditelné a přístupné části bez demontáže.');
  root.querySelectorAll('#underbody .check-point .muted').forEach(e=>e.remove());
  replaceHint('#documents .check-point .muted','VIN je uveden v bodu 1.');
  replaceHint('#diagnostics .check-point .muted','');
  replaceHint('#video-summary > .muted','Video shrnutí kontroly s komentářem technika.');
  replaceHint('#investments > .muted','Jde o orientační odhad, nikoli cenovou nabídku servisu.');
  const wheelNames={LP:'Levé přední',PP:'Pravé přední',LZ:'Levé zadní',PZ:'Pravé zadní'};
  root.querySelectorAll('#wheels .wheel h3,#brakes .wheel h3').forEach(h=>{
    const pos=h.textContent;
    if(wheelNames[pos])h.textContent=pos+' · '+wheelNames[pos]+' kolo';
  });

  // Render the actual data at its own field, with original Czech label.
  root.querySelectorAll('input[data-field],textarea[data-field],select[data-field]').forEach(field=>{
    const path=field.dataset.field,label=field.closest('label');
    if(path==='order.priceNote'){label?.remove();return}
    const raw=get(path);
    let value=display(raw);
    if(field.type==='date'&&/^\d{4}-\d{2}-\d{2}$/.test(value)){
      const [y,m,d]=value.split('-');value=Number(d)+'. '+Number(m)+'. '+y;
    }
    const block=text('div','report-field','');
    const caption=[...label.childNodes].filter(n=>n.nodeType===Node.TEXT_NODE).map(n=>n.textContent).join('').trim().replace('Poznámka / diktování','Poznámka');
    block.append(text('span','report-field-label',caption));
    const val=text('div','report-value'+(value==='—'?' empty-value':''),value);
    if(path==='order.adUrl'&&value!=='—'){
      try{
        const url=new URL(value);if(['http:','https:'].includes(url.protocol)){
          const link=text('a','',value);link.href=url.href;link.target='_blank';link.rel='noopener noreferrer';val.replaceChildren(link);
        }
      }catch(e){}
    }
    block.append(val);label.replaceWith(block);
  });
  // Only the chosen evaluation is visible, in the same color and at the same check point.
  root.querySelectorAll('[data-choice],.verdict-picker').forEach(row=>{
    const path=row.dataset.choice||'final.verdict';
    const value=get(path);
    const selected=[...row.querySelectorAll('button')].find(b=>b.dataset.value===value);
    const cls=selected?selected.className.split(' ').filter(c=>['ok','warn','bad','unknown','na'].includes(c)).join(' '):'unknown';
    const chip=text('span','report-status '+cls+(selected?' active':''),selected?selected.textContent:'NEZADÁNO');
    row.replaceChildren(chip);row.removeAttribute('data-choice');row.removeAttribute('data-field');
  });
  // No editable or submission controls remain in the report (media viewer controls are separate).
  root.querySelectorAll('input,textarea,select,button').forEach(el=>el.remove());
  const money = v=>Number(String(v||'').replace(/\D/g,''))||0;
  const format=n=>n.toLocaleString('cs-CZ');
  const asking=money(get('order.askingPrice'));
  document.getElementById('finalAskingPrice').textContent=asking?format(asking)+' Kč':'—';
  const totals=items.reduce((a,x)=>[a[0]+money(x?.min),a[1]+money(x?.max)],[0,0]);
  const total=format(totals[0])+' – '+format(totals[1])+' Kč';
  for(const id of ['investmentTotal','finalInvestmentTotal'])document.getElementById(id).textContent=total;

  // Original file viewer: open each attachment separately, allow native-size zoom or download.
  const dialog=document.createElement('dialog');dialog.className='media-viewer';dialog.setAttribute('aria-label','Zvětšená příloha');
  const toolbar=document.createElement('div');toolbar.className='viewer-toolbar';
  const title=text('strong','viewer-title','');
  const zoom=text('button','viewer-btn','Zobrazit 1:1');zoom.type='button';
  const original=text('a','viewer-btn','Stáhnout originál');
  const close=text('button','viewer-btn','Zavřít ×');close.type='button';
  const stage=document.createElement('div');stage.className='viewer-stage';
  toolbar.append(title,zoom,original,close);dialog.append(toolbar,stage);document.body.append(dialog);
  let opener=null;
  close.onclick=()=>dialog.close();
  dialog.addEventListener('close',()=>{stage.replaceChildren();if(opener?.isConnected)opener.focus()});
  zoom.onclick=()=>{const enabled=stage.classList.toggle('native-size');zoom.textContent=enabled?'Přizpůsobit obrazovce':'Zobrazit 1:1'};
  function openViewer(url,name,kind,trigger){
    opener=trigger;title.textContent=name;original.href=url;original.download=name;
    stage.classList.remove('native-size');zoom.textContent='Zobrazit 1:1';zoom.hidden=kind!=='image';
    let media;
    if(kind==='image'){media=document.createElement('img');media.alt=name}
    else{media=document.createElement('video');media.controls=true;media.playsInline=true;media.preload='metadata'}
    media.src=url;stage.replaceChildren(media);dialog.showModal();close.focus();
  }
  function assetKind(file){
    if(file.type.startsWith('image/'))return 'image';
    if(file.type.startsWith('video/'))return 'video';
    return 'document';
  }
  async function renderAttachment(meta,container){
    const name=typeof meta==='string'?meta:meta?.name||'Příloha';
    const wrap=document.createElement('div');wrap.className='report-file-wrap';container.append(wrap);
    let file;
    try{file=meta?.id?await readOriginal(meta.id):null}catch(e){}
    if(!matchesOriginal(meta,file)){
      const missing=text('div','file-preview-card document-preview',name);
      missing.append(text('small','unavailable','Originál není dostupný. Vytvořte nový náhled.'));
      wrap.append(missing);return;
    }
    const url=URL.createObjectURL(file),kind=assetKind(file);
    const button=document.createElement(kind==='document'?'a':'button');button.className='file-preview-card report-file';
    if(kind==='document'){
      button.href=url;button.download=name;button.classList.add('document-preview');
      button.append(text('b','',(name.split('.').pop()||'SOUBOR').slice(0,8).toUpperCase()));
      button.append(text('span','',name));
      button.setAttribute('aria-label','Stáhnout originál: '+name);
    }else{
      button.type='button';
      const media=document.createElement(kind==='image'?'img':'video');
      media.src=url;
      if(kind==='image'){media.alt='';media.loading='lazy'}else{media.preload='metadata';media.muted=true;media.playsInline=true}
      button.append(media);
      if(kind==='video')button.append(text('b','video-badge','▶ VIDEO'));
      button.append(text('span','',name));
      button.setAttribute('aria-label','Zvětšit '+(kind==='image'?'fotografii: ':'video: ')+name);
      button.onclick=()=>openViewer(url,name,kind,button);
    }
    wrap.append(button);
  }
  const mediaTargets=[...root.querySelectorAll('[data-media-list]')].map(e=>[e,e.dataset.mediaList]);
  mediaTargets.push(...[['photoList','photos.names'],['docsList','documents.files'],['diagList','diagnostics.files']].map(([id,path])=>[document.getElementById(id),path]));
  for(const [container,path] of mediaTargets){
    if(!container)continue;
    container.removeAttribute('data-media-list');
    const media=get(path);
    if(!Array.isArray(media)||!media.length){
      if(path==='photos.names'||path==='videoSummary.video')container.append(text('span','muted small','Bez přiložených souborů.'));
      else container.closest('.finding-media')?.remove();
      continue;
    }
    media.forEach(meta=>renderAttachment(meta,container));
  }
  root.hidden=false;
})();
