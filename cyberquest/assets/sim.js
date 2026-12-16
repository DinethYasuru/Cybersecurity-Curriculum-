/* level 5 : mini desktop OS + ransomware simulation (everything stays in the browser) */
(()=>{
'use strict';
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)],T=id=>document.getElementById(id);
const S=CQ.S;
const KEY5='Threat',WORD='ransomware';
const el=(tag,cls,html)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(html!=null)e.innerHTML=html;return e;};
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const rand=n=>Math.floor(Math.random()*n);
const NICK=()=>(S.nick||'Student');

/* ================= the "No" button that runs away ================= */
const no=T('noBtn'),yes=T('yesBtn');let tries=0,last=0;
const NOWORDS=['No','Nope!','Too slow \u{1F61C}','Catch me \u{1F3C3}','Really?','Try again','You\u2019re using one right now','Just click Yes \u{1F642}'];
function dodge(e){
  if(e&&e.cancelable)e.preventDefault();
  const t=performance.now();if(t-last<200)return;last=t;
  tries++;no.textContent=NOWORDS[Math.min(tries,NOWORDS.length-1)];
  const vw=innerWidth,vh=innerHeight,w=no.offsetWidth,h=no.offsetHeight,y0=yes.getBoundingClientRect();
  if(!no.classList.contains('fly')){const r=no.getBoundingClientRect();no.style.left=r.left+'px';no.style.top=r.top+'px';no.classList.add('fly');void no.offsetWidth;}
  let x,y,k=0;
  do{x=14+Math.random()*Math.max(1,vw-w-28);y=80+Math.random()*Math.max(1,vh-h-110);k++;}
  while(k<40&&x<y0.right+60&&x+w>y0.left-60&&y<y0.bottom+60&&y+h>y0.top-60);
  no.style.left=x+'px';no.style.top=y+'px';
  if(tries>=6)T('noHint').textContent='You are reading this on a digital device right now \u{1F609}';
}
['pointerenter','pointerdown','touchstart','focus','click'].forEach(ev=>no.addEventListener(ev,dodge,{passive:false}));
yes.addEventListener('click',()=>startSim());

/* ================= state ================= */
let phase='off',infected=false,EXT='locked',clockIv,built=false,wpIdx=0,extra=[],calM=new Date();
const WPS=[
 'radial-gradient(900px 600px at 72% 18%,#6ab7ff,#2f7cf0 50%,#1b52c4)',
 'radial-gradient(900px 600px at 25% 25%,#7ee8c7,#2fb5b0 45%,#5b4fcf)',
 'radial-gradient(900px 600px at 75% 20%,#ffd27a,#ff8a65 50%,#c2468a)',
 'radial-gradient(900px 600px at 30% 20%,#b9f27c,#3fbf6a 50%,#0f7a5a)'
];
const ext=()=>((S.nick||'').trim().replace(/\s+/g,'_').replace(/[^\p{L}\p{N}_]/gu,'').slice(0,16))||'locked';
const lev=(a,b)=>{const m=[...Array(a.length+1)].map((_,i)=>[i,...Array(b.length).fill(0)]);for(let j=1;j<=b.length;j++)m[0][j]=j;
 for(let i=1;i<=a.length;i++)for(let j=1;j<=b.length;j++)m[i][j]=Math.min(m[i-1][j]+1,m[i][j-1]+1,m[i-1][j-1]+(a[i-1]===b[j-1]?0:1));return m[a.length][b.length];};
const isRansom=s=>{s=s.toLowerCase().replace(/[^a-z]/g,'');return s.length>=4&&(s.includes('ransom')||lev(s,WORD)<=3);};
function dbl(node,fn,ms=520){let t=0;node.addEventListener('click',ev=>{const n=performance.now();if(n-t<ms){t=0;fn(ev);}else t=n;});}

/* ================= window manager ================= */
const WM={list:[],z:20,n:0,id:0,active:null};
function createWindow(o){
  const w=el('div','win'+(o.cls?' '+o.cls:'')+(o.modal?' modal':''));
  const vw=T('wins').clientWidth||innerWidth,vh=T('wins').clientHeight||innerHeight-48;
  const W=Math.min(o.w||560,vw-12),H=o.auto?null:Math.min(o.h||380,vh-12);
  w.style.width=W+'px';if(H)w.style.height=H+'px';
  w.innerHTML='<div class="wt"><span class="wi"></span><span class="wn"></span><span class="wc"><button class="wmin" aria-label="Minimize">\u2013</button><button class="wmax" aria-label="Maximize">\u25A2</button><button class="wx" aria-label="Close">\u2715</button></span></div><div class="wb"></div>';
  $('.wi',w).textContent=o.icon||'';$('.wn',w).textContent=o.title||'';
  if(o.modal){$('.wmin',w).remove();$('.wmax',w).remove();}
  T('wins').appendChild(w);
  const h=H||w.offsetHeight,off=o.modal?(WM.n++%3)*14:(WM.n++%6)*28;
  w.style.left=Math.max(6,(vw-W)/2+off-(o.modal?0:70))+'px';w.style.top=Math.max(6,(vh-h)/2+off-(o.modal?20:50))+'px';
  const win={id:o.id||('w'+(++WM.id)),el:w,body:$('.wb',w),modal:!!o.modal,min:false,title:o.title,icon:o.icon,onClose:o.onClose,api:{}};
  win.close=()=>{if(!win.el.isConnected)return;win.el.remove();WM.list=WM.list.filter(x=>x!==win);if(WM.active===win)WM.active=WM.list.filter(x=>!x.min).pop()||null;if(win.onClose)win.onClose();paint();updateTB();};
  win.setTitle=t=>{win.title=t;$('.wn',w).textContent=t;updateTB();};
  $('.wx',w).onclick=win.close;
  if(!o.modal){
    $('.wmin',w).onclick=()=>minimize(win);
    const mx=()=>{w.classList.toggle('max');focusWin(win);};
    $('.wmax',w).onclick=mx;$('.wt',w).addEventListener('dblclick',e=>{if(!e.target.closest('button'))mx();});
  }
  const bar=$('.wt',w);
  bar.addEventListener('pointerdown',e=>{
    focusWin(win);if(e.target.closest('button')||w.classList.contains('max'))return;
    const sx=e.clientX,sy=e.clientY,ox=w.offsetLeft,oy=w.offsetTop;bar.setPointerCapture(e.pointerId);
    const mv=ev=>{w.style.left=Math.min(innerWidth-90,Math.max(90-w.offsetWidth,ox+ev.clientX-sx))+'px';w.style.top=Math.min(innerHeight-120,Math.max(0,oy+ev.clientY-sy))+'px';};
    const up=()=>{bar.removeEventListener('pointermove',mv);bar.removeEventListener('pointerup',up);};
    bar.addEventListener('pointermove',mv);bar.addEventListener('pointerup',up);
  });
  w.addEventListener('pointerdown',()=>{if(WM.active!==win)focusWin(win);});
  WM.list.push(win);focusWin(win);return win;
}
function paint(){WM.list.forEach(w=>w.el.classList.toggle('act',w===WM.active&&!w.min));}
function focusWin(win){WM.active=win;win.min=false;win.el.classList.remove('min');win.el.style.zIndex=++WM.z;paint();updateTB();}
function minimize(win){win.min=true;win.el.classList.add('min');WM.active=WM.list.filter(x=>!x.min).pop()||null;paint();updateTB();}
function closeAll(){[...WM.list].forEach(w=>w.close());}

/* ================= taskbar ================= */
const PINS=['explorer','notepad','calc','mail'];
function updateTB(){
  const c=$('#tbapps');if(!c)return;c.innerHTML='';
  const ids=[...PINS];WM.list.filter(w=>!w.modal&&!ids.includes(w.id)).forEach(w=>ids.push(w.id));
  ids.forEach(id=>{
    const w=WM.list.find(x=>x.id===id&&!x.modal),app=APPS[id];
    const b=el('button','tbi'+(w?' open':'')+(w&&w===WM.active&&!w.min?' act':''));b.textContent=(w&&w.icon)||(app&&app.i)||'\u25A1';b.title=(w&&w.title)||(app&&app.n)||id;
    b.onclick=()=>{closePops();if(w){if(w.min)focusWin(w);else if(WM.active===w)minimize(w);else focusWin(w);}else launch(id);};
    c.appendChild(b);
  });
}

/* ================= popups ================= */
const POPS=['start','qs','cal','ctx'];
function closePops(){POPS.forEach(p=>{const e=T(p);if(e)e.hidden=true;});}
function togglePop(id){const e=T(id),was=!e.hidden;closePops();if(!was){e.hidden=false;if(id==='cal')renderCal();if(id==='start'){const s=T('ssearch');s.value='';filterApps('');setTimeout(()=>s.focus(),60);}}}
function toast(t,ms){const e=T('toast');e.textContent=t;e.style.opacity=1;clearTimeout(toast.t);toast.t=setTimeout(()=>e.style.opacity=0,ms||5000);}
function notify(icon,title,text,ms){
  const n=el('div','nt','<span class="ni"></span><div><b></b><small></small></div>');$('.ni',n).textContent=icon;$('b',n).textContent=title;$('small',n).textContent=text;
  T('notifs').appendChild(n);setTimeout(()=>{n.style.transition='opacity .4s,transform .4s';n.style.opacity=0;n.style.transform='translateX(40px)';setTimeout(()=>n.remove(),420);},ms||5500);
}
function blocked(){toast('\u{1F512} Your system is locked. Click one of your encrypted files.',5000);T('taskbar').classList.remove('shake');void T('taskbar').offsetWidth;T('taskbar').classList.add('shake');}
function renderCal(){
  const c=T('cal'),y=calM.getFullYear(),m=calM.getMonth(),first=new Date(y,m,1).getDay(),days=new Date(y,m+1,0).getDate(),now=new Date();
  c.innerHTML='<div class="ch"><button data-d="-1">\u25C0</button><span>'+calM.toLocaleString([], {month:'long',year:'numeric'})+'</span><button data-d="1">\u25B6</button></div><div class="cg">'+'SMTWTFS'.split('').map(d=>'<b>'+d+'</b>').join('')+'</div>';
  const g=$('.cg',c);for(let i=0;i<first;i++)g.appendChild(el('span'));
  for(let d=1;d<=days;d++)g.appendChild(el('span',(d===now.getDate()&&m===now.getMonth()&&y===now.getFullYear())?'td':'',d));
  $$('[data-d]',c).forEach(b=>b.onclick=ev=>{ev.stopPropagation();calM=new Date(y,m+ +b.dataset.d,1);renderCal();});
}

/* ================= desk build ================= */
function buildDesk(){
  T('desk').innerHTML=`<div id="wall"></div><div id="wm">ALL YOUR FILES<br>ARE ENCRYPTED</div><div id="icons"></div><div id="wins"></div>
  <div id="start" class="pop" hidden><input id="ssearch" placeholder="Type here to search apps" autocomplete="off"><div class="sl">Pinned apps</div><div id="sgrid"></div>
   <div class="sbar"><div class="usr"><span class="av"></span><span id="sname"></span></div><div class="pw"><button id="plock" title="Lock">\u{1F512}</button><button id="ppow" title="Power">\u23FB</button></div></div></div>
  <div id="qs" class="pop" hidden><div class="qt"><button class="on"><span>\u{1F4F6}</span>Wi-Fi</button><button class="on"><span>\u{1F535}</span>Bluetooth</button><button><span>\u2708\uFE0F</span>Airplane</button><button><span>\u{1F50B}</span>Saver</button><button><span>\u{1F319}</span>Night</button><button><span>\u{1F514}</span>Focus</button></div>
   <div class="qs-r"><span>\u{1F50A}</span><input type="range" min="0" max="100" value="60"></div><div class="qs-r"><span>\u2600\uFE0F</span><input type="range" id="bright" min="45" max="100" value="100"></div><div class="mut" style="font-size:13px;margin-top:6px">\u{1F50B} Battery 87% &middot; Wi-Fi connected</div></div>
  <div id="cal" class="pop" hidden></div><div id="ctx" class="pop" hidden></div><div id="notifs"></div>
  <div id="taskbar"><div class="tw">\u2600\uFE0F<span><b>29\u00B0C</b><small>Sunny</small></span></div>
   <div class="tc"><button class="tbi" id="tbStart" title="Start"><i class="logo"></i></button><button class="tbs" id="tbSearch">\u{1F50D} <span>Search</span></button><span id="tbapps"></span></div>
   <div class="tt"><button class="tray" id="tqs">\u{1F4F6} \u{1F50A} \u{1F50B}</button><button class="clock" id="tcal"><span id="clk"></span><small id="dte"></small></button></div></div>
  <div id="lock"><span class="av"></span><div class="ln2"></div><div class="lt" id="lt"></div><div class="ld" id="ld"></div><small>Click anywhere to sign in</small></div><div id="toast"></div>`;
  built=true;
  $$('.av').forEach(a=>a.textContent=NICK().charAt(0).toUpperCase());$('#sname').textContent=NICK();$('.ln2').textContent=NICK();
  const g=T('sgrid');Object.keys(APPS).forEach(id=>{const a=APPS[id],b=el('button','sa','<span></span>'+esc(a.n));$('span',b).textContent=a.i;b.dataset.id=id;b.onclick=()=>{closePops();launch(id);};g.appendChild(b);});
  T('ssearch').oninput=e=>filterApps(e.target.value);
  T('tbStart').onclick=()=>togglePop('start');T('tbSearch').onclick=()=>togglePop('start');T('tqs').onclick=()=>togglePop('qs');T('tcal').onclick=()=>{calM=new Date();togglePop('cal');};
  T('plock').onclick=()=>{closePops();showLock();};T('ppow').onclick=()=>{closePops();toast('\u23FB Power options are disabled in this simulation.');};
  $$('#qs .qt button').forEach(b=>b.onclick=()=>b.classList.toggle('on'));
  T('bright').oninput=e=>{T('wall').style.filter='brightness('+e.target.value/100+')';T('icons').style.filter='brightness('+e.target.value/100+')';};
  T('lock').onclick=()=>{T('lock').classList.add('out');setTimeout(()=>{T('lock').hidden=true;},650);};
  const d=T('desk');
  d.addEventListener('pointerdown',e=>{if(!e.target.closest('.pop,#tbStart,#tbSearch,#tqs,#tcal'))closePops();});
  d.addEventListener('contextmenu',e=>{
    if(phase!=='normal'){if(!e.target.closest('input,textarea'))e.preventDefault();return;}
    if(e.target.closest('.win,#taskbar,.pop,#lock'))return;
    e.preventDefault();closePops();const c=T('ctx');
    c.innerHTML='<button data-a="r">\u{1F504} Refresh</button><button data-a="n">\u{1F4C1} New folder</button><button data-a="w">\u{1F5BC}\uFE0F Change wallpaper</button><button data-a="s">\u2699\uFE0F Display settings</button>';
    c.style.left=Math.min(e.clientX,innerWidth-240)+'px';c.style.top=Math.min(e.clientY,innerHeight-210)+'px';c.hidden=false;
    $$('button',c).forEach(b=>b.onclick=()=>{closePops();const a=b.dataset.a;
      if(a==='r'){render();toast('Refreshed.',1500);}
      if(a==='n'){extra.push({n:'New folder'+(extra.length?' ('+(extra.length+1)+')':''),i:'\u{1F4C1}',app:'explorer',arg:'Desktop'});render();}
      if(a==='w')setWp((wpIdx+1)%WPS.length);
      if(a==='s')launch('settings','Personalization');});
  });
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&built)closePops();});
}
function filterApps(q){q=q.trim().toLowerCase();$$('#sgrid .sa').forEach(b=>b.hidden=q&&!APPS[b.dataset.id].n.toLowerCase().includes(q));}
function setWp(i){wpIdx=i;T('wall').style.background=WPS[i];}
function showLock(){
  const l=T('lock');l.hidden=false;l.classList.remove('out');
  const tick=()=>{const d=new Date();T('lt').textContent=d.toLocaleTimeString([], {hour:'2-digit',minute:'2-digit',hour12:false});T('ld').textContent=d.toLocaleDateString([], {weekday:'long',month:'long',day:'numeric'});};tick();
}
function tickClock(){const d=new Date();if(T('clk')){T('clk').textContent=d.toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'});T('dte').textContent=d.toLocaleDateString([], {day:'numeric',month:'numeric',year:'numeric'});}}

/* ================= desktop icons ================= */
const ICONS=[
 {n:'This PC',i:'\u{1F5A5}\uFE0F',app:'explorer',arg:'This PC'},{n:'Recycle Bin',i:'\u{1F5D1}\uFE0F',app:'bin'},
 {n:'Documents',i:'\u{1F4C1}',app:'explorer',arg:'Documents'},{n:'Homework',i:'\u{1F4C1}',app:'explorer',arg:'Homework'},
 {n:'holiday.jpg',i:'\u{1F5BC}\uFE0F',app:'photos',arg:0},{n:'family.png',i:'\u{1F5BC}\uFE0F',app:'photos',arg:1},{n:'selfie.jpg',i:'\u{1F5BC}\uFE0F',app:'photos',arg:2},
 {n:'Snake',i:'\u{1F40D}',app:'snake'},{n:'Memory Game',i:'\u{1F0CF}',app:'memory'},{n:'Tic Tac Toe',i:'\u274C',app:'ttt'},{n:'Space Dodge',i:'\u{1F680}',app:'dodge'},
 {n:'notes.txt',i:'\u{1F4C4}',app:'notepad',arg:'notes.txt'},{n:'Mail',i:'\u2709\uFE0F',app:'mail'},{n:'Looking for me ?',i:'\u{1F441}\uFE0F',trap:1}
];
function render(){
  const box=T('icons');box.innerHTML='';
  [...ICONS,...extra].forEach(ic=>{
    if(infected&&ic.trap)return;
    const d=el('div','icon'+(infected?' bad':''));
    const a=el('span','ico');const g=el('b');g.textContent=ic.i;g.style.fontWeight=400;a.appendChild(g);
    if(infected){const l=el('i');l.textContent='\u{1F512}';a.appendChild(l);}
    const b=el('span','lbl');b.textContent=infected?ic.n.replace(/ /g,'_')+'.'+EXT:ic.n;
    d.append(a,b);
    d.addEventListener('click',()=>{$$('#icons .icon').forEach(x=>x.classList.remove('sel'));d.classList.add('sel');if(infected)infectedClick();});
    if(!infected)dbl(d,()=>{if(ic.trap)crash();else launch(ic.app,ic.arg);});
    box.appendChild(d);
  });
}

/* ================= apps ================= */
const APPS={
 explorer:{n:'File Explorer',i:'\u{1F4C1}',open:a=>explorer(a)},notepad:{n:'Notepad',i:'\u{1F4DD}',open:a=>notepad(a)},calc:{n:'Calculator',i:'\u{1F9EE}',open:()=>calc()},
 mail:{n:'Mail',i:'\u2709\uFE0F',open:()=>mail()},photos:{n:'Photos',i:'\u{1F5BC}\uFE0F',open:a=>photos(a)},term:{n:'Command Prompt',i:'\u2328\uFE0F',open:()=>term()},
 snake:{n:'Snake',i:'\u{1F40D}',open:()=>snake()},memory:{n:'Memory Game',i:'\u{1F0CF}',open:()=>memory()},ttt:{n:'Tic Tac Toe',i:'\u274C',open:()=>ttt()},dodge:{n:'Space Dodge',i:'\u{1F680}',open:()=>dodgeGame()},
 settings:{n:'Settings',i:'\u2699\uFE0F',open:a=>settings(a)},bin:{n:'Recycle Bin',i:'\u{1F5D1}\uFE0F',open:()=>bin()}
};
function launch(id,arg){
  if(phase!=='normal'){if(phase==='infected'||phase==='unlocked'||phase==='otp')blocked();return;}
  closePops();
  const ex=WM.list.find(w=>w.id===id&&!w.modal);
  if(ex){focusWin(ex);if(ex.api.arg&&arg!==undefined)ex.api.arg(arg);return;}
  APPS[id].open(arg);
}

/* ---- File Explorer ---- */
const FS={
 'This PC':[['Desktop','dir'],['Documents','dir'],['Pictures','dir'],['Downloads','dir'],['Local Disk (C:)','drive']],
 'Desktop':[['notes.txt','txt'],['holiday.jpg','img',0],['family.png','img',1],['selfie.jpg','img',2]],
 'Documents':[['Homework','dir'],['notes.txt','txt'],['budget.xlsx','doc'],['resume.docx','doc']],
 'Homework':[['essay.docx','doc'],['math.xlsx','doc'],['science_project.pptx','doc']],
 'Pictures':[['holiday.jpg','img',0],['family.png','img',1],['selfie.jpg','img',2]],
 'Downloads':[['lecture_notes.pdf','doc'],['setup_installer.exe','exe'],['free_game_crack.exe','exe']],
 'Local Disk (C:)':[['Users','dir'],['Program Files','dir'],['System','dir']]
};
const FI={dir:'\u{1F4C1}',drive:'\u{1F4BD}',txt:'\u{1F4C4}',img:'\u{1F5BC}\uFE0F',doc:'\u{1F4D1}',exe:'\u2699\uFE0F'};
function explorer(path){
  const win=createWindow({id:'explorer',title:'File Explorer',icon:'\u{1F4C1}',w:720,h:430});
  win.body.innerHTML='<div class="ex"><div class="exbar"><button class="exb" data-a="b" title="Back">\u25C0</button><button class="exb" data-a="u" title="Up">\u25B2</button><div class="addr"></div></div><div class="exmain"><div class="exside"></div><div class="exlist"></div></div><div class="exstat"></div></div>';
  const hist=[];let cur='This PC';const b=win.body;
  const QA=['This PC','Desktop','Documents','Pictures','Downloads'];
  function go(p,push=true){if(push&&p!==cur)hist.push(cur);cur=p;draw();}
  function draw(){
    $('.addr',b).textContent='\u{1F5A5}\uFE0F This PC'+(cur!=='This PC'?'  \u203A  '+cur:'');win.setTitle(cur+' \u2014 File Explorer');
    const sd=$('.exside',b);sd.innerHTML='';QA.forEach(q=>{const x=el('button',q===cur?'on':'');x.textContent=(q==='This PC'?'\u{1F5A5}\uFE0F ':'\u{1F4C1} ')+q;x.onclick=()=>go(q);sd.appendChild(x);});
    const ls=$('.exlist',b);ls.innerHTML='';const items=FS[cur]||[];
    if(!items.length)ls.appendChild(el('div','empty','This folder is empty.'));
    items.forEach(it=>{const f=el('div','fi','<span></span><em></em>');$('span',f).textContent=FI[it[1]];$('em',f).textContent=it[0];f.style.fontStyle='normal';
      f.addEventListener('click',()=>{$$('.fi',ls).forEach(x=>x.classList.remove('sel'));f.classList.add('sel');});
      dbl(f,()=>open(it));ls.appendChild(f);});
    $('.exstat',b).textContent=items.length+' item'+(items.length===1?'':'s');
  }
  function open(it){
    const [n,t,x]=it;
    if(t==='dir'||t==='drive')go(n);
    else if(t==='img')launch('photos',x);
    else if(t==='txt')launch('notepad',n);
    else if(t==='exe')dialog('\u26A0\uFE0F','Unknown program','<b>'+esc(n)+'</b> comes from an unknown source.<br><br>Never run cracked or unknown programs. They often hide malware.');
    else dialog('\u{1F4D1}',n,'Preview is not available in this simulation.');
  }
  $$('.exb',b).forEach(x=>x.onclick=()=>{if(x.dataset.a==='b'&&hist.length)go(hist.pop(),false);if(x.dataset.a==='u'&&cur!=='This PC'){go(['Homework'].includes(cur)?'Documents':'This PC');}});
  win.api.arg=p=>go(p);go(path||'This PC',false);
}
function dialog(icon,title,html){
  const w=createWindow({title:title,icon:icon,modal:true,auto:true,w:400});
  w.body.innerHTML='<p class="big"></p><div class="row"><button class="btn">OK</button></div>';$('.big',w.body).innerHTML=html;$('.btn',w.body).onclick=w.close;
}

/* ---- Notepad ---- */
const TXT={'notes.txt':'My notes\n--------\n- Never share an OTP with anyone.\n- Use long, unique passwords.\n- Lock the screen when I walk away.\n- Think before I click!\n'};
function notepad(name){
  const win=createWindow({id:'notepad',title:'Notepad',icon:'\u{1F4DD}',w:520,h:360});
  win.body.innerHTML='<div class="np"><textarea spellcheck="false"></textarea><div class="st"></div></div>';
  const ta=$('textarea',win.body),st=$('.st',win.body);
  const upd=()=>st.textContent=ta.value.length+' characters';ta.oninput=upd;
  win.api.arg=n=>{ta.value=TXT[n]!==undefined?TXT[n]:'';win.setTitle((n||'Untitled')+' \u2014 Notepad');upd();};
  win.api.arg(name);setTimeout(()=>ta.focus(),100);
}

/* ---- Calculator ---- */
function calc(){
  const win=createWindow({id:'calc',title:'Calculator',icon:'\u{1F9EE}',w:300,h:440});
  win.body.innerHTML='<div class="calc"><div class="cd"><small></small><b>0</b></div><div class="ck"></div></div>';
  const keys=['C','\u00B1','%','\u00F7','7','8','9','\u00D7','4','5','6','\u2212','1','2','3','+','0','.','='];
  const ck=$('.ck',win.body),out=$('b',win.body),sm=$('small',win.body);let cur='0',prev=null,op=null,fresh=false;
  const fmt=n=>{const s=String(parseFloat((+n).toPrecision(12)));return s.length>14?(+n).toExponential(6):s;};
  const comp=(a,b,o)=>({'+':a+b,'\u2212':a-b,'\u00D7':a*b,'\u00F7':b===0?NaN:a/b})[o];
  function show(){out.textContent=cur;}
  function press(k){
    if(cur==='Error'&&k!=='C')return;
    if(/\d/.test(k)){cur=(fresh||cur==='0')?k:cur+k;fresh=false;}
    else if(k==='.'){if(fresh){cur='0.';fresh=false;}else if(!cur.includes('.'))cur+='.';}
    else if(k==='C'){cur='0';prev=null;op=null;fresh=false;sm.textContent='';}
    else if(k==='\u00B1'){cur=cur.startsWith('-')?cur.slice(1):(cur==='0'?cur:'-'+cur);}
    else if(k==='%'){cur=fmt(parseFloat(cur)/100);}
    else if(k==='='){if(op!==null){const r=comp(prev,parseFloat(cur),op);sm.textContent=fmt(prev)+' '+op+' '+cur+' =';cur=isNaN(r)?'Error':fmt(r);prev=null;op=null;fresh=true;}}
    else{if(op!==null&&!fresh){const r=comp(prev,parseFloat(cur),op);cur=isNaN(r)?'Error':fmt(r);}prev=parseFloat(cur);op=k;fresh=true;sm.textContent=cur+' '+k;}
    show();
  }
  keys.forEach(k=>{const b=el('button',(/[\u00F7\u00D7\u2212+]/.test(k)?'op':'')+(k==='='?' eq':'')+(k==='0'?' z':''));b.textContent=k;b.onclick=()=>press(k);ck.appendChild(b);});
}

/* ---- Photos (drawn as SVG) ---- */
const PICS=[
 ['holiday.jpg','<svg viewBox="0 0 480 320" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="a0" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5b3fd6"/><stop offset=".55" stop-color="#ff7a59"/><stop offset="1" stop-color="#ffd27a"/></linearGradient></defs><rect width="480" height="320" fill="url(#a0)"/><circle cx="330" cy="190" r="48" fill="#fff3b0"/><rect y="200" width="480" height="120" fill="#1d6fb8"/><path d="M0 215h480M0 240h480M0 270h480" stroke="#ffffff55" stroke-width="3"/><path d="M90 320c8-80 6-130 0-170" stroke="#5a3a1e" stroke-width="12" fill="none"/><path d="M90 150c-40-30-70-20-85 5M90 150c30-40 60-40 90-20M90 150c-10-45 20-65 50-60M90 150c-30-25-55-50-70-45" stroke="#1f8a4c" stroke-width="10" fill="none" stroke-linecap="round"/></svg>'],
 ['family.png','<svg viewBox="0 0 480 320" xmlns="http://www.w3.org/2000/svg"><rect width="480" height="320" fill="#8ed1ff"/><circle cx="400" cy="60" r="34" fill="#ffe36b"/><g fill="#fff"><ellipse cx="110" cy="70" rx="46" ry="16"/><ellipse cx="140" cy="62" rx="30" ry="14"/><ellipse cx="300" cy="100" rx="40" ry="13"/></g><path d="M0 230c90-60 160-60 240-10s160 40 240-20v120H0z" fill="#58b368"/><path d="M0 280c120-40 220-30 480 10v30H0z" fill="#3f9a56"/><rect x="170" y="170" width="140" height="100" fill="#f4e3c3"/><path d="M155 175l85-62 85 62z" fill="#c2503a"/><rect x="225" y="210" width="30" height="60" fill="#7a4b2a"/><rect x="185" y="190" width="28" height="26" fill="#9fd8ff"/><rect x="267" y="190" width="28" height="26" fill="#9fd8ff"/><g font-size="26"><text x="60" y="270">\u{1F468}</text><text x="95" y="275">\u{1F469}</text><text x="385" y="275">\u{1F467}</text><text x="350" y="282">\u{1F436}</text></g></svg>'],
 ['selfie.jpg','<svg viewBox="0 0 480 320" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="a2" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7c3aed"/><stop offset="1" stop-color="#06b6d4"/></linearGradient></defs><rect width="480" height="320" fill="url(#a2)"/><g fill="#ffffff66"><circle cx="60" cy="60" r="6"/><circle cx="420" cy="80" r="9"/><circle cx="380" cy="250" r="5"/><circle cx="90" cy="260" r="8"/></g><text x="240" y="225" font-size="190" text-anchor="middle">\u{1F60E}</text></svg>']
];
function photos(i){
  const win=createWindow({id:'photos',title:'Photos',icon:'\u{1F5BC}\uFE0F',w:620,h:440});
  win.body.innerHTML='<div class="ph"><div class="pv"><button data-d="-1">\u25C0</button><div class="pic" style="flex:1;min-width:0;display:flex;justify-content:center;max-height:100%"></div><button data-d="1">\u25B6</button></div><div class="pth"></div></div>';
  let k=0;const pic=$('.pic',win.body),th=$('.pth',win.body);
  function show(n){k=(n+PICS.length)%PICS.length;pic.innerHTML=PICS[k][1];win.setTitle(PICS[k][0]+' \u2014 Photos');th.innerHTML='';PICS.forEach((p,j)=>{const t=el('div');t.innerHTML=p[1];const s=$('svg',t);s.classList.toggle('on',j===k);s.onclick=()=>show(j);th.appendChild(s);});}
  $$('[data-d]',win.body).forEach(b=>b.onclick=()=>show(k+ +b.dataset.d));
  win.api.arg=n=>show(+n||0);show(+i||0);
}

/* ---- Command Prompt ---- */
function term(){
  const win=createWindow({id:'term',title:'Command Prompt',icon:'\u2328\uFE0F',w:640,h:380});
  const user=NICK().replace(/\s+/g,'_');
  win.body.innerHTML='<div class="term"><div class="out"></div><div class="in"><span class="ps"></span><input spellcheck="false" autocomplete="off"></div></div>';
  const box=$('.term',win.body),out=$('.out',win.body),inp=$('input',win.body),ps=$('.ps',win.body);
  const P='C:\\Users\\'+user+'>';ps.textContent=P;
  const pr=(t,c)=>{const d=el('div',c);d.textContent=t;out.appendChild(d);box.scrollTop=box.scrollHeight;};
  pr('ClassroomOS [Version 1.0.2026]','ok');pr('Type "help" to see the commands. This is a safe simulation.');pr('');
  const cmds={
    help:()=>['help      show this list','dir       list files','whoami    who am I?','date / time','echo      repeat text','ipconfig  show (fake) network info','ping      ping a host (fake)','systeminfo','cls       clear the screen','exit      close this window'],
    dir:()=>[' Directory of C:\\Users\\'+user,'','12/16/2026  <DIR>  Documents','12/16/2026  <DIR>  Pictures','12/16/2026  <DIR>  Downloads','12/16/2026       412  notes.txt'],
    whoami:()=>['classroom-pc\\'+user.toLowerCase()],date:()=>[new Date().toDateString()],time:()=>[new Date().toLocaleTimeString()],
    ipconfig:()=>['Ethernet adapter Wi-Fi:','   IPv4 Address. . . : 192.168.1.'+(20+rand(200)),'   Subnet Mask . . . : 255.255.255.0','   Default Gateway . : 192.168.1.1'],
    systeminfo:()=>['Host Name:   '+user.toUpperCase()+'-PC','OS:          ClassroomOS 1.0','Memory:      8 GB','Protection:  Real-time protection ON'],
    hack:()=>['Nice try! \u{1F604} Hacking real systems without permission is illegal.','Learn ethical hacking the right way: in labs like this one.'],
  };
  function run(line){
    pr(P+line);const [c,...a]=line.trim().split(/\s+/),k=(c||'').toLowerCase();
    if(!k)return;
    if(k==='cls'||k==='clear'){out.innerHTML='';return;}
    if(k==='exit'){win.close();return;}
    if(k==='echo'){pr(a.join(' '));return;}
    if(k==='ping'){const h=a[0]||'localhost';pr('Pinging '+h+' (simulated):');[0,1,2,3].forEach(i=>setTimeout(()=>pr('Reply from '+h+': bytes=32 time='+(8+rand(30))+'ms TTL=57'),350*(i+1)));return;}
    if(cmds[k])cmds[k]().forEach(l=>pr(l));else pr("'"+c+"' is not recognized as an internal or external command.");
  }
  inp.addEventListener('keydown',e=>{if(e.key==='Enter'){const v=inp.value;inp.value='';run(v);}});
  box.onclick=()=>inp.focus();setTimeout(()=>inp.focus(),120);
}

/* ---- Mail (phishing practice) ---- */
const MAILS=[
 {f:'Ms. Perera <teacher@school.example>',s:'Timetable change for Friday',b:'Hi class,\n\nFriday\u2019s ICT lab moves to 10:30 AM in Room 4. Please bring your notebooks.\n\nThanks,\nMs. Perera',p:false,why:'Known sender, no links, no pressure, and nothing is asked of you.'},
 {f:'Mega Prizes <winner@free-gifts-now.example>',s:'\u{1F381} CONGRATULATIONS! You WON a free smartphone!!!',b:'You have been selected as today\u2019s lucky winner!!!\n\nClaim your FREE phone in the next 10 minutes:\nhttp://claim-prize-now.example/win\n\nJust enter your name, address and card number for "delivery".',p:true,why:'Too good to be true, a countdown to rush you, a strange link, and it asks for card details.'},
 {f:'Account Security <security@acc0unt-verify.example>',s:'Your account will be suspended today',b:'Dear user,\n\nWe noticed unusual activity. Verify your password now or your account will be deleted:\nhttp://acc0unt-verify.example/login\n\nSecurity Team',p:true,why:'Fake urgency, generic greeting, a look-alike address (acc0unt with a zero) and it asks for your password.'},
 {f:'Kasun <kasun@example.com>',s:'Group project notes',b:'Hey! I uploaded our notes to the class folder. Check them when you can.\nSee you tomorrow.',p:false,why:'A normal message from someone you know, with no links or requests.'}
];
function mail(){
  const win=createWindow({id:'mail',title:'Mail \u2014 Inbox',icon:'\u2709\uFE0F',w:720,h:440});
  win.body.innerHTML='<div class="ml"><div class="mls"></div><div class="mrd"><p class="mut">Select an email. Can you spot the <b>phishing</b> ones?</p></div></div>';
  const ls=$('.mls',win.body),rd=$('.mrd',win.body),done={};let score=0;
  function list(){ls.innerHTML='';MAILS.forEach((m,i)=>{const d=el('div','mi'+(done[i]===undefined?' un':' dn'),'<b></b><small></small>');$('b',d).textContent=m.s;$('small',d).textContent=m.f.split('<')[0];d.onclick=()=>read(i);ls.appendChild(d);});}
  function read(i){
    const m=MAILS[i];$$('.mi',ls).forEach((x,j)=>x.classList.toggle('sel',j===i));
    rd.innerHTML='<h3></h3><div class="fr"></div><pre></pre><div class="row"><button class="btn red" data-v="1">\u{1F6A9} Report phishing</button><button class="btn ghost" data-v="0">\u2705 Looks safe</button></div><div class="res" hidden></div>';
    $('h3',rd).textContent=m.s;$('.fr',rd).textContent='From: '+m.f;$('pre',rd).textContent=m.b;
    const res=$('.res',rd);
    const fin=(v)=>{const ok=(v===m.p);if(done[i]===undefined){done[i]=ok;if(ok)score++;}res.hidden=false;res.className='res '+(ok?'g':'r');
      res.textContent=(ok?'\u2705 Correct! ':'\u274C Not quite. ')+(m.p?'This is phishing. ':'This one is safe. ')+m.why+'  Score: '+score+'/'+MAILS.length;
      $$('.row button',rd).forEach(b=>b.disabled=true);list();$$('.mi',ls)[i].classList.add('sel');
      if(Object.keys(done).length===MAILS.length)notify('\u{1F3C6}','Inbox cleared','You scored '+score+' / '+MAILS.length+' on spotting phishing.');};
    $$('.row button',rd).forEach(b=>b.onclick=()=>fin(b.dataset.v==='1'));
    if(done[i]!==undefined){$$('.row button',rd).forEach(b=>b.disabled=true);res.hidden=false;res.className='res '+(done[i]?'g':'r');res.textContent=m.why;}
  }
  list();
}

/* ---- Settings ---- */
function settings(tab){
  const win=createWindow({id:'settings',title:'Settings',icon:'\u2699\uFE0F',w:640,h:420});
  win.body.innerHTML='<div class="st2"><div class="stn"></div><div class="stc"></div></div>';
  const nav=$('.stn',win.body),c=$('.stc',win.body),tabs=['Personalization','Security','About'];
  const tog=(name,on,warn)=>{const r=el('div','tg','<span></span>'),b=el('button','sw'+(on?' on':''));$('span',r).textContent=name;b.onclick=()=>{b.classList.toggle('on');if(!b.classList.contains('on')&&warn)notify('\u26A0\uFE0F',name+' is OFF',warn);};r.appendChild(b);return r;};
  function draw(t){
    $$('button',nav).forEach(b=>b.classList.toggle('on',b.textContent===t));c.innerHTML='<h3></h3>';$('h3',c).textContent=t;
    if(t==='Personalization'){const g=el('div','wps');WPS.forEach((w,i)=>{const b=el('button',i===wpIdx?'on':'');b.style.background=w;b.onclick=()=>{setWp(i);$$('button',g).forEach((x,j)=>x.classList.toggle('on',j===i));};g.appendChild(b);});c.appendChild(g);}
    if(t==='Security'){c.appendChild(tog('Real-time protection',true,'Your device is exposed to malware. Keep protection ON.'));c.appendChild(tog('Firewall',true,'Without a firewall, attackers can reach your device more easily.'));c.appendChild(tog('Automatic updates',true,'Missing updates leave known security holes open.'));c.appendChild(tog('Ask before running unknown programs',true,'Unknown programs could run without you noticing.'));}
    if(t==='About'){const k=el('div','kv');[['Device name',NICK().toUpperCase().replace(/\s+/g,'-')+'-PC'],['Edition','ClassroomOS 1.0'],['Processor','4 virtual cores'],['Memory','8 GB'],['User',NICK()],['Protection','Real-time protection ON']].forEach(([a,b])=>{k.appendChild(el('b','',esc(a)));k.appendChild(el('span','',esc(b)));});c.appendChild(k);}
  }
  tabs.forEach(t=>{const b=el('button');b.textContent=t;b.onclick=()=>draw(t);nav.appendChild(b);});
  win.api.arg=t=>draw(tabs.includes(t)?t:'Personalization');win.api.arg(tab);
}

/* ---- Recycle Bin ---- */
function bin(){
  const win=createWindow({id:'bin',title:'Recycle Bin',icon:'\u{1F5D1}\uFE0F',w:480,h:340});
  let items=[['\u{1F4D1}','old_homework.docx'],['\u{1F5BC}\uFE0F','party.png'],['\u2699\uFE0F','setup_old.exe']];
  function draw(){
    win.body.innerHTML='<div class="bn"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px"><b>Deleted items</b><button class="btn ghost" style="padding:8px 14px;font-size:13px">Empty Recycle Bin</button></div><div class="bl"></div></div>';
    const l=$('.bl',win.body);if(!items.length)l.appendChild(el('div','empty','The Recycle Bin is empty.'));
    items.forEach((it,i)=>{const r=el('div','bi','<span></span><em></em><button>Restore</button>');$('span',r).textContent=it[0];$('em',r).textContent=it[1];$('button',r).onclick=()=>{notify('\u267B\uFE0F','Restored',it[1]+' was restored.',3000);items.splice(i,1);draw();};l.appendChild(r);});
    $('.btn',win.body).onclick=()=>{if(items.length){notify('\u{1F5D1}\uFE0F','Recycle Bin emptied','Items are now permanently deleted.',3500);items=[];draw();}};
  }
  draw();
}

/* ---- Games ---- */
function snake(){
  let iv,kd;const win=createWindow({id:'snake',title:'Snake',icon:'\u{1F40D}',w:400,h:520,onClose:()=>{clearInterval(iv);document.removeEventListener('keydown',kd);}});
  win.body.innerHTML='<div class="game"><div class="gbar"><b>Score: <span class="sc">0</span></b><span class="mut">Arrows / WASD or buttons</span></div><canvas width="360" height="360"></canvas><div class="dpad"><button class="u" data-k="U">\u25B2</button><button data-k="L">\u25C0</button><button data-k="D">\u25BC</button><button data-k="R">\u25B6</button></div><button class="gbtn">Restart</button></div>';
  const cv=$('canvas',win.body),cx=cv.getContext('2d'),N=18,C=20;let sn,dir,nd,food,score,alive;
  const V={U:{x:0,y:-1},D:{x:0,y:1},L:{x:-1,y:0},R:{x:1,y:0}};
  function place(){do{food={x:rand(N),y:rand(N)};}while(sn.some(s=>s.x===food.x&&s.y===food.y));}
  function reset(){sn=[{x:9,y:9},{x:8,y:9},{x:7,y:9}];dir=nd=V.R;score=0;alive=true;$('.sc',win.body).textContent=0;place();draw();}
  function turn(k){const v=V[k];if(v&&!(v.x===-dir.x&&v.y===-dir.y))nd=v;}
  function draw(){
    for(let y=0;y<N;y++)for(let x=0;x<N;x++){cx.fillStyle=(x+y)%2?'#eaf4ee':'#f3faf5';cx.fillRect(x*C,y*C,C,C);}
    cx.fillStyle='#ef4444';cx.beginPath();cx.arc(food.x*C+C/2,food.y*C+C/2,C/2-3,0,7);cx.fill();
    sn.forEach((s,i)=>{cx.fillStyle=i?'#22a35a':'#15803d';cx.beginPath();cx.roundRect(s.x*C+1,s.y*C+1,C-2,C-2,6);cx.fill();});
    if(!alive){cx.fillStyle='#000a';cx.fillRect(0,0,360,360);cx.fillStyle='#fff';cx.font='700 28px system-ui';cx.textAlign='center';cx.fillText('Game over',180,175);cx.font='16px system-ui';cx.fillText('Score '+score+' \u2014 press Restart',180,205);}
  }
  function step(){if(!alive)return;dir=nd;const h={x:sn[0].x+dir.x,y:sn[0].y+dir.y};
    if(h.x<0||h.y<0||h.x>=N||h.y>=N||sn.some(s=>s.x===h.x&&s.y===h.y)){alive=false;draw();return;}
    sn.unshift(h);if(h.x===food.x&&h.y===food.y){score++;$('.sc',win.body).textContent=score;place();}else sn.pop();draw();}
  kd=e=>{if(WM.active!==win)return;const m={ArrowUp:'U',w:'U',ArrowDown:'D',s:'D',ArrowLeft:'L',a:'L',ArrowRight:'R',d:'R'}[e.key];if(m){e.preventDefault();turn(m);}};
  document.addEventListener('keydown',kd);
  $$('.dpad button',win.body).forEach(b=>b.onclick=()=>turn(b.dataset.k));$('.gbtn',win.body).onclick=reset;
  reset();iv=setInterval(step,125);
}
function memory(){
  const win=createWindow({id:'memory',title:'Memory Game',icon:'\u{1F0CF}',w:380,h:450});
  win.body.innerHTML='<div class="game"><div class="gbar"><b>Moves: <span class="mv">0</span></b><span class="mut">Match the pairs</span></div><div class="mem"></div><div class="gmsg"></div><button class="gbtn">New game</button></div>';
  const g=$('.mem',win.body),msg=$('.gmsg',win.body);let first=null,lock=false,moves=0,left=8;
  function newGame(){
    const E=['\u{1F512}','\u{1F6E1}\uFE0F','\u{1F511}','\u{1F4BB}','\u{1F4F1}','\u{1F310}','\u{1F4E7}','\u{1F9E0}'],deck=[...E,...E].sort(()=>Math.random()-.5);
    g.innerHTML='';first=null;lock=false;moves=0;left=8;$('.mv',win.body).textContent=0;msg.textContent='';
    deck.forEach(e=>{const b=el('button');b.dataset.e=e;b.textContent=e;b.onclick=()=>flip(b);g.appendChild(b);});
  }
  function flip(b){if(lock||b.classList.contains('f')||b.classList.contains('m'))return;b.classList.add('f');
    if(!first){first=b;return;}
    moves++;$('.mv',win.body).textContent=moves;
    if(first.dataset.e===b.dataset.e){first.classList.add('m');b.classList.add('m');first=null;if(--left===0)msg.textContent='\u{1F389} You won in '+moves+' moves!';}
    else{lock=true;const a=first;first=null;setTimeout(()=>{a.classList.remove('f');b.classList.remove('f');lock=false;},750);}}
  $('.gbtn',win.body).onclick=newGame;newGame();
}
function ttt(){
  const win=createWindow({id:'ttt',title:'Tic Tac Toe',icon:'\u274C',w:340,h:440});
  win.body.innerHTML='<div class="game"><div class="gbar"><b>You: X</b><span class="mut">Computer: O</span></div><div class="ttt"></div><div class="gmsg"></div><button class="gbtn">New game</button></div>';
  const g=$('.ttt',win.body),msg=$('.gmsg',win.body);let B;
  const L=[[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
  const win_=b=>{for(const[l,m,n]of L)if(b[l]&&b[l]===b[m]&&b[l]===b[n])return b[l];return b.every(Boolean)?'T':null;};
  function mm(b,p){const w=win_(b);if(w)return w==='O'?1:w==='X'?-1:0;let best=p==='O'?-2:2;for(let i=0;i<9;i++)if(!b[i]){b[i]=p;const s=mm(b,p==='O'?'X':'O');b[i]=null;best=p==='O'?Math.max(best,s):Math.min(best,s);}return best;}
  function ai(){let bi=-1,bs=-2;const opts=[];for(let i=0;i<9;i++)if(!B[i]){B[i]='O';const s=mm(B,'X');B[i]=null;if(s>bs){bs=s;opts.length=0;}if(s===bs)opts.push(i);}bi=opts[rand(opts.length)];B[bi]='O';}
  function draw(){const w=win_(B);$$('button',g).forEach((b,i)=>{b.textContent=B[i]||'';b.style.color=B[i]==='X'?'#2563eb':'#dc2626';b.disabled=!!B[i]||!!w;});
    msg.textContent=w==='X'?'\u{1F389} You win!':w==='O'?'The computer wins. Try again!':w==='T'?"It's a draw.":'Your turn';}
  function newGame(){B=Array(9).fill(null);g.innerHTML='';for(let i=0;i<9;i++){const b=el('button');b.onclick=()=>{if(B[i]||win_(B))return;B[i]='X';if(!win_(B))ai();draw();};g.appendChild(b);}draw();}
  $('.gbtn',win.body).onclick=newGame;newGame();
}
function dodgeGame(){
  let raf,kd,ku,alive=true;const win=createWindow({id:'dodge',title:'Space Dodge',icon:'\u{1F680}',w:400,h:560,onClose:()=>{cancelAnimationFrame(raf);document.removeEventListener('keydown',kd);document.removeEventListener('keyup',ku);}});
  win.body.innerHTML='<div class="game"><div class="gbar"><b>Score: <span class="sc">0</span></b><span class="mut">Arrows, or drag on the game</span></div><canvas width="360" height="420"></canvas><div class="dpad" style="grid-template-columns:repeat(2,90px);grid-template-rows:44px"><button data-k="L">\u25C0</button><button data-k="R">\u25B6</button></div><button class="gbtn">Restart</button></div>';
  const cv=$('canvas',win.body),cx=cv.getContext('2d');let px,obs,t,score,mv=0,spawn;
  function reset(){px=160;obs=[];t=0;score=0;alive=true;spawn=40;}
  function loop(){
    t++;px=Math.max(0,Math.min(320,px+mv*6));
    if(alive){spawn--;if(spawn<=0){obs.push({x:rand(330),y:-30,w:26+rand(30),v:2.6+Math.min(5,t/700)+Math.random()*1.5});spawn=Math.max(14,40-t/60);}
      obs.forEach(o=>o.y+=o.v);obs=obs.filter(o=>o.y<440);score=Math.floor(t/6);
      if(obs.some(o=>px+4<o.x+o.w&&px+36>o.x&&390<o.y+24&&420>o.y))alive=false;}
    const gr=cx.createLinearGradient(0,0,0,420);gr.addColorStop(0,'#1e2a5a');gr.addColorStop(1,'#3b2f7a');cx.fillStyle=gr;cx.fillRect(0,0,360,420);
    cx.fillStyle='#fff';for(let i=0;i<30;i++)cx.fillRect((i*97)%360,(i*53+t*(1+i%3))%420,2,2);
    cx.fillStyle='#ff7a59';obs.forEach(o=>{cx.beginPath();cx.roundRect(o.x,o.y,o.w,24,6);cx.fill();});
    cx.font='34px serif';cx.textAlign='left';cx.fillText('\u{1F680}',px,418);
    $('.sc',win.body).textContent=score;
    if(!alive){cx.fillStyle='#000b';cx.fillRect(0,0,360,420);cx.fillStyle='#fff';cx.font='700 28px system-ui';cx.textAlign='center';cx.fillText('Crashed!',180,200);cx.font='16px system-ui';cx.fillText('Score '+score+' \u2014 press Restart',180,230);}
    raf=requestAnimationFrame(loop);
  }
  kd=e=>{if(WM.active!==win)return;if(e.key==='ArrowLeft'||e.key==='a'){mv=-1;e.preventDefault();}if(e.key==='ArrowRight'||e.key==='d'){mv=1;e.preventDefault();}};
  ku=e=>{if(['ArrowLeft','ArrowRight','a','d'].includes(e.key))mv=0;};
  document.addEventListener('keydown',kd);document.addEventListener('keyup',ku);
  $$('.dpad button',win.body).forEach(b=>{const v=b.dataset.k==='L'?-1:1;b.onpointerdown=()=>mv=v;b.onpointerup=b.onpointerleave=()=>mv=0;});
  cv.addEventListener('pointermove',e=>{if(e.buttons||e.pointerType==='touch'){const r=cv.getBoundingClientRect();px=Math.max(0,Math.min(320,(e.clientX-r.left)*360/r.width-18));}});
  $('.gbtn',win.body).onclick=reset;reset();loop();
}

/* ================= the trap and the infection ================= */
function startSim(){
  phase='normal';infected=false;EXT=ext();
  if(!built)buildDesk();
  const d=T('desk');d.classList.remove('infected','glitch');d.classList.add('on');
  setWp(0);render();updateTB();tickClock();showLock();
  clearInterval(clockIv);clockIv=setInterval(tickClock,15000);
  setTimeout(()=>{if(phase==='normal'){toast('Welcome, '+NICK()+'! Double-click the icons, right-click the desktop, or open the Start menu.',7000);}},900);
  setTimeout(()=>{if(phase==='normal')notify('\u{1F4A1}','Tip','Open Mail and see if you can spot the phishing emails.',6500);},9000);
}
function crash(){
  phase='crash';closePops();
  const d=T('desk');d.classList.add('glitch');
  setTimeout(()=>{d.classList.remove('glitch');closeAll();
    const b=T('bsod'),pc=T('bpct');let p=0;pc.textContent=0;b.classList.add('on');
    const iv=setInterval(()=>{p=Math.min(100,p+1+rand(6));pc.textContent=p;if(p>=100){clearInterval(iv);setTimeout(reboot,700);}},170);
  },1500);
}
function reboot(){T('bsod').classList.remove('on');T('boot').classList.add('on');setTimeout(()=>{T('boot').classList.remove('on');infect();},3000);}
function infect(){
  infected=true;phase='infected';T('desk').classList.add('infected');T('lock').hidden=true;render();updateTB();
  toast('Something looks different\u2026 Click one of your files.',9000);
}
function infectedClick(){if(phase==='infected')ask();else if(phase==='unlocked')note();else if(phase==='otp')otp1();}
function single(id){const e=WM.list.find(w=>w.id===id);if(e){focusWin(e);return true;}return false;}
function ask(){
  if(single('ask'))return;
  const w=createWindow({id:'ask',title:'\u26A0 Security alert',icon:'\u26A0\uFE0F',modal:true,auto:true,w:460});
  w.body.innerHTML='<p class="big"><b>Your files have been infected!</b></p><form autocomplete="off"><label>Complete the sentence: \u201CI got infected by a \u2026\u201D</label><input placeholder="type your answer" autocomplete="off" spellcheck="false"><button class="btn red" type="submit">OK</button></form><p class="msg bad"></p>';
  let n=0;const f=$('form',w.body),m=$('.msg',w.body),i=$('input',w.body);setTimeout(()=>i.focus(),120);
  f.onsubmit=e=>{e.preventDefault();
    if(isRansom(i.value)){w.close();phase='unlocked';note();}
    else{n++;m.textContent=n>1?'Not quite. Hint: it locks your files and demands money. \u{1F4B0}':'Not quite. What kind of malware is this?';i.select();}};
}
function note(){
  if(single('note'))return;
  const w=createWindow({id:'note',title:'README_DECRYPT.txt \u2014 Notepad',icon:'\u{1F4C4}',modal:true,auto:true,w:580,cls:'note'});
  w.body.innerHTML='<pre class="note"></pre><form autocomplete="off"><label>Paste the key here</label><input placeholder="key" autocomplete="off" spellcheck="false"><button class="btn" type="submit">Unlock</button></form><p class="msg"></p>';
  $('pre',w.body).innerHTML='!!! YOUR FILES HAVE BEEN ENCRYPTED !!!\n(simulation for the cyber security class)\n\nAll your photos, documents and games now end with  .'+esc(EXT)+'\nIn a real attack, criminals demand money to give your files back.\nNever pay. Disconnect, report it, and restore from an offline backup.\n\n<b>KEY #5  \u25BA  '+KEY5+'</b>';
  const f=$('form',w.body),m=$('.msg',w.body),i=$('input',w.body);setTimeout(()=>i.focus(),120);
  f.onsubmit=e=>{e.preventDefault();const v=i.value.trim();
    if(v&&CQ.hash(v.toLowerCase())===CQ.H[4]){S.keys[4]=CQ.cap(v);CQ.save();w.close();phase='otp';otp1();}
    else{m.className='msg bad';m.textContent='\u274C That is not the key.';i.select();}};
}
function dlg(text,btns,id){
  const w=createWindow({id:id||'otp',title:'Message',icon:'\u{1F4AC}',modal:true,auto:true,w:430});
  w.body.innerHTML='<p class="big"></p><div class="row"></div>';$('.big',w.body).innerHTML=text;
  btns.forEach(([l,fn,c])=>{const b=el('button','btn '+(c||''));b.textContent=l;b.onclick=()=>{w.close();fn();};$('.row',w.body).appendChild(b);});
}
function otp1(){if(single('otp'))return;dlg('Did you get an OTP now?',[['Yes',otp2],['No',()=>dlg('No worries, let\u2019s jump to the last question. \u{1F680}',[['Continue \u2192',leave]]),'ghost']]);}
function otp2(){dlg('Can you give it to me?',[['Yes',siren],['No',()=>dlg('Good one! \u{1F44D} Never share an OTP with anyone.<br><br>Now let\u2019s jump to the last question. \u{1F680}',[['Continue \u2192',leave]]),'ghost']]);}
let ac,osc;
function beep(){try{ac=new (window.AudioContext||window.webkitAudioContext)();osc=ac.createOscillator();const g=ac.createGain();g.gain.value=.12;osc.type='sawtooth';osc.connect(g);g.connect(ac.destination);
  const t=ac.currentTime;osc.frequency.setValueAtTime(600,t);for(let i=0;i<30;i++)osc.frequency.linearRampToValueAtTime(i%2?600:1100,t+(i+1)*.5);osc.start();}catch(e){}}
function stopBeep(){try{osc.stop();ac.close();}catch(e){}}
function siren(){
  T('siren').classList.add('on');beep();
  T('sirenOk').onclick=()=>{T('siren').classList.remove('on');stopBeep();dlg('Now let\u2019s jump to the last question. \u{1F680}',[['Continue \u2192',leave]]);};
}
function leave(){clearInterval(clockIv);CQ.nav('q6.html');}
})();
