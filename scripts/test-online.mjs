import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { writeFileSync } from "node:fs";

const base=(process.argv[2]||"https://dojo-three-hands-multiplayer.l3v3l29.workers.dev").replace(/\/$/,"");
const cleanup=process.argv.includes("--cleanup");
const suffix=randomBytes(2).toString("hex");
const clients=[];
const sleep=ms=>new Promise(r=>setTimeout(r,ms));

class Client {
 constructor(name){this.name=name;this.token=randomBytes(32).toString("hex");this.messages=[];this.match=null;clients.push(this);}
 async connect(){
   this.messages=[];
   const ws=new WebSocket(base.replace(/^http/,"ws")+"/ws");
   this.ws=ws;
   ws.addEventListener("message",e=>{
     const d=JSON.parse(e.data);this.messages.push(d);
     if(d.type==="welcome")this.id=d.id;
     if(d.type==="match")this.match=d.match;
     if(d.type==="lobby")this.match=null;
   });
   await new Promise((resolve,reject)=>{ws.addEventListener("open",resolve,{once:true});ws.addEventListener("error",reject,{once:true});});
   this.send({type:"hello",token:this.token,handle:this.name});
   await this.wait(d=>d.type==="welcome");
   return this;
 }
 send(d){this.ws.send(JSON.stringify(d));}
 async wait(fn,timeout=20000,from=0){
   const start=Date.now();
   while(Date.now()-start<timeout){
     const found=this.messages.slice(from).find(fn);
     if(found)return found;
     await sleep(40);
   }
   throw new Error(this.name+" timed out. Last messages: "+JSON.stringify(this.messages.slice(-4)));
 }
 async state(fn,timeout=20000){
   const start=Date.now();
   while(Date.now()-start<timeout){
     if(this.match&&fn(this.match))return this.match;
     await sleep(40);
   }
   throw new Error(this.name+" state timeout: "+JSON.stringify(this.match));
 }
 async close(){
   if(this.ws&&this.ws.readyState<2){
     const ws=this.ws;
     await new Promise(r=>{ws.addEventListener("close",r,{once:true});ws.close();setTimeout(r,1000);});
   }
 }
}
async function get(path){
 const r=await fetch(base+path,{cache:"no-store"});
 const text=await r.text();
 assert.equal(r.status,200,path+" "+text);
 return JSON.parse(text);
}
async function round(a,b,am,bm){
 const ma=await a.state(m=>m.phase==="choose");
 await b.state(m=>m.phase==="choose"&&m.id===ma.id&&m.turn===ma.turn);
 a.send({type:"move",matchId:ma.id,turn:ma.turn,move:am});
 const hidden=await b.state(m=>m.id===ma.id&&m.turn===ma.turn&&m.locked[ma.you]);
 assert.equal(hidden.chosen,null,"opponent choice must remain hidden");
 b.send({type:"move",matchId:ma.id,turn:ma.turn,move:bm});
 const done=m=>m.id===ma.id&&m.turn===ma.turn&&["reveal","finished"].includes(m.phase);
 const [ra,rb]=await Promise.all([a.state(done),b.state(done)]);
 assert.deepEqual(ra.score,rb.score);
 assert.deepEqual(ra.last,rb.last);
 return ra;
}
let failed=false;
try{
 const health=await get("/health");assert.equal(health.ok,true);
 console.log("health",JSON.stringify(health));
 console.log("initial leaderboard",JSON.stringify(await get("/leaderboard")));
 const a=await new Client("JadeTiger "+suffix).connect();
 const b=await new Client("IronLotus "+suffix).connect();

 a.send({type:"quick"});
 await a.wait(d=>d.type==="queue");
 b.send({type:"quick"});
 const [qa,qb]=await Promise.all([a.state(m=>m.phase==="countdown"),b.state(m=>m.phase==="countdown")]);
 assert.equal(qa.id,qb.id);assert.equal(qa.players.every(p=>!p.ai),true);
 console.log("quick play matched two humans");

 let r=await round(a,b,"rock","rock");
 assert.deepEqual(r.score,[0,0]);assert.equal(r.last.winner,-1);
 r=await round(a,b,"rock","scissors");assert.equal(r.score[a.match.you],1);
 r=await round(a,b,"rock","paper");assert.equal(r.score[b.match.you],1);
 r=await round(a,b,"scissors","paper");assert.equal(r.score[a.match.you],2);

 // Reconnect during an active match.
 await a.state(m=>m.phase==="choose");
 const activeId=a.match.id;
 await a.close();
 await b.state(m=>m.id===activeId&&m.players[a.match.you].connected===false);
 await a.connect();
 await a.state(m=>m.id===activeId&&!m.paused);
 await b.state(m=>m.id===activeId&&!m.paused);
 console.log("reconnect restored the active match");

 await round(a,b,"paper","rock");
 const [fa,fb]=await Promise.all([a.state(m=>m.phase==="finished"),b.state(m=>m.phase==="finished")]);
 assert.equal(fa.winner,fa.you);assert.equal(fa.score[fa.you],3);assert.equal(fb.score[fb.you],1);
 assert.equal(fa.rating.after[fa.you].elo,1016);
 assert.equal(fb.rating.after[fb.you].elo,984);
 const lb=await get("/leaderboard?player="+a.id);
 const pa=lb.players.find(p=>p.id===a.id),pb=lb.players.find(p=>p.id===b.id);
 assert.ok(pa&&pb,"both players appear on leaderboard");
 assert.equal(pa.wins,1);assert.equal(pa.streak,1);assert.equal(pb.losses,1);
 assert.equal(lb.me.id,a.id);assert.ok(lb.me.rank>0);
 console.log("leaderboard after match",JSON.stringify({a:pa,b:pb,myRank:lb.me.rank}));

 a.send({type:"rematch",matchId:fa.id});
 await b.state(m=>m.phase==="finished"&&m.rematch[fa.you]);
 b.send({type:"rematch",matchId:fb.id});
 await Promise.all([a.state(m=>m.id!==fa.id&&m.phase==="countdown"),b.state(m=>m.id!==fa.id&&m.phase==="countdown")]);
 console.log("mutual rematch started");
 const rematchId=a.match.id;
 b.send({type:"leave"});
 const forfeit=await a.state(m=>m.id===rematchId&&m.phase==="finished");
 assert.equal(forfeit.reason,"forfeit");assert.equal(forfeit.winner,forfeit.you);
 assert.equal(forfeit.rating.after[forfeit.you].streak,2);
 console.log("forfeit recorded");

 a.send({type:"leave"});await a.wait(d=>d.type==="lobby",5000,a.messages.length-1).catch(()=>{});
 await sleep(200);
 a.send({type:"rename",handle:"JadeRenamed "+suffix});
 await a.wait(d=>d.type==="profile"&&d.profile.handle==="JadeRenamed "+suffix);

 a.send({type:"create"});
 const room=await a.state(m=>m.phase==="waiting");
 assert.match(room.code,/^[A-HJ-NP-Z2-9]{5}$/);
 b.send({type:"join",code:"ZZZZZ"});
 await b.wait(d=>d.type==="error");
 b.send({type:"join",code:room.code.toLowerCase()});
 const privateMatch=await b.state(m=>m.id===room.id&&m.phase==="countdown");
 assert.equal(privateMatch.mode,"private");
 console.log("private room created and joined",room.code); a.name="JadeRenamed "+suffix;

 await b.close();
 const dc=await a.state(m=>m.id===room.id&&m.phase==="finished",18000);
 assert.equal(dc.reason,"disconnect");assert.equal(dc.winner,dc.you);
 console.log("disconnect forfeit recorded");

 await a.close();await a.connect();
 const persisted=await get("/leaderboard?player="+a.id);
 assert.equal(persisted.me.wins,3);assert.equal(persisted.me.handle,"JadeRenamed "+suffix);
 console.log("persistence after reconnect",JSON.stringify(persisted.me));

 const c=await new Client("Cedar "+suffix).connect();
 const started=Date.now();
 c.send({type:"quick"});
 const ai=await c.state(m=>m.phase==="countdown",16000);
 assert.equal(ai.players[1-ai.you].ai,true);assert.equal(ai.ranked,false);
 console.log("AI fallback after",Date.now()-started,"ms:",ai.players[1-ai.you].handle);
 const cc=await c.state(m=>m.phase==="choose");
 c.send({type:"move",matchId:cc.id,turn:cc.turn,move:"rock"});
 await c.state(m=>m.id===cc.id&&!!m.last);
 c.send({type:"leave"});
 const cboard=await get("/leaderboard?player="+c.id);
 assert.equal(cboard.me.rank,null);

 if(process.env.DOJO_TEST_REPORT)writeFileSync(process.env.DOJO_TEST_REPORT,JSON.stringify({base,health,leaderboard:lb,persisted:persisted.me},null,2));
 console.log("ALL MULTIPLAYER CHECKS PASSED");
}catch(e){failed=true;console.error(e);process.exitCode=1;}
finally{
 for(const c of clients){
   try{
     if(cleanup){
       if(!c.ws||c.ws.readyState!==1)await c.connect();
       c.send({type:"leave"});await sleep(250);
       const from=c.messages.length;
       c.send({type:"deleteProfile"});
       await c.wait(d=>d.type==="deleted",5000,from);
     }else if(c.ws?.readyState===1){c.send({type:"leave"});await sleep(150);}
   }catch(e){console.error("cleanup:",c.name,e.message);}
   await c.close();
 }
 if(cleanup)console.log("Test leaderboard entries removed.");
 setTimeout(()=>process.exit(failed?1:0),200);
}
