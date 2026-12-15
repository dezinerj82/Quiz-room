/* PP shared planner, adapted from the pinned Wallet Room source. No private project data is bundled. */
(() => {
"use strict";
const mainPage=document.getElementById("main-page"),walletContent=document.getElementById("planner-content"),gear=document.getElementById("adminSettings"),tab=document.getElementById("planner-tab"),quizPanel=document.getElementById("question-stage");
let saving=false,viewName="Quiz",generation=0,windowLayer=100;
const detailWindows=new Map(),elementFieldMeta=Object.create(null),elementPropertyGroups={};
let elementFieldsDraft=null;
const copyElementFields=raw=>raw&&typeof raw==="object"&&!Array.isArray(raw)?JSON.parse(JSON.stringify(raw)):{};
const registerElementFields=()=>{},safeElementValue=()=>false,syncInspectorValues=()=>{};
const showError=err=>themeAlert(err?.message||String(err));
const raiseWindow=win=>{win.style.zIndex=String(++windowLayer);};
const refreshDesignReferences=()=>{};
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const dayKey=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
const title=t=>'<h3><span class="marker">'+esc(t)+'</span></h3>';
const popupIcon=(name,size='var(--design-icon-size)',className='')=>'<svg viewBox="0 0 24 24" class="'+className+'" style="width:'+size+';height:'+size+';flex:none" fill="none" stroke="var(--design-icon)" stroke-width="var(--design-icon-stroke)" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+({edit:'<path d="m16 3 5 5L8 21H3v-5L16 3Zm-3 3 5 5"/>',merge:'<path d="M6 3v5a4 4 0 0 0 4 4h4a4 4 0 0 1 4 4v5M6 21v-5a4 4 0 0 1 4-4m4 5 4 4 4-4"/>',check:'<path d="m5 12 4 4L19 6"/>',clear:'<path d="m7 21-4-4 12-13 6 6L10 21H7Zm0-8 7 7M10 21h11"/>',extend:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18m-9 3v5m-2.5-2.5h5"/>',power:'<path d="M12 2v10M6 5a9 9 0 1 0 12 0"/>',wallet:'<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M21 10h-6a2 2 0 0 0 0 4h6M15 12h.01"/>',clearBill:'<path d="m3 5 2 2 3-4M11 5h10M3 12l2 2 3-4m3 2h10M3 19l2 2 3-4m3 2h10"/>',delete:'<path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/>',save:'<path d="M4 3h13l4 4v14H3V3zM7 3v7h10V3M7 21v-7h10v7"/>',close:'<path d="m6 6 12 12M18 6 6 18"/>',cancel:'<circle cx="12" cy="12" r="9"/><path d="m6 6 12 12"/>',folder:'<path d="M3 7V5h7l3 3h8v12H3z"/>',schedule:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18M8 14h2m4 0h2M8 17h2"/>',note:'<rect x="5" y="3" width="13" height="18" rx="1"/><path d="M3 7h4M3 12h4M3 17h4M10 8h5m-5 4h5m-5 4h3"/>',bell:'<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/>',star:'<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9Z" fill="'+(className==='main-selected'?'var(--design-blue)':'none')+'"/>',add:'<path d="M12 5v14M5 12h14"/>',restore:'<path d="M3 12a9 9 0 1 1 3 6.7M3 4v8h8"/>',popout:'<path d="M13 4h7v7M20 4l-9 9M10 5H4v15h15v-6"/>',pin:'<path d="M9 3h6l-1 3v5l4 4H6l4-4V6L9 3ZM12 15v7"/>',up:'<path d="m6 15 6-6 6 6"/>',down:'<path d="m6 9 6 6 6-6"/>',left:'<path d="m15 6-6 6 6 6"/>',right:'<path d="m9 6 6 6-6 6"/>',calendar:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18"/>',time:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l4 2"/>',view:'<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>'}[name]||'')+'</svg>';
const popupAction=(name,label,attrs='',type='button')=>'<button type="'+type+'" '+attrs+' data-popup-icon="'+name+'" aria-label="'+esc(label)+'" title="'+esc(label)+'" style="--button-bg:transparent;--action-padding:var(--compact-gap);--button-radius:var(--small-radius)">'+popupIcon(name)+'</button>';
const triangle=dir=>popupIcon(dir);
const directionButton=(dir,attr,label)=>'<button type="button" class="wallet-arrow" '+attr+' aria-label="'+label+'">'+triangle(dir)+'</button>';
const arrows='<div class="scroll-buttons">'+[-1,1].map(n=>'<button type="button" data-scroll="'+n+'" aria-label="'+(n<0?'Scroll up':'Scroll down')+'">'+triangle(n<0?'up':'down')+'</button>').join('')+'</div>';
function layoutPopup(win){
 const form=win.querySelector(':scope > .wallet-form');if(!form||win.classList.contains('admin-design-mirror')||form.querySelector(':scope > [data-popup-scroll-body]'))return;
 const body=document.createElement('div');body.className='wallet-form wallet-scroll';body.dataset.popupScrollBody='';
 const children=[...form.children],header=children[0]?.matches('.wallet-row')?children[0]:null,entry=form.matches('[data-entry-editor]'),name=entry&&children[1]?.matches('.wallet-row')?children[1]:null;
 const footer=children.find(el=>el.matches('.scroll-buttons'));
 for(const child of children)if(child!==header&&child!==name&&child!==footer)body.append(child);
 form.append(body);if(footer)form.append(footer);else form.insertAdjacentHTML('beforeend',arrows);
}
function scrollPopup(win,dir){win.querySelector('[data-popup-scroll-body]')?.scrollBy({top:Number(dir)*180,behavior:'smooth'});}
function positionDetail(win,left,top){
 const r=win.getBoundingClientRect(),w=document.documentElement.clientWidth,h=document.documentElement.clientHeight;
 Object.assign(win.style,{margin:'0',right:'auto',bottom:'auto',left:Math.max(0,Math.min(left,w-r.width))+'px',top:Math.max(0,Math.min(top,h-r.height))+'px'});
}
function closeDetailWindows(){for(const win of [...detailWindows.values()]){win.close();win.remove();}detailWindows.clear();}
function canStartPreviewDrag(win,e){
 if(e.button!==0)return false;
 const target=e.target,header=win.querySelector(':scope > .wallet-form > .wallet-row:first-child');
 if(target.closest('button,input,select,textarea,a,label,summary,canvas,[contenteditable],[data-note-history],[data-task-sort]'))return false;
 if(header&&header.contains(target))return true;
 if(win.querySelector('form:not(#clearMonthForm)'))return false;
 if(target.closest('.entry-row,.popup-data-row,.item-summary-fields,.note-history-content'))return false;
 if(target===win){
  const r=win.getBoundingClientRect();
  return e.clientX>=r.left+win.clientLeft&&e.clientX<r.left+win.clientLeft+win.clientWidth&&e.clientY>=r.top+win.clientTop&&e.clientY<r.top+win.clientTop+win.clientHeight;
 }
 return target.matches('.wallet-form,.wallet-actions,.item-summary-heading');
}
function installPopupDrag(win,move=(left,top)=>positionDetail(win,left,top)){
 let drag=null;
 const stop=()=>{drag=null;};
 win.addEventListener('pointerdown',e=>{
  raiseWindow(win);if(!canStartPreviewDrag(win,e))return;
  const r=win.getBoundingClientRect();
  drag={id:e.pointerId,x:e.clientX-r.left,y:e.clientY-r.top};
  try{win.setPointerCapture(e.pointerId);}catch{}e.preventDefault();
 });
 win.addEventListener('pointermove',e=>{
  if(!drag||drag.id!==e.pointerId)return;
  move(e.clientX-drag.x,e.clientY-drag.y);
 });
 for(const event of ['pointerup','pointercancel','lostpointercapture','close'])win.addEventListener(event,stop);
 return stop;
}
const dialogHead=(heading,deleteRef='',saveForm='')=>'<div class="wallet-row"><h2>'+esc(heading)+'</h2><div class="wallet-actions">'+(deleteRef?'<button type="button" data-delete="'+esc(deleteRef)+'" data-popup-icon="delete" aria-label="Delete" title="Delete" style="--button-bg:transparent;--action-padding:var(--compact-gap);--button-radius:var(--small-radius)">'+popupIcon('delete')+'</button>':'')+(saveForm?'<button type="submit" form="'+esc(saveForm)+'" data-save-entry data-popup-icon="save" aria-label="Save" title="Save" style="--button-bg:transparent;--action-padding:var(--compact-gap);--button-radius:var(--small-radius)">'+popupIcon('save')+'</button>':'')+'<button type="button" data-close data-popup-icon="close" aria-label="Close" title="Close" style="--button-bg:transparent;--action-padding:var(--compact-gap);--button-radius:var(--small-radius)">'+popupIcon('close')+'</button></div></div>';

let themedPopupQueue=Promise.resolve();
function themedPopup(kind,message,initial=''){
 const session=generation;
 const run=()=>new Promise(resolve=>{
  if(session!==generation){resolve(kind==='confirm'?false:null);return;}
  const win=document.createElement('dialog');win.className='wallet-dialog';win.dataset.themePopup='';win.setAttribute('aria-label',kind==='colour'?'Choose colour':kind==='prompt'?'Edit':kind==='confirm'?'Confirm':'Notice');
  const isColour=kind==='colour',isPrompt=kind==='prompt',isAlert=kind==='alert';
  const controls=isColour?'<div class="wallet-row" style="justify-content:center"><canvas width="180" height="180" aria-label="Colour wheel" style="width:min(180px,100%);height:auto;aspect-ratio:1;cursor:crosshair;touch-action:none"></canvas></div><label>Lightness<input type="range" min="0" max="100" step="1" data-colour-light style="accent-color:var(--design-icon);padding:0;border:0;background:transparent"></label><div class="wallet-row"><span data-colour-preview style="display:inline-block;width:var(--radius);height:var(--radius);border-radius:50%;border:1px solid var(--design-field-border);flex:none"></span><input data-colour-hex aria-label="Hex colour" type="text" maxlength="7" required pattern="#[0-9a-fA-F]{6}" value="'+esc(initial)+'"></div>':isPrompt?'<input data-theme-text type="text" aria-label="'+esc(message)+'" value="'+esc(initial)+'" autocomplete="off">':'';
  win.innerHTML='<form class="wallet-form">'+dialogHead(isColour?'Choose colour':isPrompt?'Edit':isAlert?'Notice':'Confirm')+'<p style="white-space:pre-wrap;overflow-wrap:anywhere">'+esc(message)+'</p>'+controls+'<div class="wallet-actions">'+popupAction(isPrompt?'save':'check',isAlert?'OK':isColour?'Apply':isPrompt?'Save':'Confirm','','submit')+'</div></form>';
  const form=win.querySelector('form'),cancel=()=>finish(kind==='confirm'?false:null);
  let done=false;function finish(value){if(done)return;done=true;win.close();win.remove();resolve(session===generation?value:kind==='confirm'?false:null);}
  win.querySelector('[data-close]').onclick=cancel;
  win.addEventListener('cancel',e=>{e.preventDefault();cancel();});
  win.addEventListener('close',()=>{if(!done)cancel();});
  win.addEventListener('click',e=>{if(e.target!==win)return;const r=win.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)cancel();});
  form.onsubmit=e=>{e.preventDefault();if(!form.reportValidity())return;finish(isColour?win.querySelector('[data-colour-hex]').value.toLowerCase():isPrompt?win.querySelector('[data-theme-text]').value:true);};
  mainPage.append(win);win.dataset.quizPlanner='';layoutPopup(win);win.querySelector('.scroll-buttons')?.remove();
  if(isColour){
   const canvas=win.querySelector('canvas'),ctx=canvas.getContext('2d'),light=win.querySelector('[data-colour-light]'),hex=win.querySelector('[data-colour-hex]'),preview=win.querySelector('[data-colour-preview]');
   let hue=0,sat=0,lum=.5;
   function decode(value){if(!/^#[0-9a-f]{6}$/i.test(value))return false;const [r,g,b]=[1,3,5].map(i=>parseInt(value.slice(i,i+2),16)/255),max=Math.max(r,g,b),min=Math.min(r,g,b),d=max-min;lum=(max+min)/2;sat=d?d/(1-Math.abs(2*lum-1)):0;hue=d?((max===r?(g-b)/d:max===g?(b-r)/d+2:(r-g)/d+4)*60+360)%360:0;return true;}
   function rgb(h,s,l){const c=(1-Math.abs(2*l-1))*s,x=c*(1-Math.abs(h/60%2-1)),m=l-c/2;return (h<60?[c,x,0]:h<120?[x,c,0]:h<180?[0,c,x]:h<240?[0,x,c]:h<300?[x,0,c]:[c,0,x]).map(v=>Math.round((v+m)*255));}
   function render(updateHex){const n=canvas.width,r=n/2,img=ctx.createImageData(n,n);for(let y=0;y<n;y++)for(let x=0;x<n;x++){const dx=x+.5-r,dy=y+.5-r,d=Math.hypot(dx,dy)/r;if(d>1)continue;const c=rgb((Math.atan2(dy,dx)*180/Math.PI+360)%360,d,lum),i=4*(y*n+x);img.data.set([...c,255],i);}ctx.putImageData(img,0,0);ctx.beginPath();ctx.arc(r+Math.cos(hue*Math.PI/180)*sat*(r-5),r+Math.sin(hue*Math.PI/180)*sat*(r-5),4,0,2*Math.PI);ctx.strokeStyle='#fff';ctx.lineWidth=2;ctx.stroke();ctx.strokeStyle='#333';ctx.lineWidth=1;ctx.stroke();if(updateHex)hex.value='#'+rgb(hue,sat,lum).map(v=>v.toString(16).padStart(2,'0')).join('');preview.style.backgroundColor=hex.value;light.value=Math.round(lum*100);}
   decode(initial);render(false);
   const pick=e=>{const b=canvas.getBoundingClientRect(),x=(e.clientX-b.left)/b.width*2-1,y=(e.clientY-b.top)/b.height*2-1;hue=(Math.atan2(y,x)*180/Math.PI+360)%360;sat=Math.min(1,Math.hypot(x,y));render(true);};
   canvas.addEventListener('pointerdown',e=>{canvas.setPointerCapture(e.pointerId);pick(e);});canvas.addEventListener('pointermove',e=>{if(canvas.hasPointerCapture(e.pointerId))pick(e);});
   light.addEventListener('input',()=>{lum=Number(light.value)/100;render(true);});hex.addEventListener('input',()=>{if(decode(hex.value))render(false);});
  }
  try{win.showModal();installPopupDrag(win);}catch{cancel();return;}
  if(isPrompt){const field=win.querySelector('[data-theme-text]');field.focus();field.select();}
 });
 const result=themedPopupQueue.then(run);themedPopupQueue=result.catch(()=>{});return result;
}
const themeAlert=message=>themedPopup('alert',message);
const themeConfirm=message=>themedPopup('confirm',message);
const themePrompt=(message,initial='')=>themedPopup('prompt',message,initial);

function hideFloating(p){if(p.matches(':popover-open'))p.hidePopover();p.hidden=true;}
function positionFloating(p,anchor){
 const r=anchor.getBoundingClientRect(),w=document.documentElement.clientWidth,h=document.documentElement.clientHeight;
 const scope=p.hasAttribute('data-scope-popup'),edge=8,gap=6;
 const calendar=!!p.querySelector('.wallet-date-grid'),style=getComputedStyle(p),normal=parseFloat(style.fontSize)||13,card=parseFloat(style.paddingLeft)||20,compact=parseFloat(style.getPropertyValue('--compact-gap'))||8;
 const calendarWidth=7*(normal+2*compact)+6*compact+2*card+2;
 const width=Math.min(Math.max(r.width,calendar?calendarWidth:scope?adminDesignNumeric('scope-min',200):adminDesignNumeric('picker-min',180)),Math.max(0,w-2*edge));
 const limit=Math.max(0,Math.min(adminDesignNumeric('picker-height',360),h-2*edge));
 p.style.width=width+'px';p.style.maxHeight=limit+'px';
 const ph=p.getBoundingClientRect().height,below=Math.max(0,h-r.bottom-edge-gap),above=Math.max(0,r.top-edge-gap);
 const down=below>=ph||below>=above;
 const actual=p.getBoundingClientRect(),top=down?r.bottom+gap:r.top-gap-actual.height;
 p.style.top=Math.max(edge,Math.min(h-edge-actual.height,top))+'px';p.style.left=Math.max(edge,Math.min(scope?r.right-actual.width:r.left,w-edge-actual.width))+'px';
}
function showFloating(p,anchor){
 p.hidden=false;p.setAttribute('popover','manual');
 if(typeof p.showPopover==='function'&&!p.matches(':popover-open'))p.showPopover();
 positionFloating(p,anchor);
}
function moveOrder(ids,id,target,after){
 const order=[...ids],from=order.indexOf(id),to=order.indexOf(target);
 if(from<0||to<0)throw Error('Item order changed.');
 if(from===to)return order;
 order.splice(from,1);order.splice(to-(from<to?1:0)+(after?1:0),0,id);
 return order;
}
let dragSource=null,dropTarget=null,dragPreview=null,dropAfter=false;
function clearDropMark(){if(dropTarget)dropTarget.classList.remove('drag-before','drag-after');dropTarget=null;}
function clearDragVisual(){clearDropMark();if(dragSource)dragSource.classList.remove('drag-source');dragSource=null;if(dragPreview)dragPreview.remove();dragPreview=null;}
function startDragVisual(e,el){
 clearDragVisual();dragSource=el;
 const r=el.getBoundingClientRect(),clone=el.cloneNode(true);
 clone.classList.add('drag-preview');clone.removeAttribute('draggable');clone.style.width=r.width+'px';clone.setAttribute('aria-hidden','true');
 (el.closest('dialog')||document.body).appendChild(clone);dragPreview=clone;
 e.dataTransfer.setDragImage(clone,Math.min(r.width-1,Math.max(0,e.clientX-r.left)),Math.min(r.height-1,Math.max(0,e.clientY-r.top)));
 requestAnimationFrame(()=>{if(dragPreview===clone){clone.remove();dragPreview=null;}if(dragSource===el)el.classList.add('drag-source');});
}
function markDrop(e,el){clearDropMark();if(!el||el===dragSource)return;const r=el.getBoundingClientRect();dropAfter=e.clientY>=r.top+r.height/2;dropTarget=el;el.classList.add(dropAfter?'drag-after':'drag-before');}
let adminSelectionExplicit=false;
let designAdminMode=false,designInspector=null,designInspectorTarget=null;
let adminData=null,adminId=null,adminLoading=null,adminError='',adminTaskId='admin',adminSelectedSub='',adminSelectedTodo='',adminScrollSide='list',adminDrafts=new Map();
const adminTitleDrafts=new Map(),adminTaskFolds=new Map(),adminSubFolds=new Map(),adminTodoFolds=new Map(),adminOpenComments=new Set(),adminCommentForms=new Set();
let adminNameClick=null;
const adminStates=['Pending','Complete','Cancel'];
const adminDesignGroups={"backup-todo-design-defaults-palette":[["teal","Text","colour","#194b59","--teal","",""],["paper","Page background","colour","#f4f6f5","--paper","",""],["white","Card background","colour","#ffffff","--white","",""],["orange","Buttons","colour","#d0f5df","--orange","",""],["button-outline","Button hover / selected","colour","#feffb3","--button-outline","",""],["extra-bill","Extra bill marker","colour","#feffb3","--extra-bill","","Calendar"],["secondary","Secondary","colour","#ebdbff","--design-secondary","",""],["tertiary","Tertiary","colour","#d0e1b9","--design-tertiary","",""],["cream","Notice background","colour","#f4f6f5","--cream","",""],["sage","Sage","colour","#f4f6f5","--sage","",""],["rose","Rose","colour","#f4f6f5","--rose","",""],["blue","Blue outline / underline","colour","#8aaab7","--design-blue","",""],["blue-marker","Blue title marker","colour","#bad9e5","--design-blue-marker","",""],["green","Green outline","colour","#9bb887","--design-green","",""],["green-marker","Green marker / main bill","colour","#d0e1b9","--design-green-marker","",""],["gold","Orange outline","colour","#d5a268","--design-gold","",""],["gold-marker","Orange marker","colour","#f3d29d","--design-gold-marker","",""],["pink","Pink outline","colour","#c88c9d","--design-pink","",""],["pink-marker","Pink marker","colour","#edc5d0","--design-pink-marker","",""],["purple","Lavender outline","colour","#ab96c6","--design-purple","","Calendar"],["lavender","Lavender marker","colour","#dbcaeb","--design-lavender","",""],["yellow","Yellow outline","colour","#c6ae59","--design-yellow","","Calendar"],["yellow-marker","Yellow marker","colour","#f2e2a3","--design-yellow-marker","","Calendar"],["hover","List hover / selection","colour","#feffb3","--design-hover","",""],["animation","Animation","colour","#76d6b8","--design-animation","",""],["paid","Inactive (cell)","colour","#c4c4c4","--design-paid","",""],["inactive-button-text","Inactive (button)","colour","#828282","--design-inactive-button-text","",""],["unpaid","Uncleared text","colour","#ff5c5c","--design-unpaid","","Records"],["focus","Focus outline","colour","#8aaab7","--design-focus","","Calendar"],["error","Error text","colour","#ff5c5c","--design-error","",""],["field-border","Field outline","colour","#d6d6d6","--design-field-border","",""],["grid","Grid color","colour","#ededed","--design-grid","","Calendar"],["past","Inactive (button)","colour","#d6d6d6","--design-past","",""],["inactive-cell","Inactive (cell)","colour","#fafafa","--design-inactive-cell","","Calendar"],["inactive-border","Inactive outline","colour","#d6d6d6","--design-inactive-border","","My Space"],["inactive-marker","Inactive marker","colour","#d6d6d6","--design-inactive-marker","","My Space"],["muted","Muted text","colour","#c4c4c4","--design-muted","",""],["neutral","Neutral surface","colour","#f4f6f5","--design-neutral","",""],["switch-off","Switch off","colour","#d6d6d6","--design-switch-off","","3 Months"],["grey-blue","Grey-blue","colour","#8aaab7","--design-grey-blue","",""],["progress","In progress pill","colour","#d6f4ff","--design-progress","",""],["pending","Pending pill","colour","#ebdbff","--design-pending","",""],["pending-text","Pending text","colour","#194b59","--design-pending-text","",""],["complete","Complete pill","colour","#d0f5df","--design-complete","",""],["complete-text","Complete text","colour","#194b59","--design-complete-text","",""],["cancelled","Cancelled pill","colour","#d6d6d6","--design-cancelled","",""],["cancelled-text","Cancelled text","colour","#828282","--design-cancelled-text","",""],["icon","Icon colour","colour","#8aaab7","--design-icon","",""],["balance-warning","Low balance colour","colour","#f29e9e","--design-balance-warning","",""],["timed","Timed event / active control","colour","#d0e1b9","--design-timed","","Calendar"],["group-color-2","Group 2","colour","#f3d29d","--design-group-2","",""],["group-color-3","Group 3","colour","#edc5d0","--design-group-3","",""],["group-color-4","Group 4","colour","#dbcaeb","--design-group-4","",""],["group-color-5","Group 5","colour","#f2e2a3","--design-group-5","",""],["group-color-6","Group 6","colour","#bad9e5","--design-group-6","",""]],"backup-todo-design-defaults-typography":[["font","Font family","select","default","--design-font","",[["default","Google Sans (current)"],["Arial","Arial"],["Verdana","Verdana"],["Tahoma","Tahoma"],["Trebuchet MS","Trebuchet MS"],["Georgia","Georgia"],["Times New Roman","Times New Roman"],["Courier New","Courier New"]]],["title","Heading 1","number",28,"--title","",8,40,1,""],["subtitle","Heading 2","number",20,"--subtitle","",8,40,1,""],["small-heading","Heading 3","number",16,"--small-heading","",8,40,1,""],["tertiary-font","Tertiary","number",14,"--design-tertiary-font","",8,40,1,"","px"],["tertiary-2-font","Tertiary 2","number",13,"--design-tertiary-2-font","",8,40,1,"","px"],["normal","Normal text","number",13,"--normal","",8,40,1,""],["small-text","Small text","number",11,"--small-text","",8,40,1,""],["picker-date","Date picker","number",11,"--picker-date-text","",8,40,1,""],["system-text","System text","number",11,"--system-text","",8,40,1,""],["task-font","Planner task","number",16,"--design-task-font","",8,40,1,""],["subtask-font","Planner subtask","number",16,"--design-subtask-font","",8,40,1,""],["todo-font","Planner to-do","number",13,"--design-todo-font","",8,40,1,""],["status-font","Planner status","number",11,"--design-status-font","",8,40,1,""],["google-mark-size","Google logo size","number",24,"--design-google-mark-size","",12,48,1,"","px"],["summary-weight","Summary text thickness","number",600,"--design-summary-weight","",100,900,100,"",""],["planner-bold-weight","Planner title thickness","number",600,"--design-planner-bold-weight","",100,900,100,"",""],["regular-weight","Normal weight","number",400,"--design-regular-weight","",100,900,100,"",""],["heading-weight","Title weight","number",600,"--design-heading-weight","",100,900,100,"",""],["google-mark-weight","Google logo","number",600,"--design-google-mark-weight","",100,900,100,"",""],["body-leading","Normal spacing","number",1,"--design-body-leading","",1,2.5,0.1,"",""],["title-leading","Page title spacing","number",1,"--design-title-leading","",1,2.5,0.1,"",""],["note-leading","Note spacing","number",2,"--design-note-leading","",1,2.5,0.1,"",""],["mobile-title","Title M","number",28,"--mobile-title","",8,40,1,""],["mobile-subtitle","Primary M","number",20,"--mobile-subtitle","",8,40,1,""],["mobile-small-heading","Secondary M","number",16,"--mobile-small-heading","",8,40,1,""],["mobile-tertiary-font","Tertiary M","number",14,"--mobile-tertiary-font","",8,40,1,"","px"],["mobile-tertiary-2-font","Tertiary 2 M","number",13,"--mobile-tertiary-2-font","",8,40,1,"","px"],["mobile-normal","Normal M","number",13,"--mobile-normal","",8,40,1,""],["mobile-small-text","Subtitle M","number",11,"--mobile-small-text","",8,40,1,""],["mobile-google-mark-size","Logo M","number",24,"--mobile-google-mark-size","",12,48,1,"","px"]],"backup-todo-design-defaults-shapes":[["card","Card padding","number",20,"--card","",0,48,1,""],["button-padding","Button side padding","number",10,"--button-padding","",0,48,1,""],["button-pad-y","Button top & bottom padding","number",2,"--design-button-pad-y","",0,48,1,"","px"],["nav-pad-y","Menu button top & bottom padding","number",2,"--design-nav-pad-y","",0,32,1,"","px"],["status-pad-y","Status pill top & bottom padding","number",2,"--design-status-pad-y","",0,48,1,"","px"],["pill","Status pill side padding","number",10,"--pill","",0,24,1,""],["field-padding","Field padding","number",16,"--field-padding","",0,48,1,""],["switch-inset","Space around switch circle","number",2,"--design-switch-inset","",0,8,0.5,"3 Months","px"],["login-pad-y","Sign-in button top & bottom padding","number",18,"--design-login-pad-y","",0,64,1,"","px"],["login-pad-x","Sign-in button left & right padding","number",28,"--design-login-pad-x","",0,64,1,"","px"],["row-padding","List row padding","number",8,"--row-padding","",0,48,1,""],["colour-swatch-pad","Colour picker inner padding","number",2,"--design-colour-swatch-pad","",0,8,0.5,"","px"],["login-gap","Login content gap","number",32,"--design-login-gap","",0,1200,1,"","px"],["login-actions-gap","Login action gap","number",10,"--design-login-actions-gap","",0,1200,1,"","px"],["login-icon-gap","Sign-in icon gap","number",18,"--design-login-icon-gap","",0,1200,1,"","px"],["gap","Default gap","number",16,"--gap","",0,48,1,""],["compact-gap","Small gap","number",10,"--compact-gap","",0,48,1,""],["icon-size","Action icon size","number",22,"--design-icon-size","",12,32,1,""],["arrow-width","Shared arrow width","number",18,"--design-arrow-width","",6,48,0.1,"","px"],["arrow-height","Shared arrow height","number",18,"--design-arrow-height","",6,48,0.1,"","px"],["calendar-bar-width","Timed event bar width","number",5,"--design-calendar-bar-width","",1,24,0.5,"Calendar","px"],["calendar-bar-height","Timed event bar height","number",1.15,"--design-calendar-bar-height","",0.2,3,0.05,"Calendar","em"],["switch-width","Payment switch width","number",23,"--design-switch-width","",20,60,1,"3 Months","px"],["switch-height","Payment switch height","number",13,"--design-switch-height","",12,36,1,"3 Months","px"],["switch-knob","Payment switch circle size","number",9,"--design-switch-knob","",6,30,1,"3 Months","px"],["login-width","Login maximum width","number",530,"--design-login-width","",0,1200,1,"","px"],["login-height","Login minimum height","number",390,"--design-login-height","",0,1200,1,"","px"],["login-button-height","Sign-in button minimum height","number",56,"--design-login-button-height","",0,1200,1,"","px"],["login-message-height","Sign-in message minimum height","number",16,"--design-login-message-height","",0,60,1,"","px"],["preview-min-width","Window width","number",400,"--design-preview-min-width","",240,1000,1,"","px"],["preview-max-height","Window height","number",500,"--design-preview-max-height","",160,1200,1,"","px"],["picker-min","Dropdown minimum width","number",180,"--design-picker-min","",100,600,1,"","px"],["picker-height","Dropdown maximum height","number",360,"--design-picker-height","",100,900,1,"","px"],["panel-heading-height","Panel heading minimum height","number",28,"--design-panel-heading-height","",16,64,1,"","px"],["comment-height","Comment typing area height","number",40,"--design-comment-height","",20,120,1,"","px"],["main-width","Page maximum width","number",1392,"--design-main-width","",960,2560,1,""],["main-height","Page maximum height","number",900,"--design-main-height","",640,1600,1,""],["workspace-height","Main working area height","number",672,"--design-workspace-height","",360,1400,1,""],["scope-min","Choice pop-up minimum width","number",200,"--design-scope-min","",100,600,1,"","px"],["radius","Card corner curve","number",24,"--radius","",0,48,1,""],["small-radius","Small control corner curve","number",5,"--small-radius","",0,24,1,""],["card-border","Card outline thickness","number",1,"--design-card-border","",0,6,0.5,"","px"],["icon-stroke","Icon line thickness","number",1.8,"--design-icon-stroke","",0.5,4,0.1,""],["underline-offset","Space below list name","number",0.3,"--design-underline-offset","",0,1,0.05,"","em"],["underline-thickness","List underline thickness","number",2,"--design-underline-thickness","",0.5,6,0.5,"","px"],["popup-shadow-y","Shadow distance below window","number",6,"--design-popup-shadow-y","",0,32,1,"","px"],["popup-shadow-blur","Shadow softness","number",24,"--design-popup-shadow-blur","",0,60,1,"","px"],["login-message-opacity","Sign-in message visibility","number",0.5,"--design-login-message-opacity","",0,1,0.05,"",""],["note-opacity","Note preview visibility","number",0.65,"--design-note-opacity","",0,1,0.05,"",""]],"backup-todo-design-defaults-numbers":[["date-locale","Date locale","select","en-US",null,"",[["en-MY","Malaysia (English)"],["ms-MY","Malaysia (Malay)"],["en-GB","United Kingdom"],["en-US","United States"],["ko-KR","Korea"],["ja-JP","Japan"],["zh-CN","China"],["de-DE","Germany"],["fr-FR","France"]],"Records"],["date-format","Date format","select","custom:YYYY-M-D",null,"",[["iso","YYYY-MM-DD"],["slash","YYYY/MM/DD"],["dmy","DD/MM/YYYY"],["mdy","MM/DD/YYYY"],["short","Locale short date"],["medium","Locale medium date"],["long","Locale long date"]],"Records"],["time-locale","Time locale","select","en-US",null,"",[["en-MY","Malaysia (English)"],["ms-MY","Malaysia (Malay)"],["en-GB","United Kingdom"],["en-US","United States"],["ko-KR","Korea"],["ja-JP","Japan"],["zh-CN","China"],["de-DE","Germany"],["fr-FR","France"]],"Calendar"],["time-format","Time format","select","24",null,"",[["12","12-hour (AM/PM)"],["24","24-hour (HH:mm)"],["locale","Locale default"]],"Calendar"]],"backup-todo-design-defaults-mobile":[["summary-mobile-pad-x","Mobile card horizontal padding","number",2,"--design-summary-mobile-pad-x","",0,48,1,"","px"],["summary-mobile-outer-pad","Mobile outer vertical padding","number",8,"--design-summary-mobile-outer-pad","",0,48,1,"","px"]],"backup-todo-design-defaults-shared":[["highlight-bleed","Horizontal bleed","number",0.65,"--design-marker-bleed","",0,0.8,0.01,"","em"],["highlight-vertical","B3 Vertical","number",0,"--design-highlight-vertical","",-3,6,0.5,"","px"],["mobile-card-radius","M2 Radius","number",24,"--mobile-card-radius","",0,48,1,"","px"],["mobile-card-padding","M3 Card padding","number",20,"--mobile-card-padding","",0,48,1,"","px"],["mobile-card-outline","M4 Outline","number",1,"--mobile-card-outline","",0,6,0.5,"","px"],["mobile-window-width","M5 Window width","number",300,"--mobile-window-width","",160,1000,1,"","px"],["mobile-window-height","M6 Window height","number",300,"--mobile-window-height","",160,1200,1,"","px"],["mobile-gap","M7 Main gap","number",16,"--mobile-gap","",0,48,1,"","px"],["mobile-compact-gap","M8 Small gap","number",8,"--mobile-compact-gap","",0,48,1,"","px"],["mobile-row-padding","M9 Row padding","number",5,"--mobile-row-padding","",0,48,1,"","px"],["mobile-toggle-width","M10 Toggle width","number",23,"--mobile-toggle-width","",20,60,1,"","px"],["mobile-toggle-height","M11 Toggle height","number",13,"--mobile-toggle-height","",12,36,1,"","px"],["mobile-toggle-circle","M12 Toggle circle","number",9,"--mobile-toggle-circle","",6,30,1,"","px"],["mobile-toggle-inset","M13 Toggle inset","number",2,"--mobile-toggle-inset","",0,8,0.5,"","px"],["field-style","T2 Field style","select","underlined",null,"",[["underlined","Underlined"],["boxed","Boxed"]],""],["note-min-lines","T3 Min lines","number",2,"--design-note-min-lines","",1,20,1,"",""],["note-max-lines","T3 Max lines","number",5,"--design-note-max-lines","",1,30,1,"",""],["icon-gap","I1 Gap","number",10,"--design-icon-gap","",0,32,1,"","px"],["icon-padding","I1 Padding","number",10,"--design-icon-padding","",0,24,1,"","px"]]};
const editableSharedSections=[["Button & highlight",[["Horizontal bleed","highlight-bleed"],["B1 Shape",null,"Rounded ends"],["B1 Anchor",null,"Text, unclipped"],["B3 Vertical","highlight-vertical"],["Highlight padding",null,"0px"],["B5 Bar marker","calendar-bar-width"],["B6 Underline","underline-thickness"],["Underline gap","underline-offset"]]],["Card",[["C1 Radius","radius"],["C2 Padding","card"],["C3 Outline","card-border"],["M1 Padding","summary-mobile-outer-pad"],["M2 Radius","mobile-card-radius"],["M3 Card padding","mobile-card-padding"],["M4 Outline","mobile-card-outline"],["M5 Window width","mobile-window-width"],["M6 Window height","mobile-window-height"],["M14 Summary padding","summary-mobile-pad-x"],["Window width","preview-min-width"],["Window height","preview-max-height"]]],["Gap",[["G1","gap"],["G3","compact-gap"],["Row padding","row-padding"],["M7 Main gap","mobile-gap"],["M8 Small gap","mobile-compact-gap"],["M9 Row padding","mobile-row-padding"]]],["Text field",[["T2 Field style","field-style"],["T3 Min lines","note-min-lines"],["T3 Max lines","note-max-lines"]]],["Icon",[["I1 Size","icon-size"],["I1 Gap","icon-gap"],["I1 Padding","icon-padding"],["I2 Stroke","icon-stroke"]]],["Toggle",[["Width","switch-width"],["Height","switch-height"],["Circle","switch-knob"],["Inset","switch-inset"],["M10 Toggle width","mobile-toggle-width"],["M11 Toggle height","mobile-toggle-height"],["M12 Toggle circle","mobile-toggle-circle"],["M13 Toggle inset","mobile-toggle-inset"]]]];
const editableSharedKeys=new Set(["highlight-bleed","highlight-vertical","calendar-bar-width","underline-thickness","underline-offset","radius","card","card-border","summary-mobile-outer-pad","mobile-card-radius","mobile-card-padding","mobile-card-outline","mobile-window-width","mobile-window-height","summary-mobile-pad-x","preview-min-width","preview-max-height","gap","compact-gap","row-padding","mobile-gap","mobile-compact-gap","mobile-row-padding","icon-size","icon-gap","icon-padding","icon-stroke","switch-width","switch-height","switch-knob","switch-inset","mobile-toggle-width","mobile-toggle-height","mobile-toggle-circle","mobile-toggle-inset","field-style","note-min-lines","note-max-lines"]);
const formerFixedSharedDefaults={"calendar-bar-width":5,"underline-thickness":2,"radius":24,"card":20,"card-border":1,"summary-mobile-outer-pad":8,"preview-min-width":400,"preview-max-height":500,"gap":16,"compact-gap":10,"row-padding":8,"icon-size":22,"icon-stroke":1.8,"switch-width":23,"switch-height":13,"switch-knob":9,"switch-inset":2,"admin-gap":16};
const adminDesignSections={"teal":"Text","paper":"Background","white":"Background","orange":"Background","button-outline":"Highlight","extra-bill":"Highlight","cream":"Background","sage":"Background","rose":"Background","blue":"Border & Line","blue-marker":"Highlight","green":"Border & Line","green-marker":"Highlight","gold":"Border & Line","gold-marker":"Highlight","pink":"Border & Line","pink-marker":"Highlight","purple":"Border & Line","lavender":"Highlight","yellow":"Border & Line","yellow-marker":"Highlight","clear":"Background","hover":"Highlight","paid":"Text","unpaid":"Text","focus":"Border & Line","error":"Text","field-border":"Border & Line","grid":"Border & Line","past-uncleared":"Text","past":"Highlight","inactive-cell":"Highlight","inactive-button-text":"Text","inactive-border":"Border & Line","inactive-marker":"Highlight","muted":"Text","neutral":"Background","switch-off":"Background","grey-blue":"Text","progress":"Highlight","pending":"Highlight","pending-text":"Text","complete":"Highlight","complete-text":"Text","cancelled":"Highlight","cancelled-text":"Text","icon":"Border & Line","timed":"Group color","tab-hover":"Highlight","balance-warning":"Text","balance-critical":"Text","font":"Font family","title":"Font size","subtitle":"Font size","small-heading":"Font size","normal":"Font size","small-text":"Font size","picker-date":"Font size","system-text":"Font size","task-font":"Font size","subtask-font":"Font size","todo-font":"Font size","status-font":"Font size","body-leading":"Paragraph spacing","title-leading":"Paragraph spacing","note-leading":"Paragraph spacing","regular-weight":"Font weight","summary-weight":"Font weight","heading-weight":"Font weight","planner-bold-weight":"Font weight","page":"Padding","card":"Padding","gap":"Gap","admin-gap":"Gap","compact-gap":"Gap","row-padding":"Padding","button-padding":"Padding","field-padding":"Padding","button-pad-y":"Padding","status-pad-y":"Padding","marker-pad-x":"Padding","amount-gap":"Gap","underline-offset":"Line & Thickness","calendar-underline-offset":"Line & Thickness","panel-heading-height":"Height & Width","nav-pad-y":"Padding","comment-height":"Height & Width","radius":"Corner curve","small-radius":"Corner curve","pill":"Padding","card-border":"Line & Thickness","underline-thickness":"Line & Thickness","main-width":"Height & Width","main-height":"Height & Width","workspace-height":"Height & Width","icon-size":"Height & Width","icon-stroke":"Line & Thickness","date-locale":"Format","date-format":"Format","time-locale":"Format","time-format":"Format","amount-format":"Format","account-symbol":"Format","currency-base":"Format","summary-count":"Column","month-desktop-name":"Column","month-desktop-amount":"Column","month-desktop-switch":"Column","calendar-grid":"Column","calendar-detail":"Column","calendar-cell-name":"Column","calendar-cell-amount":"Column","popup-first":"Column","popup-second":"Column","popup-third":"Column","space-columns":"Column","record-name":"Column","record-date":"Column","record-note":"Column","planner-status-column":"Column","arrow-width":"Height & Width","arrow-height":"Height & Width","calendar-grid-gap":"Gap","calendar-day-pad":"Padding","calendar-day-height":"Height & Width","login-width":"Height & Width","login-height":"Height & Width","login-gap":"Gap","login-button-height":"Height & Width","login-actions-gap":"Gap","login-icon-gap":"Gap","login-pad-y":"Padding","login-pad-x":"Padding","google-mark-size":"Font size","muted-opacity":"Opacity","note-opacity":"Opacity","login-message-height":"Height & Width","login-message-opacity":"Opacity","calendar-event-gap":"Gap","calendar-bar-width":"Height & Width","calendar-bar-height":"Height & Width","calendar-event-side-pad":"Padding","past-date-opacity":"Opacity","record-group-gap":"Gap","switch-width":"Height & Width","switch-height":"Height & Width","switch-knob":"Height & Width","switch-inset":"Padding","preview-min-width":"Height & Width","preview-max-width":"Height & Width","preview-max-height":"Height & Width","editor-width":"Height & Width","weekday-pad":"Padding","manual-month-pad-y":"Padding","manual-month-pad-x":"Padding","clear-paid-pad":"Padding","date-button-pad-x":"Padding","form-tab-pad-x":"Padding","general-popup-height":"Height & Width","checkbox-size":"Height & Width","checkbox-margin":"Padding","month-input-width":"Height & Width","bill-marker-column":"Column","popup-shadow-y":"Shadow","popup-shadow-blur":"Shadow","numeric-width":"Height & Width","colour-swatch-pad":"Padding","guide-max-width":"Height & Width","guide-outline":"Line & Thickness","guide-offset":"Line & Thickness","bill-marker-size":"Height & Width","bill-marker-radius":"Corner curve","reminder-width":"Height & Width","picker-min":"Height & Width","scope-min":"Height & Width","picker-height":"Height & Width","picker-field-width":"Height & Width","checkbox-left-margin":"Padding","lock-page":"Height & Width","lock-inner":"Padding","lock-planner-columns":"Column","lock-planner-right":"Height & Width","lock-summary-count":"Column","lock-month-count":"Column","lock-calendar-count":"Column","lock-trash-count":"Column","lock-trash-row":"Column","lock-schedule":"Column","lock-form-columns":"Column","lock-merge":"Column","lock-button-shape":"Corner curve","lock-field-icons":"Font size","lock-field-radius":"Corner curve","lock-privacy":"Height & Width","lock-guide-font":"Font size","lock-guide-shape":"Line & Thickness","lock-dropdown-arrow":"Line & Thickness","lock-viewport":"Height & Width","lock-drag":"Height & Width","lock-calendar-positions":"Height & Width","lock-picker-shadows":"Shadow","lock-picker-edge":"Padding","lock-field-outline":"Line & Thickness","lock-privacy-spaces":"Padding","lock-privacy-button":"Height & Width","summary-mobile-pad-x":"Format","summary-mobile-outer-pad":"Format","summary-mobile-label-y":"Format","summary-mobile-label-x":"Format","month-mobile-height":"Format","calendar-day-circle":"Format","calendar-dot":"Format","calendar-highlight-gap":"Format","group-color-2":"Group color","group-color-3":"Group color","group-color-4":"Group color","group-color-5":"Group color","group-color-6":"Group color","secondary":"Highlight","google-mark-weight":"Font weight","tertiary":"Highlight","tertiary-font":"Font size","mobile-title":"Font size","mobile-subtitle":"Font size","mobile-small-heading":"Font size","mobile-tertiary-font":"Font size","mobile-normal":"Font size","mobile-small-text":"Font size","mobile-google-mark-size":"Font size","tertiary-2-font":"Font size","mobile-tertiary-2-font":"Font size","highlight-bleed":"Button & highlight","highlight-vertical":"Button & highlight","mobile-card-radius":"Card","mobile-card-padding":"Card","mobile-card-outline":"Card","mobile-window-width":"Card","mobile-window-height":"Card","mobile-gap":"Gap","mobile-compact-gap":"Gap","mobile-row-padding":"Gap","mobile-toggle-width":"Toggle","mobile-toggle-height":"Toggle","mobile-toggle-circle":"Toggle","mobile-toggle-inset":"Toggle","field-style":"Text field","note-min-lines":"Text field","note-max-lines":"Text field","icon-gap":"Icon","icon-padding":"Icon","animation":"Highlight"};
const adminDesignSectionOrder={"backup-todo-design-defaults-palette":["Background","Text","Border & Line","Highlight","Group color"],"backup-todo-design-defaults-typography":["Font family","Font size","Font weight","Paragraph spacing"],"backup-todo-design-defaults-shapes":["Padding","Gap","Height & Width","Column","Corner curve","Line & Thickness","Shadow","Opacity"]};
const adminDesignExplanations={"teal":"The usual colour of words and numbers.","paper":"The colour behind the whole page and inside ordinary typing boxes.","white":"The colour inside the cards and pop-up windows.","orange":"The colour inside ordinary buttons.","button-outline":"The colour a button turns when you point at it or select it.","extra-bill":"The focus marker behind extra bills and the selected Calendar date.","cream":"The colour behind a message asking you to reconnect.","sage":"A reserved green colour, not used by a visible element yet.","rose":"A reserved pink colour, not used by a visible element yet.","blue":"The blue edges of ordinary cards and the lines under names.","blue-marker":"The blue highlight behind ordinary card titles, and the settings button.","green":"The green edge of Income and green cards.","green-marker":"The highlight behind Income and its normal amount, and Main bills.","gold":"The orange edge of Available and other orange cards.","gold-marker":"The highlight behind Available and its normal amount.","pink":"The pink edges of the Isaac card and other pink cards.","pink-marker":"The highlight behind Isaac’s name and the normal balance amount.","purple":"The lavender edges of Rainny day and pop-up windows.","lavender":"The highlight behind Rainny day’s name and normal balance amount, and purple cards.","yellow":"The yellow edges of the IOU card and other yellow cards.","yellow-marker":"The highlight behind IOU and its normal amount, and other yellow markers.","clear":"The colour inside the Clear Bill button.","hover":"The colour behind a list name when you point at it or select it.","paid":"The text colour of inactive cells, cleared bills and inactive list names.","unpaid":"The colour of bills that are overdue and not cleared.","focus":"The colour used to show which control is active.","error":"The colour of error messages.","field-border":"The colour around typing and selection boxes.","grid":"The colour of the lines between Calendar days.","past":"The highlight behind inactive buttons and linked status pills.","inactive-cell":"The background of inactive Calendar cells.","inactive-button-text":"The text colour of inactive buttons and linked status pills.","inactive-border":"The colour around inactive cards.","inactive-marker":"The colour behind inactive card titles.","muted":"The colour of less important words.","neutral":"The pale colour behind small information labels.","switch-off":"The colour of the payment switch when it is off.","grey-blue":"The colour of small deduction details and note dates.","progress":"The colour inside an In progress pill.","pending":"The colour inside a Pending pill.","pending-text":"The colour of the word Pending.","complete":"The colour inside a Complete pill.","complete-text":"The colour of the word Complete.","cancelled":"The colour inside a Cancelled pill.","cancelled-text":"The colour of the word Cancelled.","icon":"The colour of the little action icons.","timed":"The colour of calendar bars and dots, weekday ticks and the line showing where a dragged item will land.","tab-hover":"The colour behind a form tab when you point at it.","balance-warning":"The colour of the Available amount when it is low.","balance-critical":"The colour of the Available amount when it is very low.","font":"The shape and style of the letters on the website.","title":"How big the Wallet Room title is.","subtitle":"How big the card titles, pop-up titles and summary amounts are.","small-heading":"How big smaller titles are, such as Records group names and Google sign-in.","normal":"How big the everyday words in buttons, lists, forms and notes are.","small-text":"How big the smaller words are, such as Calendar dates and little notes.","picker-date":"How big the numbers inside the date picker are.","system-text":"How big the sign-in messages and comment dates are.","task-font":"How big the task names in the planner are.","subtask-font":"How big the subtask names and note titles are.","todo-font":"How big the to-do names are.","status-font":"How big the words inside the status pills are.","body-leading":"The space between one line of ordinary writing and the next.","title-leading":"The space between lines of a long page title.","note-leading":"The space between lines of writing in planner notes.","regular-weight":"Weight of Normal and Subtitle text.","summary-weight":"How thin or thick the summary numbers look.","heading-weight":"Weight of Title, Primary, Secondary, Tertiary and Google logo.","planner-bold-weight":"How thin or thick the planner titles look.","page":"The empty space around the page, inside the browser. Extra space on a wide screen comes from the page being centred.","card":"The empty space between a card's edge and the things inside it.","gap":"The empty space between cards, buttons and other things.","admin-gap":"The space between the planner columns and sections.","compact-gap":"The little space between things that sit close together.","row-padding":"The empty space inside a list row.","button-padding":"The space on the left and right of the words inside a button.","field-padding":"The space between the edge of a typing box and what is inside it.","button-pad-y":"The space above and below the words inside a button.","status-pad-y":"The space above and below the words inside a status pill.","marker-pad-x":"The extra space on both sides of a highlighted title.","amount-gap":"The space between RM and the amount next to it.","underline-offset":"The space between a name in a list and the line beneath it.","calendar-underline-offset":"The space between a bill name in Calendar and the line beneath it.","panel-heading-height":"The smallest height of the strip containing a card title.","nav-pad-y":"The space above and below the words inside menu buttons, such as Calendar and Records.","comment-height":"How tall the box for typing a new comment is.","radius":"How round the four corners of a card are.","small-radius":"How round the corners of small controls are.","pill":"The space on the left and right of the word inside a status pill.","card-border":"How thick the line around a card is.","underline-thickness":"How thick the line under a list name is.","main-width":"The widest the whole website can be.","main-height":"The tallest the whole website can be.","workspace-height":"The height of the main area under the menu.","icon-size":"Size of the ordinary icons. Smaller field and action icons scale with this size.","icon-stroke":"How thick the lines drawing the little icons are.","date-locale":"Adjust date locale.","date-format":"The order and appearance of the day, month and year.","time-locale":"Adjust time locale.","time-format":"The way hours and minutes are written.","amount-format":"How many numbers appear after the decimal point in an amount.","account-symbol":"The letters or symbol beside a money amount.","currency-base":"Existing base currency. MYR only; currency conversion is on hold.","summary-count":"Five summary cards stay at the top.","month-desktop-name":"How much of a monthly list row belongs to the bill name.","month-desktop-amount":"How much of a monthly list row belongs to the amount.","month-desktop-switch":"How much of a monthly list row belongs to the payment switch.","calendar-grid":"How much room the month calendar gets on the left.","calendar-detail":"How much room the selected day's details get on the right.","calendar-cell-name":"How much room the bill name gets inside a Calendar day.","calendar-cell-amount":"How much room the amount gets inside a Calendar day.","popup-first":"How much room the first column of a bill preview gets.","popup-second":"How much room the second column of a bill preview gets.","popup-third":"How much room the third column of a bill preview gets.","space-columns":"How many project cards sit next to each other in My Space.","record-name":"How much room the bill name gets in Records.","record-date":"How much room each date gets in Records.","record-note":"How much room the note gets in Records.","planner-status-column":"How much room the status pills get in the planner list.","arrow-width":"How wide the up and down arrow pictures are.","arrow-height":"How tall the up and down arrow pictures are.","calendar-grid-gap":"The space between the little boxes for Calendar days.","calendar-day-pad":"The empty space between a Calendar day's edge and the date or bills inside it.","calendar-day-height":"The smallest height of a Calendar day box.","login-width":"The widest the sign-in area can be.","login-height":"The smallest height of the sign-in area.","login-gap":"The space between the things inside the sign-in area.","login-button-height":"The smallest height of the Google sign-in button.","login-actions-gap":"The space between the sign-in actions.","login-icon-gap":"The space between the Google logo and the words beside it.","login-pad-y":"The space above and below the words inside the sign-in button.","login-pad-x":"The space on the left and right inside the sign-in button.","google-mark-size":"How big the Google logo on the sign-in button is.","muted-opacity":"How clearly little information messages can be seen.","note-opacity":"How clearly the small note previews can be seen.","login-message-height":"The smallest height of the space for sign-in messages.","login-message-opacity":"How clearly the sign-in messages can be seen.","calendar-event-gap":"The space between bill names inside a Calendar day.","calendar-bar-width":"How wide the little coloured mark beside a timed bill is.","calendar-bar-height":"How tall the little coloured mark beside a timed bill is.","calendar-event-side-pad":"The empty space on either side of a bill name inside Calendar.","past-date-opacity":"How clearly the numbers of past Calendar days can be seen.","record-group-gap":"The space between one bill group in Records and the next.","switch-width":"How wide the payment switch is.","switch-height":"How tall the payment switch is.","switch-knob":"How big the moving circle inside the payment switch is.","switch-inset":"The empty space between the moving circle and the edge of the payment switch.","preview-min-width":"The smallest width of a bill preview window, when there is room.","preview-max-width":"The widest a bill preview window can be.","preview-max-height":"The tallest a bill preview window can be.","editor-width":"The usual width of the window where you edit a bill.","weekday-pad":"The empty space on either side of a number in a weekday price box.","manual-month-pad-y":"The space above and below the month typed into a date picker.","manual-month-pad-x":"The space on either side of the month typed into a date picker.","clear-paid-pad":"The space above and below the paid label in Clear Bill.","date-button-pad-x":"The space on either side of the date button.","form-tab-pad-x":"The space on either side of the words Basic, Advance, Service and Contract.","general-popup-height":"The tallest an ordinary pop-up window can be.","checkbox-size":"How big a small tick box is.","checkbox-margin":"The empty space around a tick box.","month-input-width":"How wide the box for typing a month is.","bill-marker-column":"How much room the little coloured square gets in a bill preview.","popup-shadow-y":"How far the shadow sits below a pop-up window.","popup-shadow-blur":"How soft or sharp the shadow edge looks.","numeric-width":"How wide the boxes for entering numbers in CSS Settings are.","colour-swatch-pad":"The empty space around the coloured circle in a colour picker.","guide-max-width":"The widest the yellow explanation bubble can be.","guide-outline":"How thick the dotted line around a highlighted item is.","guide-offset":"The space between an item and the dotted line around it.","bill-marker-size":"How big the little coloured square in a bill preview is.","bill-marker-radius":"How round the corners of that little coloured square are.","reminder-width":"The smallest width of the reminder window.","picker-min":"The smallest width of an open dropdown list.","scope-min":"The smallest width of the window for choosing which payments to change.","picker-height":"The most room an open dropdown can take from top to bottom before scrolling.","picker-field-width":"How wide the dropdown box in CSS Settings is.","checkbox-left-margin":"The empty space to the left of a tick box.","lock-page":"The whole website stays centred and fits the screen automatically.","lock-inner":"The invisible boxes inside cards have no extra empty space, background or edge.","lock-planner-columns":"The planner has three columns whose widths stay as agreed.","lock-planner-right":"The notes and comments keep their agreed places on the right.","lock-summary-count":"Five summary cards stay at the top.","lock-month-count":"Three monthly cards stay together.","lock-calendar-count":"A week always has seven days.","lock-trash-count":"Trash keeps its agreed number of sections.","lock-trash-row":"The name, date and Restore keep their places in Trash.","lock-schedule":"The date, amount and status keep their places in a payment schedule.","lock-form-columns":"The columns in the bill form keep their agreed positions.","lock-merge":"The comparison columns keep their agreed positions.","lock-button-shape":"Buttons and highlights stay fully rounded.","lock-field-icons":"The little pictures in date boxes and selection boxes keep their agreed shape.","lock-field-radius":"Typing boxes use the same corner curve as their inner spacing.","lock-privacy":"The public privacy page keeps its agreed appearance.","lock-guide-font":"The explanation bubble uses fixed lettering and is fully visible.","lock-guide-shape":"The explanation bubble and dotted outline keep their agreed shape.","lock-dropdown-arrow":"The little arrow in a dropdown keeps its agreed shape.","lock-viewport":"Pop-up windows fit inside the screen automatically.","lock-drag":"Windows can be moved without leaving the browser.","lock-calendar-positions":"Bill names and amounts keep their agreed places in Calendar.","lock-picker-shadows":"Dropdown windows keep their agreed shadow.","lock-picker-edge":"Dropdowns stay inside the edges of the browser.","lock-field-outline":"Typing boxes keep their agreed edge style.","lock-privacy-spaces":"The spaces on the privacy page stay as agreed.","lock-privacy-button":"The return button on the privacy page stays as agreed.","summary-mobile-pad-x":"Adjust mobile card horizontal padding.","summary-mobile-outer-pad":"Adjust mobile outer vertical padding.","summary-mobile-label-y":"Adjust mobile marker vertical padding.","summary-mobile-label-x":"Adjust mobile marker horizontal padding.","month-mobile-height":"Adjust the 3 months mobile card height.","calendar-day-circle":"Adjust selected date circle.","calendar-dot":"Adjust timed event dot.","calendar-highlight-gap":"Adjust the space between these items.","group-color-2":"A colour ready for us to link to a group.","group-color-3":"A colour ready for us to link to a group.","group-color-4":"A colour ready for us to link to a group.","group-color-5":"A colour ready for us to link to a group.","group-color-6":"A colour ready for us to link to a group.","secondary":"The highlight behind subtask and preview headings.","google-mark-weight":"How thin or thick the Google logo on the sign-in button looks.","tertiary":"The highlight behind headings inside a to-do's settings form.","tertiary-font":"The size of headings inside a to-do's settings form.","tertiary-2-font":"Size of navigation, mini card titles, to-do titles, pop-up subtitles and form tabs.","mobile-tertiary-2-font":"Mobile size of the same smaller headings.","field-style":"Choose the existing underlined or boxed field look. No new padding.","note-min-lines":"Smallest height of a growing note field, measured in lines.","note-max-lines":"Largest height of a growing note field, measured in lines.","icon-gap":"Space between adjacent icon buttons.","icon-padding":"Space around the icon inside each button.","animation":"The colour that fills the existing highlighter while an action is processing."};
const adminDesignHidden=new Set(['tab-hover','progress','date-locale','time-locale','lock-guide-font','guide-max-width','lock-guide-shape','preview-max-width','general-popup-height','editor-width','summary-mobile-outer-pad','calendar-dot','calendar-highlight-gap','summary-mobile-pad-x','lock-field-icons']);
const adminDesignLockedSizing=new Set(['preview-min-width','preview-max-height','calendar-bar-width','button-padding','button-pad-y']);
const adminDesignOriginalGroups={"teal":"backup-todo-design-defaults-palette","paper":"backup-todo-design-defaults-palette","white":"backup-todo-design-defaults-palette","orange":"backup-todo-design-defaults-palette","button-outline":"backup-todo-design-defaults-palette","extra-bill":"backup-todo-design-defaults-palette","cream":"backup-todo-design-defaults-palette","sage":"backup-todo-design-defaults-palette","rose":"backup-todo-design-defaults-palette","blue":"backup-todo-design-defaults-palette","blue-marker":"backup-todo-design-defaults-palette","green":"backup-todo-design-defaults-palette","green-marker":"backup-todo-design-defaults-palette","gold":"backup-todo-design-defaults-palette","gold-marker":"backup-todo-design-defaults-palette","pink":"backup-todo-design-defaults-palette","pink-marker":"backup-todo-design-defaults-palette","purple":"backup-todo-design-defaults-palette","lavender":"backup-todo-design-defaults-palette","yellow":"backup-todo-design-defaults-palette","yellow-marker":"backup-todo-design-defaults-palette","clear":"backup-todo-design-defaults-palette","hover":"backup-todo-design-defaults-palette","paid":"backup-todo-design-defaults-palette","unpaid":"backup-todo-design-defaults-palette","focus":"backup-todo-design-defaults-palette","error":"backup-todo-design-defaults-palette","field-border":"backup-todo-design-defaults-palette","grid":"backup-todo-design-defaults-palette","past":"backup-todo-design-defaults-palette","inactive-cell":"backup-todo-design-defaults-palette","inactive-button-text":"backup-todo-design-defaults-palette","inactive-border":"backup-todo-design-defaults-palette","inactive-marker":"backup-todo-design-defaults-palette","muted":"backup-todo-design-defaults-palette","neutral":"backup-todo-design-defaults-palette","switch-off":"backup-todo-design-defaults-palette","grey-blue":"backup-todo-design-defaults-palette","progress":"backup-todo-design-defaults-palette","pending":"backup-todo-design-defaults-palette","pending-text":"backup-todo-design-defaults-palette","complete":"backup-todo-design-defaults-palette","complete-text":"backup-todo-design-defaults-palette","cancelled":"backup-todo-design-defaults-palette","cancelled-text":"backup-todo-design-defaults-palette","icon":"backup-todo-design-defaults-palette","timed":"backup-todo-design-defaults-palette","tab-hover":"backup-todo-design-defaults-palette","balance-warning":"backup-todo-design-defaults-palette","balance-critical":"backup-todo-design-defaults-palette","font":"backup-todo-design-defaults-typography","title":"backup-todo-design-defaults-typography","subtitle":"backup-todo-design-defaults-typography","small-heading":"backup-todo-design-defaults-typography","normal":"backup-todo-design-defaults-typography","small-text":"backup-todo-design-defaults-typography","picker-date":"backup-todo-design-defaults-typography","system-text":"backup-todo-design-defaults-typography","task-font":"backup-todo-design-defaults-typography","subtask-font":"backup-todo-design-defaults-typography","todo-font":"backup-todo-design-defaults-typography","status-font":"backup-todo-design-defaults-typography","body-leading":"backup-todo-design-defaults-typography","title-leading":"backup-todo-design-defaults-typography","note-leading":"backup-todo-design-defaults-typography","regular-weight":"backup-todo-design-defaults-typography","summary-weight":"backup-todo-design-defaults-typography","heading-weight":"backup-todo-design-defaults-typography","planner-bold-weight":"backup-todo-design-defaults-typography","page":"backup-todo-design-defaults-spacing","card":"backup-todo-design-defaults-spacing","gap":"backup-todo-design-defaults-spacing","admin-gap":"backup-todo-design-defaults-spacing","compact-gap":"backup-todo-design-defaults-spacing","row-padding":"backup-todo-design-defaults-spacing","button-padding":"backup-todo-design-defaults-spacing","field-padding":"backup-todo-design-defaults-spacing","button-pad-y":"backup-todo-design-defaults-spacing","status-pad-y":"backup-todo-design-defaults-spacing","marker-pad-x":"backup-todo-design-defaults-spacing","amount-gap":"backup-todo-design-defaults-spacing","underline-offset":"backup-todo-design-defaults-spacing","calendar-underline-offset":"backup-todo-design-defaults-spacing","panel-heading-height":"backup-todo-design-defaults-spacing","nav-pad-y":"backup-todo-design-defaults-spacing","comment-height":"backup-todo-design-defaults-spacing","radius":"backup-todo-design-defaults-shapes","small-radius":"backup-todo-design-defaults-shapes","pill":"backup-todo-design-defaults-shapes","card-border":"backup-todo-design-defaults-shapes","underline-thickness":"backup-todo-design-defaults-shapes","main-width":"backup-todo-design-frame-frame-size","main-height":"backup-todo-design-frame-frame-size","workspace-height":"backup-todo-design-frame-frame-size","icon-size":"backup-todo-design-defaults-icons","icon-stroke":"backup-todo-design-defaults-icons","date-locale":"backup-todo-design-defaults-numbers","date-format":"backup-todo-design-defaults-numbers","time-locale":"backup-todo-design-defaults-numbers","time-format":"backup-todo-design-defaults-numbers","amount-format":"backup-todo-design-defaults-numbers","account-symbol":"backup-todo-design-defaults-numbers","currency-base":"backup-todo-design-defaults-numbers","summary-count":"backup-todo-design-defaults-summary","month-desktop-name":"backup-todo-design-defaults-columns","month-desktop-amount":"backup-todo-design-defaults-columns","month-desktop-switch":"backup-todo-design-defaults-columns","calendar-grid":"backup-todo-design-defaults-columns","calendar-detail":"backup-todo-design-defaults-columns","calendar-cell-name":"backup-todo-design-defaults-columns","calendar-cell-amount":"backup-todo-design-defaults-columns","popup-first":"backup-todo-design-defaults-columns","popup-second":"backup-todo-design-defaults-columns","popup-third":"backup-todo-design-defaults-columns","space-columns":"backup-todo-design-defaults-columns","record-name":"backup-todo-design-defaults-columns","record-date":"backup-todo-design-defaults-columns","record-note":"backup-todo-design-defaults-columns","planner-status-column":"backup-todo-design-defaults-columns","arrow-width":"backup-todo-design-defaults-scroll","arrow-height":"backup-todo-design-defaults-scroll","calendar-grid-gap":"backup-todo-design-defaults-pages","calendar-day-pad":"backup-todo-design-defaults-pages","calendar-day-height":"backup-todo-design-defaults-pages","login-width":"backup-todo-design-defaults-pages","login-height":"backup-todo-design-defaults-pages","login-gap":"backup-todo-design-defaults-pages","login-button-height":"backup-todo-design-defaults-pages","login-actions-gap":"backup-todo-design-defaults-pages","login-icon-gap":"backup-todo-design-defaults-pages","login-pad-y":"backup-todo-design-defaults-pages","login-pad-x":"backup-todo-design-defaults-pages","google-mark-size":"backup-todo-design-defaults-pages","muted-opacity":"backup-todo-design-defaults-pages","note-opacity":"backup-todo-design-defaults-pages","login-message-height":"backup-todo-design-defaults-pages","login-message-opacity":"backup-todo-design-defaults-pages","calendar-event-gap":"backup-todo-design-defaults-pages","calendar-bar-width":"backup-todo-design-defaults-pages","calendar-bar-height":"backup-todo-design-defaults-pages","calendar-event-side-pad":"backup-todo-design-defaults-pages","past-date-opacity":"backup-todo-design-defaults-pages","record-group-gap":"backup-todo-design-defaults-pages","switch-width":"backup-todo-design-defaults-pages","switch-height":"backup-todo-design-defaults-pages","switch-knob":"backup-todo-design-defaults-pages","switch-inset":"backup-todo-design-defaults-pages","preview-min-width":"backup-todo-design-defaults-popups","preview-max-width":"backup-todo-design-defaults-popups","preview-max-height":"backup-todo-design-defaults-popups","editor-width":"backup-todo-design-defaults-popups","weekday-pad":"backup-todo-design-defaults-popups","manual-month-pad-y":"backup-todo-design-defaults-popups","manual-month-pad-x":"backup-todo-design-defaults-popups","clear-paid-pad":"backup-todo-design-defaults-popups","date-button-pad-x":"backup-todo-design-defaults-popups","form-tab-pad-x":"backup-todo-design-defaults-popups","general-popup-height":"backup-todo-design-defaults-popups","checkbox-size":"backup-todo-design-defaults-popups","checkbox-margin":"backup-todo-design-defaults-popups","month-input-width":"backup-todo-design-defaults-popups","bill-marker-column":"backup-todo-design-defaults-popups","popup-shadow-y":"backup-todo-design-defaults-popups","popup-shadow-blur":"backup-todo-design-defaults-popups","numeric-width":"backup-todo-design-defaults-popups","colour-swatch-pad":"backup-todo-design-defaults-popups","guide-max-width":"backup-todo-design-defaults-popups","guide-outline":"backup-todo-design-defaults-popups","guide-offset":"backup-todo-design-defaults-popups","bill-marker-size":"backup-todo-design-defaults-popups","bill-marker-radius":"backup-todo-design-defaults-popups","reminder-width":"backup-todo-design-defaults-popups","picker-min":"backup-todo-design-defaults-popups","scope-min":"backup-todo-design-defaults-popups","picker-height":"backup-todo-design-defaults-popups","picker-field-width":"backup-todo-design-defaults-popups","checkbox-left-margin":"backup-todo-design-defaults-popups","lock-page":"backup-todo-design-defaults-locked","lock-inner":"backup-todo-design-defaults-locked","lock-planner-columns":"backup-todo-design-defaults-locked","lock-planner-right":"backup-todo-design-defaults-locked","lock-summary-count":"backup-todo-design-defaults-locked","lock-month-count":"backup-todo-design-defaults-locked","lock-calendar-count":"backup-todo-design-defaults-locked","lock-trash-count":"backup-todo-design-defaults-locked","lock-trash-row":"backup-todo-design-defaults-locked","lock-schedule":"backup-todo-design-defaults-locked","lock-form-columns":"backup-todo-design-defaults-locked","lock-merge":"backup-todo-design-defaults-locked","lock-button-shape":"backup-todo-design-defaults-locked","lock-field-icons":"backup-todo-design-defaults-locked","lock-field-radius":"backup-todo-design-defaults-locked","lock-privacy":"backup-todo-design-defaults-locked","lock-guide-font":"backup-todo-design-defaults-locked","lock-guide-shape":"backup-todo-design-defaults-locked","lock-dropdown-arrow":"backup-todo-design-defaults-locked","lock-viewport":"backup-todo-design-defaults-locked","lock-drag":"backup-todo-design-defaults-locked","lock-calendar-positions":"backup-todo-design-defaults-locked","lock-picker-shadows":"backup-todo-design-defaults-locked","lock-picker-edge":"backup-todo-design-defaults-locked","lock-field-outline":"backup-todo-design-defaults-locked","lock-privacy-spaces":"backup-todo-design-defaults-locked","lock-privacy-button":"backup-todo-design-defaults-locked","summary-mobile-pad-x":"backup-todo-design-defaults-mobile","summary-mobile-outer-pad":"backup-todo-design-defaults-mobile","summary-mobile-label-y":"backup-todo-design-defaults-mobile","summary-mobile-label-x":"backup-todo-design-defaults-mobile","month-mobile-height":"backup-todo-design-defaults-mobile","calendar-day-circle":"backup-todo-design-defaults-mobile","calendar-dot":"backup-todo-design-defaults-mobile","calendar-highlight-gap":"backup-todo-design-defaults-mobile","group-color-2":"backup-todo-design-defaults-group-colours","group-color-3":"backup-todo-design-defaults-group-colours","group-color-4":"backup-todo-design-defaults-group-colours","group-color-5":"backup-todo-design-defaults-group-colours","group-color-6":"backup-todo-design-defaults-group-colours","secondary":"backup-todo-design-defaults-palette","google-mark-weight":"backup-todo-design-defaults-typography","tertiary":"backup-todo-design-defaults-palette","tertiary-font":"backup-todo-design-defaults-typography","mobile-title":"backup-todo-design-defaults-typography","mobile-subtitle":"backup-todo-design-defaults-typography","mobile-small-heading":"backup-todo-design-defaults-typography","mobile-tertiary-font":"backup-todo-design-defaults-typography","mobile-normal":"backup-todo-design-defaults-typography","mobile-small-text":"backup-todo-design-defaults-typography","mobile-google-mark-size":"backup-todo-design-defaults-typography","tertiary-2-font":"backup-todo-design-defaults-typography","mobile-tertiary-2-font":"backup-todo-design-defaults-typography","icon-gap":"backup-todo-design-defaults-shared","icon-padding":"backup-todo-design-defaults-shared","animation":"backup-todo-design-defaults-palette"};
const adminDesignFields=Object.fromEntries(Object.values(adminDesignGroups).flat().map(f=>[f[0],f]));
const adminDesignShortLabels={"page":"Main page","card":"Card","gap":"Default","admin-gap":"Planner","compact-gap":"Button","row-padding":"List row","button-padding":"Button (horizontal)","field-padding":"Field","button-pad-y":"Button (vertical)","status-pad-y":"Status (vertical)","marker-pad-x":"Secondary title","amount-gap":"Amount","nav-pad-y":"Menu (vertical)","pill":"Status (horizontal)","calendar-grid-gap":"Calendar grid","calendar-day-pad":"Calendar day","login-gap":"Sign-in content","login-actions-gap":"Sign-in button","login-icon-gap":"Google logo","login-pad-y":"Sign-in (vertical)","login-pad-x":"Sign-in (horizontal)","calendar-event-gap":"Calendar event","calendar-event-side-pad":"Calendar event","record-group-gap":"Records groups","switch-inset":"Toggle button","weekday-pad":"Weekday (box)","manual-month-pad-y":"Month (vertical)","manual-month-pad-x":"Month (horizontal)","clear-paid-pad":"Paid label","date-button-pad-x":"Date button","form-tab-pad-x":"Form tab","checkbox-margin":"Weekday (Tick)","checkbox-left-margin":"Tick (left)","colour-swatch-pad":"Color picker","lock-inner":"Inner frames","lock-privacy-spaces":"Privacy page","lock-picker-edge":"Dropdown edge","radius":"Card","small-radius":"Small control","bill-marker-radius":"Bill marker","lock-field-radius":"Field","lock-button-shape":"Button / marker","card-border":"Card outline","underline-thickness":"List line","underline-offset":"List underline","calendar-underline-offset":"Bill underline","icon-stroke":"Icon stroke","guide-outline":"Guide outline","guide-offset":"Guide offset","lock-guide-shape":"Guide shape","lock-dropdown-arrow":"Dropdown arrow","lock-field-outline":"Field outline","popup-shadow-y":"Pop-up distance","popup-shadow-blur":"Pop-up softness","lock-picker-shadows":"Dropdown","muted-opacity":"Faint message","note-opacity":"Note preview","login-message-opacity":"Sign-in message","past-date-opacity":"Past date","summary-count":"Summary card","lock-summary-count":"Summary card","lock-planner-columns":"Planner","lock-month-count":"3 Months","lock-calendar-count":"Calendar week","lock-trash-count":"Trash sections","lock-trash-row":"Trash row","lock-schedule":"Payment schedule","lock-form-columns":"Bill / service","lock-merge":"Merge comparison","space-columns":"My Space","record-name":"Records name","record-date":"Records date","record-note":"Records note","planner-status-column":"Planner status","bill-marker-column":"Bill marker","lock-page":"Page frame","lock-planner-right":"Preview / comments","lock-viewport":"Pop-up screen limit","lock-drag":"Window movement","lock-calendar-positions":"Calendar layout","lock-privacy":"Privacy page","lock-privacy-button":"Privacy return button","lock-field-icons":"Field icons","lock-guide-font":"Guide label","google-mark-size":"Logo","regular-weight":"Normal","heading-weight":"Title","summary-weight":"Summary","planner-bold-weight":"Planner title","body-leading":"Normal","title-leading":"Page title","note-leading":"Note","font":"Font family","date-format":"Date","time-format":"Time","account-symbol":"Symbol","currency-base":"Currency","secondary":"Secondary","google-mark-weight":"Google logo","tertiary":"Tertiary","tertiary-font":"Tertiary","unpaid":"Warning","paid":"Inactive (cell)","inactive-button-text":"Inactive (button)","teal":"Active","icon":"Main","extra-bill":"Focus","green-marker":"Group 1","past":"Inactive (button)","inactive-cell":"Inactive (cell)","balance-warning":"Soft warning","blue-marker":"Primary","timed":"Group 1","green":"Group 1","gold":"Group 2","pink":"Group 3","purple":"Group 4","yellow":"Group 5","paper":"Page","white":"Card","gold-marker":"Group 2","pink-marker":"Group 3","lavender":"Group 4","yellow-marker":"Group 5","pending":"Pending","complete":"Complete","tab-hover":"Focus tab","title":"Title","subtitle":"Primary","small-heading":"Secondary","normal":"Normal","small-text":"Subtitle","icon-size":"Icon","bill-marker-size":"Preview bill box","button-outline":"Button focus","cream":"Notice","blue":"Main outline","hover":"List focus","focus":"Field focus","error":"Error","muted":"Faint text","neutral":"Neutral","grey-blue":"Support text","balance-critical":"Critical warning","cancelled":"Cancel","cancelled-text":"Cancel text","group-color-2":"Group 2","group-color-3":"Group 3","group-color-4":"Group 4","group-color-5":"Group 5","group-color-6":"Group 6","arrow-width":"Arrow width","arrow-height":"Arrow height","calendar-day-height":"Calendar day","calendar-bar-width":"Event bar width","calendar-bar-height":"Event bar height","month-input-width":"Month field width","switch-width":"Toggle width","switch-height":"Toggle height","login-width":"Login max width","login-height":"Login min height","login-button-height":"Sign-in min height","login-message-height":"Message min height","preview-min-width":"Preview min width","preview-max-width":"Preview max width","preview-max-height":"Preview max height","picker-min":"Dropdown min width","picker-height":"Dropdown max height","picker-field-width":"CSS dropdown","guide-max-width":"Guide max width","panel-heading-height":"Heading min height","comment-height":"Comment box","main-width":"Page max width","main-height":"Page max height","workspace-height":"Working area","general-popup-height":"Pop-up max height","numeric-width":"CSS number field","reminder-width":"Reminder min width","scope-min":"Choice min width","calendar-grid":"Calendar month","calendar-detail":"Calendar detail","calendar-cell-name":"Day event name","calendar-cell-amount":"Day event amount","month-desktop-name":"Month list name","month-desktop-amount":"Month list amount","month-desktop-switch":"Month list toggle","popup-first":"Preview first","popup-second":"Preview second","popup-third":"Preview third","summary-mobile-pad-x":"Card (horizontal)","summary-mobile-outer-pad":"Outer (vertical)","summary-mobile-label-y":"Marker (vertical)","summary-mobile-label-x":"Marker (horizontal)","month-mobile-height":"Month card height","calendar-day-circle":"Selected date","calendar-dot":"Timed dot","calendar-highlight-gap":"Marker gap","switch-knob":"Payment button","checkbox-size":"Weekday (Tick)","tertiary-2-font":"Tertiary 2","mobile-tertiary-2-font":"Tertiary 2 M","field-style":"T2 Field style","note-min-lines":"T3 Min lines","note-max-lines":"T3 Max lines","icon-gap":"I1 Gap","icon-padding":"I1 Padding","animation":"Animation"};
function shortCssLabel(label){
 const text=String(label).trim(),words=text.split(/\s+/).filter(w=>w!=='/'&&w!=='&');
 if(words.length<=2)return text;
 const short={'Title / heading':'Title heading','In progress pill':'Progress pill','Event bar width':'Bar width','Event bar height':'Bar height','Month field width':'Month width','Preview bill box':'Bill box','Login max width':'Login width','Login min height':'Login height','Sign-in min height':'Sign-in height','Message min height':'Message height','Preview min width':'Preview minimum','Preview max width':'Preview maximum','Preview max height':'Preview height','Dropdown min width':'Dropdown minimum','Dropdown max height':'Dropdown height','Guide max width':'Guide width','Privacy return button':'Return button','Heading min height':'Heading height','Page max width':'Page width','Page max height':'Page height','Pop-up max height':'Pop-up height','CSS number field':'Number field','Reminder min width':'Reminder width','Pop-up screen limit':'Screen limit','Choice min width':'Choice width','Day event name':'Event name','Day event amount':'Event amount','Month list name':'Month name','Month list amount':'Month amount','Month list toggle':'Month toggle','Records min width':'Records width','Trash min width':'Trash width','Card min width':'Card width'};
 return short[text]||[words[0],words[words.length-1]].join(' ');
}
function adminDesignLabel(key,data=adminData){const label=data?.designSettings?.labels?.[key];if(typeof label==='string'&&label.trim()&&label!==adminDesignFields[key]?.[1]){const suffix=adminDesignSections[key]==='Padding'?/\s+padding$/i:adminDesignSections[key]==='Gap'?/\s+gap$/i:adminDesignSections[key]==='Corner curve'?/\s+(?:corner curve|radius)$/i:adminDesignSections[key]==='Font weight'?/\s+(?:weight|thickness)$/i:adminDesignSections[key]==='Paragraph spacing'?/\s+spacing$/i:null;return suffix?label.replace(suffix,''):label;}return shortCssLabel(key==='timed'?'Group 1':adminDesignShortLabels[key]||adminDesignFields[key]?.[1]||key);}
const adminDesignUnique=new Set(["inactive-cell","inactive-button-text","tertiary-font","tertiary","secondary","page","card","gap","compact-gap","row-padding","field-padding","login-icon-gap","login-pad-y","picker-min","scope-min","picker-height","picker-field-width","preview-min-width","preview-max-width","preview-max-height","general-popup-height","editor-width","switch-width","switch-height","switch-knob","switch-inset","balance-warning","unpaid","paid","extra-bill","blue-marker","green-marker","gold-marker","pink-marker","green","gold","pink","purple","yellow","white","paper","icon","past","teal","font","title","subtitle","small-heading","normal","small-text","heading-weight","regular-weight","body-leading","note-leading"]);
function adminDesignHelp(key){const members=designMembers(key);return (adminDesignExplanations[key]||adminDesignFields[key][1])+(members.length>1?' Also used for: '+members.slice(1).map(k=>adminDesignFields[k][1].toLowerCase()).join(', ')+'.':'');}
const adminDesignFontStacks={default:"'Google Sans',Arial,sans-serif",Arial:"Arial,sans-serif",Verdana:"Verdana,sans-serif",Tahoma:"Tahoma,sans-serif","Trebuchet MS":"'Trebuchet MS',sans-serif",Georgia:"Georgia,serif","Times New Roman":"'Times New Roman',serif","Courier New":"'Courier New',monospace"};
let adminDesignDraft=null,adminDesignBase=null,adminDesignReturn=null,adminDesignMergeDraft=null,adminDesignMergeUndo=[],adminDesignDragging=null;
function validDesignValue(f,v){
 if(elementFieldMeta[f[0]]){const m=elementFieldMeta[f[0]];if(f[2]==='number')return typeof v==='number'&&Number.isFinite(v)&&safeElementValue(m.property,String(v)+m.unit);if(f[2]==='colour')return elementPropertyGroups[m.property][0]==='Color'&&safeElementValue(m.property,v);if(f[2]==='select')return f[6].some(x=>x[0]===v);return safeElementValue(m.property,v);}
 if(f[2]==='locked')return false;
 if(['date-format','time-format'].includes(f[0])&&typeof v==='string'&&v.startsWith('custom:'))return validCustomDesignFormat(f[0],v.slice(7));
 if(f[2]==='colour')return typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v);
 if(f[2]==='number')return typeof v==='number'&&Number.isFinite(v)&&v>=f[6]&&v<=f[7]&&(f[0]!=='space-columns'||Number.isInteger(v));
 return f[6].some(x=>x[0]===v);
}
function cleanAdminDesign(values){
 if(!values||typeof values!=='object'||Array.isArray(values))return {};
 return Object.fromEntries(Object.entries(values).filter(([k,v])=>adminDesignFields[k]&&validDesignValue(adminDesignFields[k],v)));
}
function savedAdminDesign(data=adminData){const values=cleanAdminDesign(data?.designSettings?.values);if(!Object.hasOwn(values,"grid")&&data?.designSettings?.merges?.grid)values.grid=values[data.designSettings.merges.grid]??adminDesignFields[data.designSettings.merges.grid]?.[3]??"#f2f2f2";return values;}
function effectiveAdminDesign(){return adminDesignDraft||savedAdminDesign();}
function designMergeCompatible(a,b){
 if(a.startsWith('mobile-')!==b.startsWith('mobile-'))return false;
 const f=adminDesignFields[a],g=adminDesignFields[b];
 if(!f||!g||a===b||f[2]==='locked'||f[2]!==g[2]||(adminDesignGroupFor[a]!==adminDesignGroupFor[b]&&!(elementFieldMeta[a]||elementFieldMeta[b]||adminDesignLockedSizing.has(a)||adminDesignLockedSizing.has(b))&&a!=='timed'&&b!=='timed'))return false;
 if(f[2]==='select')return JSON.stringify(f[6])===JSON.stringify(g[6])&&(Boolean(f[4])===Boolean(g[4])||elementFieldMeta[a]?.property==='font-family'||elementFieldMeta[b]?.property==='font-family');
 if(f[2]==='number')return designUnit(f)===designUnit(g)&&Math.max(f[6],g[6])<=Math.min(f[7],g[7]);
 return f[2]==='colour'||(f[2]==='css'&&elementFieldMeta[a]?.property===elementFieldMeta[b]?.property);
}
function cleanDesignMerges(raw){
 if(raw==null)return {};
 if(typeof raw!=='object'||Array.isArray(raw))throw Error('Invalid CSS merge settings.');
 const out={};
 for(const [a,b] of Object.entries(raw)){if(typeof b!=='string'||!Object.hasOwn(adminDesignFields,a)||!Object.hasOwn(adminDesignFields,b)||!designMergeCompatible(a,b))throw Error('Incompatible saved CSS merge: '+a);out[a]=b;}
 for(const a of Object.keys(out)){const seen=new Set([a]);let k=a;while(Object.hasOwn(out,k)){k=out[k];if(seen.has(k))throw Error('Circular CSS merge.');seen.add(k);}if(!designMergeCompatible(a,k))throw Error('Incompatible CSS merge chain.');out[a]=k;}
 return out;
}
function savedDesignMerges(data=adminData){const merges=cleanDesignMerges(data?.designSettings?.merges);delete merges.grid;return {...merges,"todo-font":"tertiary-2-font","summary-weight":"heading-weight","planner-bold-weight":"heading-weight","google-mark-weight":"heading-weight"};}
function effectiveDesignMerges(){return adminDesignMergeDraft??savedDesignMerges();}
function resolveDesignKey(key,merges=effectiveDesignMerges()){return Object.hasOwn(merges,key)?merges[key]:key;}
function designMembers(key,merges=effectiveDesignMerges()){const root=resolveDesignKey(key,merges);return [root,...Object.keys(merges).filter(k=>merges[k]===root)];}
function designValue(key,values=effectiveAdminDesign(),merges=effectiveDesignMerges()){
 const root=resolveDesignKey(key,merges);
 if(Object.hasOwn(values,root))return values[root];
 if(root==='arrow-width'||root==='arrow-height')return values['icon-size']??values[resolveDesignKey('subtitle',merges)]??adminDesignFields[resolveDesignKey('subtitle',merges)]?.[3]??18;
 return adminDesignFields[root]?.[3];
}
function designFits(f,v){if(!validDesignValue(f,v))return false;if(f[2]!=='number'||elementFieldMeta[f[0]])return true;const n=(v-f[6])/f[8];return Math.abs(n-Math.round(n))<1e-6;}
function mergedDesignField(key,merges=effectiveDesignMerges()){
 const allMembers=designMembers(key,merges).map(k=>adminDesignFields[k]),f=allMembers[0],members=allMembers.filter(m=>m===f||!elementFieldMeta[m[0]]);if(members.length===1||f[2]!=='number')return f;
 const strict=members.reduce((a,b)=>a[8]>=b[8]?a:b),step=strict[8],lo=Math.max(...members.map(x=>x[6])),hi=Math.min(...members.map(x=>x[7]));
 let first=null,last=null;const candidates=Math.floor((hi-strict[6])/step+1e-7);
 for(let i=Math.max(0,Math.ceil((lo-strict[6])/step-1e-7));i<=candidates;i++){const v=Number((strict[6]+i*step).toFixed(8));if(members.every(x=>designFits(x,v))){first??=v;last=v;}}
 if(first===null)throw Error('These settings have no shared allowed value.');
 const out=f.slice();out[6]=first;out[7]=last;out[8]=step;return out;
}
function designState(data=adminData){return {values:savedAdminDesign(data),merges:savedDesignMerges(data),elementFields:copyElementFields(data?.designSettings?.elementFields||{})};}
function beginDesignDraft(){if(adminDesignDraft===null){const current=designState();adminDesignBase=JSON.stringify(current);adminDesignDraft={...current.values};adminDesignMergeDraft={...current.merges};elementFieldsDraft=copyElementFields(current.elementFields);}}
function clearDesignDraft(){elementFieldsDraft=null;registerElementFields({...copyElementFields(adminData?.designSettings?.previousElementFields||{}),...copyElementFields(adminData?.designSettings?.elementFields||{})});adminDesignDraft=null;adminDesignBase=null;adminDesignMergeDraft=null;adminDesignMergeUndo=[];adminDesignDragging=null;}
function proposedDesignMerge(from,to){
 const current=effectiveDesignMerges(),a=resolveDesignKey(from,current),b=resolveDesignKey(to,current);
 if(a===b||['progress','secondary','tertiary','tertiary-font','google-mark-weight','font'].includes(a)||['progress','secondary','tertiary','tertiary-font','google-mark-weight','font'].includes(b)||adminDesignLockedSizing.has(a)||adminDesignLockedSizing.has(b)||adminDesignSections[a]==='Group color'||adminDesignSections[b]==='Group color'||!designMergeCompatible(a,b))return null;
 const members=designMembers(a,current),targetMembers=designMembers(b,current);
 if(!members.every(k=>!adminDesignLockedSizing.has(k)&&adminDesignSections[k]!=='Group color'&&designMergeCompatible(k,b)))return null;
 const next={...current};for(const k of members)next[k]=b;
 const v=designValue(b);
 if(![...members,...targetMembers].every(k=>designFits(adminDesignFields[k],v)))return null;
 try{mergedDesignField(b,next);}catch{return null;}
 return {a,b,members,next,v};
}
function undoAdminDesignMerge(){if(saving||!adminDesignMergeUndo.length)return;adminDesignMergeDraft=adminDesignMergeUndo.pop();redrawDesignMerge();}
function clearDesignDrop(){document.querySelectorAll('[data-design-drop]').forEach(e=>e.removeAttribute('data-design-drop'));}
function adminDesignNumeric(key,fallback){const v=Number(designValue(key));return Number.isFinite(v)?v:fallback;}
function validCustomDesignFormat(key,pattern){if(typeof pattern!=='string'||!pattern.trim()||pattern.length>60)return false;const token=key==='date-format'?/YYYY|YY|MMMM|MMM|MM|M|DD|D/g:/HH|H|hh|h|mm|m|A|a/g;const rest=pattern.replace(token,'');return !/[A-Za-z0-9<>]/.test(rest)&& (key==='date-format'?/Y/.test(pattern)&&/M/.test(pattern)&&/D/.test(pattern):/[Hh]/.test(pattern)&&/m/.test(pattern));}
function renderCustomDesignFormat(pattern,values){const keys=Object.keys(values).sort((a,b)=>b.length-a.length);return pattern.replace(new RegExp(keys.join('|'),'g'),key=>values[key]);}
function adminDesignDate(x){const v=String(x||'');if(!/^\d{4}-\d{2}-\d{2}/.test(v))return v;const d=v.slice(0,10),fmt=designValue('date-format');if(typeof fmt==='string'&&fmt.startsWith('custom:')){const [y,m,day]=d.split('-'),date=new Date(d+'T12:00:00Z');if(Number.isFinite(date.getTime()))return renderCustomDesignFormat(fmt.slice(7),{YYYY:y,YY:y.slice(2),MMMM:date.toLocaleString('en-GB',{month:'long',timeZone:'UTC'}),MMM:date.toLocaleString('en-GB',{month:'short',timeZone:'UTC'}),MM:m,M:String(Number(m)),DD:day,D:String(Number(day))});}if(fmt==='slash')return d.replaceAll('-','/');if(fmt==='dmy')return d.split('-').reverse().join('/');if(fmt==='mdy')return [d.slice(5,7),d.slice(8,10),d.slice(0,4)].join('/');if(['short','medium','long'].includes(fmt)){const date=new Date(d+'T12:00:00Z');if(Number.isFinite(date.getTime()))return new Intl.DateTimeFormat(designValue('date-locale')||'en-MY',{dateStyle:fmt,timeZone:'UTC'}).format(date);}return d;}
function adminDesignTime(t){if(!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(t))return t;const [h,m]=t.split(':').map(Number),fmt=designValue('time-format');if(typeof fmt==='string'&&fmt.startsWith('custom:'))return renderCustomDesignFormat(fmt.slice(7),{HH:String(h).padStart(2,'0'),H:String(h),hh:String(h%12||12).padStart(2,'0'),h:String(h%12||12),mm:String(m).padStart(2,'0'),m:String(m),A:h<12?'AM':'PM',a:h<12?'am':'pm'});if(fmt==='12'&&designValue('time-locale')==='en-US')return (h%12||12)+':'+String(m).padStart(2,'0')+' '+(h<12?'AM':'PM');return new Intl.DateTimeFormat(designValue('time-locale')||'en-US',{hour:fmt==='24'?'2-digit':'numeric',minute:'2-digit',...(fmt==='24'?{hourCycle:'h23'}:fmt==='12'?{hour12:true}:{}),timeZone:'UTC'}).format(new Date(Date.UTC(2000,0,1,h,m)));}
const adminDesignGroupNames={"backup-todo-design-defaults-palette":"Color","backup-todo-design-defaults-typography":"Font","backup-todo-design-defaults-shapes":"Shape","backup-todo-design-defaults-numbers":"Format","backup-todo-design-defaults-locked":"Locked frames","backup-todo-design-defaults-mobile":"Mobile settings","backup-todo-design-defaults-group-colours":"Group color"};
const adminDesignGroupFor=Object.fromEntries(Object.entries(adminDesignGroups).flatMap(([id,fields])=>fields.map(f=>[f[0],id])));
function designUnit(f){return f[10]??(f[0]==='icon-stroke'?'':'px');}
function adminDesignDisplay(key){
 key=resolveDesignKey(key);const f=adminDesignFields[key];if(!f)return '';
 if(key==='lock-page')return 'Automatic screen fit; centred';
 if(key==='lock-guide-font')return '14px; fully visible';
 if(key==='lock-field-icons')return 'Normal text · '+designValue('normal')+'px';
 if(key==='lock-field-radius')return 'Field padding · '+designValue('field-padding')+'px';
 const v=designValue(key);
 return f[2]==='locked'?String(v):f[2]==='select'?(f[6].find(x=>x[0]===v)?.[1]||String(v).replace(/^custom:/,'')):f[2]==='number'?String(v)+designUnit(f):String(v);
}
function adminDesignReferences(todo){const refs=Array.isArray(todo?.designReferences)?todo.designReferences:[];return refs.map(ref=>{const key=typeof ref==="string"?ref:ref?.key||ref?.field;if(!key||!adminDesignFields[key])return "";return '<div class="admin-design-reference-row"><button type="button" class="admin-action" data-admin-design-link="'+esc(adminDesignGroupFor[key])+'" data-admin-design-field="'+esc(key)+'">'+esc(adminDesignLabel(key))+'</button><span>'+esc(adminDesignDisplay(key))+'</span></div>';}).join("");}
function openAdminDesignLink(group,key){
 if(key==='summary-count')key='lock-summary-count';key=resolveDesignKey(key);group=adminDesignGroupFor[key]||group;
 if(!adminDesignGroups[group])return;
 const sub=adminData?.tasks.find(t=>t.id==='design')?.subtasks.find(sub=>sub.id===group||sub.todos.some(n=>n.id===group));if(!sub)return;
 adminDesignReturn={task:adminTaskId,sub:adminSelectedSub,todo:adminSelectedTodo,explicit:adminSelectionExplicit,top:walletContent.querySelector('.admin-note-scroll')?.scrollTop||0,listTop:walletContent.querySelector('[data-admin-scroll]')?.scrollTop||0};
 adminTaskId='design';adminSelectionExplicit=true;adminSelectedSub=sub.id;adminSelectedTodo=sub.todos.find(n=>n.formGroup===group&&n.formSection===adminDesignSections[key])?.id||group;adminTaskFolds.set('design',true);adminSubFolds.set(sub.id,true);adminTodoFolds.set(adminSelectedTodo,true);renderAdmin();
 const field=document.getElementById('design-'+key);field?.scrollIntoView({block:'nearest',inline:'nearest'});
 }
function returnAdminDesignLink(){
 const previous=adminDesignReturn;if(!previous)return;adminDesignReturn=null;adminTaskId=previous.task;adminSelectionExplicit=previous.explicit;adminSelectedSub=previous.sub;adminSelectedTodo=previous.todo;renderAdmin();
 const note=walletContent.querySelector('.admin-note-scroll'),list=walletContent.querySelector('[data-admin-scroll]');if(note)note.scrollTop=previous.top;if(list)list.scrollTop=previous.listTop;
}

function adminDesignSelect(f,prefix){
 const [key]=f,label=adminDesignLabel(key),v=designValue(key),choice=f[6].find(x=>x[0]===v),custom=['date-format','time-format'].includes(key),choices=custom?f[6].filter(x=>x[0]!=='locale').map(x=>[x[0],x[1].replace('Locale ','')]).concat([['__custom__','Type your own…']]):f[6];
 return '<div class="wallet-picker admin-design-picker"><input type="hidden" id="'+prefix+key+'" data-design-key="'+key+'" value="'+esc(v)+'"><button type="button" class="wallet-picker-button" data-design-picker-toggle aria-expanded="false" aria-label="'+esc(label)+'"><span>'+esc((choice?.[1]||String(v)).replace(/^custom:/,'').replace(/^Locale /,''))+'</span>'+popupIcon('down','var(--design-icon-size)')+'</button><div class="wallet-picker-options" hidden>'+choices.map(([val,name])=>'<button type="button" class="wallet-choice" data-design-option="'+esc(val)+'" aria-selected="'+(v===val)+'">'+esc(name)+'</button>').join('')+'</div></div>';
}
function adminDesignIsLocked(key){return adminDesignFields[key]?.[2]==='locked';}
function adminDesignCompactValue(key){if(adminDesignFields[key]?.[2]==='locked'&&!['currency-base','lock-drag','lock-privacy','lock-privacy-spaces','lock-privacy-button'].includes(key))return 'Edit on page';const v=adminDesignDisplay(key);return key==='currency-base'?'MYR':key==='lock-form-columns'?'2 / 3':key==='lock-merge'?'1:1:.8':key==='lock-field-icons'?designValue('normal')+'px':key==='lock-field-radius'?designValue('field-padding')+'px':key==='lock-guide-font'?'14px':key==='lock-page'?'Auto':key==='lock-inner'?'0px':key==='lock-button-shape'?'Round':key==='lock-drag'?'Bounded':key==='lock-calendar-positions'?'Aligned':key==='lock-picker-shadows'?'Fixed':key==='lock-picker-edge'?'8 / 6px':key==='lock-field-outline'?'1px':key==='lock-guide-shape'?'Dashed':key==='lock-dropdown-arrow'?'Fixed':key==='lock-viewport'?'Auto':key==='lock-privacy'?'Fixed':key==='lock-privacy-spaces'?'Fixed':key==='lock-privacy-button'?'Fixed':v.replace(/ equal (?:day )?columns$/,'').replace(/\s*:\s*/g,':');}
function cssColour(raw){const m=String(raw).match(/^rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)(?:\s*[,/]\s*(1(?:\.0+)?))?\s*\)$/);return m?'#'+m.slice(1,4).map(v=>Number(v).toString(16).padStart(2,'0')).join(''): /^#[a-f0-9]{6}$/i.test(raw)?raw:null;}
const collapsedDesignSections=new Set();
function setDesignSectionFold(key,collapsed){
 if(collapsed)collapsedDesignSections.add(key);else collapsedDesignSections.delete(key);
 for(const button of document.querySelectorAll('[data-design-section-fold]')){
  if(button.dataset.designSectionFold!==key)continue;
  const body=document.getElementById(button.getAttribute('aria-controls'));
  if(body)body.hidden=collapsed;
  button.setAttribute('aria-expanded',String(!collapsed));
  button.setAttribute('aria-label',(collapsed?'Expand ':'Fold ')+button.dataset.sectionName);
  button.innerHTML=popupIcon(collapsed?'right':'down','var(--design-icon-size)');
 }
 clearAdminDesignPoint();
}
document.addEventListener('click',e=>{
 const button=e.target.closest('[data-design-section-fold]');if(!button)return;
 setDesignSectionFold(button.dataset.designSectionFold,button.getAttribute('aria-expanded')==='true');
});
document.addEventListener('invalid',e=>{
 const body=e.target.closest('[data-design-section-body][hidden]');
 if(body)setDesignSectionFold(body.dataset.designSectionBody,false);
},true);
const sharedSettingsId='backup-todo-design-defaults-shared';
function sharedSettingsForm(section,prefix='design-'){
 const rows=editableSharedSections.filter(([name])=>!section||name===section).map(([name,fields])=>(section?'':'<div class="wallet-row"><strong class="marker">'+esc(name)+'</strong></div>')+'<div class="admin-design-fields" data-kind="font">'+fields.map(([label,key,value])=>{
  if(!key)return '<div class="admin-design-field admin-inactive"><label>'+esc(label)+'</label><span class="admin-locked-value" aria-disabled="true">'+esc(value)+'</span></div>';
  const f=mergedDesignField(key),v=designValue(key),id=prefix+key,unit=designUnit(f);
  if(f[2]==='select')return '<div class="admin-design-field"><label for="'+esc(id)+'">'+esc(label)+'</label>'+adminDesignSelect(f,prefix)+'</div>';
  return '<div class="admin-design-field"><label for="'+esc(id)+'" tabindex="0">'+esc(label)+'</label><span class="design-value"><input type="number" id="'+esc(id)+'" data-design-key="'+esc(key)+'" aria-label="'+esc(label)+'" value="'+esc(v)+'" min="'+f[6]+'" max="'+f[7]+'" step="'+f[8]+'" required>'+(unit?'<span>'+esc(unit)+'</span>':'')+'</span></div>';
 }).join('')+'</div>').join('');
 return '<form class="wallet-form admin-design-form" data-admin-design-form>'+rows+'</form>';
}
function adminDesignForm(todo,prefix='design-'){
 const groupId=todo?.formGroup||todo?.id,section=todo?.formSection;
 if(groupId===sharedSettingsId)return sharedSettingsForm(section,prefix);
 if(groupId==='backup-todo-design-defaults-shapes')return '';
 const groupFields=adminDesignGroups[groupId];if(!groupFields)return '';const fields=groupFields.filter(f=>visibleDesignField(groupId,f[0])&&!elementFieldMeta[f[0]]&&resolveDesignKey(f[0])===f[0]&&!adminDesignHidden.has(f[0])&&f[0]!=='summary-count');
 const mergeAttrs=f=>['font','secondary','tertiary','tertiary-font','google-mark-weight'].includes(f[0])||f[2]==='locked'||adminDesignLockedSizing.has(f[0])||adminDesignSections[f[0]]==='Group color'?'':' draggable="true" data-design-merge-key="'+esc(f[0])+'"';
 const rowAttrs=f=>['font','secondary','tertiary','tertiary-font','google-mark-weight'].includes(f[0])||f[2]==='locked'||adminDesignLockedSizing.has(f[0])||adminDesignSections[f[0]]==='Group color'?'':' data-design-merge-row="'+esc(f[0])+'"';
 const uniqueLabel=f=>adminDesignUnique.has(f[0])||['yellow-marker','lavender'].includes(f[0])?' data-keep-separate':'';
 const row=original=>{const f=mergedDesignField(original[0]);const [key,,type]=f,label=key==='font'?'Font family':adminDesignLabel(key),v=designValue(key),attrs=' id="'+prefix+key+'" data-design-key="'+key+'" aria-label="'+esc(label)+'"';
 const lockedValue='<span id="'+prefix+key+'" class="admin-locked-value" title="'+esc(adminDesignDisplay(key))+'">'+esc(type==='number'?v:adminDesignCompactValue(key))+'</span>';
 const control=type==='locked'?(type==='number'?'<span class="design-value">'+lockedValue+(designUnit(f)?'<span>'+esc(designUnit(f))+'</span>':'')+'</span>':lockedValue):type==='colour'?'<div style="min-width:0"><input type="hidden"'+attrs+' value="'+esc(v)+'"><button type="button" data-design-colour="'+esc(key)+'" aria-label="Choose colour for '+esc(label)+'" style="--button-bg:'+esc(v)+';--colour-value:'+esc(v)+'"></button></div>':type==='number'?'<span class="design-value"><input type="number"'+attrs+' value="'+esc(v)+'" min="'+f[6]+'" max="'+f[7]+'" step="'+(elementFieldMeta[key]?'any':f[8])+'" required>'+(designUnit(f)?'<span>'+esc(designUnit(f))+'</span>':'')+'</span>':type==='css'?'<input type="text"'+attrs+' value="'+esc(v)+'" required>':adminDesignSelect(f,prefix);
 const locked=adminDesignIsLocked(key),labelHtml='<label'+(key==='font'?' style="font-weight:var(--design-heading-weight,600)"':'')+(type==='colour'?'':' for="'+prefix+key+'"')+' tabindex="0"'+(locked?' aria-disabled="true"':key==='font'?'':' data-design-rename="'+key+'"')+(key==='font'?'':mergeAttrs(f))+(locked?'':uniqueLabel(f))+'>'+(key==='font'?'<span class="marker">'+esc(label)+'</span>':esc(label))+'</label>';return '<div class="admin-design-field'+(locked?' admin-inactive':'')+'"'+rowAttrs(f)+'>'+(type==='colour'?control+labelHtml:labelHtml+control)+'</div>';};
 const grid=(items,kind,extra='')=>'<div class="admin-design-fields" data-kind="'+kind+'"'+extra+'>'+items.slice().sort((a,b)=>adminAlpha(adminDesignLabel(a[0]),adminDesignLabel(b[0]))||adminAlpha(a[0],b[0])).map(row).join('')+'</div>';
 const existingSections=adminDesignSectionOrder[groupId],sectionNames=existingSections?[...new Set([...existingSections,...fields.map(f=>adminDesignSections[f[0]]).filter(Boolean)])]:undefined;
 const kind=groupId==='backup-todo-design-defaults-palette'?'colour':groupId==='backup-todo-design-defaults-typography'?'font':groupId==='backup-todo-design-defaults-numbers'?'format':'other';
 const rows=section?(()=>{const items=fields.filter(f=>adminDesignSections[f[0]]===section);if(section==='Font family'&&items.some(f=>f[0]==='font')){const extra=items.filter(f=>f[0]!=='font');return grid(items.filter(f=>f[0]==='font'),'font-family')+(extra.length?grid(extra,'font'):'');}return grid(items,kind);})():sectionNames?sectionNames.map((name,index)=>{
  const items=fields.filter(f=>adminDesignSections[f[0]]===name);if(!items.length)return '';
  if(name==='Font family'&&items.some(f=>f[0]==='font')){const extra=items.filter(f=>f[0]!=='font');return grid(items.filter(f=>f[0]==='font'),'font-family')+(extra.length?grid(extra,'font'):'');}
  const key=groupId+':'+name,id=prefix+'section-'+index,collapsed=collapsedDesignSections.has(key);
  return '<div class="wallet-row"><strong class="marker">'+esc(name)+'</strong><button type="button" class="wallet-arrow" data-design-section-fold="'+esc(key)+'" data-section-name="'+esc(name)+'" aria-label="'+esc((collapsed?'Expand ':'Fold ')+name)+'" aria-controls="'+esc(id)+'" aria-expanded="'+(!collapsed)+'">'+popupIcon(collapsed?'right':'down','var(--design-icon-size)')+'</button></div>'+grid(items,kind,' id="'+esc(id)+'" data-design-section-body="'+esc(key)+'"'+(collapsed?' hidden':''));
 }).join(''):grid(fields,kind);
 return '<form class="wallet-form admin-design-form" data-admin-design-form>'+rows+(adminDesignMergeUndo.length?'<div class="wallet-actions"><button type="button" class="admin-action" data-design-merge-undo aria-label="Undo merge" title="Undo merge" style="--button-bg:transparent;--action-padding:var(--compact-gap) 0"><span>Undo merge</span>'+popupIcon('restore')+'</button></div>':'')+'</form>';
}
document.addEventListener('dblclick',async e=>{
 const el=e.target.closest('[data-design-rename]');if(!designAdminMode||!el||saving||!adminData||adminDesignIsLocked(el.dataset.designRename))return;
 e.preventDefault();clearAdminDesignPoint();
 const key=resolveDesignKey(el.dataset.designRename),current=adminDesignLabel(key),entered=await themePrompt('Name for this setting',current);
 if(entered===null||saving||!adminData)return;const label=entered.trim();if(!label||label===current)return;if(label.length>120){themeAlert('Please use a shorter name.');return;}
 const savingLabels=[...document.querySelectorAll('[data-design-rename]')].filter(node=>node.dataset.designRename===key);
 for(const node of savingLabels){node.setAttribute('data-saving-fill','');node.setAttribute('aria-busy','true');}
 try{
  await commitAdmin(data=>{
   if(adminDesignLabel(key,data)!==current)throw Error('This name has changed in another window. Please reopen the planner.');
   const settings=data.designSettings??={};const labels=settings.labels??={};if(label===(adminDesignShortLabels[key]||adminDesignFields[key][1]))delete labels[key];else labels[key]=label;
   
  },true);
  if(viewName==='Admin'){const top=walletContent.querySelector('.admin-note-scroll')?.scrollTop||0;renderAdmin();const pane=walletContent.querySelector('.admin-note-scroll');if(pane)pane.scrollTop=top;}
  for(const w of adminMirrorWindows())refreshDetail(w);
 }catch(err){showError(err);}
 finally{for(const node of savingLabels){node.removeAttribute('data-saving-fill');node.removeAttribute('aria-busy');}}
});
function closeAdminDesignPickers(){document.querySelectorAll('.admin-design-picker .wallet-picker-options').forEach(p=>{hideFloating(p);p.parentElement.querySelector('[data-design-picker-toggle]').setAttribute('aria-expanded','false');});}
document.addEventListener('click',async e=>{
 const circle=e.target.closest('[data-design-colour]');if(circle){if(saving||!adminData)return;const input=circle.parentElement.querySelector('[data-design-key]'),key=input.dataset.designKey;clearAdminDesignPoint();const initial=String(designValue(key)),rgb=initial.match(/^rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/);const value=await themedPopup('colour',adminDesignLabel(key),cssColour(initial)||(rgb?'#'+rgb.slice(1,4).map(v=>Number(v).toString(16).padStart(2,'0')).join(''):'#000000'));if(value===null||!input.isConnected||saving)return;input.value=value;editAdminDesign(input);syncAdminDesignInputs();return;}
 const toggle=e.target.closest('[data-design-picker-toggle]'),option=e.target.closest('[data-design-option]');
 if(toggle){const p=toggle.parentElement.querySelector('.wallet-picker-options'),open=p.hidden;closeAdminDesignPickers();if(open){showFloating(p,toggle);toggle.setAttribute('aria-expanded','true');}return;}
 if(option){const w=option.closest('.admin-design-picker'),input=w.querySelector('[data-design-key]');let value=option.dataset.designOption;if(value==='__custom__'){const key=input.dataset.designKey,pattern=await themePrompt(key==='date-format'?'Type your date style, e.g. DD MMM YYYY':'Type your time style, e.g. HH:mm or h:mm A',String(input.value).startsWith('custom:')?input.value.slice(7):key==='date-format'?'DD MMM YYYY':'HH:mm');if(pattern===null)return;if(!validCustomDesignFormat(key,pattern)){themeAlert(key==='date-format'?'Use Y, M and D for year, month and day, for example DD MMM YYYY.':'Use H or h for hours, m for minutes and A for AM/PM.');return;}value='custom:'+pattern;}input.value=value;editAdminDesign(input);closeAdminDesignPickers();syncAdminDesignInputs();w.querySelector('[data-design-picker-toggle]').focus();return;}
 if(!e.target.closest('.admin-design-picker'))closeAdminDesignPickers();
});

function adminMirrorWindows(){return [...detailWindows.values()].filter(w=>w.open&&w.detailSpec?.kind==='adminDesign');}
function renderAdminMirror(group){
 const sub=group?adminData?.tasks.find(t=>t.id==='design')?.subtasks.find(sub=>sub.id===group||sub.todos.some(n=>n.id===group)):(adminSub(adminData,'design','backup-subtask-design-defaults')||adminSub(adminData,'process','backup-subtask-design-defaults')),entry=group?(sub?.id===group?sub:sub?.todos.find(n=>n.id===group)):sub;
 if(!entry)return dialogHead('CSS Settings')+'<p class="muted">Setting no longer exists.</p>';
 const name=entry.title||entry.subject,form=group?adminDesignForm(entry.formSection?entry:{id:group},'mirror-design-'):'';
 const actions=(!group?popupAction('restore','Restore previous design','data-admin-design-restore'):'')+popupAction('save','Save design settings','data-admin-design-save')+popupAction('close','Close','data-close');
 return '<div class="wallet-row"><strong class="marker">'+esc(name)+'</strong><input type="range" class="admin-mirror-opacity" data-mirror-opacity aria-label="Floating window opacity" title="Window opacity" min="40" max="100" step="5" value="100"><div class="wallet-actions">'+actions+'</div></div><div class="admin-note-scroll">'+(form||'<div class="admin-preview-note">'+esc(entry.note||'')+'</div>'+adminDesignReferences(entry))+'</div>'+arrows;
}
function syncAdminDesignInputs(source){
 for(const f of document.querySelectorAll('[data-admin-design-form] [data-design-key]')){
  if(f===source)continue;
  if(source&&resolveDesignKey(f.dataset.designKey)!==resolveDesignKey(source.dataset.designKey)&&!['arrow-width','arrow-height'].includes(f.dataset.designKey))continue;
  f.value=String(designValue(f.dataset.designKey));const circle=f.parentElement.querySelector('[data-design-colour]');if(circle){circle.style.setProperty('--colour-value',f.value);circle.style.setProperty('--button-bg',f.value);}const p=f.closest('.admin-design-picker');if(p){const field=adminDesignFields[f.dataset.designKey];p.querySelector('.wallet-picker-button span').textContent=(field[6].find(x=>x[0]===f.value)?.[1]||f.value).replace(/^custom:/,'').replace(/^Locale /,'');p.querySelectorAll('[data-design-option]').forEach(b=>b.setAttribute('aria-selected',String(b.dataset.designOption===f.value)));}
 }
 syncInspectorValues(source);
}

function clearAdminDesignPoint(){document.querySelectorAll('.admin-design-outline').forEach(e=>e.remove());document.querySelectorAll('.admin-design-target').forEach(e=>e.classList.remove('admin-design-target'));}
function editAdminDesign(field){
 if(!designAdminMode)return;
 const key=resolveDesignKey(field.dataset.designKey),f=adminDesignFields[key];if(!f||f[2]==='locked')return;
 const value=f[2]==='number'?(field.value===''?NaN:Number(field.value)):field.value;if(!validDesignValue(f,value)||!designMembers(key).every(k=>designFits(adminDesignFields[k],value)))return;
 beginDesignDraft();
 if(elementFieldMeta[key])adminDesignDraft[key]=value;
 else if((key==='arrow-width'||key==='arrow-height')?value===(adminDesignDraft['icon-size']??designValue('subtitle')):value===f[3])delete adminDesignDraft[key];else adminDesignDraft[key]=value;
 applyAdminDesign();syncAdminDesignInputs(field);refreshDesignReferences();
}
function validateAdmin(data){
 if(!data||data.schemaVersion!==1||!Array.isArray(data.tasks))throw Error('Unrecognized planner file. No changes made.');
 const ids=new Set();function validId(x){if(typeof x.id!=='string'||!x.id||ids.has(x.id))throw Error('Invalid planner identity. No changes made.');ids.add(x.id);}function validComments(x){if(x.comments===undefined)return;if(!Array.isArray(x.comments))throw Error('Invalid planner comments.');for(const c of x.comments){validId(c);if(typeof c.text!=='string'||!c.text.trim()||!['Pending','Complete','Cancelled'].includes(c.status)||!['comment','cancel-request'].includes(c.kind))throw Error('Invalid planner comment.');}}
 for(const t of data.tasks){validId(t);if(typeof t.title!=='string'||!Array.isArray(t.subtasks))throw Error('Invalid task.');for(const sub of t.subtasks){validId(sub);if(typeof sub.title!=='string'||!Array.isArray(sub.todos))throw Error('Invalid subtask.');validComments(sub);for(const todo of sub.todos){validId(todo);if(typeof todo.subject!=='string'||typeof todo.note!=='string'||!adminStates.includes(todo.status)&&todo.status!=='In progress')throw Error('Invalid to-do.');validComments(todo);}}}
 registerElementFields({...copyElementFields(data.designSettings?.previousElementFields||{}),...copyElementFields(data.designSettings?.elementFields||{}),...copyElementFields(elementFieldsDraft||{})});
 cleanDesignMerges(data.designSettings?.merges);cleanDesignMerges(data.designSettings?.previousMerges);
 return data;
}
function adminRoll(statuses){return !statuses.length||statuses.includes('Pending')||statuses.includes('In progress')?'Pending':statuses.every(x=>x==='Cancel')?'Cancel':'Complete';}
function adminSubStatus(sub){return sub.status==='Cancel'?'Cancel':sub.todos.length?adminRoll(sub.todos.map(x=>x.status)):'Pending';}
function adminTaskStatus(task){return adminRoll(task.subtasks.map(adminSubStatus));}
function adminAlpha(a,b){return String(a??'').localeCompare(String(b??''),'en-GB',{sensitivity:'base',numeric:true});}
function adminOrderedTasks(data=adminData){return (data?.tasks||[]).slice().sort((a,b)=>adminAlpha(a.title,b.title)||adminAlpha(a.id,b.id));}
function adminManualOrder(items,order){const byId=new Map(items.map(x=>[x.id,x]));const result=[];for(const id of Array.isArray(order)?order:[]){if(byId.has(id)){result.push(byId.get(id));byId.delete(id);}}return result.concat([...byId.values()]);}
function adminOrderedSubtasks(task){return adminManualOrder(task.subtasks.slice().sort((a,b)=>adminAlpha(a.title,b.title)||adminAlpha(a.id,b.id)),task.manualSubtaskOrder);}
function adminSortedTodos(items,order){const rank=n=>{const i=adminStates.indexOf(n.status==='Cancelled'?'Cancel':n.status==='In progress'?'Pending':n.status);return i<0?adminStates.length:i;};return adminManualOrder(items.slice().sort((a,b)=>rank(a)-rank(b)||String(a.subject||'').localeCompare(String(b.subject||''),'en-GB',{sensitivity:'base',numeric:true})||String(a.id).localeCompare(String(b.id))),order);}
function adminBadge(status){status=status==='In progress'?'Pending':status;const label=status;return '<span class="admin-status" data-status="'+esc(status)+'" role="img" aria-label="'+esc(label)+'" title="'+esc(label)+'"></span>';}
function adminTask(data=adminData,id=adminTaskId){return data?.tasks.find(t=>t.id===id);}
function adminSub(data,taskId,subId){return adminTask(data,taskId)?.subtasks.find(x=>x.id===subId);}
function adminConfig(value){if(!value)return '';if(typeof value==='string')return value;if(Array.isArray(value))return value.map(x=>typeof x==='string'?x:String(x.label??x.name??'')+(x.value!=null?': '+String(x.value):'')).join('\n');return Object.entries(value).map(([k,v])=>k+': '+(typeof v==='string'?v:JSON.stringify(v))).join('\n');}

function adminSelection(){
 const t=adminTask();if(!t)return {sub:null,todo:null};
 let sub=t.subtasks.find(x=>x.id===adminSelectedSub);
 if(!sub){adminSelectedSub='';adminSelectedTodo='';}
 let todo=sub?.todos.find(x=>x.id===adminSelectedTodo)||null;
 if(!todo)adminSelectedTodo='';
 return {sub,todo};
}
function adminTarget(data,taskId,subId,todoId){
 const sub=adminSub(data,taskId,subId);return todoId?sub?.todos.find(n=>n.id===todoId):sub;
}
function appendAdminComment(data,taskId,subId,todoId,comment){
 const target=adminTarget(data,taskId,subId,todoId);
 if(!target)throw Error('Planner entry no longer exists.');
 if(comment.kind==='cancel-request'){
  const parent=adminSub(data,taskId,subId);
  if(!todoId||parent.status==='Cancel'||target.status==='Cancel')throw Error('This to-do is already inactive.');
  if((target.comments||[]).some(c=>c.kind==='cancel-request'&&c.status==='Pending'))throw Error('Cancellation already requested.');
 }
 (target.comments??=[]).unshift(comment);
}
function adminCommentDate(value){
 const raw=String(value||'');if(/^\d{4}-\d{2}-\d{2}$/.test(raw))return adminDesignDate(raw);
 const d=new Date(raw);return Number.isFinite(d.getTime())?adminDesignDate(dayKey(d)):'';
}
function adminComments(sel,taskId=adminTaskId,hidden=''){
 const selected=sel.todo||sel.sub;if(!selected)return '';
 const draft=adminDrafts.get(selected.id)||'',draftTitle=adminTitleDrafts.get(selected.id)||'',formOpen=adminCommentForms.has(selected.id);
 const rows=(selected.comments||[]).slice().sort((a,b)=>String(b.createdAt||'').localeCompare(String(a.createdAt||''))).map(c=>{
  const open=adminOpenComments.has(c.id),subject=c.title||String(c.text||'').split(/\r?\n/).find(s=>s.trim())||'Comment';
  return '<tr class="admin-comment"><td><span class="admin-status admin-comment-marker" data-status="'+esc(c.status)+'" role="img" aria-label="'+esc(c.status)+'" title="'+esc(c.status)+'"></span></td><td><time class="admin-comment-date" datetime="'+esc(c.createdAt||'')+'">'+esc(adminCommentDate(c.createdAt))+'</time></td><td><button type="button" data-admin-comment-toggle="'+esc(c.id)+'" aria-expanded="'+open+'" title="'+esc(subject)+'">'+(c.status==='Cancelled'?'<s>'+esc(subject)+'</s>':esc(subject))+'</button></td><td>'+popupAction('close',c.status==='Cancelled'?'Reopen comment':'Cancel comment','data-admin-comment-cancel="'+esc(c.id)+'" data-admin-task-id="'+esc(taskId)+'" data-admin-sub-id="'+esc(sel.sub.id)+'" data-admin-todo-id="'+esc(sel.todo?.id||'')+'"')+'</td></tr><tr class="admin-comment-body"'+(open?'':' hidden')+'><td colspan="4"><div class="admin-preview-note">'+(c.status==='Cancelled'?'<s>'+esc(c.text)+'</s>':esc(c.text))+'</div></td></tr>';
 }).join('');
 return '<div class="admin-preview admin-comments"'+hidden+'><form class="wallet-form" data-admin-comment-form data-admin-task-id="'+esc(taskId)+'" data-admin-sub-id="'+esc(sel.sub.id)+'" data-admin-todo-id="'+esc(sel.todo?.id||'')+'" data-admin-target-id="'+esc(selected.id)+'"'+(formOpen?'':' hidden')+'><div class="wallet-row"><input name="title" placeholder="Title" aria-label="Comment title" required value="'+esc(draftTitle)+'"><div class="wallet-actions">'+popupAction('check','Save comment','data-admin-comment-save','submit')+'</div></div><div class="wallet-row"><textarea name="note" rows="2" placeholder="Add comment…" aria-label="Add comment" required>'+esc(draft)+'</textarea><div></div></div><p data-form-error role="status" hidden></p></form>'+(rows?'<div class="admin-comment-list"><table aria-label="Comments"><tbody>'+rows+'</tbody></table></div>':'')+'</div>';
}
function adminInlineDetail(task,sub,todo,todoHeading,cancelAction){
 const cancelled=sub.status==='Cancel'||todo.status==='Cancel',open=adminTodoFolds.get(todo.id)??true,hidden=open?'':' hidden';
 const designForm=!cancelled?adminDesignForm(todo):'';
 const type2=Boolean(todo.formGroup||todo.id===sharedSettingsId||designForm),group=todo.formGroup||todo.id;
 const title=todoHeading.replace(/<\/div>$/,cancelAction+'</div>');
 if(type2){
  const actions=!cancelled?popupAction('restore','Restore previous design','data-admin-design-restore')+popupAction('popout','Open floating CSS form','data-admin-design-popout data-admin-design-group="'+esc(todo.id)+'"')+popupAction('check','Save design settings','data-admin-design-save'):'';
  return '<div class="admin-right">'+title+'<div class="wallet-row"><div class="wallet-actions">'+actions+'</div></div><div class="admin-preview" style="grid-column:2"'+hidden+'><div class="admin-note-scroll">'+designForm+'</div></div></div>';
 }
 const config=adminConfig(todo.configuration);
 return '<div class="admin-right">'+title+'<div class="wallet-row"'+hidden+'><strong class="marker">Comments</strong>'+popupAction('add','Add comment','data-admin-comment-add="'+esc(todo.id)+'" aria-expanded="'+adminCommentForms.has(todo.id)+'"')+'</div><div class="admin-preview"'+hidden+'><div class="admin-note-scroll'+(cancelled?' admin-inactive':'')+'"><div class="admin-preview-note">'+esc(todo.note||'')+'</div>'+(config?'<div class="admin-preview-note">'+esc(config)+'</div>':'')+adminDesignReferences(todo)+'</div></div>'+adminComments({sub,todo},task.id,hidden)+'</div>';
}
function renderAdmin(){
 clearAdminDesignPoint();walletContent.classList.add('wallet-card','wallet-panel');
 const oldTop=walletContent.querySelector('[data-admin-scroll]')?.scrollTop||0;
 if(wordHover&&walletContent.contains(wordHover))wordHover=setWordTarget(wordHover,null,'data-word-hover');
 const heading='<div class="wallet-row">'+title('Project Planner')+'</div>';
 if(!adminData){walletContent.innerHTML=heading+(adminError?'<p role="status">'+esc(adminError)+'</p><div class="wallet-actions">'+popupAction('restore','Retry','data-admin-retry')+'</div>':'')+arrows;return;}
 if(!adminTask())adminTaskId=adminOrderedTasks()[0]?.id||'';
 adminSelection();
 const tasks=adminOrderedTasks().map(task=>{
  const open=adminTaskFolds.get(task.id)??(task.id===adminTaskId);adminTaskFolds.set(task.id,open);
  const subs=adminOrderedSubtasks(task).map(sub=>{
   const subOpen=adminSubFolds.get(sub.id)??(task.id===adminTaskId&&sub.id===adminSelectedSub);adminSubFolds.set(sub.id,subOpen);
   const active=task.id===adminTaskId&&sub.id===adminSelectedSub&&!adminSelectedTodo;
   const inactive=sub.status==='Cancel';
   const todos=adminSortedTodos(sub.todos,sub.manualTodoOrder).map(todo=>{
    const cancelled=inactive||todo.status==='Cancel',status=cancelled?'Cancel':todo.status==='In progress'?'Pending':todo.status;
    const selected=task.id===adminTaskId&&sub.id===adminSelectedSub&&todo.id===adminSelectedTodo;
    const todoOpen=adminTodoFolds.get(todo.id)??true;adminTodoFolds.set(todo.id,todoOpen);
    const type2=Boolean(todo.formGroup||todo.id===sharedSettingsId||(adminDesignGroups[todo.id]&&todo.id!=='backup-todo-design-defaults-shapes'));
    const todoHeading='<div data-admin-todo-row>'+(type2?'<span class="admin-status" aria-hidden="true"></span>':'<span class="wallet-picker" data-admin-status-picker data-admin-task-id="'+esc(task.id)+'" data-admin-sub-id="'+esc(sub.id)+'" data-admin-todo-id="'+esc(todo.id)+'"><button type="button" data-admin-status-toggle aria-expanded="false" aria-label="To-do status: '+esc(status)+'"'+(inactive?' disabled':'')+'>'+adminBadge(status)+'</button><span class="wallet-picker-options" hidden>'+adminStates.map(s=>'<button type="button" class="wallet-choice" data-admin-status-choice="'+esc(s)+'" aria-selected="'+(s===status)+'">'+adminBadge(s)+esc(s)+'</button>').join('')+'</span></span>')+'<button type="button" class="entry-row'+(cancelled?' admin-inactive':'')+'" draggable="true" data-admin-todo="'+esc(todo.id)+'" data-admin-parent="'+esc(sub.id)+'" data-admin-owner="'+esc(task.id)+'" aria-pressed="'+selected+'" aria-expanded="'+todoOpen+'" title="'+esc(todo.subject)+'"><span>'+(cancelled?'<s>'+esc(todo.subject)+'</s>':esc(todo.subject))+'</span></button></div>';
    const cancelAction=popupAction('close',todo.status==='Cancel'?'Reopen to-do':'Cancel to-do','data-admin-retire data-admin-task-id="'+esc(task.id)+'" data-admin-sub-id="'+esc(sub.id)+'" data-admin-todo-id="'+esc(todo.id)+'"'+(inactive?' disabled':''));
    return adminInlineDetail(task,sub,todo,todoHeading,cancelAction);
   }).join('');
   return '<section class="admin-list"><div class="wallet-row"><button type="button" class="admin-subject'+(inactive?' admin-inactive':'')+'" draggable="true" data-admin-sub="'+esc(sub.id)+'" data-admin-owner="'+esc(task.id)+'" aria-pressed="'+active+'" aria-expanded="'+subOpen+'" title="'+esc(sub.title)+'"><span>'+(inactive?'<s>'+esc(sub.title)+'</s>':esc(sub.title))+'</span></button></div><div class="admin-column"'+(subOpen?'':' hidden')+'>'+(task.id==='process'&&sub.note?'<div class="admin-preview-note">'+esc(sub.note)+'</div>':'')+todos+'</div></section>';
  }).join('');
  return '<section class="admin-task-tabs"><div class="wallet-row"><button type="button" data-admin-task="'+esc(task.id)+'" aria-expanded="'+open+'" title="'+esc(task.title)+'"><span class="marker">'+esc(task.title)+'</span></button></div><div class="admin-column"'+(open?'':' hidden')+'>'+subs+'</div></section>';
 }).join('');
 walletContent.innerHTML=heading+'<div class="admin-body"><div class="admin-split" data-admin-scroll>'+tasks+'</div>'+arrows+'</div>';
 walletContent.querySelector('[data-admin-scroll]').scrollTop=oldTop;
}
function scrollAdmin(dir,pane){
 walletContent.querySelector('[data-admin-scroll]')?.scrollBy({top:dir*180,behavior:'smooth'});
}
function adminSelect(subId,todoId=''){adminSelectionExplicit=true;adminSelectedSub=subId;adminSelectedTodo=todoId;renderAdmin();}
async function setAdminTodoStatus(taskId,subId,todoId,next,confirmCancel=false){
 if(saving||!adminStates.includes(next))return;
 const target=adminTarget(adminData,taskId,subId,todoId);
 if(!target||target.status===next)return;
 if(next==='Cancel'&&confirmCancel&&!await themeConfirm('Cancel this to-do? Its record and comments will be kept.')){if(viewName==='Admin')renderAdmin();return;}
 try{await commitAdmin(data=>{
  const sub=adminSub(data,taskId,subId),todo=sub?.todos.find(n=>n.id===todoId);
  if(!todo||sub.status==='Cancel')throw Error('Planner entry is inactive or missing.');
  if(next==='Cancel')todo.statusBeforeCancel=todo.status;else delete todo.statusBeforeCancel;
  todo.status=next;todo.updatedAt=new Date().toISOString();
 });}catch(err){showError(err);}
 if(viewName==='Admin')renderAdmin();
}
async function requestAdminCancellation(b){
 if(saving)return;
 const d=b.dataset,todo=adminTarget(adminData,d.adminTaskId,d.adminSubId,d.adminTodoId);if(!todo)return;
 const row=b.closest('[data-admin-todo-row]')?.querySelector('[data-admin-todo] .shared-focus-text');row?.setAttribute('data-saving-fill','');row?.setAttribute('aria-busy','true');b.disabled=true;
 try{await setAdminTodoStatus(d.adminTaskId,d.adminSubId,d.adminTodoId,todo.status==='Cancel'?(todo.statusBeforeCancel==='Complete'?'Complete':'Pending'):'Cancel',false);}finally{row?.removeAttribute('data-saving-fill');row?.removeAttribute('aria-busy');b.disabled=false;}
}
async function toggleAdminRetired(b,kind){
 if(saving)return;
 const d=b.dataset,processing=kind==='comment'?[...b.closest('tr').querySelectorAll('.admin-comment-date,[data-admin-comment-toggle] .shared-focus-text')]:[];
 for(const el of processing){el.setAttribute('data-saving-fill','');el.setAttribute('aria-busy','true');}if(kind==='comment')b.disabled=true;
 try{await commitAdmin(data=>{
  const sub=adminSub(data,d.adminTaskId,d.adminSubId);
  const target=kind==='subtask'?sub:adminTarget(data,d.adminTaskId,d.adminSubId,d.adminTodoId)?.comments?.find(c=>c.id===d.adminCommentCancel);
  if(!target)throw Error('Planner entry no longer exists.');
  const cancelled=kind==='subtask'?'Cancel':'Cancelled';
  if(target.status===cancelled){
   if(kind==='subtask'&&!Object.hasOwn(target,'statusBeforeCancel'))delete target.status;
   else if(target.statusBeforeCancel===null&&kind==='subtask')delete target.status;
   else target.status=target.statusBeforeCancel==='Complete'?'Complete':'Pending';
   delete target.statusBeforeCancel;
  }else{target.statusBeforeCancel=target.status??null;target.status=cancelled;}
  target.updatedAt=new Date().toISOString();
 });}catch(err){showError(err);}
 finally{for(const el of processing){el.removeAttribute('data-saving-fill');el.removeAttribute('aria-busy');}if(kind==='comment')b.disabled=false;}
 if(viewName==='Admin')renderAdmin();
}
function selectAdminName(b){
 const d=b.dataset,open=b.getAttribute('aria-expanded')!=='true';
 adminDesignReturn=null;
 if(d.adminTask!==undefined){adminTaskId=d.adminTask;adminSelectedSub='';adminSelectedTodo='';adminTaskFolds.set(adminTaskId,open);}
 else if(d.adminSub!==undefined){adminTaskId=d.adminOwner;adminSelectedSub=d.adminSub;adminSelectedTodo='';adminSubFolds.set(adminSelectedSub,open);}
 else if(d.adminTodo!==undefined){adminTaskId=d.adminOwner;adminSelectedSub=d.adminParent;adminSelectedTodo=d.adminTodo;adminTodoFolds.set(adminSelectedTodo,open);}
 adminSelectionExplicit=true;const focused=wordFocus&&b.contains(wordFocus),attr=d.adminTask!==undefined?'data-admin-task':d.adminSub!==undefined?'data-admin-sub':'data-admin-todo',id=d.adminTask??d.adminSub??d.adminTodo;renderAdmin();const next=[...walletContent.querySelectorAll('button['+attr+']')].find(el=>el.getAttribute(attr)===id);if(next){if(focused){prepareSharedText(next);wordFocus=setWordTarget(wordFocus,next.querySelector('.shared-focus-text'),'data-word-focus');}const pane=walletContent.querySelector('[data-admin-scroll]');if(pane)pane.scrollTo({top:pane.scrollTop+next.getBoundingClientRect().top-pane.getBoundingClientRect().top-pane.clientTop,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});}
}
let adminOrderDrag=null;
function adminOrderTarget(el){const b=el.closest('button[data-admin-sub],button[data-admin-todo]');if(!b)return null;const d=b.dataset;return {button:b,id:d.adminTodo??d.adminSub,task:d.adminOwner,parent:d.adminParent??null,kind:d.adminTodo!==undefined?'todo':'sub'};}
function adminOrderMatches(a,b){return a&&b&&a.kind===b.kind&&a.task===b.task&&a.parent===b.parent;}
document.addEventListener('dragstart',e=>{const t=adminOrderTarget(e.target);if(!t||!t.button.closest('[data-admin-scroll]')||saving)return;clearTimeout(adminNameClick);adminOrderDrag=t;e.dataTransfer.setData('text/plain',t.id);e.dataTransfer.effectAllowed='move';startDragVisual(e,t.button);});
document.addEventListener('dragover',e=>{if(!adminOrderDrag)return;const t=adminOrderTarget(e.target);if(!adminOrderMatches(adminOrderDrag,t)||t.id===adminOrderDrag.id){clearDropMark();return;}e.preventDefault();e.dataTransfer.dropEffect='move';markDrop(e,t.button);});
document.addEventListener('drop',async e=>{if(!adminOrderDrag)return;const from=adminOrderDrag,to=adminOrderTarget(e.target);adminOrderDrag=null;clearDragVisual();if(!adminOrderMatches(from,to)||from.id===to.id)return;e.preventDefault();const rect=to.button.getBoundingClientRect(),after=e.clientY>=rect.top+rect.height/2;try{await commitAdmin(data=>{const owner=from.kind==='sub'?adminTask(data,from.task):adminSub(data,from.task,from.parent);if(!owner)throw Error('Planner list changed.');const ordered=from.kind==='sub'?adminOrderedSubtasks(owner):adminSortedTodos(owner.todos,owner.manualTodoOrder);const key=from.kind==='sub'?'manualSubtaskOrder':'manualTodoOrder';owner[key]=moveOrder(ordered.map(x=>x.id),from.id,to.id,after);});if(viewName==='Admin')renderAdmin();}catch(err){showError(err);}});
document.addEventListener('dragend',()=>{if(adminOrderDrag){adminOrderDrag=null;clearDragVisual();}});
function renameAdminEntry(b){
 if(saving||!b.isConnected)return;
 clearTimeout(adminNameClick);
 const d=b.dataset,taskId=d.adminTask??d.adminOwner,subId=d.adminSub??d.adminParent,todoId=d.adminTodo,field=todoId?'subject':'title';
 const entry=todoId?adminTarget(adminData,taskId,subId,todoId):subId?adminSub(adminData,taskId,subId):adminTask(adminData,taskId);
 if(!entry)return;
 const old=entry[field],input=document.createElement('input');input.dataset.adminRename='';input.setAttribute('aria-label','Edit name');input.value=old;input.style.fontSize=getComputedStyle(b).fontSize;input.style.fontWeight=getComputedStyle(b).fontWeight;
 const wrap=document.createElement('span');wrap.dataset.adminRenameWrap='';wrap.innerHTML=popupAction('check','Save name','data-admin-rename-save');const check=wrap.firstElementChild;wrap.prepend(input);b.replaceWith(wrap);input.focus();input.select();let finished=false;
 const finish=async(cancel=false)=>{
  if(finished)return;finished=true;
  const next=input.value.trim();
  if(cancel||!next||next===old){wrap.replaceWith(b);return;}
  input.readOnly=true;check.disabled=true;input.setAttribute('data-saving-fill','');input.setAttribute('aria-busy','true');
  try{await commitAdmin(data=>{
   const target=todoId?adminTarget(data,taskId,subId,todoId):subId?adminSub(data,taskId,subId):adminTask(data,taskId);
   if(!target||target[field]!==old)throw Error('Planner name changed elsewhere.');
   target[field]=next;target.userRenamed=true;target.updatedAt=new Date().toISOString();
  });}catch(err){showError(err);}
  finally{input.removeAttribute('data-saving-fill');input.removeAttribute('aria-busy');}
  if(viewName==='Admin')renderAdmin();
 };
 input.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key==='Escape'){e.preventDefault();finish(e.key==='Escape');}});
 check.addEventListener('click',e=>{e.stopPropagation();finish();});
}
walletContent.addEventListener('dblclick',e=>{
 const b=e.target.closest('button[data-admin-task],button[data-admin-sub],button[data-admin-todo]');if(b&&viewName==='Admin'){e.preventDefault();renameAdminEntry(b);}
});
function closeAdminStatusPickers(){walletContent.querySelectorAll('[data-admin-status-picker] .wallet-picker-options').forEach(p=>{hideFloating(p);p.parentElement.querySelector('[data-admin-status-toggle]').setAttribute('aria-expanded','false');});}
document.addEventListener('pointerdown',e=>{if(!e.target.closest('[data-admin-status-picker]'))closeAdminStatusPickers();},true);
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeAdminStatusPickers();});
walletContent.addEventListener('scroll',e=>{if(!e.target.closest?.('.wallet-picker-options'))closeAdminStatusPickers();},true);
function handleAdminClick(b){
 const d=b.dataset;
 if(d.adminStatusToggle!==undefined){const p=b.parentElement.querySelector('.wallet-picker-options'),open=p.hidden;closeAdminStatusPickers();closeAdminDesignPickers();if(open){showFloating(p,b);b.setAttribute('aria-expanded','true');}return true;}
 if(d.adminStatusChoice!==undefined){const w=b.closest('[data-admin-status-picker]'),ids=w.dataset;closeAdminStatusPickers();setAdminTodoStatus(ids.adminTaskId,ids.adminSubId,ids.adminTodoId,d.adminStatusChoice);return true;}
 if(d.adminCommentAdd!==undefined){const id=d.adminCommentAdd,form=b.closest('.admin-right')?.querySelector('[data-admin-comment-form]');if(!form)return true;const open=form.hidden;form.hidden=!open;if(open)adminCommentForms.add(id);else adminCommentForms.delete(id);b.setAttribute('aria-expanded',String(open));if(open)form.elements.title.focus();return true;}
 if(d.adminCommentCancel!==undefined){toggleAdminRetired(b,'comment');return true;}
 if(d.adminSubCancel!==undefined){toggleAdminRetired(b,'subtask');return true;}
 if(d.adminCommentScroll!==undefined){const field=b.closest('[data-admin-comment-form]')?.elements.note;if(field)field.scrollBy({top:Number(d.adminCommentScroll)*field.clientHeight,behavior:'auto'});return true;}
 if(d.adminDesignPopout!==undefined){openAdminMirror(d.adminDesignGroup);return true;}
 if(d.adminDesignLink!==undefined){openAdminDesignLink(d.adminDesignLink,d.adminDesignField);return true;}
 if(d.adminDesignBack!==undefined){returnAdminDesignLink();return true;}
 if(d.adminRetry!==undefined){loadAdmin(true);return true;}
 if(d.adminCommentToggle!==undefined){
  const open=b.getAttribute('aria-expanded')!=='true';if(open)adminOpenComments.add(d.adminCommentToggle);else adminOpenComments.delete(d.adminCommentToggle);
  b.setAttribute('aria-expanded',String(open));b.closest('tr').nextElementSibling.hidden=!open;return true;
 }
 if(d.adminTask!==undefined||d.adminSub!==undefined||d.adminTodo!==undefined){
  clearTimeout(adminNameClick);adminNameClick=setTimeout(()=>{if(b.isConnected&&viewName==='Admin'&&!saving)selectAdminName(b);},350);return true;
 }
 if(d.adminDesignSave!==undefined){saveAdminDesign(b);return true;}
 if(d.adminDesignRestore!==undefined){saveAdminDesign(b,true);return true;}
 if(d.adminRetire!==undefined){requestAdminCancellation(b);return true;}
 return false;
}
function adminBulletEnter(value,start,end){
 const lineStart=value.lastIndexOf('\n',start-1)+1;
 const next=value.indexOf('\n',start),lineEnd=next<0?value.length:next;
 const line=value.slice(lineStart,lineEnd);
 if(!line.startsWith('- ')||start<lineStart+2||end>lineEnd)return null;
 if(line.trim()==='-'&&start===end)return {start:lineStart,end:lineEnd,text:''};
 return {start,end,text:'\n- '};
}
walletContent.addEventListener('keydown',e=>{
 const field=e.target;
 if(e.key!=='Enter'||e.shiftKey||e.ctrlKey||e.altKey||e.metaKey||e.isComposing||e.defaultPrevented||!field.matches('[data-admin-comment-form] textarea[name="note"]'))return;
 const change=adminBulletEnter(field.value,field.selectionStart,field.selectionEnd);
 if(!change)return;
 e.preventDefault();field.setRangeText(change.text,change.start,change.end,'end');
 field.dispatchEvent(new Event('input',{bubbles:true}));
});
walletContent.addEventListener('input',e=>{
 const form=e.target.closest('[data-admin-comment-form]');if(form&&e.target.name==='note')adminDrafts.set(form.dataset.adminTargetId,e.target.value);if(form&&e.target.name==='title')adminTitleDrafts.set(form.dataset.adminTargetId,e.target.value);
});
walletContent.addEventListener('submit',async e=>{
 const form=e.target.closest('[data-admin-comment-form]');if(!form)return;e.preventDefault();if(saving)return;
 const taskId=form.dataset.adminTaskId,subId=form.dataset.adminSubId,todoId=form.dataset.adminTodoId,targetId=form.dataset.adminTargetId,field=form.elements.note,note=field.value.trim(),titleField=form.elements.title,commentTitle=titleField.value.trim(),button=form.querySelector('button[type=submit]'),error=form.querySelector('[data-form-error]');
 if(!note||!commentTitle)return;button.disabled=true;field.readOnly=true;titleField.readOnly=true;button.setAttribute('data-saving-fill','');button.setAttribute('aria-busy','true');error.textContent='';error.hidden=true;
 const now=new Date().toISOString(),comment={id:crypto.randomUUID(),title:commentTitle,text:note,kind:'comment',status:'Pending',createdAt:now,updatedAt:now};
 try{await commitAdmin(data=>appendAdminComment(data,taskId,subId,todoId,comment));adminDrafts.delete(targetId);adminTitleDrafts.delete(targetId);adminCommentForms.delete(targetId);if(viewName==='Admin')renderAdmin();}
 catch(err){error.textContent=err.message;error.hidden=false;field.readOnly=false;titleField.readOnly=false;button.disabled=false;button.removeAttribute('data-saving-fill');button.removeAttribute('aria-busy');}
});
const sharedTextSelector='#quiz-toolbar-actions button,#quiz-list .entry-row:not([data-category-toggle]),#planner-content :is(button,summary):not([data-popup-icon],[role="switch"],[data-design-colour],.wallet-arrow),.wallet-dialog[data-quiz-planner] :is(button,summary):not([data-popup-icon],[role="switch"],[data-design-colour],.wallet-arrow)';
let wordFocus=null,wordHover=null,wordKeyboard=null;
function setWordTarget(previous,next,attr){if(previous!==next){previous?.removeAttribute(attr);next?.setAttribute(attr,'');}return next;}
function prepareSharedText(root){
 const nodes=new Set(root.querySelectorAll?root.querySelectorAll(sharedTextSelector):[]);
 if(root.nodeType===1){const owner=root.closest(sharedTextSelector);if(owner)nodes.add(owner);}
 for(const button of nodes){
  if(button.matches('[data-admin-task],[data-admin-sub],[data-admin-todo]'))button.querySelector(':scope > span')?.classList.add('shared-focus-text');
  const walker=document.createTreeWalker(button,NodeFilter.SHOW_TEXT),texts=[];
  for(let node=walker.nextNode();node;node=walker.nextNode()){
   const parent=node.parentElement;
   if(!node.textContent.trim()||!parent||parent.closest('svg,script,style,.admin-status,[aria-hidden="true"],input,textarea,select'))continue;
   if(parent.closest('.shared-focus-text'))continue;
   texts.push(node);
  }
  for(const node of texts){
   const parent=node.parentElement;if(!parent)continue;
   if(parent.matches('.marker,.cell-text')&&parent.childNodes.length===1){parent.classList.add('shared-focus-text');continue;}
   const label=document.createElement('span');label.className='shared-focus-text';label.textContent=node.textContent;node.replaceWith(label);
  }
  // Existing picker/nav spans may be updated by textContent. Keep them as the visible label.
  if(button.matches('[data-view],.wallet-picker-button')){
   const label=button.querySelector(':scope > span:not(.nav-icon)');
   if(label){label.classList.add('shared-focus-text');const nested=label.querySelector(':scope > .shared-focus-text');if(nested&&label.childNodes.length===1)nested.replaceWith(document.createTextNode(nested.textContent));}
  }
  for(const label of button.querySelectorAll('.shared-focus-text:not(.nav-icon)')){
   if(button.matches('[data-form-tab]'))label.classList.toggle('marker',!button.hasAttribute('data-score-subject')||button.getAttribute('aria-pressed')==='true');
   if(label.querySelector(':scope > .shared-label-text'))continue;
   if(label.childNodes.length!==1||!(label.firstChild.nodeType===Node.TEXT_NODE||label.firstElementChild?.matches('s')))continue;
   const text=document.createElement('span');text.className='shared-label-text';text.append(label.firstChild);label.append(text);
  }
  if(button.querySelector('.shared-focus-text'))button.setAttribute('data-shared-text','');
  const directLabels=[...button.querySelectorAll(':scope > .shared-focus-text:not(.nav-icon)')];
  const restPill=button.matches('button')&&directLabels.length===1&&(!button.matches('.entry-row,.calendar-event,.calendar-cell,.wallet-picker-button,.wallet-choice,.admin-action,[data-admin-task],[data-admin-sub],[data-admin-todo],[data-admin-comment-toggle],[data-form-tab],.wallet-date-grid button,.wallet-date-input button,[data-element-inspector] button')||button.matches('.wallet-choice[data-add-option]'));
  button.toggleAttribute('data-rest-text-pill',restPill);
 }
}

const sharedTextObserver=new MutationObserver(records=>{const roots=new Set();for(const record of records){if(record.target.nodeType===1)roots.add(record.target);for(const node of record.addedNodes)if(node.nodeType===1)roots.add(node);}for(const root of roots)prepareSharedText(root);});
sharedTextObserver.observe(mainPage,{childList:true,subtree:true});
const quizListPanel=document.getElementById("quiz-list");
quizListPanel.insertAdjacentHTML("beforeend",arrows);
quizListPanel.addEventListener("click",e=>{const button=e.target.closest(".scroll-buttons button[data-scroll]");if(button)document.getElementById("quiz-levels").scrollBy({top:Number(button.dataset.scroll)*180,behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth"});});
function wordTarget(target){let label=target.closest?.('.shared-focus-text');const button=target.closest?.(sharedTextSelector);if(!label&&button){const labels=[...button.querySelectorAll('.shared-focus-text')].filter(el=>el.getClientRects().length);if(labels.length===1)label=labels[0];}return label&&label.closest(sharedTextSelector)&&!label.closest('button:disabled,[data-saving-fill]')?label:null;}
document.addEventListener('pointermove',e=>{if(e.pointerType==='mouse'||e.pointerType==='pen')wordHover=setWordTarget(wordHover,e.target.closest('.shared-focus-text')?wordTarget(e.target):null,'data-word-hover');});
document.addEventListener('pointerout',e=>{if(wordHover&&(!e.relatedTarget||!wordHover.contains(e.relatedTarget)))wordHover=setWordTarget(wordHover,null,'data-word-hover');});
document.addEventListener('click',e=>{wordFocus=setWordTarget(wordFocus,wordTarget(e.target),'data-word-focus');wordKeyboard=setWordTarget(wordKeyboard,null,'data-word-keyboard');},true);
document.addEventListener('focusin',e=>{const b=e.target.closest?.(sharedTextSelector);if(b?.matches(':focus-visible'))wordKeyboard=setWordTarget(wordKeyboard,[...b.querySelectorAll('.shared-focus-text')].find(el=>el.getClientRects().length)||null,'data-word-keyboard');});
document.addEventListener('focusout',()=>{wordKeyboard=setWordTarget(wordKeyboard,null,'data-word-keyboard');});

function visibleDesignField(group,key){
 const sub=adminData?.tasks.find(t=>t.id==='design')?.subtasks.find(s=>s.formGroup===group||s.id===group);
 return !Array.isArray(sub?.fields)||sub.fields.includes(key)||(group==='backup-todo-design-defaults-typography'&&key.startsWith('mobile-'));
}
// Use the existing signed-in Quiz account and preserve its existing folder.
const DRIVE='https://www.googleapis.com/drive/v3/files';
let adminOwner=null;
async function request(url,access,owner,options={}){
 if(!owner||owner!==signedInUserId)throw Error('Sign in again to open the planner.');
 const response=await fetch(url,{...options,headers:{Authorization:'Bearer '+access,...options.headers}});
 if(owner!==signedInUserId)throw Error('Google account changed.');
 if(!response.ok)throw Error(response.status===403||response.status===404?'Quiz planner is not accessible to this Google sign-in.':'Google Drive could not open or save the planner.');
 return response.json();
}
async function readAdmin(access,owner,file){return validateAdmin(await request(DRIVE+'/'+encodeURIComponent(file)+'?alt=media',access,owner));}
// Reuse Wallet Room's folder lookup, locked file creation and multipart Drive upload.
async function findAdmin(access,owner){
 async function list(q,fields){
  let page='',matches=[];
  do{const query=new URLSearchParams({q,fields:'nextPageToken,files('+fields+')',pageSize:'100'});if(page)query.set('pageToken',page);const result=await request(DRIVE+'?'+query,access,owner);matches.push(...(result.files||[]));page=result.nextPageToken||'';}while(page);
  return matches;
 }
 const folders=await list("trashed = false and mimeType = 'application/vnd.google-apps.folder' and (name = 'Quiz Room' or name = 'Quiz room')","id,name");
 if(folders.length!==1)throw Error(folders.length?'More than one Quiz Room folder found. No changes made.':'Existing Quiz Room folder is not accessible. No replacement folder was created.');
 const folder=folders[0].id;
 const ensure=async()=>{
  const matches=await list("trashed = false and '"+folder+"' in parents and name = 'quiz-admin.json'","id,name,mimeType");
  if(matches.length>1)throw Error('Multiple planner files found. No changes made.');
  if(matches.length===1){
   if(matches[0].mimeType!=='application/json')throw Error('Existing planner has an unexpected file type. No changes made.');
   return matches[0].id;
  }
  // Temporary migration seed. The existing private JSON is transferred through Drive.
  const boundary='quiz_admin_'+crypto.randomUUID();
  const metadata={name:'quiz-admin.json',mimeType:'application/json',parents:[folder],appProperties:{quizRoom:'admin-v1'}};
  const seed={schemaVersion:1,showAdmin:true,tasks:[],designSettings:{values:{},merges:{},labels:{}},migrationPending:true};
  const body=['--'+boundary,'Content-Type: application/json; charset=UTF-8','',JSON.stringify(metadata),'--'+boundary,'Content-Type: application/json; charset=UTF-8','',JSON.stringify(seed),'--'+boundary+'--',''].join('\r\n');
  const created=await request('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id',access,owner,{method:'POST',headers:{'Content-Type':'multipart/related; boundary='+boundary},body});
  if(!created.id)throw Error('Planner file creation could not be confirmed.');
  return created.id;
 };
 if(!navigator.locks)throw Error('Open Quiz Room in a browser that supports safe file creation.');
 return navigator.locks.request('quiz-room-admin:'+folder,ensure);
}
async function loadAdmin(retry=false){
 if(adminLoading)return adminLoading;if(adminData&&!retry&&adminOwner===signedInUserId)return;
 const owner=signedInUserId;adminError='';
 tab.setAttribute('data-saving-fill','');tab.setAttribute('aria-busy','true');
 adminLoading=(async()=>{try{const access=await freshScoreToken(),id=await findAdmin(access,owner),data=await readAdmin(access,owner,id);if(owner!==signedInUserId)return;if(data.migrationPending===true)throw Error('Planner file connected. Existing settings need to be transferred before editing.');adminData=data;adminId=id;adminOwner=owner;applyAdminDesign();}catch(e){adminError=e.message;adminData=null;adminId=null;}finally{adminLoading=null;tab.removeAttribute('data-saving-fill');tab.removeAttribute('aria-busy');if(viewName==='Admin')renderAdmin();}})();
 return adminLoading;
}
async function commitAdmin(change){
 if(saving||!adminId||adminOwner!==signedInUserId)throw Error('Please reopen Project Planner.');
 saving=true;const owner=adminOwner,file=adminId;document.getElementById('logout').disabled=true;
 const work=async()=>{const access=await freshScoreToken(),fresh=await readAdmin(access,owner,file),next=JSON.parse(JSON.stringify(fresh));change(next);validateAdmin(next);if(JSON.stringify(await readAdmin(access,owner,file))!==JSON.stringify(fresh))throw Error('Planner changed elsewhere. Try again.');
 await request('https://www.googleapis.com/upload/drive/v3/files/'+encodeURIComponent(file)+'?uploadType=media&fields=id',access,owner,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify(next)});
 adminData=await readAdmin(access,owner,file);};
 try{if(navigator.locks)await navigator.locks.request('quiz-room-admin:'+file,work);else await work();}finally{saving=false;document.getElementById('logout').disabled=false;}
}
function applyAdminDesign(values=effectiveAdminDesign(),merges=effectiveDesignMerges()){
 // Use the destination's shared design variables; do not import the Wallet page selectors.
 const root=mainPage.style;
 for(const f of Object.values(adminDesignFields)){
  if(!f[4]||f[2]==='locked'||['main-width','main-height','workspace-height'].includes(f[0]))continue;
  root.removeProperty(f[4]);
  const key=resolveDesignKey(f[0],merges),linked=key!==f[0]||Object.values(merges).includes(key);
  if(!linked&&!Object.hasOwn(values,key)&&adminDesignSections[f[0]]!=='Group color'&&!editableSharedKeys.has(f[0]))continue;
  const v=designValue(f[0],values,merges);
  if(validDesignValue(f,v))root.setProperty(f[4],f[0]==='font'?adminDesignFontStacks[v]:f[2]==='number'?v+designUnit(f):String(v));
 }
 root.setProperty('--design-t2-border',designValue('field-style',values,merges)==='boxed'?'var(--design-card-border,1px) solid var(--design-field-border)':'0');
 root.setProperty('--design-t2-bottom',designValue('field-style',values,merges)==='boxed'?'var(--design-card-border,1px) solid var(--design-field-border)':'var(--design-underline-thickness,2px) solid var(--design-blue)');
 root.setProperty('--design-t2-radius',designValue('field-style',values,merges)==='boxed'?'var(--field-padding)':'0');
 root.setProperty('--design-t2-bg',designValue('field-style',values,merges)==='boxed'?'var(--paper)':'transparent');
 // Existing absolute frame uses this shared gap for navigation alignment.
 frame.style.setProperty('--gap',getComputedStyle(mainPage).getPropertyValue('--gap'));alignStage3();renderScoreWindow();
}
function refreshDetail(win){if(win.open){const opacity=win.querySelector('[data-mirror-opacity]')?.value||'100';win.innerHTML='<div class="wallet-form">'+renderAdminMirror(win.detailSpec.args[0])+'</div>';const range=win.querySelector('[data-mirror-opacity]');if(range)range.value=opacity;prepareSharedText(win);}}
function openAdminMirror(group){if(!group)return;for(const win of adminMirrorWindows())win.close();const win=document.createElement('dialog');win.className='wallet-dialog admin-design-mirror';win.dataset.quizPlanner='';win.detailSpec={kind:'adminDesign',args:[group]};win.innerHTML='<div class="wallet-form">'+renderAdminMirror(group)+'</div>';mainPage.append(win);detailWindows.set(group,win);win.addEventListener('close',()=>{detailWindows.delete(group);win.remove();});win.show();raiseWindow(win);installPopupDrag(win);prepareSharedText(win);}
function redrawDesignMerge(){clearAdminDesignPoint();applyAdminDesign();if(viewName==='Admin')renderAdmin();for(const w of adminMirrorWindows())refreshDetail(w);}
async function mergeAdminDesign(from,to){if(saving||!adminData||!designAdminMode)return;const plan=proposedDesignMerge(from,to);if(!plan){showError(Error('These settings cannot be merged at the selected value.'));return;}if(!await themeConfirm('Merge '+plan.members.map(k=>adminDesignLabel(k)).join(', ')+' into '+adminDesignLabel(plan.b)+'?'))return;beginDesignDraft();adminDesignMergeUndo.push({...adminDesignMergeDraft});adminDesignMergeDraft=plan.next;redrawDesignMerge();}
document.addEventListener('dragstart',e=>{const el=e.target.closest('[data-design-merge-key]');if(!el||saving||!e.dataTransfer)return;adminDesignDragging=el.dataset.designMergeKey;e.dataTransfer.setData('text/plain',adminDesignDragging);e.dataTransfer.effectAllowed='move';});
document.addEventListener('dragover',e=>{if(!adminDesignDragging)return;clearDesignDrop();const row=e.target.closest('[data-design-merge-row]');if(!row||!proposedDesignMerge(adminDesignDragging,row.dataset.designMergeRow))return;e.preventDefault();row.setAttribute('data-design-drop','');});
document.addEventListener('drop',e=>{if(!adminDesignDragging)return;const from=adminDesignDragging,row=e.target.closest('[data-design-merge-row]');adminDesignDragging=null;clearDesignDrop();if(row){e.preventDefault();mergeAdminDesign(from,row.dataset.designMergeRow);}});
document.addEventListener('dragend',()=>{adminDesignDragging=null;clearDesignDrop();});
async function saveAdminDesign(button,restore=false){
 if(saving||!adminData||!designAdminMode)return;
 if(restore&&adminDesignDraft){if(await themeConfirm('Discard the unsaved design changes and merges?')){clearDesignDraft();redrawDesignMerge();}return;}
 if(restore){if(!adminData.designSettings?.previous||!await themeConfirm('Restore the previous saved design settings?'))return;}
 else if(!adminDesignDraft||[...document.querySelectorAll('[data-admin-design-form]')].filter(f=>!f.closest('[hidden]')).some(f=>!f.reportValidity()))return;
 const base=restore?JSON.stringify(designState()):adminDesignBase,values=restore?null:{...adminDesignDraft},merges=restore?null:{...effectiveDesignMerges()};
 const b=button.closest('.admin-right')?.querySelector('[data-admin-todo]');if(b)prepareSharedText(b);const animation=b?.querySelector('.shared-focus-text')||button;
 button.disabled=true;animation.setAttribute('data-saving-fill','');button.setAttribute('aria-busy','true');
 try{await commitAdmin(data=>{const current=designState(data);if(JSON.stringify(current)!==base)throw Error('Design settings changed elsewhere. Reopen Project Planner before saving.');
 const old=data.designSettings||{},nextValues=restore?cleanAdminDesign(old.previous):values,nextMerges=restore?cleanDesignMerges(old.previousMerges):cleanDesignMerges(merges);
 for(const [child,parent] of Object.entries(nextMerges))if(!designFits(adminDesignFields[child],designValue(parent,nextValues,nextMerges)))throw Error('A merged value no longer fits all linked settings.');
 const preserve=Object.fromEntries(Object.entries(old.values||{}).filter(([key])=>!adminDesignFields[key]));
 data.designSettings={...old,values:{...preserve,...nextValues},merges:nextMerges,previous:old.values||{},previousMerges:old.merges||{},updatedAt:new Date().toISOString()};});
 clearDesignDraft();redrawDesignMerge();}catch(err){showError(err);}finally{button.disabled=false;animation.removeAttribute('data-saving-fill');button.removeAttribute('aria-busy');}
}
document.addEventListener('input',e=>{if(e.target.matches('[data-mirror-opacity]')){e.target.closest('.admin-design-mirror')?.style.setProperty('--mirror-opacity',String(Number(e.target.value)/100));return;}if(e.target.matches('[data-design-key]'))editAdminDesign(e.target);});
document.addEventListener('change',e=>{if(e.target.matches('[data-design-key]'))editAdminDesign(e.target);});
document.addEventListener('submit',e=>{if(e.target.matches('[data-admin-design-form]'))e.preventDefault();});
function syncAdminVisibility(){tab.hidden=!designAdminMode;gear.setAttribute('aria-pressed',String(designAdminMode));gear.title=designAdminMode?'Hide Project Planner':'Show Project Planner';gear.setAttribute('aria-label',gear.title);document.body.toggleAttribute('data-design-admin',designAdminMode);}
async function leaveAdmin(){if(adminDesignDraft&&!await themeConfirm('Discard unsaved CSS changes and leave Planner?'))return false;if(adminDesignDraft){clearDesignDraft();applyAdminDesign();}closeDetailWindows();viewName='Quiz';walletContent.hidden=true;quizPanel.hidden=false;tab.setAttribute('aria-pressed','false');for(const b of document.querySelectorAll('#subject-navigation button'))b.setAttribute('aria-pressed',String(b.dataset.subject===navigationSubject));return true;}
gear.addEventListener('click',async()=>{if(saving||adminLoading)return;if(designAdminMode){if(!await leaveAdmin())return;designAdminMode=false;syncAdminVisibility();}else{designAdminMode=true;syncAdminVisibility();await loadAdmin();}});
tab.addEventListener('click',async()=>{if(saving)return;viewName='Admin';walletContent.hidden=false;quizPanel.hidden=true;tab.setAttribute('aria-pressed','true');for(const b of document.querySelectorAll('#subject-navigation button'))b.setAttribute('aria-pressed','false');renderAdmin();await loadAdmin();});
document.getElementById('subject-navigation').addEventListener('click',async e=>{if(viewName!=='Admin')return;const b=e.target.closest('button[data-subject]');if(!b)return;e.stopImmediatePropagation();if(await leaveAdmin())openSubject(b.dataset.subject);},true);
document.addEventListener('click',e=>{const b=e.target.closest('button');if(!b||!b.closest('#planner-content,.wallet-dialog[data-quiz-planner]'))return;if(b.hasAttribute('data-close')){b.closest('dialog')?.close();return;}if(b.hasAttribute('data-design-merge-undo')){undoAdminDesignMerge();return;}if(b.dataset.scroll!==undefined){const win=b.closest('dialog');if(win){win.querySelector('.admin-note-scroll,[data-popup-scroll-body]')?.scrollBy({top:Number(b.dataset.scroll)*180,behavior:'smooth'});}else scrollAdmin(Number(b.dataset.scroll));return;}handleAdminClick(b);});


/* Score window: reuse the PP dialog, B1 labels, icon actions and centred scroll controls. */
const scoreButton=document.getElementById('score-button');
let scoreWindow=null,scoreSubject=null,scoreOwner=null;
const scoreFolds=new Map();
function setScorePin(win,pinned){
 win.dataset.pinned=String(pinned);
 const pin=win.querySelector('[data-score-pin]');
 pin.setAttribute('aria-pressed',String(pinned));
 pin.setAttribute('aria-label',pinned?'Unpin window':'Pin window');
 pin.title=pinned?'Unpin window':'Pin window';
 pin.classList.toggle('selected',pinned);
 win.querySelector('[data-close]').hidden=!pinned;
}
function renderScoreWindow(){
 const win=scoreWindow;
 if(!win?.open)return;
 if(!signedInUserId||signedInUserId!==scoreOwner||homeScoresCacheUserId!==scoreOwner){win.close();return;}
 const records=subjectScoreRecords(),names=scoreSubjects(records);
 if(!names.includes(scoreSubject))scoreSubject=names.includes(navigationSubject)?navigationSubject:names[0]||null;
 const tabs=win.querySelector('[data-score-tabs]'),body=win.querySelector('[data-popup-scroll-body]');
 const top=body.scrollTop;
 tabs.innerHTML=names.map(subject=>{
  const active=subject===scoreSubject;
  return '<button type="button" data-form-tab="'+esc(subject)+'" data-score-subject="'+esc(subject)+'" data-subject-group="'+subjectGroup(subject)+'" class="'+(active?'selected':'')+'" aria-pressed="'+active+'"><span class="shared-focus-text'+(active?' marker':'')+'"><span class="shared-label-text">'+esc(subject)+'</span></span></button>';
 }).join('');
 const groups=groupedScoreRecords(scoreSubject,records);
 body.dataset.subjectGroup=String(subjectGroup(scoreSubject));
 body.innerHTML=groups.length?groups.map(([level,rows])=>{
  const key=JSON.stringify([scoreSubject,level]),open=scoreFolds.get(key)??true;
  return '<section class="record-date-group"><button class="entry-row" type="button" data-category-toggle="'+esc(level)+'" data-score-level="'+esc(level)+'" aria-expanded="'+open+'"><strong>'+esc(level)+'</strong><span aria-hidden="true">'+popupIcon('right')+'</span></button><div role="table" aria-label="'+esc(level+' scores')+'" data-category-rows'+(open?'':' hidden')+'>'+rows.map(record=>{
   const date=adminDesignDate(String(record.date||'').slice(0,10))||'-',percent=Math.round(100*record.score/record.total)+'%';
   return '<div class="score-record" role="row"><span role="cell"><span class="cell-text" title="'+esc(record.quiz)+'">'+esc(record.quiz)+'</span></span><span role="cell" title="'+esc(date)+'">'+esc(date)+'</span><span role="cell">'+esc(percent)+'</span></div>';
  }).join('')+'</div></section>';
 }).join(''):'<p>-</p>';
 body.scrollTop=top;
 prepareSharedText(win);
}
function positionScoreWindow(win,left,top){
 const bounds=mainPage.getBoundingClientRect(),frameBounds=frame.getBoundingClientRect();
 const scale=frameBounds.width/frame.offsetWidth||1;
 Object.assign(win.style,{margin:'0',right:'auto',bottom:'auto',left:Math.max(0,Math.min((left-bounds.left)/scale,mainPage.clientWidth-win.offsetWidth))+'px',top:Math.max(0,Math.min((top-bounds.top)/scale,mainPage.clientHeight-win.offsetHeight))+'px'});
}
function openScoreWindow(){
 if(!signedInUserId||homeScoresCacheUserId!==signedInUserId)return;
 if(scoreWindow?.open){raiseWindow(scoreWindow);return;}
 scoreOwner=signedInUserId;scoreSubject=navigationSubject;scoreFolds.clear();
 const win=document.createElement('dialog');win.id='score-dialog';win.className='wallet-dialog';win.dataset.quizPlanner='';win.setAttribute('aria-label','Score');
 win.innerHTML='<div class="wallet-form"><div class="wallet-row"><h2>Score</h2><div class="wallet-actions">'+popupAction('pin','Pin window','data-score-pin aria-pressed="false"')+popupAction('close','Close','data-close hidden')+'</div></div><div class="wallet-actions score-tabs" data-score-tabs aria-label="Subjects"></div><div class="wallet-scroll" data-popup-scroll-body></div>'+arrows+'</div>';
 mainPage.append(win);scoreWindow=win;
 win.addEventListener('close',()=>{if(scoreWindow===win){scoreWindow=null;scoreOwner=null;scoreButton.setAttribute('aria-expanded','false');}win.remove();},{once:true});
 win.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;
  if(b.hasAttribute('data-score-pin')){setScorePin(win,win.dataset.pinned!=='true');return;}
  if(b.hasAttribute('data-score-subject')){scoreSubject=b.dataset.scoreSubject;win.querySelector('[data-popup-scroll-body]').scrollTop=0;renderScoreWindow();return;}
  if(b.hasAttribute('data-score-level')){
   const open=b.getAttribute('aria-expanded')!=='true';
   scoreFolds.set(JSON.stringify([scoreSubject,b.dataset.scoreLevel]),open);b.setAttribute('aria-expanded',String(open));b.nextElementSibling.hidden=!open;
  }
 });
 win.show();raiseWindow(win);setScorePin(win,false);installPopupDrag(win,(left,top)=>positionScoreWindow(win,left,top));
 scoreButton.setAttribute('aria-expanded','true');
 renderScoreWindow();
}
scoreButton.addEventListener('click',openScoreWindow);
document.addEventListener('click',e=>{
 if(scoreWindow?.open&&scoreWindow.dataset.pinned!=='true'&&!scoreWindow.contains(e.target)&&!scoreButton.contains(e.target))scoreWindow.close();
},true);
document.addEventListener('quiz-scores-updated',renderScoreWindow);
document.getElementById('logout').addEventListener('click',()=>{if(scoreWindow?.open)scoreWindow.close();});

})();
