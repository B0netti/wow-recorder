// Run with Node 24 from a patched wow-recorder checkout. No npm dependencies.
// Loads the actual parser, zone handler and activity with desktop services stubbed.
const {stripTypeScriptTypes}=require('node:module');
const fs=require('node:fs'),assert=require('node:assert/strict');
const Flavour={Forever:'Forever'}, VideoCategory={Battlegrounds:'Battlegrounds'};
const read=p=>fs.readFileSync('src/'+p+'.ts','utf8');
function load(p,deps,extra=''){
  const js=stripTypeScriptTypes(read(p),{mode:'transform'})
    .replace(/^import [^;]+;/gm,'').replace('export default class','return class')
    .replace(/export \{[^}]*\};/g,'');
  return Function(...Object.keys(deps),'console',js+extra)(...Object.values(deps),{info(){},error:console.error});
}
const names=new Proxy({},{get:(_,key)=>key});
const maps=load('main/constants',{Phrase:names,VideoCategory:names},
 'return {retailBattlegrounds,classicBattlegrounds,foreverBattlegrounds,zones,instanceNamesByZoneId}');
const LogLine=load('parsing/LogLine',{});
class Activity {
 constructor(startDate,category,flavour){Object.assign(this,{startDate,category,flavour});}
 end(date){this.endDate=date;}
}
const Battleground=load('activitys/Battleground',{...maps,Activity,Flavour,VideoCategory});
let starts=0,ends=0,manual=false;
class LogHandler {
 static startActivity(a){starts++;this.activity=a;}
 static endActivity(){assert.ok(this.activity.endDate>this.activity.startDate);ends++;this.activity=null;}
 isManual(){return manual;}
 isArena(){return false;}
}
const Handler=load('parsing/ForeverLogHandler',{...maps,LogHandler,LogLine,Battleground,Flavour,VideoCategory});
const h=Object.create(Handler.prototype);
const zone=(id,sec=10)=>h.handleZoneChange(new LogLine('12/15/2026 12:00:'+sec+'.000  ZONE_CHANGE,'+id+',"Test",0'));
(async()=>{
 for(const id of [0,1,1461,2524,1459,1460])await zone(id);
 manual=true;await zone(529);manual=false;
 assert.equal(starts,0);
 // Reproduce Forever AB transitions with synthetic timestamps and no player data.
 for(const [i,name] of ['Ironforge','Arathi Basin','Farholde Iron Mine','Arathi Basin'].entries()){
  await h.handleZoneChange(new LogLine('12/15/2026 12:00:'+(10+i)+'.000  ZONE_CHANGE,529,"'+name+'",0'));
 }
 assert.equal(starts,1);assert.equal(ends,0);
 assert.equal(LogHandler.activity.battlegroundName,'Arathi Basin');
 await zone(0,45);assert.equal(ends,1); // simulated exit
 console.log('PASS Forever AB changing zone labels and simulated exit');
 // Forever Darkspear entry, corrected label and observed exit. Times changed.
 for (const [i,id,label] of [[0,2997,'Ironforge'],[1,2997,'Darkspear Islands'],[2,0,'Ironforge']]) {
  await h.handleZoneChange(new LogLine('12/15/2026 12:01:'+(10+i)+'.000  ZONE_CHANGE,'+id+',"'+label+'",0'));
  assert.equal(starts,2);
  if (id) assert.equal(LogHandler.activity.battlegroundName,'Darkspear Islands');
 }
 assert.equal(ends,2);assert.equal(LogHandler.activity,null);
 console.log('PASS Darkspear observed entry, duplicate and exit sequence');
 for(const [id,name] of [[529,'Arathi Basin'],[2997,'Darkspear Islands'],[489,'Warsong Gulch'],[30,'Alterac Valley'],[2107,'Arathi Basin']]){
  const before=starts;
  await zone(id);await zone(id,11);
  assert.equal(starts,before+1);
  const a=LogHandler.activity;
  assert.equal(a.flavour,Flavour.Forever);assert.equal(a.category,VideoCategory.Battlegrounds);
  assert.equal(a.battlegroundName,name);assert.equal(maps.zones[id],name);assert.equal(maps.instanceNamesByZoneId[id],name);
  await zone(1,45);assert.equal(ends,starts);assert.equal(LogHandler.activity,null);
  console.log('PASS',id,name);
 }
 assert.equal(maps.retailBattlegrounds[529],undefined);
 assert.equal(maps.retailBattlegrounds[2997],undefined);
 assert.equal(maps.classicBattlegrounds[2997],undefined);
 console.log('PASS manual guard, UI IDs, outside zones and separate lookups');
})().catch(e=>{console.error(e);process.exitCode=1});
