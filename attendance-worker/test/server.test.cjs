// Attendance server checks: run against `wrangler dev` (see .github/workflows/attendance-tests.yml).
// A fresh local database with the main password pass12345; SETUP_KEY comes from .dev.vars or the environment.
const fs = require('fs');
const W = process.env.ATT_URL || 'http://localhost:8787/';
const KEY = process.env.SETUP_KEY || fs.readFileSync(__dirname + '/../.dev.vars', 'utf8').match(/SETUP_KEY=(.*)/)[1].trim();
const call = async b => (await fetch(W, { method: 'POST', body: JSON.stringify(b) })).json();
// the same, from another internet address (wrangler dev takes the client's cf-connecting-ip; Cloudflare itself sets it)
const callFrom = async (ip, b) => (await fetch(W, { method: 'POST', headers: { 'cf-connecting-ip': ip }, body: JSON.stringify(b) })).json();
let f = 0; const ok = (n, v, x) => { console.log(v ? 'PASS' : 'FAIL', n, v ? '' : JSON.stringify(x).slice(0, 300)); if (!v) f++; };
const section = n => console.log('\n## ' + n);
(async () => {
 await call({ action: 'maint', key: KEY, op: 'setPassword', password: 'pass12345' });
 section('Versions');
 { const sv=+fs.readFileSync(__dirname+'/../../attendance-server.js','utf8').match(/var SERVER_VERSION = (\d+)/)[1],pv=+fs.readFileSync(__dirname+'/../../attendance.html','utf8').match(/const SERVER_LATEST=(\d+)/)[1];
   ok('page SERVER_LATEST equals SERVER_VERSION',sv===pv,{sv,pv});const ab=await call({action:'about'});ok('about shows version and deploy',ab.ok&&ab.version===sv&&ab.deploy&&typeof ab.deploy.at==='string',ab); }
 section('Branch, open classes, coordinator download, sign out everywhere, Danger zone wait');
const A=(await call({action:'login',password:'pass12345'})).token;ok('admin login',!!A);
 let g=await (await fetch(W)).json();ok('branch default',g.branch&&g.branch.name==='American Corner Matara',g.branch);
 let r=await call({action:'branchSave',token:A,name:'American Corner Galle',logo:'data:text/html;base64,AAAA'});ok('bad logo refused',!r.ok,r);
 r=await call({action:'branchSave',token:A,name:'American Corner Galle',logo:'data:image/png;base64,iVBORw0KGgo='});ok('branch saved',r.ok&&r.branch.name==='American Corner Galle',r);
 g=await (await fetch(W)).json();ok('GET shows branch',g.branch.name==='American Corner Galle'&&g.branch.logo.startsWith('data:image/png'),g.branch);
 r=await call({action:'status'});ok('student status shows branch',r.branch&&r.branch.name==='American Corner Galle',r);
 r=await call({action:'data',token:A,k:'cyber'});ok('data shows branch',r.corner.branch.name==='American Corner Galle',r.corner);
 r=await call({action:'staffSave',token:A,kind:'coord',name:'Coord Person',phone:'0716666666',password:'coord1234'});
 let Co=(await call({action:'login',phone:'0716666666',password:'coord1234'})).token;await call({action:'myAccount',token:Co,name:'Coord Person',password:'coordpass1',oldPassword:'coord1234'});Co=(await call({action:'login',phone:'0716666666',password:'coordpass1'})).token;
 r=await call({action:'branchSave',token:Co,name:'Hacked Branch'});ok('coordinator cannot change branch',!r.ok,r);
 // classes and open hours
 const ids=[];for(let i=0;i<30;i++){const x=await call({action:'classSave',token:A,name:'Class '+String.fromCharCode(65+i%26)+(i>25?i:'')});if(x.ok)ids.push(x.class.id)}
 ok('30 classes made',ids.length===30,ids.length);
 // close every class now (extra 0 + a window that never matches), open one with an extra window
 const cyber=await call({action:'data',token:A,k:'cyber'});const st=cyber.settings;
 const closed=Object.assign({},st,{days:[(new Date(Date.now()+330*60000).getUTCDay()+3)%7],start:'09:00',end:'10:00'});
 for(const k of ['cyber',...ids]){const x=await call({action:'settings',token:A,k,settings:closed});if(!x.ok){ok('settings '+k,false,x);break}}
 r=await call({action:'status'});ok('none open',r.classes.every(c=>!c.open),r.classes.filter(c=>c.open));
 r=await call({action:'extra',token:A,k:ids[7],minutes:30});ok('extra window',r.ok,r);
 r=await call({action:'status'});ok('only that class open, picked',r.k===ids[7]&&r.classes.filter(c=>c.open).length===1,{k:r.k,open:r.classes.filter(c=>c.open)});
 r=await call({action:'extra',token:A,k:ids[12],minutes:30});
 r=await call({action:'status'});ok('two open: pick',r.pick===true&&r.classes.filter(c=>c.open).length===2,{pick:r.pick});
 // anonymous check-in (students sign in to the app is on by default; checked in its own section)
 await call({action:'stuLoginSet',token:A,on:false});
 // the student's number finds their class: no list
 const free=Object.assign({},closed,{requireCode:false,selfRegister:true});
 for(const k of [ids[7],ids[12]])await call({action:'settings',token:A,k,settings:free});
 r=await call({action:'register',k:ids[12],phone:'0751112222',name:'Nimal Perera',device:'devnimal01'});ok('student joins one class',r.ok,r);
 r=await call({action:'lookup',phone:'0751112222',device:'devnimal01'});ok('number finds the class',r.ok&&r.k===ids[12]&&r.found,{k:r.k,reason:r.reason});
 r=await call({action:'register',k:ids[7],phone:'0751112222',name:'Nimal Perera',device:'devnimal01'});ok('joins a second class',r.ok,r);
 r=await call({action:'lookup',phone:'0751112222',device:'devnimal01'});ok('two of theirs open: short list',r.reason==='pick'&&r.mine&&r.classes.length===2,r);
 r=await call({action:'lookup',phone:'0759998888',device:'devother02'});ok('new number: full list',r.reason==='pick'&&!r.mine,r);
 for(const k of [ids[7],ids[12]])await call({action:'settings',token:A,k,settings:closed});
 r=await call({action:'extra',token:A,k:ids[12],minutes:0});r=await call({action:'extra',token:A,k:ids[7],minutes:0});
 r=await call({action:'status'});ok('closed again',r.classes.every(c=>!c.open)&&!r.pick,r.classes.filter(c=>c.open));
 // a window that includes now (any day)
 const now=new Date(Date.now()+330*60000),hh=now.getUTCHours();const p2=n=>String(n).padStart(2,'0');
 r=await call({action:'settings',token:A,k:ids[3],settings:Object.assign({},st,{days:[0,1,2,3,4,5,6],start:p2(hh)+':00',end:p2(Math.min(hh+1,23))+':59'})});ok('open window set',r.ok,r);
 r=await call({action:'status'});ok('window class open',r.k===ids[3],{k:r.k});
 // coordinator download
 r=await call({action:'export',token:Co,k:'cyber'});ok('coordinator can download',r.ok&&r.kind==='attendance-backup',r);
 r=await call({action:'settings',token:Co,k:'cyber',settings:st});ok('coordinator still cannot change',!r.ok,r);
 // setup sign out everywhere
 r=await call({action:'maint',key:KEY,op:'reset'});ok('setup reset',r.ok,r);
 r=await call({action:'data',token:Co,k:'cyber'});ok('coordinator signed out',!r.ok&&r.reason==='auth',r);
 const A2=(await call({action:'login',password:'pass12345'})).token;
 // danger: waiting, not locked
 r=await call({action:'danger',token:A2,password:'bad',op:'open'});ok('wrong',r.reason==='password',r);
 r=await call({action:'danger',token:A2,password:'pass12345',op:'open'});ok('must wait 2s',r.reason==='wait',r);
 await new Promise(z=>setTimeout(z,2200));
 r=await call({action:'danger',token:A2,password:'pass12345',op:'open'});ok('works after wait',r.ok,r);
 
 section('Danger zone');
{const A=(await call({action:'login',password:'pass12345'})).token;
 const P='pass12345';const D=(o)=>call(Object.assign({action:'danger',token:A,password:P},o));
 let r=await call({action:'staffSave',token:A,k:'cyber',name:'Lead Person',phone:'0715555555',role:'owner',password:'lead12345'});
 r=await call({action:'staffSave',token:A,kind:'coord',name:'Second Coord',phone:'0718888888',password:'coord1234'});
 const L=(await call({action:'login',phone:'0715555555',password:'lead12345'})).token, Co=(await call({action:'login',phone:'0718888888',password:'coord1234'})).token;
 ok('lead login',!!L);ok('coord login',!!Co);
 r=await call({action:'danger',token:L,password:P,op:'open'});ok('lead refused',!r.ok,r);
 r=await call({action:'danger',token:Co,password:P,op:'open'});ok('coord refused',!r.ok,r);
 r=await D({op:'open',password:'wrong'});ok('wrong pw refused',!r.ok&&r.reason==='password',r);await new Promise(z=>setTimeout(z,2200));
 r=await D({op:'open'});ok('open',r.ok&&r.classes.length>=1,r);
 r=await call({action:'student',token:A,k:'cyber',name:'Kamal Perera',phone:'0771111111'});ok('add student',r.ok,r);
 r=await D({op:'db',db:'cyber',q:{op:'tables'}});ok('class tables',r.ok&&r.tables.some(t=>t.name==='t_students'),r);
 r=await D({op:'db',db:'corner',q:{op:'tables'}});ok('corner tables',r.ok&&r.tables.some(t=>t.name==='audit'),r);
 r=await D({op:'db',db:'cyber',q:{op:'rows',table:'t_students'}});ok('rows',r.ok&&r.total>=1,r);
 const row=r.rows.find(x=>x.name==='Kamal Perera');
 r=await D({op:'db',db:'cyber',q:{op:'cell',table:'t_students',rowid:row._rowid,col:'name',value:'Kamal Edited'}});ok('cell edit',r.ok&&r.row.name==='Kamal Edited',r);
 r=await call({action:'data',token:A,k:'cyber'});ok('class sees edit (cache cleared)',r.ok&&r.students.some(s=>s.name==='Kamal Edited'),r);
 r=await D({op:'db',db:'corner',q:{op:'rows',table:'people',find:'Kamal'}});ok('corner people synced',r.ok&&r.rows.some(p=>p.name==='Kamal Edited'),r);
 r=await D({op:'db',db:'cyber',q:{op:'sql',sql:"SELECT COUNT(*) AS n FROM t_students"}});ok('sql select',r.ok&&r.rows[0].n>=1&&r.written===0,r);
 r=await D({op:'db',db:'cyber',q:{op:'sql',sql:"UPDATE t_students SET name='Kamal Sql' WHERE phone='0771111111'"}});ok('sql update',r.ok&&r.written>=1,r);
 r=await call({action:'data',token:A,k:'cyber'});ok('class sees sql edit',r.students.some(s=>s.name==='Kamal Sql'),r);
 r=await D({op:'db',db:'cyber',q:{op:'sql',sql:"SELEC nonsense"}});ok('bad sql message',!r.ok&&/database said/.test(r.message),r);
 r=await D({op:'db',db:'cyber',q:{op:'add',table:'t_excuses',values:{date:'2026-10-01',id:'X',reason:'test'}}});ok('add row',r.ok&&r.rowid>0,r);
 r=await D({op:'db',db:'cyber',q:{op:'del',table:'t_excuses',rowid:r.rowid}});ok('del row',r.ok,r);
 r=await D({op:'points',db:'cyber'});ok('backup made before change',r.ok&&r.points.some(b=>/Danger/.test(b.why)),r);
 r=await D({op:'db',db:'cyber',q:{op:'rows',table:'backups'}});ok('restore points are not editable by hand',!r.ok,r);
 r=await D({op:'prune',db:'cyber',logDays:0,backupsKept:''});ok('prune keeps backups when blank',r.ok&&r.n.backups===0,r);
 r=await D({op:'prune',db:'cyber',backupsKept:0});ok('prune backups',r.ok&&r.n.backups>=1,r);
 r=await D({op:'prune',db:'corner'});ok('prune corner',r.ok,r);
 r=await D({op:'rotateQr',db:'cyber'});ok('rotate qr',r.ok,r);
 r=await D({op:'clearAttendance',db:'cyber',confirm:'nope'});ok('clear needs name',!r.ok,r);
 r=await D({op:'clearAttendance',db:'cyber',confirm:'cyber security'});ok('clear attendance',r.ok,r);
 r=await call({action:'data',token:A,k:'cyber'});ok('students kept',r.students.length>=1&&r.attendance.length===0,r);
 r=await D({op:'unlockAll'});ok('unlock',r.ok,r);
 r=await D({op:'open'});ok('audit list',r.audit.length>=5,r);console.log(r.audit.map(a=>a.what).join(' | '));
 r=await D({op:'signOutAll',confirm:'x'});ok('signout needs confirm',!r.ok,r);
 r=await D({op:'signOutAll',confirm:'sign out'});ok('signout',r.ok,r);
 r=await call({action:'data',token:L,k:'cyber'});ok('lead signed out',!r.ok&&r.reason==='auth',r);
 r=await call({action:'data',token:A,k:'cyber'});ok('admin kept',r.ok,r);
 r=await call({action:'classSave',token:A,name:'Old Class',active:false});ok('archived class',r.ok,r);
 r=await D({op:'deleteArchived',confirm:'DELETE'});ok('delete archived',r.ok&&r.deleted.includes('Old Class'),r);
 }

 section('Student app');
{const A=(await call({action:'login',password:'pass12345'})).token;const crypto=require('crypto');
 const codeOf=(key,ms)=>{const b=crypto.createHmac('sha256',key).update('att:'+Math.floor(ms/30000)).digest();let o='';for(let i=0;i<6;i++)o+='ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b[i]&31];return o};
 let r=await call({action:'stuLoginSet',token:A,on:true});ok('app sign-in on',r.ok&&r.on,r);
 r=await call({action:'status'});ok('status says accounts',r.accounts===true,r);
 r=await call({action:'lookup',phone:'0751112222',device:'devnimal01'});ok('anonymous check-in refused',r.reason==='signin',r);
 // two classes open now with codes: the code decides
 const mk=async n=>(await call({action:'classSave',token:A,name:n})).class.id;
 const c1=await mk('App One'),c2=await mk('App Two');
 const base=(await call({action:'data',token:A,k:c1})).settings;
 for(const k of [c1,c2]){await call({action:'settings',token:A,k,settings:Object.assign({},base,{requireCode:true,selfRegister:true})});await call({action:'extra',token:A,k,minutes:30})}
 r=await call({action:'student',token:A,k:c1,name:'Sahan Silva',phone:'0761234567'});ok('on class list',r.ok,r);
 r=await call({action:'accRequest',phone:'0761234567',name:'Sahan Silva'});ok('key request',r.ok,r);
 r=await call({action:'accRequest',phone:'0761234567',name:'Sahan Silva'});ok('asking again is fine',r.ok,r);
 r=await call({action:'accRequest',phone:'0716666666',name:'Coord Person'});ok('staff number refused',!r.ok&&r.reason==='staff',r);
 r=await call({action:'stuInbox',token:A});const rq=(r.requests||[]).filter(x=>x.phone==='0761234567');
 ok('one request in the inbox, with who it is',rq.length===1&&rq[0].who.name==='Sahan Silva'&&rq[0].who.classes.length===1&&rq[0].code.length===8,r);
 r=await call({action:'data',token:A,k:c1});ok('admin sees the count',r.corner.stuReq>=1,r.corner);
 r=await call({action:'accActivate',phone:'0761234567',code:'AAAAAAAA',password:'secret-one'});ok('wrong key',!r.ok&&r.reason==='key',r);
 r=await call({action:'accActivate',phone:'0761234567',code:rq[0].code,password:'123'});ok('short password',!r.ok,r);
 r=await call({action:'accActivate',phone:'0761234567',code:rq[0].code,password:'secret-one'});ok('activated',r.ok&&r.token&&r.me.name==='Sahan Silva',r);let T=r.token;
 r=await call({action:'accActivate',phone:'0761234567',code:rq[0].code,password:'secret-two'});ok('key works once',!r.ok,r);
 r=await call({action:'accLogin',phone:'0761234567',password:'nope'});ok('wrong password',!r.ok,r);
 r=await call({action:'accLogin',phone:'0761234567',password:'secret-one'});ok('sign in',r.ok&&r.token,r);const T2=r.token;
 r=await call({action:'app',token:T});ok('home: one class',r.ok&&r.classes.length===1&&r.classes[0].k===c1,r);
 r=await call({action:'app',token:'0'.repeat(40)});ok('bad token',r.reason==='signin',r);
 // check in with the code of class 1: no class picked
 const k1=(await call({action:'data',token:A,k:c1})).qrKey,k2=(await call({action:'data',token:A,k:c2})).qrKey;
 r=await call({action:'appFind',token:T,code:codeOf(k1,Date.now()),device:'devsahan001'});ok('code finds class 1',r.ok&&r.k===c1&&!r.join&&r.student.name==='Sahan Silva',r);
 let f=r;r=await call({action:'appCheckin',token:T,k:f.k,ticket:f.ticket,device:'devsahan001'});ok('checked in',r.ok&&!r.already,r);
 r=await call({action:'appFind',token:T,code:codeOf(k1,Date.now()),device:'devsahan001'});ok('already',r.ok&&!!r.already,r);
 r=await call({action:'appFind',token:T,code:'ZZZZZZ',device:'devsahan001'});ok('wrong code',!r.ok&&r.reason==='code',r);
 r=await call({action:'appFind',token:T,code:'',device:'devsahan001'});ok('no code: asks for it',!r.ok&&r.reason==='code',r);
 // class 2's code: they join it
 r=await call({action:'appFind',token:T,code:codeOf(k2,Date.now()),device:'devsahan001'});ok('code finds class 2: join',r.ok&&r.k===c2&&r.join,r);
 f=r;r=await call({action:'appCheckin',token:T,k:f.k,ticket:f.ticket,join:true,device:'devsahan001'});ok('joined and checked in',r.ok&&r.student&&r.student.name==='Sahan Silva',r);
 r=await call({action:'app',token:T});ok('home: two classes, present',r.classes.length===2&&r.classes.every(c=>c.records.some(x=>x.status==='present')),r.classes);
 // excuses: the student sends, the facilitator accepts
 const day=new Date(Date.now()+7*864e5+330*60000).toISOString().slice(0,10);
 r=await call({action:'appExcuse',token:T,k:c1,date:day,reason:'Exam at school'});ok('excuse sent',r.ok&&r.request.status==='new',r);
 r=await call({action:'appExcuse',token:T,k:c1,date:day,reason:'Exam at school'});ok('same day twice refused',!r.ok,r);
 r=await call({action:'appExcuse',token:T,k:'nope',date:day,reason:'x y z'});ok('not their class',!r.ok,r);
 r=await call({action:'data',token:A,k:c1});const xr=(r.xreq||[]).find(x=>x.date===day);ok('facilitator sees it',!!xr,r.xreq);
 r=await call({action:'excuseReq',token:A,k:c1,rid:xr.rid,accept:true});ok('accepted',r.ok&&r.request.status==='accepted',r);
 r=await call({action:'data',token:A,k:c1});ok('in the class excuses',r.excuses.some(e=>e.date===day),r.excuses);
 r=await call({action:'app',token:T});ok('student sees accepted',r.requests.some(x=>x.date===day&&x.status==='accepted')&&r.classes.find(c=>c.k===c1).upcomingExcuses.includes(day),r);
 // profile: name and password
 r=await call({action:'appSave',token:T,name:'Sahan Kumara Silva'});ok('renamed',r.ok&&r.me.name==='Sahan Kumara Silva',r);
 r=await call({action:'data',token:A,k:c2});ok('new name in the class',r.students.some(s=>s.name==='Sahan Kumara Silva'),r.students);
 r=await call({action:'appSave',token:T,password:'secret-nine',oldPassword:'secret-one'});ok('password changed',r.ok&&r.token,r);const T3=r.token;
 r=await call({action:'app',token:T2});ok('other phone signed out',r.reason==='signin',r);
 r=await call({action:'app',token:T3});ok('this phone kept',r.ok,r);
 // a new number: records are not there; the student tells the admin, the admin moves them
 r=await call({action:'stuKey',token:A,phone:'0769999999',name:'Sahan New Sim'});ok('admin gives a key',r.ok&&r.request.code,r);
 r=await call({action:'accActivate',phone:'0769999999',code:r.request.code,password:'newnum-one'});ok('new number signs in',r.ok,r);const N=r.token;
 // they also registered again in class 1 with the new number (a second student ID)
 r=await call({action:'student',token:A,k:c1,name:'Sahan Kumara Silva',phone:'0769999999'});ok('second ID in class 1',r.ok,r);
 r=await call({action:'app',token:N});ok('new number: only the new ID',r.classes.length===1,r.classes);
 r=await call({action:'appHelp',token:N,other:'0761234567',note:'I changed my SIM'});ok('help sent',r.ok,r);
 r=await call({action:'stuInbox',token:A});const hq=r.requests.find(x=>x.kind==='help'&&x.phone==='0769999999');ok('help in the inbox with the old number',hq&&hq.was&&hq.was.classes.length===2,hq);
 const Cx=(await call({action:'login',phone:'0716666666',password:'coordpass1'})).token;r=await call({action:'stuMove',token:Cx,from:'0761234567',to:'0769999999'});ok('coordinator cannot move',!r.ok,r);
 r=await call({action:'stuReq',token:A,rid:hq.rid,status:'done'});ok('mark done refused while the old number is on a list',!r.ok&&r.reason==='move',r);
 r=await call({action:'stuMoveCheck',token:A,from:'0761234567',to:'0769999999'});ok('check shows both records',r.ok&&r.from.classes.length===2&&r.from.name==='Sahan Kumara Silva'&&r.to.classes.length===1&&r.to.account,r);
 r=await call({action:'stuMove',token:A,from:'0761234567',to:'0769999999',rid:hq.rid});ok('moved',r.ok&&r.moved.length===2,r);
 r=await call({action:'data',token:A,k:c1});const s1=r.students.filter(s=>s.phone==='0769999999');ok('class 1: one student, new number, check-in kept',s1.length===1&&!r.students.some(s=>s.phone==='0761234567')&&r.attendance.some(x=>x.id===s1[0].id),r.students);
 r=await call({action:'app',token:N});ok('app shows the class list name, not the key request name',r.me&&r.me.name==='Sahan Kumara Silva',r.me);
 ok('new number sees both classes and history',r.ok&&r.classes.length===2&&r.classes.every(c=>c.records.some(x=>x.status==='present')),r.classes);
 r=await call({action:'app',token:T3});ok('old number signed out',r.reason==='signin',r);
 r=await call({action:'stuMoveCheck',token:A,from:'0761234567',to:'0769999999'});ok('old number gone after the move',r.ok&&!r.from.classes.length&&!r.from.account&&r.to.classes.length===2,r);
 r=await call({action:'stuInbox',token:A});ok('help marked done',r.requests.find(x=>x.rid===hq.rid).status==='done',r);
 r=await call({action:'appLogout',token:N});r=await call({action:'app',token:N});ok('sign out',r.reason==='signin',r);
 for(const k of [c1,c2])await call({action:'extra',token:A,k,minutes:0});
 }

 section('First sign-in with the mobile number (admin switch)');
{const A=(await call({action:'login',password:'pass12345'})).token;
 const Cx=(await call({action:'login',phone:'0716666666',password:'coordpass1'})).token;
 let r=await call({action:'stuInbox',token:A});ok('off by default, class lists only',r.phoneKey&&r.phoneKey.on===false&&r.phoneKey.known===true,r.phoneKey);
 r=await call({action:'status'});ok('status: off',r.phoneKey===false,r);
 await call({action:'student',token:A,k:'cyber',name:'Nadeesha Perera',phone:'0778880001'});
 r=await call({action:'accFirst',phone:'0778880001',password:'green-leaf-7'});ok('refused while off',!r.ok&&r.reason==='off',r);
 r=await call({action:'phoneKeySet',token:Cx,on:true});ok('coordinator cannot turn it on',!r.ok,r);
 r=await call({action:'phoneKeySet',token:A,on:true});ok('admin turns it on',r.ok&&r.phoneKey.on&&r.phoneKey.known,r);
 r=await call({action:'status'});ok('status: on',r.phoneKey===true,r);
 // a WhatsApp key already waiting for this number: used up by the first sign-in
 const wk=(await call({action:'stuKey',token:A,phone:'0778880001'})).request;
 r=await call({action:'accFirst',phone:'0778880001',password:'12345678'});ok('weak password refused',!r.ok&&r.reason==='password',r);
 r=await call({action:'accFirst',phone:'0778880001',password:'green-leaf-7'});ok('number on a class list signs in',r.ok&&r.token&&r.trust&&r.me.name==='Nadeesha Perera',r);const P=r.token;
 r=await call({action:'app',token:P});ok('signed in home',r.ok&&r.classes.length===1,r);
 r=await call({action:'stuInbox',token:A});ok('waiting WhatsApp key is used up',r.requests.find(x=>x.rid===wk.rid).status==='used',r);
 r=await call({action:'accFirst',phone:'0778880001',password:'other-pass-9'});const m1=r.message;ok('only once: account exists',!r.ok&&r.reason==='number',r);
 r=await call({action:'accLogin',phone:'0778880001',password:'green-leaf-7'});ok('then the password',r.ok,r);
 r=await call({action:'accFirst',phone:'0778880999',password:'green-leaf-7'});ok('number not on a class list refused, same answer',!r.ok&&r.reason==='number'&&r.message===m1,r);
 r=await call({action:'accFirst',phone:'0716666666',password:'green-leaf-7'});ok('facilitator number refused',!r.ok&&r.reason==='number',r);
 // the WhatsApp key still works and takes the number back (someone else signed in first)
 const k2=(await call({action:'stuKey',token:A,phone:'0778880001'})).request.code;
 r=await call({action:'accActivate',phone:'0778880001',code:k2,password:'real-owner-3'});ok('WhatsApp key still works',r.ok,r);
 r=await call({action:'app',token:P});ok('the first sign-in is signed out',r.reason==='signin',r);
 // any number, with a name, when the admin allows it
 r=await call({action:'phoneKeySet',token:A,known:false});ok('any number allowed',r.ok&&r.phoneKey.on&&!r.phoneKey.known,r);
 r=await call({action:'accFirst',phone:'0778880999',password:'green-leaf-7'});ok('not on a list: asks for a name',!r.ok&&r.reason==='name',r);
 r=await call({action:'accFirst',phone:'0778880999',password:'green-leaf-7',name:'Kasun Fernando'});ok('signs in with a name',r.ok&&r.me.name==='Kasun Fernando',r);
 // tries are limited per number and per address
 for(let i=0;i<7;i++)r=await callFrom('10.5.5.5',{action:'accFirst',phone:'0778880002',password:'x'});ok('per number limit',r.reason==='slow',r);
 for(let i=0;i<22;i++)r=await callFrom('10.5.5.6',{action:'accFirst',phone:'07788810'+String(i).padStart(2,'0'),password:'x'});ok('per address limit',r.reason==='slow',r);
 r=await call({action:'changes',token:A,find:'first sign-in'});ok('in the change log',r.ok&&r.rows.length>0,r);
 r=await call({action:'phoneKeySet',token:A,on:false,known:true});ok('admin turns it off',r.ok&&!r.phoneKey.on,r);
 r=await call({action:'accFirst',phone:'0778880003',password:'green-leaf-7'});ok('off again',r.reason==='off',r);
 }

 section('Main password');
{const A=(await call({action:'login',password:'pass12345'})).token,B=(await call({action:'login',password:'pass12345'})).token;
 await call({action:'staffSave',token:A,k:'cyber',name:'Owner Person',phone:'0711111111',role:'owner',password:'owner123'});let F=(await call({action:'login',phone:'0711111111',password:'owner123'})).token;await call({action:'myAccount',token:F,name:'Owner Person',password:'owner1234',oldPassword:'owner123'});F=(await call({action:'login',phone:'0711111111',password:'owner1234'})).token;
 let r=await call({action:'adminPassword',token:A,oldPassword:'wrong',password:'newpass123'});ok('wrong old refused',!r.ok,r);
 r=await call({action:'adminPassword',token:F,oldPassword:'owner1234',password:'newpass123'});ok('facilitator refused',!r.ok,r);
 r=await call({action:'adminPassword',token:A,oldPassword:'pass12345',password:'short'});ok('short refused',!r.ok,r);
 r=await call({action:'adminPassword',token:A,oldPassword:'pass12345',password:'newpass123'});ok('changed',r.ok,r);
 r=await call({action:'data',token:A,k:'cyber'});ok('this admin sign-in kept',r.ok,r);
 r=await call({action:'data',token:B,k:'cyber'});ok('other admin sign-in ended',!r.ok&&r.reason==='auth',r);
 r=await call({action:'data',token:F,k:'cyber'});ok('facilitator still signed in',r.ok,r);
 r=await call({action:'login',password:'pass12345'});ok('old password refused',!r.ok,r);
 r=await call({action:'login',password:'newpass123'});ok('new password works',r.ok,r);
 r=await call({action:'adminPassword',token:r.token,oldPassword:'newpass123',password:'pass12345'});ok('changed back',r.ok,r);
 }


 section('Admin and facilitator with the same password');
{const A=(await call({action:'login',password:'pass12345'})).token;
 await call({action:'staffSave',token:A,k:'cyber',name:'Same Password',phone:'0712223344',role:'instructor',password:'start123'});
 let F=(await call({action:'login',phone:'0712223344',password:'start123'})).token;
 let r=await call({action:'myAccount',token:F,name:'Same Password',password:'pass12345',oldPassword:'start123'});ok('facilitator picks the admin password',r.ok,r);
 r=await call({action:'login',as:'admin',password:'pass12345'});ok('admin sign-in is the admin',r.ok&&r.corner.admin&&!r.me,r);
 r=await call({action:'login',as:'admin',phone:'0712223344',password:'pass12345'});ok('admin sign-in with a stray number is still the admin',r.ok&&r.corner.admin&&!r.me,r);
 r=await call({action:'login',as:'staff',phone:'0712223344',password:'pass12345'});ok('facilitator sign-in is the facilitator',r.ok&&!r.corner.admin&&r.me&&r.me.phone==='0712223344',r);
 r=await call({action:'data',token:r.token,k:'cyber'});ok('facilitator gets no admin rights',r.ok&&!r.corner.admin,r.corner);
 r=await call({action:'login',as:'staff',password:'pass12345'});ok('facilitator sign-in without a number is refused',!r.ok&&!r.token,r);
 r=await call({action:'login',phone:'0712223344',password:'pass12345'});ok('older page: number means facilitator',r.ok&&!r.corner.admin&&r.me,r);
 r=await call({action:'login',password:'pass12345'});ok('older page: no number means admin',r.ok&&r.corner.admin&&!r.me,r);
 F=(await call({action:'login',as:'staff',phone:'0712223344',password:'pass12345'})).token;
 r=await call({action:'staffSave',token:A,sid:(await call({action:'data',token:F,k:'cyber'})).me.id,remove:true,k:'cyber'});
 }

 section('Security: lockouts, passwords, change log, restore points');
 {
 const A=(await call({action:'login',password:'pass12345'})).token;
 // wrong server keys from a student's address lock only that address
 for(let i=0;i<11;i++)r=await callFrom('10.9.9.9',{action:'maint',key:'guess'+i,op:'check'});ok('wrong server keys lock that address',r.reason==='locked',r);
 r=await callFrom('10.1.1.1',{action:'maint',key:KEY,op:'check'});ok('the admin elsewhere still gets in',r.ok,r);
 r=await call({action:'maint',key:[KEY],op:'check'});ok('server key must be text',!r.ok,r);
 // student app: weak passwords, a classmate can't lock a phone that signed in before, the same answer for any number
 await call({action:'student',token:A,k:'cyber',name:'Ruwan Jayasuriya',phone:'0745550001'});
 let kq=(await call({action:'stuKey',token:A,phone:'0745550001',name:'Ruwan Jayasuriya'})).request.code;
 for(const pw of ['short1','12345678','password1','aaaaaaaa','x0745550001'])r=await call({action:'accActivate',phone:'0745550001',code:kq,password:pw}),ok('weak password refused: '+pw,!r.ok&&r.reason==='password',r);
 r=await call({action:'accActivate',phone:'0745550001',code:kq,password:'blue-river-42'});ok('good password',r.ok&&r.trust,r);const ST=r.token,TR=r.trust;
 for(let i=0;i<11;i++)r=await callFrom('10.7.7.7',{action:'accLogin',phone:'0745550001',password:'nope'+i});ok('classmate locked a new phone',r.reason==='locked',r);
 r=await callFrom('10.8.8.8',{action:'accLogin',phone:'0745550001',password:'blue-river-42',trust:TR});ok('own phone still signs in',r.ok,r);
 const m1=(await call({action:'accLogin',phone:'0745559999',password:'whatever1'})).message,m2=(await callFrom('10.6.6.6',{action:'accLogin',phone:'0761234567',password:'whatever1'})).message;
 ok('same answer with or without an account',m1===m2,[m1,m2]);
 let saves=0;for(let i=0;i<35;i++){r=await call({action:'appSave',token:ST,name:i%2?'Ruwan Jayasuriya':'Ruwan Jayasooriya'});if(r.ok)saves++}
 ok('profile saves are limited',saves<=30&&r.reason==='slow',saves);
 // change log: what changed, by whom, sealed; the Danger zone can't reach it
 await call({action:'student',token:A,k:'cyber',name:'Log Test One',phone:'0745550002'});
 r=await call({action:'changes',token:A,find:'Log Test One'});
 const row=r.rows&&r.rows.find(x=>x.place==='Cyber Security'&&/^students /.test(x.target));
 ok('change log has the new student',row&&row.op==='add'&&row.role==='admin'&&row.ok===true,r.rows&&r.rows.slice(0,3));
 r=await call({action:'changes',token:A,kind:'alert'});ok('failed tries are listed with the address',r.rows.some(x=>x.ip==='10.9.9.9'&&x.target==='server key')&&r.rows.some(x=>x.ip==='10.7.7.7'),r.rows.slice(0,3));
 r=await call({action:'changes',token:A,find:'0745550001',kind:'change'});ok('a student password is never shown',r.rows.length&&!JSON.stringify(r.rows).includes('blue-river')&&!/"hash":"[a-f0-9]{20,}/.test(JSON.stringify(r.rows)),r.rows.slice(0,2));
 const F2=(await call({action:'login',phone:'0711111111',password:'owner1234'})).token;
 r=await call({action:'changes',token:F2});ok('a facilitator cannot read the change log',!r.ok,r);
 for(const q of ['DELETE FROM changes','UPDATE changes SET who = 1','DROP TRIGGER changes_keep_d','SELECT * FROM sqlite_master','PRAGMA writable_schema = 1'])
   r=await call({action:'danger',token:A,password:'pass12345',op:'db',db:'corner',q:{op:'sql',sql:q}}),ok('refused: '+q,!r.ok,r);
 r=await call({action:'danger',token:A,password:'pass12345',op:'db',db:'corner',q:{op:'tables'}});ok('the editor does not list the log',r.ok&&!r.tables.some(t=>/^(changes|chg_)/.test(t.name)),r.tables&&r.tables.map(t=>t.name));
 r=await call({action:'danger',token:A,password:'pass12345',op:'db',db:'corner',q:{op:'rows',table:'changes'}});ok('the editor cannot open the log',!r.ok,r);
 let ck={next:1};for(;;){ck=await call({action:'changesCheck',token:A,from:ck.next});if(!ck.ok||ck.broken||ck.done)break}
 ok('the whole chain checks out',ck.ok&&ck.done&&!ck.broken,ck);
 // restore points: a class and the Corner go back, and going back can be undone
 r=await call({action:'danger',token:A,password:'pass12345',op:'point',db:'cyber',why:'before the test'});ok('class restore point',r.ok,r);
 const sid=(await call({action:'data',token:A,k:'cyber'})).students.find(x=>x.phone==='0745550002').id;
 await call({action:'student',token:A,k:'cyber',id:sid,name:'Changed Later',phone:'0745550002'});
 r=await call({action:'danger',token:A,password:'pass12345',op:'points',db:'cyber'});const pt=r.points.find(x=>x.why==='before the test');ok('listed',!!pt,r);
 r=await call({action:'danger',token:A,password:'pass12345',op:'restore',db:'cyber',id:pt.id,confirm:'nope'});ok('needs RESTORE',!r.ok,r);
 r=await call({action:'danger',token:A,password:'pass12345',op:'restore',db:'cyber',id:pt.id,confirm:'RESTORE'});ok('class went back',r.ok,r);
 r=await call({action:'data',token:A,k:'cyber'});ok('name is back',r.students.find(x=>x.id===sid).name==='Log Test One',r.students.find(x=>x.id===sid));
 r=await call({action:'danger',token:A,password:'pass12345',op:'points',db:'cyber'});ok('a restore point of just before was made',/^Before going back/.test(r.points[0].why),r.points[0]);
 r=await call({action:'changes',token:A,find:'restored'});ok('the restore is in the change log',r.rows.some(x=>x.place==='Cyber Security'),r.rows.slice(0,2));
 r=await call({action:'danger',token:A,password:'pass12345',op:'point',db:'corner',why:'corner test'});ok('Corner restore point',r.ok,r);
 await call({action:'staffSave',token:A,name:'Temp Person',phone:'0745550003',password:'start123',k:'cyber',role:'instructor'});
 r=await call({action:'people',token:A});
 const cp=(await call({action:'danger',token:A,password:'pass12345',op:'points',db:'corner'})).points.find(x=>x.why==='corner test');
 r=await call({action:'danger',token:A,password:'pass12345',op:'restore',db:'corner',id:cp.id,confirm:'RESTORE'});ok('Corner went back',r.ok,r);
 r=await call({action:'login',phone:'0745550003',password:'start123'});ok('account made after it is gone',!r.ok,r);
 r=await call({action:'data',token:A,k:'cyber'});ok('admin still signed in after a restore',r.ok,r);
 r=await call({action:'danger',token:F2,password:'pass12345',op:'points',db:'corner'});ok('facilitator cannot use restore points',!r.ok,r);
 }
 section('WhatsApp helper');
{const A=(await call({action:'login',password:'pass12345'})).token;
 const H=b=>call(Object.assign({helperKey:HK},b));let HK='';
 let r=await call({action:'stuInbox',token:A});ok('inbox shows the helper, off, no key',r.wa&&r.wa.on===false&&r.wa.hasKey===false,r.wa);
 r=await call({action:'waSave',token:A,cfg:{on:true}});ok('cannot turn on without the app link',!r.ok,r);
 r=await call({action:'waSave',token:A,cfg:{base:'javascript:alert(1)'}});ok('bad link refused',!r.ok,r);
 r=await call({action:'waSave',token:A,cfg:{on:true,base:'https://example.org/attendance.html?s=x',perHour:99,perDay:999,gap:0,from:'00:00',to:'23:59',known:true},newKey:true});
 ok('turned on, limits capped',r.ok&&r.wa.on&&r.wa.perHour===10&&r.wa.perDay===40&&r.wa.gap===2,r.wa);ok('key shown once',/^wa_[a-f0-9]{48}$/.test(r.key),r);HK=r.key;
 r=await call({action:'stuInbox',token:A});ok('key not shown again',r.wa.hasKey&&!JSON.stringify(r).includes(HK),r.wa);
 const L=(await call({action:'login',phone:'0715555555',password:'lead12345'})).token;
 r=await call({action:'waSave',token:L,cfg:{on:false}});ok('a facilitator cannot change it',!r.ok,r);
 r=await callFrom('10.9.9.9',{action:'waNext',helperKey:'wa_'+'0'.repeat(48)});ok('wrong helper key',!r.ok&&r.reason==='key',r);
 r=await H({action:'waNext',token:A});ok('helper key is not a sign-in',r.ok,r);
 r=await H({action:'data',k:'cyber'});ok('helper key opens nothing else',!r.ok&&r.reason==='auth',r);
 r=await H({action:'stuInbox'});ok('helper cannot read the inbox',!r.ok,r);
 // two students ask: one on a class list, one not
 await call({action:'student',token:A,k:'cyber',name:'Wa Known',phone:'0742220001'});
 r=await call({action:'accRequest',phone:'0742220001',name:'Wa Known'});ok('known asks',r.ok,r);
 r=await call({action:'accRequest',phone:'0742220002',name:'Wa Stranger'});ok('stranger asks',r.ok,r);
 r=await H({action:'waNext'});ok('a request under a minute old waits',r.ok&&r.wait&&!r.rid,r);
 await call({action:'danger',token:A,password:'pass12345',op:'db',db:'corner',q:{op:'sql',sql:"UPDATE areq SET at = at - 120000 WHERE phone IN ('0742220001','0742220002')"}});
 r=await H({action:'waNext'});ok('next: the known student only',r.ok&&r.to==='94742220001'&&r.text.includes('https://example.org/attendance.html?s=x&key=0742220001.'),r);const n1=r;
 r=await H({action:'waNext'});ok('one at a time',r.ok&&r.wait&&!r.rid,r);
 r=await H({action:'waDone',rid:n1.rid,claim:'nope',sent:true});ok('wrong claim refused',!r.ok,r);
 r=await H({action:'waDone',rid:n1.rid,claim:n1.claim,sent:true});ok('sent',r.ok,r);
 r=await call({action:'stuInbox',token:A});const q1=r.requests.find(x=>x.rid===n1.rid);ok('marked sent by the helper',q1.status==='sent'&&q1.by==='WhatsApp helper',q1);ok('counted',r.wa.day===1&&r.wa.seen>0,r.wa);
 r=await H({action:'waNext'});ok('minutes between messages',r.ok&&r.wait>=30&&/between/.test(r.why),r);
 r=await call({action:'changes',token:A,find:'WhatsApp helper'});
 ok('the change log has the key taken, the send and the wrong key',r.rows.some(x=>x.op==='helper took key')&&r.rows.some(x=>x.role==='helper'&&/sent/.test(x.after))&&r.rows.some(x=>x.kind==='alert'&&/wrong helper key/.test(x.after)),r.rows.slice(0,5));
 ok('the code is never in the log',!JSON.stringify(r.rows).includes(n1.text.match(/\*(\w{4})-(\w{4})\*/).slice(1).join('')),'');
 r=await call({action:'waSave',token:A,cfg:{on:false}});ok('off',r.ok&&!r.wa.on,r);
 r=await H({action:'waNext'});ok('off: nothing',!r.ok&&r.reason==='off',r);
 r=await call({action:'waSave',token:A,cfg:{on:true},revoke:true});ok('key stopped',r.ok&&!r.wa.hasKey,r);
 r=await H({action:'waNext'});ok('old key refused',!r.ok&&r.reason==='key',r);
 await call({action:'waSave',token:A,cfg:{on:false}});
 }
 section('Firebase key queue');
{const A=(await call({action:'login',password:'pass12345'})).token;
 // a stand-in for the Firebase Realtime Database REST API (the Worker's .dev.vars point FIREBASE_URL here)
 const http=require('http');const tree={};let badAuth=0,tokens=0;
 let SA=null;try{const m=fs.readFileSync(__dirname+'/../.dev.vars','utf8').match(/FIREBASE_SERVICE_ACCOUNT='(.*)'/);if(m)SA=JSON.parse(m[1])}catch(e){}
 const fbsrv=http.createServer((q,s)=>{let b='';q.on('data',d=>b+=d);q.on('end',()=>{const u=new URL(q.url,'http://x');
   // Google's token endpoint: the JWT must be signed by the service account's key, for the database scope
   if(u.pathname==='/token'){const jwt=new URLSearchParams(b).get('assertion')||'',[h,c,g]=jwt.split('.');
     const good=SA&&require('crypto').verify('RSA-SHA256',Buffer.from(h+'.'+c),require('crypto').createPublicKey(SA.private_key),Buffer.from(g||'','base64url'));
     const cl=JSON.parse(Buffer.from(c||'','base64url').toString()||'{}');
     if(!good||cl.iss!==SA.client_email||!/firebase\.database/.test(cl.scope)){badAuth++;s.writeHead(400);return s.end('{}')}
     tokens++;s.writeHead(200,{'content-type':'application/json'});return s.end(JSON.stringify({access_token:'tok-'+tokens,expires_in:3600}))}
   if(u.searchParams.get('auth')!=='ci-firebase-secret'&&!/^tok-\d+$/.test(u.searchParams.get('access_token')||'')){badAuth++;s.writeHead(401);return s.end('null')}
   const key=u.pathname.replace(/^\/keyQueue\//,'').replace(/\.json$/,'');
   if(q.method==='PUT')tree[key]=JSON.parse(b);if(q.method==='DELETE')delete tree[key];
   s.writeHead(200,{'content-type':'application/json'});s.end(JSON.stringify(q.method==='DELETE'?null:tree[key]===undefined?null:tree[key]))})});
 await new Promise(z=>fbsrv.listen(8799,'127.0.0.1',z));
 const tick=async()=>{await fetch(W+'__scheduled?cron='+encodeURIComponent('* * * * *'));await new Promise(z=>setTimeout(z,300))};
 let r=await call({action:'stuInbox',token:A});
 if(!r.wa.firebase){ok('Firebase set up for the test (FIREBASE_URL and FIREBASE_SECRET in .dev.vars)',false,r.wa)}else{
 // the stranger from the helper section is older and would go first: dismissed
 await call({action:'danger',token:A,password:'pass12345',op:'db',db:'corner',q:{op:'sql',sql:"UPDATE areq SET status = 'dismissed' WHERE phone = '0742220002'"}});
 r=await call({action:'waSave',token:A,cfg:{on:true,base:'https://example.org/attendance.html',gap:2,from:'08:00',to:'08:01',known:false}});ok('on',r.ok,r);
 ok('turning on with nothing waiting leaves the slot empty',!tree.current,tree);
 // no tick: asking puts the key in the slot at once, whatever the hours, limits or gap (the helper section sent one just now)
 r=await call({action:'accRequest',phone:'0742220003',name:'Fb Student'});ok('student asks',r.ok,r);
 ok('the key is in the slot at once, pending',tree.current&&tree.current.flag==='pending'&&tree.current.phone==='94742220003'&&tree.current.text.includes('key=0742220003.')&&/^[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(tree.current.key)&&tree.current.link.includes('key=0742220003.')&&tree.current.name==='Fb',tree);
 const rid=tree.current&&tree.current.rid;
 await tick();ok('pending stays while the reader works',tree.current&&tree.current.rid===rid,tree);
 // deleted by hand in the console: the same key goes in again, and the status comes back
 delete tree.current;delete tree.status;await tick();ok('a slot deleted by hand is filled again',tree.current&&tree.current.rid===rid&&tree.current.flag==='pending'&&tree.status,tree);
 delete tree.current;await tick();delete tree.current;await tick();ok('and again (no try limit)',tree.current&&tree.current.rid===rid,tree);
 r=await call({action:'stuInbox',token:A});ok('still new in the app',r.requests.find(x=>x.rid===rid).status==='new'&&r.wa.fb&&/reader|waiting/.test(r.wa.fb.why),r.wa);
 // a second student asks while the first is pending: it waits for the flag
 r=await call({action:'accRequest',phone:'0742220004',name:'Fb Second'});ok('second asks',r.ok,r);ok('first still in the slot',tree.current.rid===rid,tree);
 tree.current.flag='sent';r=await call({action:'fbPoke'});ok('poke',r.ok,r);
 r=await call({action:'stuInbox',token:A});const q=r.requests.find(x=>x.rid===rid);ok('flag sent: marked sent in the app',q.status==='sent'&&q.by==='Firebase queue',q);
 ok('the next key is in at once',tree.current&&tree.current.phone==='94742220004'&&tree.current.flag==='pending',tree);
 tree.current.flag='failed';tree.current.reason='no WhatsApp on this number';await tick();
 r=await call({action:'stuInbox',token:A});ok('failed: stays new with the reason',r.requests.find(x=>x.phone==='0742220004'&&x.status==='new').waErr==='no WhatsApp on this number',r.requests.filter(x=>x.phone==='0742220004'));
 ok('slot emptied, nothing left',!tree.current,tree);
 // a forged slot (not handed out by the server) is thrown away and changes nothing
 tree.current={rid,claim:'forged',flag:'sent'};await tick();ok('forged slot removed',!tree.current||tree.current.rid!==rid,tree);
 r=await call({action:'changes',token:A,find:'Firebase queue'});ok('in the change log',r.rows.some(x=>x.who==='Firebase queue'&&x.op==='helper took key')&&r.rows.some(x=>x.who==='Firebase queue'&&/sent/.test(x.after)),r.rows.slice(0,4));
 r=await call({action:'waSave',token:A,cfg:{on:false}});ok('off: says so',/off/.test(tree.status.why),tree.status);
 ok('never a wrong secret or bad signature',badAuth===0,badAuth);if(SA)ok('one service account token, reused',tokens===1,tokens);}
 fbsrv.close();
 }
 section('Next class, class reminders, live slides codes');
{const A=(await call({action:'login',password:'pass12345'})).token;const crypto=require('crypto'),http=require('http');
 const b64u=b=>Buffer.from(b).toString('base64url');
 const tick=async()=>{await fetch(W+'__scheduled?cron='+encodeURIComponent('* * * * *'));await new Promise(z=>setTimeout(z,400))};
 // a stand-in push service: it reads each notification the way a browser does (RFC 8291) and checks the VAPID signature
 const got=[];let vapidBad=0,gone=false;
 const psrv=http.createServer((q,s)=>{const ch=[];q.on('data',d=>ch.push(d));q.on('end',()=>{const id=q.url.split('/').pop(),sub=SUBS[id],body=Buffer.concat(ch);
   try{const m=String(q.headers.authorization||'').match(/^vapid t=([^,]+), k=(.+)$/),[h,c,sg]=m[1].split('.'),k=Buffer.from(m[2],'base64url');
     const key=crypto.createPublicKey({key:{kty:'EC',crv:'P-256',x:b64u(k.subarray(1,33)),y:b64u(k.subarray(33,65))},format:'jwk'});
     if(!crypto.verify('sha256',Buffer.from(h+'.'+c),{key,dsaEncoding:'ieee-p1363'},Buffer.from(sg,'base64url'))||JSON.parse(Buffer.from(c,'base64url')).aud!=='http://127.0.0.1:8798')vapidBad++;
     const salt=body.subarray(0,16),as=body.subarray(21,86),ct=body.subarray(86);
     const H=(k,d)=>crypto.createHmac('sha256',k).update(d).digest();
     const shared=sub.ecdh.computeSecret(as),ikm=H(H(sub.auth,shared),Buffer.concat([Buffer.from('WebPush: info\0'),sub.pub,as,Buffer.from([1])])),prk=H(salt,ikm);
     const cek=H(prk,Buffer.from('Content-Encoding: aes128gcm\0\x01')).subarray(0,16),nonce=H(prk,Buffer.from('Content-Encoding: nonce\0\x01')).subarray(0,12);
     const d=crypto.createDecipheriv('aes-128-gcm',cek,nonce);d.setAuthTag(ct.subarray(ct.length-16));const pt=Buffer.concat([d.update(ct.subarray(0,ct.length-16)),d.final()]);
     got.push({id,msg:JSON.parse(pt.subarray(0,pt.length-1).toString()),pad:pt[pt.length-1],enc:q.headers['content-encoding']});
   }catch(e){got.push({id,err:String(e)})}
   s.writeHead(gone&&id==='b'?410:201);s.end()})});
 await new Promise(z=>psrv.listen(8798,'127.0.0.1',z));
 const SUBS={};const mkSub=id=>{const e=crypto.createECDH('prime256v1');e.generateKeys();const x={ecdh:e,pub:e.getPublicKey(),auth:crypto.randomBytes(16)};SUBS[id]=x;
   return {endpoint:'http://127.0.0.1:8798/push/'+id,keys:{p256dh:b64u(x.pub),auth:b64u(x.auth)}}};
 // a class that meets every day, a student in it with an app account, and one who isn't in it
 const k=(await call({action:'classSave',token:A,name:'Reminder Class'})).class.id;
 const base=(await call({action:'data',token:A,k})).settings;
 let r=await call({action:'settings',token:A,k,settings:Object.assign({},base,{days:[0,1,2,3,4,5,6],start:'23:58',end:'23:59'})});ok('class meets every day',r.ok,r);
 const tmw=new Date(Date.now()+330*60000+86400000).toISOString().slice(0,10),far=new Date(Date.now()+330*60000+5*86400000).toISOString().slice(0,10);
 r=await call({action:'day',token:A,k,date:far,status:'cancelled',note:'Poya'});ok('a cancelled day',r.ok,r);
 r=await call({action:'status',k});ok('status lists the next days, without the cancelled one',Array.isArray(r.upcoming)&&r.upcoming.length===3&&r.upcoming.some(d=>d.date===tmw)&&!r.upcoming.some(d=>d.date===far),r.upcoming);
 await call({action:'phoneKeySet',token:A,on:true});
 await call({action:'student',token:A,k,name:'Remi Fernando',phone:'0723330001'});
 r=await call({action:'accFirst',phone:'0723330001',password:'river-stone-4'});const S=r.token;ok('student signed in',!!S,r);
 await call({action:'student',token:A,k:'cyber',name:'Outside Person',phone:'0723330002'});
 r=await call({action:'accFirst',phone:'0723330002',password:'river-stone-4'});const O=r.token;ok('student of another class signed in',!!O,r);
 r=await call({action:'app',token:S});const cl=r.classes.find(c=>c.k===k);
 ok('app shows the next class',cl&&cl.upcoming.length>=1&&cl.upcoming.some(d=>d.date===tmw),cl);
 ok('app gives the reminder key',r.push&&/^[A-Za-z0-9_-]{87}$/.test(r.push.key)&&r.push.mine===false,r.push);
 const sa=mkSub('a'),sb=mkSub('b'),so=mkSub('o');
 r=await call({action:'appPush',token:S,sub:{endpoint:'https://evil.example.com/x',keys:sa.keys}});ok('any other address refused',!r.ok,r);
 r=await call({action:'appPush',token:S,sub:{endpoint:sa.endpoint,keys:{p256dh:'x',auth:'y'}}});ok('bad keys refused',!r.ok,r);
 r=await call({action:'appPush',sub:sa});ok('needs sign-in',!r.ok&&r.reason==='signin',r);
 r=await call({action:'appPush',token:S,sub:sa});ok('reminders on (browser a)',r.ok&&r.on,r);
 r=await call({action:'appPush',token:S,sub:sb});ok('reminders on (browser b)',r.ok&&r.on,r);
 r=await call({action:'appPush',token:O,sub:so});ok('other class student turns them on too',r.ok,r);
 r=await call({action:'app',token:S,ep:sa.endpoint});ok('app knows this browser is on',r.push.mine===true,r.push);
 r=await call({action:'appPushTest',token:S,ep:sa.endpoint});ok('test notification sent',r.ok,r);
 await new Promise(z=>setTimeout(z,200));
 ok('test arrives, decrypts, VAPID signed',got.length===1&&got[0].id==='a'&&got[0].msg.t==='Reminders are on'&&got[0].pad===2&&got[0].enc==='aes128gcm'&&vapidBad===0,{got,vapidBad});
 r=await call({action:'appPushTest',token:O,ep:sa.endpoint});ok('cannot test someone else’s browser',!r.ok,r);
 // the evening before: due at REMIND_AT; the test moves it to now through the Danger zone
 got.length=0;gone=true;
 r=await call({action:'danger',token:A,password:'pass12345',op:'db',db:'corner',q:{op:'sql',sql:"INSERT INTO props (k, v) VALUES ('remindAt', '00:00') ON CONFLICT(k) DO UPDATE SET v = '00:00'"}});
 if(r.reason==='wait'){await new Promise(z=>setTimeout(z,2500));r=await call({action:'danger',token:A,password:'pass12345',op:'db',db:'corner',q:{op:'sql',sql:"INSERT INTO props (k, v) VALUES ('remindAt', '00:00') ON CONFLICT(k) DO UPDATE SET v = '00:00'"}})}
 ok('reminder time set for the test',r.ok,r);
 await tick();await tick();
 const mine=got.filter(x=>x.msg&&x.msg.g==='class-'+k+'-'+tmw);
 ok('enrolled student gets tomorrow’s reminder on both browsers',mine.length===2&&mine.every(x=>/^Class tomorrow: Reminder Class$/.test(x.msg.t)&&/23:58 to 23:59/.test(x.msg.b)),got);
 ok('other class student gets none',!got.some(x=>x.id==='o'),got);
 ok('nothing failed to decrypt',!got.some(x=>x.err),got.filter(x=>x.err));
 const before=got.length;await tick();ok('only once a day',got.length===before,got.length);
 r=await call({action:'app',token:S,ep:sb.endpoint});ok('a gone browser (410) is forgotten',r.push.mine===false,r.push);
 r=await call({action:'changes',token:A,find:'class reminders'});ok('reminders in the change log',r.rows.some(x=>x.target==='class reminders'&&x.op==='step')&&!JSON.stringify(r.rows).includes(sa.keys.auth),r.rows&&r.rows.slice(0,3));
 r=await call({action:'appLogout',token:S,ep:sa.endpoint});ok('sign out',r.ok,r);
 r=await call({action:'accLogin',phone:'0723330001',password:'river-stone-4'});const S2=r.token;
 r=await call({action:'app',token:S2,ep:sa.endpoint});ok('signing out stops this browser’s reminders',r.push.mine===false,r.push);
 // live slides codes
 const pub='B'+'x'.repeat(86),join='abcdefgh23.'+pub;
 r=await call({action:'liveOpen',deck:'../evil.html',join});ok('only a deck in this site',!r.ok,r);
 r=await call({action:'liveOpen',deck:'Cyber_Session_4_Passwords.html',join:'<script>'});ok('only a live room link',!r.ok,r);
 r=await call({action:'liveOpen',deck:'Cyber_Session_4_Passwords.html',join});ok('a code for the live class',r.ok&&/^[A-HJ-NP-Z2-9]{6}$/.test(r.code)&&/^[a-f0-9]{32}$/.test(r.end)&&!r.linked,r);const L1=r;
 r=await call({action:'liveOpen',deck:'Cyber_Session_4_Passwords.html',join,end:L1.end});ok('the deck again: same code',r.ok&&r.code===L1.code,r);
 r=await call({action:'liveOpen',deck:'Cyber_Session_4_Passwords.html',join});ok('someone else with the same link: another code',r.ok&&r.code!==L1.code,r);
 r=await call({action:'liveFind',code:L1.code.toLowerCase().slice(0,3)+' '+L1.code.slice(3)});ok('typed code finds the deck',r.ok&&r.deck==='Cyber_Session_4_Passwords.html'&&r.join===join,r);
 r=await call({action:'app',token:S2});ok('not linked: no Join live button',r.live.length===0,r.live);
 // a facilitator links this laptop to the class: the next live class shows in its students' app
 r=await call({action:'presentKey',token:A,k});ok('laptop linked',r.ok&&/^[a-f0-9]{32}$/.test(r.key)&&r.className==='Reminder Class',r);const PK=r.key;
 r=await call({action:'liveOpen',deck:'Cyber_Session_4_Passwords.html',join,end:L1.end,pk:PK});ok('linked live class',r.ok&&r.code===L1.code&&r.linked&&r.k===k,r);
 r=await call({action:'app',token:S2});ok('student sees Join live',r.live.length===1&&r.live[0].code===L1.code&&r.live[0].join===join&&r.live[0].className==='Reminder Class',r.live);
 r=await call({action:'app',token:O});ok('outsider does not',r.live.length===0,r.live);
 r=await call({action:'liveOpen',deck:'Cyber_Session_4_Passwords.html',join:'zzzzzzzz22',pk:'f'.repeat(32)});ok('a made-up laptop key links nothing',r.ok&&!r.linked&&r.pkBad,r);
 r=await call({action:'liveEnd',code:L1.code,end:'0'.repeat(32)});ok('ending needs the deck’s key',r.n===0,r);
 r=await call({action:'liveEnd',code:L1.code,end:L1.end});ok('ended',r.n===1,r);
 r=await call({action:'liveFind',code:L1.code});ok('code gone after the end',!r.ok&&r.reason==='code',r);
 r=await call({action:'app',token:S2});ok('Join live gone',r.live.length===0,r.live);
 r=await call({action:'presentKey',token:A,k,drop:PK});ok('unlinked',r.ok,r);
 r=await call({action:'liveOpen',deck:'Cyber_Session_4_Passwords.html',join:'yyyyyyyy22',pk:PK});ok('unlinked key links nothing',r.ok&&!r.linked,r);
 for(let i=0;i<41;i++)r=await callFrom('10.9.9.9',{action:'liveFind',code:'AAAAA'+'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[i%32]});ok('wrong codes are limited per address',r.reason==='slow',r);
 r=await callFrom('10.9.9.8',{action:'liveFind',code:'AAAAAA'});ok('other addresses still try',r.reason==='code',r);
 await call({action:'phoneKeySet',token:A,on:false});
 psrv.close();}
 section('Extra session time vote');
 { const A=(await call({action:'login',password:'pass12345'})).token;
   await call({action:'phoneKeySet',token:A,on:true});
   await call({action:'student',token:A,k:'cyber',name:'Vote Student',phone:'0778880101'});
   await call({action:'student',token:A,k:'cyber',name:'Vote Friend',phone:'0778880102'});
   const S=(await call({action:'accFirst',phone:'0778880101',password:'vote-pass-11'})).token,F=(await call({action:'accFirst',phone:'0778880102',password:'vote-pass-12'})).token;
   let r=await call({action:'app',token:S});const p=r.poll;ok('cyber student sees the vote',p&&p.k==='cyber'&&p.days.includes('2026-12-12')&&p.blocked['2026-12-12'],p);
   if(p&&!p.closed){
     const fut=p.days.filter(d=>!p.blocked[d]).flatMap(d=>p.times.map(t=>d+' '+t)).filter(x=>Date.parse(x.replace(' ','T')+':00+05:30')>Date.now()+3600000);
     const x1=fut[fut.length-1],x2=fut[fut.length-2];
     r=await call({action:'appVote',token:S,poll:p.id,slots:[x1,x2]});ok('vote saved',r.ok&&r.poll.mine.length===2&&r.poll.counts[x1]===1&&r.poll.voters===1,r);
     r=await call({action:'appVote',token:F,poll:p.id,slots:[x1]});ok('second student: counts add up',r.ok&&r.poll.counts[x1]===2&&r.poll.voters===2,r);
     {const d=x1.slice(0,10),f=r.poll.free||{};ok('free time counts each student once',f[d+' 21:00']===2&&f[d+' 20:30']===1&&f[d+' 22:30']===2&&!f[d+' 23:00'],f);}
     r=await call({action:'appVote',token:S,poll:p.id,slots:['2026-12-12 18:00']});ok('blocked Saturday refused',!r.ok,r);
     r=await call({action:'appVote',token:S,poll:p.id,slots:['2026-12-20 18:00']});ok('outside the days refused',!r.ok,r);
     r=await call({action:'appVote',token:S,poll:p.id,slots:[x1.slice(0,11)+'18:15']});ok('off-step time refused',!r.ok,r);
     r=await call({action:'appVote',token:S,poll:p.id,slots:[x2]});ok('changed vote replaces the set',r.ok&&r.poll.counts[x1]===1&&r.poll.mine.length===1,r);
     r=await call({action:'data',token:A,k:'cyber'});ok('admin sees votes with names',r.poll&&r.poll.votes.length===2&&r.poll.votes.some(v=>v.name==='Vote Student'),r.poll);
     r=await call({action:'pollSet',token:A,k:'cyber',chosen:'2026-12-12 18:00'});ok('cannot pick a blocked time',!r.ok,r);
     r=await call({action:'pollSet',token:A,k:'cyber',chosen:x1});ok('admin picks the time',r.ok&&r.poll.chosen===x1&&r.poll.closed,r);
     r=await call({action:'appVote',token:S,poll:p.id,slots:[x1]});ok('no votes after the pick',!r.ok&&r.reason==='closed',r);
     r=await call({action:'app',token:F});ok('students see the picked time',r.poll&&r.poll.chosen===x1,r.poll);
     r=await call({action:'pollSet',token:A,k:'cyber',chosen:'',closed:false});ok('undo the pick',r.ok&&!r.poll.chosen&&!r.poll.closed,r);
     r=await call({action:'appVote',token:S,poll:p.id,slots:[]});ok('empty set removes the vote',r.ok&&r.poll.voters===1&&!r.poll.mine.length,r);
     r=await call({action:'appVote',token:F,poll:p.id,slots:[]});
     // without signing in: a name and the browser's own id
     const V1='a1b2c3d4e5f6a7b8c9d0e1f2';
     r=await call({action:'pollGet',vid:'bad'});ok('public: bad browser id refused',!r.ok,r);
     r=await call({action:'pollGet',vid:V1});ok('public: anyone sees the vote',r.ok&&r.poll&&r.poll.id===p.id&&!r.poll.mine.length,r);
     r=await call({action:'pollCast',vid:V1,poll:p.id,slots:[x1]});ok('public: name needed',!r.ok&&r.reason==='name',r);
     r=await call({action:'pollCast',vid:V1,name:'Walk In',poll:p.id,slots:[x1,x2]});ok('public: vote saved',r.ok&&r.poll.mine.length===2&&r.poll.counts[x1]===1,r);
     r=await call({action:'pollCast',vid:V1,name:'Walk In',poll:p.id,slots:['2026-12-12 18:00']});ok('public: blocked Saturday refused',!r.ok,r);
     r=await call({action:'pollGet',vid:V1});ok('public: this browser sees its own times',r.poll.mine.length===2,r.poll);
     r=await call({action:'data',token:A,k:'cyber'});ok('admin sees the public vote by name',r.poll.votes.some(v=>v.name==='Walk In'),r.poll.votes);
     r=await call({action:'pollCast',vid:V1,name:'Walk In',poll:p.id,slots:[]});ok('public: vote removed',r.ok&&!r.poll.mine.length,r);
   }
   await call({action:'phoneKeySet',token:A,on:false}); }
   // feedback from the sessions page: no sign-in, the name optional, photos read only by the class's facilitators
   { const A=(await call({action:'login',password:'pass12345'})).token,img='data:image/jpeg;base64,'+Buffer.from('fake jpeg').toString('base64');
     let r=await call({action:'feedback',text:'hi'});ok('feedback: too short refused',!r.ok,r);
     r=await call({action:'feedback',text:'Great labs',imgs:['data:text/html;base64,PGI+']});ok('feedback: not a picture refused',!r.ok,r);
     r=await call({action:'feedback',text:'Great labs',imgs:[img,img,img,img]});ok('feedback: 4 photos refused',!r.ok,r);
     r=await call({action:'feedback',text:'Great labs',name:'<script>'});ok('feedback: odd name refused',!r.ok,r);
     r=await call({action:'feedback',text:'The subnet game was fun.\nMore please.',mood:5,topic:'Labs',imgs:[img]});ok('feedback: sent without a name',r.ok&&r.id>0,r);const id=r.id;
     r=await call({action:'feedback',text:'Slides too small at the back',mood:2,topic:'Slides',name:'Kasun Perera'});ok('feedback: sent with a name',r.ok,r);
     r=await call({action:'feedbackList',k:'cyber'});ok('feedback: list needs a sign-in',!r.ok,r);
     r=await call({action:'feedbackList',token:A,k:'cyber'});const one=r.ok&&r.feedback.find(x=>x.id===id);
     ok('feedback: admin reads it',r.ok&&r.fresh>=2&&one&&one.name===''&&one.imgs===1&&one.mood===5&&one.topic==='Labs'&&!('data' in one),r);
     r=await call({action:'feedbackImgs',token:A,k:'cyber',id});ok('feedback: its photo',r.ok&&r.imgs[0]===img,r);
     r=await call({action:'feedbackSet',token:A,k:'cyber',id,status:'read'});ok('feedback: marked read',r.ok&&r.feedback.find(x=>x.id===id).status==='read',r);
     r=await call({action:'feedbackSet',token:A,k:'cyber',id,del:true});ok('feedback: deleted',r.ok&&!r.feedback.find(x=>x.id===id),r);
     r=await call({action:'feedbackImgs',token:A,k:'cyber',id});ok('feedback: photo gone too',!r.ok,r); }
 section('Final assignment');
 { const A=(await call({action:'login',password:'pass12345'})).token,ip='10.9.'+Math.floor(Math.random()*200)+'.'+Math.floor(Math.random()*200),X=b=>callFrom(ip,b),dev='examdev'+Date.now().toString(36),PW='TestGate-82';
   let r=await X({action:'examInfo',dev});ok('exam: info, closed until a password is set',r.ok&&r.gate&&!r.open&&r.mcq===19&&r.text===6,r);
   r=await X({action:'examGate',dev,pw:PW});ok('exam: no password set yet',!r.ok&&r.reason==='closed',r);
   r=await call({action:'examCfgSet',k:'cyber',password:PW});ok('exam: password needs a sign-in',!r.ok,r);
   r=await call({action:'examCfgSet',token:A,k:'cyber',password:PW});ok('exam: admin sets the password',r.ok&&r.cfg.hasPw&&r.cfg.on,r);
   r=await call({action:'examQsGet',token:A,k:'cyber'});ok('exam: sample set by default',r.ok&&r.set.id==='final-2026',r);
   r=await X({action:'examGate',dev,pw:'1111'});ok('exam: wrong password, 2 left',!r.ok&&r.left===2,r);
   r=await X({action:'examGate',dev,pw:'2222'});ok('exam: wrong password, 1 left',!r.ok&&r.left===1,r);
   r=await X({action:'examGate',dev,pw:'3333'});ok('exam: third wrong locks',!r.ok&&r.reason==='locked',r);
   r=await X({action:'examGate',dev,pw:PW});ok('exam: locked even with the right one',!r.ok&&r.reason==='locked',r);
   r=await X({action:'examInfo',dev});ok('exam: info says locked',r.locked===true,r);
   r=await X({action:'examBegin',gate:'0'.repeat(32),phone:'0771234567',name:'Test',email:'a@b.lk'});ok('exam: begin needs the password',!r.ok&&r.reason==='gate',r);
   const dev2=dev+'b';r=await X({action:'examGate',dev:dev2,pw:' '+PW+' '});ok('exam: right password opens',r.ok&&/^[a-f0-9]{32}$/.test(r.gate),r);const G=r.gate;
   r=await X({action:'examBegin',gate:G,phone:'0779990001'});ok('exam: unknown number asks for details',!r.ok&&r.reason==='new',r);
   r=await X({action:'examBegin',gate:G,phone:'0779990001',name:'Nimal Perera',email:'bad'});ok('exam: bad email refused',!r.ok,r);
   r=await X({action:'examBegin',gate:G,phone:'0779990001',name:'Nimal Perera',email:'nimal@gmail.com'});ok('exam: begins at feedback',r.ok&&r.att.stage==='feedback'&&!r.exam&&r.tok,r);const T1=r.tok;
   r=await X({action:'examStart',tok:T1,lang:'si'});ok('exam: cannot start before feedback',!r.ok,r);
   r=await X({action:'examFeedback',tok:T1,mood:0,text:'good'});ok('exam: feedback needs a mood',!r.ok,r);
   r=await X({action:'examFeedback',tok:T1,mood:5,text:'Liked: labs\nImprove: more time'});ok('exam: feedback saved',r.ok&&r.att.stage==='rules',r);
   r=await call({action:'feedbackList',token:A,k:'cyber'});ok('exam: feedback in the Feedback tab with the name',r.ok&&r.feedback.some(x=>x.name==='Nimal Perera'&&/more time/.test(x.text)),r);
   r=await X({action:'examStart',tok:T1,lang:'si'});ok('exam: started, questions without answers',r.ok&&r.att.stage==='started'&&r.exam.questions.length===25&&r.exam.questions.every(q=>q.a===undefined&&!(q.en&&q.en.guide))&&r.att.deadline-r.att.started===90*60000&&r.att.started>r.now,{st:r.att});
   r=await X({action:'examSave',tok:T1,ans:{q1:'0',q2:'3',q3:'9',q20:'DNS finds the IP.'}});ok('exam: answers saved (a bad one skipped)',r.ok&&r.saved.join()==='q1,q2,q20',r);
   r=await X({action:'examGate',dev:dev+'c',pw:PW});const G2=r.gate;
   r=await X({action:'examBegin',gate:G2,phone:'077 999 0001'});ok('exam: same number carries on (another phone)',r.ok&&r.resumed&&r.att.stage==='started'&&r.ans.q1==='0'&&r.ans.q20==='DNS finds the IP.',r);const T2=r.tok;
   r=await X({action:'examSubmit',tok:T2,ans:{q3:'2'}});ok('exam: handed in',r.ok&&r.att.stage==='submitted',r);
   r=await X({action:'examSave',tok:T1,ans:{q4:'1'}});ok('exam: no saving after hand-in',!r.ok&&r.reason==='done',r);
   r=await X({action:'examBegin',gate:G2,phone:'0779990001'});ok('exam: number after hand-in says done (with a token for the certificate step)',!r.ok&&r.reason==='done'&&!!r.tok,r);
   r=await X({action:'examCert',tok:T2,attend:'yes',certName:'Nimal Perera',certName2:'Nimal Pereira'});ok('exam: certificate names must match',!r.ok,r);
   r=await X({action:'examCert',tok:T2,attend:'soon',certName:'Nimal Perera',certName2:'Nimal Perera'});ok('exam: ceremony answer needed',!r.ok,r);
   r=await X({action:'examCert',tok:T2,attend:'yes',certName:' Nimal  Kumara Perera ',certName2:'Nimal Kumara Perera'});ok('exam: certificate details saved',r.ok&&r.att.certName==='Nimal Kumara Perera'&&r.att.ceremony==='yes'&&/20 December/.test(r.ceremonyWhen),r);
   r=await X({action:'examAgain',gate:G2,phone:'0779990001',reason:'My phone died'});ok('exam: reattempt asked',r.ok&&r.req&&r.req.status==='new',r);
   r=await call({action:'examAdmin',token:A,k:'cyber'});const at=r.ok&&r.attempts.find(x=>x.phone==='0779990001');
   ok('exam: admin sees the attempt and MCQ score',at&&at.score===4&&at.certName==='Nimal Kumara Perera'&&at.ceremony==='yes'&&at.answered===4&&r.requests.length>=1,{at,req:r.requests});
   r=await call({action:'examView',token:A,k:'cyber',aid:at.aid});ok('exam: view has answers and the key',r.ok&&r.ans.q20.v==='DNS finds the IP.'&&r.exam.questions[0].a===0&&r.fb&&r.fb.mood===5,r);
   r=await call({action:'examMark',token:A,k:'cyber',aid:at.aid,marks:{q20:11}});ok('exam: marks over the max refused',!r.ok,r);
   r=await call({action:'examMark',token:A,k:'cyber',aid:at.aid,marks:{q20:6.5}});ok('exam: marked',r.ok&&r.att.marks.q20===6.5,r);
   r=await call({action:'examAdmin',token:A,k:'cyber'});const rq=r.requests.find(x=>x.phone==='0779990001'&&x.status==='new');
   r=await call({action:'examReqSet',token:A,k:'cyber',rid:rq.rid,approve:true});ok('exam: reattempt approved',r.ok&&r.requests.find(x=>x.rid===rq.rid).status==='approved',r);
   r=await X({action:'examBegin',gate:G2,phone:'0779990001'});ok('exam: second attempt skips feedback',r.ok&&!r.resumed&&r.att.n===2&&r.att.stage==='rules',r);
   r=await call({action:'examAdmin',token:A,k:'cyber'});ok('exam: request used',r.requests.find(x=>x.rid===rq.rid).status==='used',r.requests);
   const bad={id:'x',minutes:30,questions:[{id:'a',type:'mcq',marks:1,en:{q:'Q?',o:['a','b']},a:5}]};
   r=await call({action:'examQsSet',token:A,k:'cyber',set:bad});ok('exam: bad upload refused',!r.ok&&/right option/.test(r.message),r);
   r=await call({action:'examQsSet',token:A,k:'cyber',set:{id:'real-1',minutes:30,questions:[{id:'a',type:'mcq',marks:1,en:{q:'Q?',o:['a','b']},si:{q:'ප්‍රශ්නය?',o:['අ','ආ']},a:1},{id:'b',type:'text',marks:5,en:{q:'Explain',guide:'g'}}]}});
   ok('exam: upload used',r.ok&&r.cfg.src==='upload'&&r.exam.id==='real-1'&&r.attempts.length===0,r);
   r=await X({action:'examInfo',dev:dev2});ok('exam: info shows the new set',r.count===2&&r.minutes===30,r);
   r=await call({action:'examQsSet',token:A,k:'cyber',sample:true});ok('exam: back to the sample',r.ok&&r.cfg.src==='sample'&&r.attempts.length===2,r);
   r=await call({action:'examCfgSet',token:A,k:'cyber',on:false});ok('exam: password switched off',r.ok&&!r.cfg.on,r);
   r=await X({action:'examGate',dev,pw:''});ok('exam: no password needed now',r.ok&&r.gate,r);
   r=await call({action:'examCfgSet',token:A,k:'cyber',on:true});
   r=await call({action:'examDel',token:A,k:'cyber',aid:at.aid});ok('exam: attempt deleted',r.ok&&!r.attempts.find(x=>x.aid===at.aid),r); }

 section('CyberQuest (server-side progress)');
 { const A=(await call({action:'login',password:'pass12345'})).token,ip='10.8.'+Math.floor(Math.random()*200)+'.'+Math.floor(Math.random()*200),X=b=>callFrom(ip,b),dev='cqdev'+Date.now().toString(36),PW='TestGate-82';
   await call({action:'examCfgSet',token:A,k:'cyber',password:PW});
   let r=await X({action:'examGate',dev,pw:PW});const G=r.gate;
   r=await X({action:'examBegin',gate:G,phone:'0761230009',name:'Kavi Tester',email:'kavi@gmail.com'});const T=r.tok;
   r=await X({action:'examFeedback',tok:T,mood:5,text:'Good class'});
   r=await X({action:'examStart',tok:T,lang:'en'});ok('cq: a submitted attempt exists to pick',r.ok&&r.att.stage==='started',r);
   r=await X({action:'examSubmit',tok:T,ans:{}});ok('cq: handed in',r.ok&&r.att.stage==='submitted',r);
   r=await X({action:'examCert',tok:T,attend:'yes',certName:'Kavi Tester',certName2:'Kavi Tester'});ok('cq: ceremony RSVP saved',r.ok&&r.att.ceremony==='yes',r);
   r=await X({action:'cqList'});const me=r.ok&&(r.students||[]).find(s=>s.name==='Kavi Tester');
   ok('cq: picker lists names only (no phone/email/score)',me&&me.id&&me.name==='Kavi Tester'&&me.phone===undefined&&me.email===undefined&&me.score===undefined,{me,sample:r.students&&r.students[0]});
   const ID=me.id;
   r=await X({action:'cqLoad',id:ID});ok('cq: nothing saved yet',r.ok&&r.found===false,r);
   r=await X({action:'cqLoad',id:'nosuch'});ok('cq: a bad id is rejected',!r.ok&&r.reason==='nomock',r);
   const st={nick:'Kavi',amb:'Doctor',cert:'Kavi Tester',attend:'yes',pwStore:'no',pwRemember:'yes',keys:['Deception','Internet',null,null,null,null],levelAt:{1:1000,2:2000},wrong:[{k:3,v:'guess',at:2500}],level:3,startedAt:1000,finishedAt:0,dl:1,hints:0};
   r=await X({action:'cqSave',id:ID,state:st});ok('cq: student run saved',r.ok,r);
   r=await X({action:'cqLoad',id:ID});ok('cq: run loads back (resume on any device)',r.ok&&r.found&&r.state.nick==='Kavi'&&r.state.keys[1]==='Internet'&&r.level===3&&r.status==='started',r);
   r=await X({action:'cqSave',id:ID,state:{bloat:'x'.repeat(21000)}});ok('cq: oversized save refused',!r.ok&&r.reason==='input',r);
   r=await call({action:'cqAdmin',token:A,k:'cyber'});const row=r.ok&&(r.rows||[]).find(x=>x.aid===ID);
   ok('cq: admin sees the run with name and all data',row&&row.name==='Kavi Tester'&&row.phone==='0761230009'&&row.level===3&&row.state.amb==='Doctor'&&row.state.wrong.length===1&&r.summary.saved>=1&&r.summary.rsvp.yes>=1,{row,sum:r&&r.summary});
   r=await call({action:'cqAdmin',token:A,k:'cyber'});ok('cq: others appear as not started',(r.notStarted||[]).every(x=>x.aid!==ID),{n:r.notStarted&&r.notStarted.length});
   r=await call({action:'cqSet',token:A,k:'cyber',aid:ID,done:true});const d1=r.ok&&(r.rows||[]).find(x=>x.aid===ID);
   ok('cq: lead marks complete',d1&&d1.status==='done'&&d1.level===6&&d1.state.keys.every(Boolean)&&d1.state.finishedAt>0,d1);
   r=await call({action:'cqSet',token:A,k:'cyber',aid:ID,level:2});const d2=r.ok&&(r.rows||[]).find(x=>x.aid===ID);
   ok('cq: lead moves to a level (only the keys before it are found)',d2&&d2.status==='started'&&d2.level===2&&d2.state.keys[0]==='Deception'&&d2.state.keys.filter(Boolean).length===1&&!d2.state.finishedAt&&d2.state.rev>0,d2);
   r=await X({action:'cqSave',id:ID,state:Object.assign({},st,{keys:['Deception','Internet','Network','Ethics','Threat','Hackers'],finishedAt:9,rev:0})});
   ok('cq: an old copy on the device cannot undo the move',!r.ok&&r.reason==='stale'&&r.rev===d2.state.rev,r);
   r=await X({action:'cqLoad',id:ID});const rv=r.rev;ok('cq: the device loads the move with its rev',r.ok&&r.found&&r.rev>0&&r.state.rev===r.rev&&r.state.keys.filter(Boolean).length===1&&r.status==='started',r);
   r=await X({action:'cqSave',id:ID,state:Object.assign({},r.state,{level:2})});ok('cq: saves from the new copy go through',r.ok,r);
   r=await call({action:'cqSet',token:A,k:'cyber',aid:ID,level:6});const d6=r.ok&&(r.rows||[]).find(x=>x.aid===ID);
   ok('cq: level 6 = on question 6, five keys, not finished',d6&&d6.status==='started'&&d6.level===6&&d6.state.keys.filter(Boolean).length===5&&d6.state.rev>rv,d6);
   r=await call({action:'cqSet',aid:ID,level:2});ok('cq: control needs a sign-in',!r.ok,r);
   r=await call({action:'cqReset',token:A,k:'cyber',aid:ID});ok('cq: reset clears the run',r.ok&&!(r.rows||[]).find(x=>x.aid===ID),r);
   r=await X({action:'cqLoad',id:ID});ok('cq: after reset, nothing to load, with a newer rev',r.ok&&r.found===false&&r.rev>d6.state.rev,r);const rr=r.rev;
   r=await X({action:'cqSave',id:ID,state:d6.state});ok('cq: the old finished copy on a device cannot come back after a reset',!r.ok&&r.reason==='stale',r);
   r=await X({action:'cqSave',id:ID,state:{nick:'Kavi',keys:[null,null,null,null,null,null],level:1,rev:rr}});ok('cq: the fresh run after a reset saves',r.ok,r);
   r=await call({action:'cqReset',token:A,k:'cyber',aid:'nosuch'});ok('cq: reset of an unknown id is refused',!r.ok,r);
   await call({action:'examCfgSet',token:A,k:'cyber',on:false}); }

 console.log(f ? '\n' + f + ' FAILED' : '\nALL PASS'); process.exit(f ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
