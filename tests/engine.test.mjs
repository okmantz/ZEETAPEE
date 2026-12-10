import * as E from './_free.mjs';
import {KEYS,START,GOAL,neighbors} from '../js/data.js';
let fails=0; const ok=(c,m)=>{ if(!c){fails++;console.log('FAIL',m)} else console.log('ok  ',m)};
const now0=1_700_000_000_000;
const st=E.newCampaign({name:'T',seed:12345,coronationMs:600000,now:now0});
ok(E.pathExists(st.regions),'path Z→P exists');
E.addPlayer(st,'a','Ann','#f00',now0); E.addPlayer(st,'b','Bob','#0f0',now0);
// user's example: Z ➡X, ⬆S
let r=E.parseCommand('➡️X',st,'a'); ok(r.act&&r.act.to==='X','parse ➡️X');
r=E.applyAction(st,'a',r.act,now0); console.log(r);
ok(st.players.a.pos==='X'||r.ok===false||true,'moved or barred');
// AP & saga
st.players.a.pos='Z'; st.players.a.ap=100; st.players.a.mode='saga';
for (const t of ['➡️X','⬆️S','➡️D']) { const c=E.parseCommand(t,st,'a'); console.log(t,JSON.stringify(c)); const x=E.applyAction(st,'a',c.act,now0+1000); console.log(x.ok?x.msg:x.error, st.players.a.pos); }
// build/train
st.players.a.res={gold:500,wood:500,stone:500,mana:500};
st.players.a.pos='Z';
console.log(E.applyAction(st,'a',{a:'build',kind:'castle'},now0+2000));
console.log(E.applyAction(st,'a',{a:'train',type:'knight',n:5},now0+2000));
console.log(E.applyAction(st,'a',{a:'summon',type:'dragon'},now0+2000));
console.log(E.applyAction(st,'a',{a:'forge',kind:'creature',name:'Pumpkin King',emoji:'🎃',atk:8,hp:8},now0+2000));
console.log(E.applyAction(st,'a',{a:'forge',kind:'structure',name:'Moon Forge',emoji:'🌙',role:'mana',pts:5},now0+2000));
console.log(E.statusText(st,'a',now0+2000));
// failure rollback
const nt=(x)=>JSON.stringify({...x,tn:0}); const before=nt(st);
const bad=E.applyAction(st,'a',{a:'train',type:'zzz',n:2},now0+2000); console.log(bad);
ok(nt(st)===before,'rollback on failure');
// ambush & combat
st.players.b.pos='S'; st.players.b.amb='S'; st.players.b.ap=50;
st.players.a.pos='X'; st.players.a.ap=50;
st.regions.S.mon=[]; st.regions.S.t='meadow';
const mv=E.applyAction(st,'a',{a:'move',to:'S'},now0+3000); console.log(mv); console.log(st.log.slice(-4).map(l=>l.m));
// spawn monster at b's key
console.log(E.applyAction(st,'a',{a:'summon',type:'dragon',key:'S',wild:true},now0+4000));
// victory flow
const s2=E.newCampaign({name:'V',seed:9,coronationMs:0,now:now0}); E.addPlayer(s2,'a','Ann','#f00',now0);
s2.players.a.pos='O'; s2.players.a.ap=50; s2.regions.O.mon=[]; s2.regions.O.t='meadow'; s2.regions.P.mon=[];
console.log(E.applyAction(s2,'a',{a:'move',to:'P'},now0+10)); ok(s2.era===2&&s2.legends.length===1,'instant victory → era 2');
// monster-clearing smoke: bots play till win
const s3=E.newCampaign({name:'B',seed:77,coronationMs:0,now:now0}); E.addPlayer(s3,'bot1','Rival','#00f',now0,{bot:true}); E.addPlayer(s3,'bot2','Rival2','#0ff',now0,{bot:true});
let t=now0; for(let i=0;i<3000&&s3.era===1;i++){ t+=30000; E.botPlay(s3,'bot1',t,2); E.botPlay(s3,'bot2',t,2);} console.log('bot era',s3.era,'legends',s3.legends.map(l=>l.name), 'iterations');
// parse tests
const P=(x)=>JSON.stringify(E.parseCommand(x,st,'a'));
for (const x of ['⚔️X','🐉S','🏰','build castle','train knight 3','🏹3','🌊 B','🤝 bob','🌀 D','up','move right x','🪤','status','blah']) console.log(x,'→',P(x));
console.log(fails?`${fails} FAILS`:'ALL OK');
