/* shared helpers for every page */
(()=>{
'use strict';
const H=['2asq2hfl64b','h3j2z9etti','1l44eq7b8d9','2b113r75nsv','169gyoey4av','1vfwl88pt9l']; /* key hashes */
const PAGES=['index.html','q2.html','q3.html','q4.html','q5.html','q6.html','done.html'];
const $=(s,r=document)=>r.querySelector(s), $$=(s,r=document)=>[...r.querySelectorAll(s)];
const KEY='cq2';
let S={nick:'',amb:'',keys:[null,null,null,null,null,null],levelAt:{},wrong:[],startedAt:0,finishedAt:0,dl:0,hints:0,rev:0};
/* Progress lives in localStorage so it survives closing the tab or reloading.
   Older builds used sessionStorage — migrate any such state once. */
let LS=null;try{LS=window.localStorage;}catch(e){LS=null;}
(function load(){
  try{
    let raw=LS&&LS.getItem(KEY);
    if(!raw){try{const old=sessionStorage.getItem(KEY);if(old){raw=old;if(LS)LS.setItem(KEY,old);}}catch(e){}}
    if(raw)Object.assign(S,JSON.parse(raw)||{});
    if(!Array.isArray(S.keys)||S.keys.length!==6)S.keys=[null,null,null,null,null,null];
    if(!S.levelAt||typeof S.levelAt!=='object')S.levelAt={};
    if(!Array.isArray(S.wrong))S.wrong=[];
  }catch(e){}
})();
const save=()=>{try{if(LS)LS.setItem(KEY,JSON.stringify(S));else sessionStorage.setItem(KEY,JSON.stringify(S));}catch(e){}};
/* Save the run on the server too (keyed to the picked attempt = S.cid), so staff can see progress and the
   student can carry on from another device. Best-effort and throttled; failures never block the game. */
let SERVER='https://cyber-attendance.dinethyasuru.workers.dev';
try{const pin=LS&&LS.getItem('att-server-pin');if(pin&&/^http:\/\/localhost:\d+$/.test(pin))SERVER=pin;}catch(e){}
function cqState(){
  const found=S.keys.filter(Boolean).length,pageLvl=(page>=1&&page<=6)?page:(page>=7?6:0);
  return {nick:S.nick||'',amb:S.amb||'',cert:S.cert||'',attend:S.attend||'',pwStore:S.pwStore||'',pwRemember:S.pwRemember||'',
    keys:S.keys,levelAt:S.levelAt,wrong:(S.wrong||[]).slice(-50),level:Math.max(found,pageLvl),
    startedAt:S.startedAt||0,finishedAt:S.finishedAt||0,dl:S.dl||0,hints:S.hints||0,rev:Number(S.rev)||0};
}
function post(body){try{const c=new AbortController(),t=setTimeout(()=>c.abort(),15000);
  return fetch(SERVER,{method:'POST',body:JSON.stringify(body),signal:c.signal}).then(r=>r.json()).then(r=>{clearTimeout(t);return r;},()=>{clearTimeout(t);return null;});
}catch(e){return Promise.resolve(null);}}
let syncT=null;
function sync(now){
  if(!S.cid||!S.nick)return Promise.resolve(null);
  if(syncT){clearTimeout(syncT);syncT=null;}
  // the server refuses a save from a copy older than a facilitator's reset/move: then load the server's copy instead
  const go=()=>post({action:'cqSave',id:S.cid,state:cqState()}).then(r=>{if(r&&!r.ok&&r.reason==='stale')check();return r;});
  if(now)return go();
  return new Promise(res=>{syncT=setTimeout(()=>{syncT=null;go().then(res);},1200);});
}
function pull(id){return post({action:'cqLoad',id:id});}
/* A facilitator can reset a run or move it to a level (CyberQuest tab of the attendance page). The server stamps each
   such change with a rising number (rev). When the server's rev is newer than the one this device holds, the server's
   copy wins over the progress kept here: a reset clears it, a move replaces the keys. force = take the server's copy
   even when it is not newer (a name picked on a new device).
   Returns 'reset', 'applied' or null. */
const RUN=['nick','amb','pwStore','pwRemember','keys','levelAt','wrong','startedAt','finishedAt','dl','hints'];
function clearRun(){
  try{if(LS&&S.nick)LS.removeItem('cq2q4:'+S.nick);}catch(e){}
  S.nick='';S.amb='';S.pwStore='';S.pwRemember='';S.keys=[null,null,null,null,null,null];S.levelAt={};S.wrong=[];
  S.startedAt=0;S.finishedAt=0;S.dl=0;S.hints=0;
}
function adopt(p,force){
  if(!p||!p.ok)return null;
  const rev=Number(p.rev)||0,newer=rev>(Number(S.rev)||0);
  if(p.found&&p.state&&(newer||force)){
    const st=p.state;
    if(newer){clearRun();}
    ['cert','attend'].concat(RUN).forEach(f=>{if(st[f]!=null)S[f]=st[f];});
    if(!Array.isArray(S.keys)||S.keys.length!==6)S.keys=[null,null,null,null,null,null];
    if(!S.levelAt||typeof S.levelAt!=='object')S.levelAt={};
    if(!Array.isArray(S.wrong))S.wrong=[];
    S.rev=Math.max(rev,Number(S.rev)||0);save();return 'applied';
  }
  if(!p.found&&newer){clearRun();S.rev=rev;save();return 'reset';}
  return null;
}
/* on every page: ask the server whether staff changed this run, and if so go where the student now belongs */
let checking=null;
function check(){
  if(!S.cid)return Promise.resolve(null);
  if(checking)return checking;
  checking=pull(S.cid).then(p=>{
    const r=adopt(p,false);
    if(r){
      if(syncT){clearTimeout(syncT);syncT=null;}
      const to=r==='reset'?PAGES[0]:(resumeTarget()||PAGES[0]);
      if(page===1&&to===PAGES[0])location.reload();
      else location.replace(to);
    }
    return r;
  }).finally(()=>{checking=null;});
  return checking;
}
function bump(field,by){S[field]=(Number(S[field])||0)+(by||1);save();sync();}
/* Where a returning student should continue: the first level still missing its key,
   or done.html once all 6 are found. null when there is no saved nickname yet. */
function resumeTarget(){
  if(!S.nick)return null;
  let i=S.keys.findIndex(k=>!k);
  return i<0?PAGES[6]:PAGES[i];
}
const hash=(s,seed=7)=>{let h1=0xdeadbeef^seed,h2=0x41c6ce57^seed;for(let i=0,c;i<s.length;i++){c=s.charCodeAt(i);h1=Math.imul(h1^c,2654435761);h2=Math.imul(h2^c,1597334677);}
 h1=Math.imul(h1^(h1>>>16),2246822507)^Math.imul(h2^(h2>>>13),3266489909);h2=Math.imul(h2^(h2>>>16),2246822507)^Math.imul(h1^(h1>>>13),3266489909);
 return (4294967296*(2097151&h2)+(h1>>>0)).toString(36);};
const cap=v=>v.charAt(0).toUpperCase()+v.slice(1).toLowerCase();
const page=+document.body.dataset.page||0;

function nav(href){document.body.classList.add('leaving');setTimeout(()=>{location.href=href;},260);}
function guard(){
  if(page<=1)return true;
  if(!S.nick){location.replace(PAGES[0]);return false;}
  for(let i=0;i<Math.min(page-1,6);i++)if(!S.keys[i]){location.replace(PAGES[i]);return false;}
  return true;
}
function header(){
  const h=$('#hdr');if(!h)return;
  h.className='hdr';h.innerHTML='<div class="brand"><i>\u{1F6E1}</i><span>CyberQuest</span></div><div class="kc">Keys <b>'+S.keys.filter(Boolean).length+'</b> / 6</div><div class="steps"></div><div class="logos">'+(window.ACM_BRAND_HTML||'')+'</div>';
  const st=$('.steps',h);
  for(let i=1;i<=6;i++){
    if(i>1){const l=document.createElement('span');l.className='ln'+(S.keys[i-2]?' done':'');st.appendChild(l);}
    const d=document.createElement('span'),done=!!S.keys[i-1];
    d.className='dot'+(done?' done':(i===page?' cur':''));d.textContent=done?'✓':i;st.appendChild(d);
  }
}
function fillNick(){$$('.nick').forEach(n=>n.textContent=S.nick);$$('.amb').forEach(n=>n.textContent=S.amb);}
function show(id){
  const t=document.getElementById(id);
  $$('.step').forEach(s=>{
    if(s===t||s.hidden||s.classList.contains('past'))return;
    s.classList.add('past');$$('input,button',s).forEach(x=>{if(!x.classList.contains('next'))x.disabled=true;});
  });
  t.hidden=false;
  const f=t.hasAttribute('data-nofocus')?null:$('input',t);if(f)setTimeout(()=>f.focus({preventScroll:true}),450);
  setTimeout(()=>t.scrollIntoView({behavior:'smooth',block:'nearest'}),80);
}
document.addEventListener('click',e=>{
  const a=e.target.closest('[data-show]');if(a){e.preventDefault();a.classList.add('picked');show(a.dataset.show);return;}
  const b=e.target.closest('[data-href]');if(b){e.preventDefault();nav(b.dataset.href);}
});
/* key forms: <form data-k="2"> */
$$('form[data-k]').forEach(f=>f.addEventListener('submit',e=>{
  e.preventDefault();
  const k=+f.dataset.k,inp=$('input',f),msg=$('.msg',f),v=inp.value.trim();
  if(v&&hash(v.toLowerCase())===H[k-1]){
    S.keys[k-1]=cap(v);if(!S.levelAt[k])S.levelAt[k]=Date.now();save();header();sync(true);
    msg.className='msg ok';msg.textContent='✅ Correct! Key '+k+' unlocked.';
    inp.disabled=true;$('button',f).disabled=true;
    if(f.dataset.after)setTimeout(()=>show(f.dataset.after),1000);
    else{const nx=$('.next',f.closest('.step'));if(nx)nx.hidden=false;}
  }else{
    if(v){S.wrong.push({k:k,v:v.slice(0,40),at:Date.now()});if(S.wrong.length>50)S.wrong=S.wrong.slice(-50);save();sync();}
    msg.className='msg bad';msg.textContent='❌ That is not the key. Try again.';inp.select();}
}));
function wipe(){try{if(LS)LS.removeItem(KEY);}catch(e){}try{sessionStorage.removeItem(KEY);}catch(e){}try{if(LS&&S.nick)LS.removeItem('cq2q4:'+S.nick);}catch(e){}}
const rs=$('#reset');if(rs)rs.onclick=()=>{wipe();location.href=PAGES[0];};

window.CQ={S,save,hash,cap,show,nav,header,fillNick,resumeTarget,wipe,sync,pull,adopt,check,clearRun,bump,cqState,PAGES,H};
if(guard()){
  header();fillNick();
  // record when the run started (first guarded page with a nickname) and when it finished (the done page)
  if(S.nick&&S.cid){
    if(!S.startedAt){S.startedAt=Date.now();save();}
    if(page>=7&&S.keys.filter(Boolean).length>=6&&!S.finishedAt){S.finishedAt=Date.now();save();}
    sync();
  }
}
// a facilitator may have reset or moved this run since this device last saw it (also when the page sent us back above)
if(S.cid)check();
})();
