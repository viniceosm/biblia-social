(() => {
 'use strict';
 const source='https://raw.githubusercontent.com/MaatheusGois/bible/a4d04d25b406b811342c8752d27fc98a60538b6e/versions/pt-br/arc.json';
 const oldKey='scriptura.biblia3d.position.v1', prefix='scriptura.biblia3d.impressa.v1.';
 const rows=31, linesPerPage=rows*2, bookWidth=900, bookHeight=688, columnWidth=264;
 const $=id=>document.getElementById(id);
 const book=$('book'), spread=$('spread'), well=$('bookWindow'), stage=$('readingStage'), frame=document.querySelector('.frame');
 const books=$('books'), chapters=$('chapters'), verses=$('verses');
 const portrait=matchMedia('(orientation:portrait)'), reduced=matchMedia('(prefers-reduced-motion:reduce)');
 const idleHint='Deslize para folhear. No celular, use o modo horizontal ou amplie com dois dedos.';
 const verseHint='Toque em um versículo para grifar ou retirar o grifo. Com o teclado, selecione-o acima e use Enter.';
 const read=k=>{try{return localStorage.getItem(k)||'';}catch{return '';}};
 const save=(k,v)=>{try{localStorage.setItem(k,v);}catch{}};
 const slug=s=>String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
 let words=[], library=[], refs=[], lineMap, lineWords, total=0, page=0, anchor='', ribbon='', markMode=false;
 let columnIndex=0, cancelFlip=null, forcedWide=false, savedScroll=0, swipe=null, lastSwipe=0, activeLoad;
 const singleMode=()=>portrait.matches&&!forcedWide;
 const lastColumn=()=>Math.ceil(lineMap.length/rows)-1;
 const byHash=new Map();
 let highlights=new Set();
 try{const saved=JSON.parse(read(prefix+'grifos'));if(Array.isArray(saved))highlights=new Set(saved);}catch{}
 function el(tag,name,value){
  const node=document.createElement(tag);
  if(name)node.className=name;
  if(value!=null)node.textContent=value;
  return node;
 }
 function index(data,map){
  if(!Array.isArray(data)||data.length!==66||!map.length)throw Error('Edição inválida');
  words=[];refs=[];byHash.clear();lineMap=map;
  library=data.map((b,bi)=>{
   const bookSlug=slug(b.id||b.name);
   const title={b:bi,title:true,start:words.length};refs.push(title);words.push(b.name);
   return {name:b.name,chapters:b.chapters.map((list,ci)=>list.map((text,vi)=>{
    const key=bookSlug+'-'+(ci+1)+'-'+(vi+1);
    const v={b:bi,c:ci,v:vi,key,start:words.length};
    refs.push(v);byHash.set(key,v);
    // The upstream copy has one control character inside 'príncipes'.
    words.push(...text.replace('pri\u0085ncipes','príncipes').trim().split(/\s+/u));
    return v;
   }))};
  });
  lineWords=new Uint32Array(map.length+1);
  for(let i=0;i<map.length;i++)lineWords[i+1]=lineWords[i]+(map[i]&127);
  if(lineWords[map.length]!==words.length)throw Error('Paginação incompatível');
  total=Math.ceil(map.length/linesPerPage);
  $("pageInput").max=String(total);
  for(let line=0,i=0;i<refs.length;i++){
   while(lineWords[line+1]<=refs[i].start)line++;
   refs[i].page=Math.floor(line/linesPerPage);
   refs[i].column=Math.floor(line/rows)%2;
  }
 }
 function refIndex(word){
  let low=0,high=refs.length;
  while(low+1<high){const mid=(low+high)>>1;if(refs[mid].start<=word)low=mid;else high=mid;}
  return low;
 }
 function pageRefs(p){
  const start=p*linesPerPage,end=Math.min(start+linesPerPage,lineMap.length);
  let first=refIndex(lineWords[start]),last=refIndex(lineWords[end]-1);
  if(refs[first].title&&first<last)first++;
  if(refs[last].title&&last>first)last--;
  return [refs[first],refs[last]];
 }
 function lookup(key){
  const p=/^pagina-([1-9]\d*)(?:-coluna-([12]))?$/.exec(key);
  if(p&&Number(p[1])<=total){
   const page=Number(p[1])-1,column=Number(p[2]||1)-1;
   if(page*2+column<=lastColumn())return {page,column,key,ref:null};
  }
  const ref=byHash.get(key);
  return ref?{page:ref.page,column:ref.column,key,ref}:null;
 }
 function setOptions(select,items,value=0){
  select.replaceChildren(...items.map((_,i)=>new Option(String(i+1),String(i+1))));
  select.value=String(value+1);
 }
 function syncVerses(vi=0){
  const c=library[Number(books.value)].chapters[Number(chapters.value)-1];
  setOptions(verses,c,vi);
 }
 function syncChapters(ci=0,vi=0){
  setOptions(chapters,library[Number(books.value)].chapters,ci);
  syncVerses(vi);
 }
 function selected(){return library[Number(books.value)].chapters[Number(chapters.value)-1][Number(verses.value)-1];}
 function makeColumn(start,end){
  const column=el('div','column');
  let ri=refIndex(lineWords[start]||0);
  for(let i=start;i<end;i++){
   const from=lineWords[i],to=lineWords[i+1];
   let word=from;
   const row=el('p','line'+(lineMap[i]&128?' ragged':''));
   while(word<to){
    while(refs[ri+1]?.start<=word)ri++;
    const v=refs[ri], next=Math.min(to,refs[ri+1]?.start??to);
    if(v.title){row.classList.add('book-title');row.textContent=words[word];}
    else{
     if(word>from)row.append(document.createTextNode(' '));
     const fragment=el('span','fragment'+(highlights.has(v.key)?' is-marked':'')+(anchor===v.key?' target-verse':''));
     fragment.dataset.verse=v.key;
     if(word===v.start){
      if(v.v===0)fragment.append(el('strong','chapter-no',v.c+1));
      fragment.append(el('sup','verse-no',v.v+1));
     }
     fragment.append(document.createTextNode(words.slice(word,next).join(' ')));
     row.append(fragment);
    }
    word=next;
   }
   column.append(row);
  }
  return column;
 }
 function makePaper(p,side){
  const node=el('section','paper '+side);
  if(p>=total){node.setAttribute('aria-hidden','true');return node;}
  node.dataset.page=String(p+1);
  const [a,b]=pageRefs(p);
  const name=library[a.b].name, endName=library[b.b].name;
  const ref=a.title?'':String(a.c+1)+(a.c!==b.c&&a.b===b.b?'–'+(b.c+1):'');
  node.setAttribute('aria-label','Página '+(p+1)+', '+name+(ref?' '+ref:''));
  const head=el('header','page-head');
  head.append(el('span','',name===endName?name:name+' · '+endName),el('span','ref',ref));
  const columns=el('div','columns'), start=p*linesPerPage, stop=Math.min(start+linesPerPage,lineMap.length);
  columns.append(makeColumn(start,Math.min(start+rows,stop)),makeColumn(Math.min(start+rows,stop),stop));
  node.append(head,columns,el('footer','folio',p+1));
  if(lookup(ribbon)?.page===p){const flag=el('span','tab-ribbon');flag.setAttribute('aria-hidden','true');node.append(flag);}
  return node;
 }
 function draw(){
  spread.replaceChildren(makePaper(page,'left'),makePaper(page+1,'right'));
  const slot=columnIndex%4;
  // Camera offsets are in the original book's coordinates: 196px between columns, 440px between pages.
  book.style.setProperty('--camera-x',`${-(Math.floor(slot/2)*440+(slot%2)*196)}px`);
  if(singleMode()){
   const active=spread.children[Math.floor(slot/2)];
   active.dataset.focusColumn=String(slot%2+1);
   for(const paper of spread.children){
    if(paper!==active)paper.setAttribute('aria-hidden','true');
    else Array.from(paper.querySelectorAll('.column')).forEach((col,i)=>{if(i!==slot%2)col.setAttribute('aria-hidden','true');});
   }
  }
  const progress=total>1?page/(total-1):0;
  book.style.setProperty('--left-stack',String(2+13*progress)+'px');
  book.style.setProperty('--right-stack',String(15-13*progress)+'px');
 }
 function go(target){
  page=target.page-(target.page%2);
  anchor=target.key;
  columnIndex=target.page*2+(target.column||0);
  const a=target.ref||(singleMode()?refs[refIndex(lineWords[columnIndex*rows])]:pageRefs(target.page)[0]);
  draw();
  const last=Math.min(page+2,total), label=page+1===last?'Página '+last:'Páginas '+(page+1)+'–'+last;
  const columnLabel=`Página ${target.page+1} de ${total} · Coluna ${columnIndex%2+1}/${lastColumn()===target.page*2?1:2}`;
  $('counter').replaceChildren(el('strong','',library[a.b].name+(a.title?'':' '+(a.c+1))),document.createTextNode(singleMode()?columnLabel:label+' de '+total));
  books.value=String(a.b);syncChapters(a.c||0,a.v||0);
  $('pageInput').value=String(target.page+1);
  $('previous').disabled=singleMode()?columnIndex===0:page===0;
  $('next').disabled=singleMode()?columnIndex>=lastColumn():page+2>=total;
  syncRibbon();
  if(location.hash.slice(1)!==anchor)history.replaceState(null,'','#'+anchor);
  save(prefix+'pos',anchor);
 }
 function syncRibbon(){
  const p=lookup(ribbon)?.page;
  const same=p!=null&&lookup(anchor)?.page===p;
  $('mark').textContent=same?'Retirar fita':'Marcar página';
  $('mark').setAttribute('aria-pressed',String(same));
  $('recall').disabled=p==null;
  $('recall').textContent=p==null?'Ir à fita':'Ir à fita · '+(p+1);
 }
 function resize(){
  const width=well.clientWidth,s=width/(singleMode()?columnWidth:bookWidth);
  if(s>0){
   book.style.setProperty('--scale',s);
   well.style.height=String(bookHeight*s)+'px';
   const overview=width/bookWidth;
   book.style.setProperty('--overview-scale',overview);
   book.style.setProperty('--overview-y',String(bookHeight*(s-overview)/2)+'px');
  }
 }
 new ResizeObserver(resize).observe(well);
 function clean(){
  cancelFlip?.(true);swipe=null;
  book.classList.remove('camera-moving','overview');
 }
 function finishCamera(){
  book.classList.remove('overview');
  const timer=setTimeout(()=>cancelFlip?.(),300);
  cancelFlip=()=>{clearTimeout(timer);book.classList.remove('camera-moving');cancelFlip=null;};
 }
 function turnSpread(target,direction,onDone){
  const p=target.page-target.page%2;
  if(reduced.matches){go(target);onDone?.();return;}
  const forward=direction>0, from=page, leaf=el('div','leaf '+(forward?'forward':'backwards'));
  leaf.setAttribute('aria-hidden','true');
  const front=makePaper(from+(forward?1:0),forward?'right':'left');
  const reverse=makePaper(p+(forward?0:1),forward?'left':'right');
  reverse.classList.add('reverse');leaf.append(front,reverse);
  go(target);
  const old=makePaper(from+(forward?0:1),forward?'left':'right');
  old.setAttribute('aria-hidden','true');
  spread.children[forward?0:1].replaceWith(old);book.append(leaf);
  const timer=setTimeout(()=>cancelFlip?.(),750);
  cancelFlip=(cancelled=false)=>{clearTimeout(timer);leaf.remove();cancelFlip=null;draw();if(!cancelled)onDone?.();};
  leaf.addEventListener('animationend',e=>{if(e.target===leaf)cancelFlip?.();});
 }
 function flip(direction){
  if(singleMode()){
   const next=columnIndex+direction;
   if(!total||next<0||next>lastColumn()||book.classList.contains('overview'))return;
   clean();
   const target=lookup(`pagina-${Math.floor(next/2)+1}${next%2?'-coluna-2':''}`);
   if(reduced.matches){go(target);return;}
   book.classList.add('camera-moving');
   if(Math.floor(next/4)===Math.floor(columnIndex/4)){
    go(target);finishCamera();return;
   }
   // Open the camera briefly to show the actual 3D leaf, then focus on the next column.
   book.classList.add('overview');
   const timer=setTimeout(()=>{
    cancelFlip=null;
    turnSpread(target,direction,finishCamera);
   },250);
   cancelFlip=()=>{clearTimeout(timer);book.classList.remove('overview','camera-moving');cancelFlip=null;};
   return;
  }
  const p=page+direction*2;
  if(!total||cancelFlip||p<0||p>=total)return;
  turnSpread(lookup('pagina-'+(p+1)),direction);
 }
 function showFullBook(){
  if(!forcedWide||stage.hidden)return;
  resize();
  if(portrait.matches)frame.scrollTop=stage.offsetTop;
  else window.scrollTo(0,window.scrollY+stage.getBoundingClientRect().top);
  $('wideExit').focus({preventScroll:true});
 }
 function syncMode(){
  const single=singleMode();
  document.documentElement.classList.toggle('column-mode',single);
  $('previous').setAttribute('aria-label',single?'Coluna anterior':'Páginas anteriores');
  $('next').setAttribute('aria-label',single?'Próxima coluna':'Próximas páginas');
  if(!markMode)$('hint').textContent=single?'Deslize para os lados para ler a próxima coluna ou voltar.':idleHint;
  if(total)go(lookup(anchor)||lookup('pagina-1'));
  resize();
 }
 function sideMode(on){
  clean();
  if(on)savedScroll=window.scrollY;
  forcedWide=on;document.documentElement.classList.toggle('wide-mode',on);
  $('rotate').setAttribute('aria-pressed',String(on));
  $('rotate').textContent=on?'Sair do horizontal':'Modo horizontal';
  syncMode();
  if(on)requestAnimationFrame(showFullBook);
  else{
   resize();
   window.scrollTo(0,savedScroll);
   $('rotate').focus({preventScroll:true});
  }
 }
 function toggleHighlight(key){
  const v=byHash.get(key);if(!v)return;
  const enabled=!highlights.has(key);
  if(enabled)highlights.add(key);else highlights.delete(key);
  save(prefix+'grifos',JSON.stringify([...highlights]));
  for(const fragment of spread.querySelectorAll('[data-verse="'+key+'"]'))fragment.classList.toggle('is-marked',enabled);
  $('hint').textContent=library[v.b].name+' '+(v.c+1)+':'+(v.v+1)+(enabled?' grifado.':' sem grifo.');
 }
 async function load(){
  activeLoad?.abort();
  const controller=new AbortController();activeLoad=controller;
  const timer=setTimeout(()=>controller.abort(),20000);
  $('retry').hidden=true;$('loadStatus').textContent='Carregando a Bíblia…';
  try{
   const opts={signal:controller.signal};
   const get=async(url,kind)=>{const r=await fetch(url,opts);if(!r.ok)throw Error(String(r.status));return r[kind]();};
   const [data,map]=await Promise.all([get(source,'json'),get('biblia-assets/arc-linhas.bin','arrayBuffer')]);
   index(data,new Uint8Array(map));
   const groups=['Antigo Testamento','Novo Testamento'].map(label=>Object.assign(document.createElement('optgroup'),{label}));
   library.forEach((b,i)=>groups[i<39?0:1].append(new Option(b.name,String(i))));
   books.replaceChildren(...groups);
   ribbon=read(prefix+'fita');
   go(lookup(location.hash.slice(1))||lookup(read(prefix+'pos'))||lookup(read(oldKey))||lookup('pagina-1'));
   for(const id of ['tools','navigation','readingStage','readingTools','hint'])$(id).hidden=false;
   $('message').hidden=true;resize();
   if(forcedWide)requestAnimationFrame(showFullBook);
  }catch(error){
   if(activeLoad!==controller)return;
   console.warn('Scriptura: falha ao carregar a edição ARC.',error);
   $('loadStatus').textContent='Não foi possível abrir a Bíblia. Confira a conexão e tente novamente.';
   $('retry').hidden=false;
  }finally{clearTimeout(timer);}
 }
 books.addEventListener('change',()=>syncChapters());
 chapters.addEventListener('change',()=>syncVerses());
 $('jump').addEventListener('submit',e=>{
  e.preventDefault();const v=selected();clean();go(lookup(v.key));if(markMode)toggleHighlight(v.key);
 });
 $('pageForm').addEventListener('submit',e=>{
  e.preventDefault();const target=lookup('pagina-'+$('pageInput').valueAsNumber);if(target){clean();go(target);}
 });
 $('previous').addEventListener('click',()=>flip(-1));
 $('next').addEventListener('click',()=>flip(1));
 $('retry').addEventListener('click',load);
 $('rotate').addEventListener('click',()=>sideMode(!forcedWide));
 $('wideExit').addEventListener('click',()=>sideMode(false));
 $('mark').addEventListener('click',()=>{
  clean();ribbon=$('mark').getAttribute('aria-pressed')==='true'?'':anchor;
  save(prefix+'fita',ribbon);draw();syncRibbon();
 });
 $('recall').addEventListener('click',()=>{const target=lookup(ribbon);if(target){clean();go(target);}});
 $('highlight').addEventListener('click',()=>{
  clean();markMode=!markMode;
  $('highlight').setAttribute('aria-pressed',String(markMode));
  $('highlight').textContent=markMode?'Concluir grifos':'Grifar versículo';
  book.classList.toggle('grifando',markMode);$('hint').textContent=markMode?verseHint:(singleMode()?'Deslize para os lados para ler a próxima coluna ou voltar.':idleHint);
 });
 spread.addEventListener('click',e=>{
  const word=e.target.closest('[data-verse]');
  if(markMode&&word&&Date.now()-lastSwipe>350&&!getSelection()?.toString())toggleHighlight(word.dataset.verse);
 });
 window.addEventListener('hashchange',()=>{if(total){const dest=lookup(location.hash.slice(1));if(dest){clean();go(dest);}}});
 window.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&forcedWide){sideMode(false);return;}
  if(e.altKey||e.ctrlKey||e.metaKey||e.shiftKey||e.target.closest?.('select,input,textarea,[contenteditable]'))return;
  if(total&&(e.key==='ArrowLeft'||e.key==='ArrowRight')){e.preventDefault();flip(e.key==='ArrowRight'?1:-1);}
 });
 portrait.addEventListener('change',()=>{
  clean();syncMode();
  if(forcedWide)requestAnimationFrame(showFullBook);
 });
 // Swipes follow the book's reading axis, including when the frame is rotated.
 function delta(t){
  const x=t.clientX-swipe.x,y=t.clientY-swipe.y;
  return swipe.rotated?[y,-x]:[x,y];
 }
 well.addEventListener('touchstart',e=>{
  swipe=null;
  if(e.touches.length===1){
   const t=e.touches[0];swipe={id:t.identifier,x:t.clientX,y:t.clientY,rotated:forcedWide&&portrait.matches,axis:null};
  }
 },{passive:true});
 well.addEventListener('touchmove',e=>{
  if(!swipe||e.touches.length!==1){swipe=null;return;}
  const [along,across]=delta(e.touches[0]);
  if(!swipe.axis&&Math.hypot(along,across)>10)swipe.axis=Math.abs(along)>1.4*Math.abs(across)?'turn':'scroll';
  if(swipe.axis==='turn'&&(swipe.rotated||singleMode())&&e.cancelable)e.preventDefault();
 },{passive:false});
 well.addEventListener('touchend',e=>{
  if(!swipe)return;
  const t=[...e.changedTouches].find(t=>t.identifier===swipe.id);
  if(t){
   const [along,across]=delta(t);
   if(swipe.axis!=='scroll'&&Math.abs(along)>52&&Math.abs(along)>1.65*Math.abs(across)){
    lastSwipe=Date.now();flip(along<0?1:-1);
   }
  }
  swipe=null;
 },{passive:true});
 well.addEventListener('touchcancel',()=>{swipe=null;},{passive:true});
 syncMode();
 load();
})();
