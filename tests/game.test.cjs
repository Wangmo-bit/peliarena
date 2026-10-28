const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const vm=require('node:vm');
function load(initial='{}'){
 const values=new Map([['test',initial]]),timers=new Map();let id=0;
 const ctx={window:{},navigator:{},localStorage:{getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v)},setTimeout:fn=>{timers.set(++id,fn);return id},clearTimeout:k=>timers.delete(k),Blob,URL,console};
 vm.runInNewContext(readFileSync(require('node:path').join(__dirname,'../shared/peli.js'),'utf8'),ctx);
 return {Peli:ctx.window.Peli,values,timers,ctx};
}
test('8 unique, distinct local SVG fixtures and exact shared prompt',()=>{const {Peli}=load();assert.equal(Peli.birds.length,8);assert.equal(new Set(Peli.birds.map(b=>b.svg)).size,8);assert.equal(Peli.prompt,'请用 SVG 绘制一只正在骑自行车的鹈鹕，并通过 SVG 动画表现蹬踏和车轮转动。');for(const b of Peli.birds){assert.match(b.svg,/^<svg/);assert.doesNotMatch(b.svg,/<script|<foreignObject/);}});
test('king-of-the-hill uses each challenger once, 7 votes and zero-sum points',()=>{const {Peli}=load();for(let n=0;n<30;n++){const g=new Peli.Game({storageKey:'x'+n});const seen=new Set();g.start();g.snapshot().pair.forEach(b=>seen.add(b.id));let priorWinner;
 for(let i=0;i<7;i++){let s=g.snapshot();assert.equal(s.phase,'battle');assert.equal(s.round,i+1);if(priorWinner)assert.ok(s.pair.some(b=>b.id===priorWinner));assert.equal(g.vote(i%2),true);let r=g.snapshot();assert.equal(r.phase,'reveal');assert.equal(r.votes,i+1);assert.notEqual(r.winner.id,r.loser.id);assert.equal(g.vote(0),false);priorWinner=r.winner.id;g.advance();s=g.snapshot();if(i<6){const newBird=s.pair.find(b=>b.id!==priorWinner);assert.equal(seen.has(newBird.id),false);seen.add(newBird.id)}
 }const s=g.snapshot();assert.equal(s.phase,'complete');assert.equal(seen.size,8);assert.equal(s.champion.id,priorWinner);assert.equal(s.history.length,7);assert.equal(s.scores.reduce((x,r)=>x+r.score,0),0);assert.equal(s.scores.reduce((x,r)=>x+r.matches,0),14);assert.equal(new Set(s.history.map(v=>v.loserId)).size,7);assert.equal(g.vote(0),false);g.dispose();}});
test('subscribe, replay and persistence preserve totals without duplicate counting',()=>{const {Peli}=load();const g=new Peli.Game({storageKey:'test'});let calls=0;const off=g.subscribe(()=>calls++);assert.equal(calls,1);g.start();g.vote(0);g.advance();g.start();assert.equal(g.snapshot().votes,0);assert.equal(g.snapshot().scores.reduce((x,s)=>x+s.wins,0),1);const h=new Peli.Game({storageKey:'test'});assert.equal(h.snapshot().scores.reduce((x,s)=>x+s.wins,0),1);off();g.start();assert.equal(calls,5);g.dispose();h.dispose()});
test('broken local storage is safely ignored',()=>{const {Peli}=load('{bad');assert.equal(new Peli.Game({storageKey:'test'}).snapshot().scores.reduce((x,r)=>x+r.matches,0),0)});

test('HTTP clipboard fallback selects text inside the open modal',async()=>{
 const {Peli,ctx}=load();let active,hostUsed,selected,restored=false;
 const dialog={appendChild:el=>{hostUsed='dialog';el.inModal=true}};
 const button={isConnected:true,closest:()=>dialog,focus:()=>{active=button;restored=true}};active=button;
 let textarea;
 ctx.document={get activeElement(){return active},querySelector:()=>dialog,body:{appendChild:()=>{hostUsed='body'}},createElement:()=>{textarea={value:'',style:{},focus(){if(this.inModal)active=this},select(){if(active===this)selected=this.value},remove(){}};return textarea},execCommand:cmd=>cmd==='copy'&&active===textarea&&selected===Peli.prompt};
 assert.equal(await Peli.copy(Peli.prompt),true);assert.equal(hostUsed,'dialog');assert.equal(selected,Peli.prompt);assert.equal(restored,true);
});
