import { ONLINE_MOVES, ONLINE_WINS, MATCHMAKING_MS, ROUND_MS, RECONNECT_MS, resolveOnlineRound, cleanHandle, cleanLook, defaultProfile, applyElo } from "../online-rules.js";

const fixed = new Set(["capacitor://localhost","ionic://localhost","https://localhost","http://localhost","https://level29ent.com","https://www.level29ent.com","https://level29ent.github.io","https://dojo-jade-seven.vercel.app"]);
function allowed(origin, self) {
  if (!origin || origin === self || fixed.has(origin)) return true;
  if (/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) return true;
  try {
    const u = new URL(origin);
    return u.protocol === "https:" && (u.hostname.endsWith(".itch.zone") || u.hostname.endsWith(".itch.io") || /^dojo-jade-seven-[a-z0-9-]+\.vercel\.app$/.test(u.hostname));
  } catch { return false; }
}
function cors(req) {
  const origin = req.headers.get("Origin");
  const h = {"Vary":"Origin","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"};
  if (origin && allowed(origin,new URL(req.url).origin)) {
    h["Access-Control-Allow-Origin"] = origin;
    h["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS";
    h["Access-Control-Allow-Headers"] = "Content-Type";
  }
  return h;
}
const json = (data,status=200,headers={}) => new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json",...headers}});
async function identity(token) {
  if (typeof token !== "string" || !/^[a-f0-9]{64}$/.test(token)) return null;
  const hash = await crypto.subtle.digest("SHA-256",new TextEncoder().encode(token));
  return [...new Uint8Array(hash)].map(b=>b.toString(16).padStart(2,"0")).join("").slice(0,32);
}
const arena = env => env.ARENA.get(env.ARENA.idFromName("worldwide-v1"));
const board = env => env.LEADERBOARD.get(env.LEADERBOARD.idFromName("global-v1"));
async function call(stub,path,data) {
  const res = await stub.fetch("https://internal"+path,data===undefined?{method:"GET"}:{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(data)});
  if (!res.ok) throw new Error("Online service unavailable.");
  return res.json();
}

export class DojoLeaderboard {
  constructor(ctx) {
    this.ctx=ctx;
    this.queue=Promise.resolve();
  }
  fetch(req) {
    const run=this.queue.then(()=>this.handle(req));
    this.queue=run.catch(()=>{});
    return run;
  }
  async all() {
    const out=[];
    let startAfter;
    for (;;) {
      const opts={prefix:"player:",limit:1000};
      if(startAfter) opts.startAfter=startAfter;
      const page=await this.ctx.storage.list(opts);
      for(const [k,v] of page){out.push(v);startAfter=k;}
      if(page.size<1000) break;
    }
    return out.sort((a,b)=>b.elo-a.elo || b.wins-a.wins || a.losses-b.losses || a.id.localeCompare(b.id));
  }
  async profile(id) {
    return await this.ctx.storage.get("player:"+id) || defaultProfile(id);
  }
  async listing(id) {
    const all=await this.all();
    const ranked=all.map((p,i)=>({...p,rank:i+1}));
    return {players:ranked.slice(0,50),me:id?(ranked.find(p=>p.id===id)||{...defaultProfile(id),rank:null}):null,total:ranked.length};
  }
  async handle(req) {
    const path=new URL(req.url).pathname;
    const d=req.method==="POST"?await req.json():{};
    if(path==="/profile") return json(await this.profile(d.id));
    if(path==="/list") return json(await this.listing(d.id));
    if(path==="/rename") {
      const p=await this.ctx.storage.get("player:"+d.id);
      if(p){p.handle=d.handle;await this.ctx.storage.put("player:"+d.id,p);}
      return json(p||defaultProfile(d.id,d.handle));
    }
    if(path==="/delete") {
      await this.ctx.storage.delete("player:"+d.id);
      let startAfter;
      for(;;) {
        const opts={prefix:"match:",limit:1000};
        if(startAfter)opts.startAfter=startAfter;
        const page=await this.ctx.storage.list(opts);
        for(const [k,v] of page) {
          startAfter=k;
          let changed=false;
          for(const group of [v.before||[],v.after||[]]) for(const p of group) {
            if(p.id===d.id){p.id="deleted";p.handle="Deleted fighter";changed=true;}
          }
          if(changed)await this.ctx.storage.put(k,v);
        }
        if(page.size<1000)break;
      }
      return json({ok:true});
    }
    if(path==="/record") {
      const key="match:"+d.matchId;
      const previous=await this.ctx.storage.get(key);
      if(previous) return json(previous);
      const before=await Promise.all(d.players.map(async p=>{
        const saved=await this.ctx.storage.get("player:"+p.id);
        return {...(saved||defaultProfile(p.id)),handle:p.handle};
      }));
      const after=applyElo(before[0],before[1],d.winner);
      const result={before,after};
      await this.ctx.storage.transaction(async tx=>{
        for(const p of after) await tx.put("player:"+p.id,p);
        await tx.put(key,result);
      });
      const listing=await this.all();
      result.after=after.map(p=>({...p,rank:listing.findIndex(x=>x.id===p.id)+1}));
      await this.ctx.storage.put(key,result);
      return json(result);
    }
    return json({error:"Not found"},404);
  }
}

const MASTERS=[
 {name:"Brick Fist Bao",look:{body:0,head:3,hair:1,hairColor:0,eye:1,eyeColor:2,skin:3,pattern:1,outfit:6}},
 {name:"Mirage Mei",look:{body:1,head:1,hair:7,hairColor:20,eye:9,eyeColor:13,skin:0,pattern:7,outfit:22}},
 {name:"Master Ren",look:{body:0,head:4,hair:5,hairColor:12,eye:6,eyeColor:5,skin:4,pattern:3,outfit:15}},
 {name:"Grandmaster Oku",look:{body:0,head:9,hair:20,hairColor:10,eye:6,eyeColor:5,skin:10,pattern:9,outfit:3}}
];
MASTERS[3].look.eye=1; MASTERS[3].look.eyeColor=11;

export class DojoArena {
 constructor(ctx,env) {
   this.ctx=ctx;this.env=env;
   this.sockets=new Map();
   this.players=new Map();
   this.matches=new Map();
   this.queue=[];
   this.timer=null;
   this.serial=Promise.resolve();
   this.ctx.blockConcurrencyWhile(async()=>{
     const saved=await ctx.storage.get("arena");
     if(saved) {
       this.players=new Map(saved.players||[]);
       this.matches=new Map(saved.matches||[]);
       this.queue=saved.queue||[];
       const now=Date.now();
       for(const p of this.players.values()) if(!p.ai && !p.disconnectedAt) p.disconnectedAt=now;
     }
   });
 }
 run(fn) {
   const next=this.serial.then(async()=>{
     try { await fn(); }
     finally { await this.persist(); }
   });
   this.serial=next.catch(e=>console.error("Dojo arena error",e?.message||"unknown"));
   return this.serial;
 }
 send(id,data) {
   const ws=this.sockets.get(id);
   try {if(ws && ws.readyState===1) ws.send(JSON.stringify(data));} catch {}
 }
 error(id,message){this.send(id,{type:"error",message});}
 async persist() {
   const now=Date.now();
   let earliest=Infinity;
   const consider=t=>{if(t && t<earliest) earliest=t;};
   for(const q of this.queue) consider(q.until);
   for(const m of this.matches.values()) {
     if(m.phase!=="finished") consider(m.deadline);
     else consider(m.updatedAt+30*60*1000);
     if(m.phase==="recording") consider(now+2000);
     for(const id of m.players) {
       const p=this.players.get(id);
       if(p?.disconnectedAt) consider(p.disconnectedAt+RECONNECT_MS);
     }
   }
   for(const p of this.players.values()) if(p.disconnectedAt) consider(p.disconnectedAt+RECONNECT_MS);
   if(this.timer){clearTimeout(this.timer);this.timer=null;}
   await this.ctx.storage.put("arena",{players:[...this.players],matches:[...this.matches],queue:this.queue});
   if(Number.isFinite(earliest)) {
     const at=Math.max(now+50,earliest);
     await this.ctx.storage.setAlarm(at);
     this.timer=setTimeout(()=>{this.timer=null;this.run(()=>this.tick());},Math.min(60000,at-now));
   } else await this.ctx.storage.deleteAlarm();
 }
 async fetch(req) {
   if(new URL(req.url).pathname==="/status") {
     return json({online:this.sockets.size,searching:this.queue.length,matches:[...this.matches.values()].filter(m=>["countdown","choose","reveal"].includes(m.phase)).length});
   }
   if(req.headers.get("Upgrade")?.toLowerCase()!=="websocket") return json({error:"WebSocket required"},426);
   const pair=new WebSocketPair();
   const client=pair[0],server=pair[1];
   server.accept();
   let id=null;
   let count=0,windowStart=Date.now();
   const authTimer=setTimeout(()=>{if(!id){try{server.close(1008,"Authentication required");}catch{}}},10000);
   server.addEventListener("message",event=>{
     const now=Date.now();
     if(now-windowStart>10000){count=0;windowStart=now;}
     if(++count>80){try{server.close(1008,"Too many messages");}catch{} return;}
     if(typeof event.data!=="string" || event.data.length>4096){try{server.close(1009,"Invalid message");}catch{} return;}
     let d;
     try{d=JSON.parse(event.data);}catch{return;}
     if(!d || typeof d!=="object" || Array.isArray(d))return;
     if(d.type==="ping") {
       try{server.send(JSON.stringify({type:"pong",sent:typeof d.sent==="number"?d.sent:0,serverNow:Date.now()}));}catch{}
       return;
     }
     this.run(async()=>{
       if(!id) {
         if(d.type!=="hello"){try{server.close(1008,"Authentication required");}catch{}return;}
         const pid=await identity(d.token);
         const handle=cleanHandle(d.handle);
         if(!pid || !handle){server.send(JSON.stringify({type:"error",message:"Choose a callsign of 2–18 letters or numbers, without offensive words."}));server.close(1008,"Invalid profile");return;}
         id=pid;clearTimeout(authTimer);
         const old=this.sockets.get(id);
         this.sockets.set(id,server);
         if(old && old!==server){try{old.send(JSON.stringify({type:"replaced"}));old.close(4000,"Opened elsewhere");}catch{}}
         let p=this.players.get(id);
         const profile=await call(board(this.env),"/rename",{id,handle});
         if(!p){p={id,handle,look:cleanLook(d.look),match:null,ai:false};this.players.set(id,p);}
         p.handle=handle;p.look=cleanLook(d.look);p.profile=profile;
         this.reconnect(p);
         this.send(id,{type:"welcome",id,profile});
         this.syncPlayer(id);
         return;
       }
       if(this.sockets.get(id)!==server)return;
       await this.message(id,d);
     });
   });
   const closed=()=>{
     clearTimeout(authTimer);
     this.run(async()=>{
       if(id && this.sockets.get(id)===server){this.sockets.delete(id);await this.disconnect(id);}
     });
   };
   server.addEventListener("close",closed);
   server.addEventListener("error",closed);
   return new Response(null,{status:101,webSocket:client});
 }
 active(m){return m && ["countdown","choose","reveal","recording"].includes(m.phase);}
 view(m,id) {
   const i=m.players.indexOf(id);
   const reveal=m.phase==="reveal"||m.phase==="finished"||m.phase==="recording";
   return {
     id:m.id,mode:m.mode,code:m.mode==="private"?m.code:null,phase:m.phase,
     you:i,round:m.round,turn:m.turn,score:m.score,
     deadline:m.phase==="recording"?null:m.deadline,duration:m.duration||0,
     serverNow:Date.now(),ranked:!m.players.some(pid=>this.players.get(pid)?.ai),
     players:m.players.map(pid=>{
       const p=this.players.get(pid);
       return p?{id:p.id,handle:p.handle,look:p.look,ai:!!p.ai,connected:p.ai||this.sockets.has(pid),profile:p.profile||defaultProfile(p.id,p.handle)}:null;
     }),
     chosen:m.phase==="choose"?(m.choices[i]||null):null,
     locked:m.choices.map(Boolean),
     last:m.last||null,
     winner:m.winner??null,reason:m.reason||null,
     rating:m.rating||null,
     rematch:m.rematch||[false,false],
     opponentLeft:!!m.left,
     paused:!!m.paused
   };
 }
 broadcast(m){for(const id of m.players) if(!this.players.get(id)?.ai)this.send(id,{type:"match",match:this.view(m,id)});}
 syncPlayer(id) {
   const p=this.players.get(id);
   const m=p?.match&&this.matches.get(p.match);
   if(m){this.broadcast(m);return;}
   const q=this.queue.find(q=>q.id===id);
   if(q)this.send(id,{type:"queue",deadline:q.until,serverNow:Date.now()});
   else this.send(id,{type:"lobby"});
 }
 reconnect(p) {
   const was=p.disconnectedAt;
   p.disconnectedAt=null;
   const m=p.match&&this.matches.get(p.match);
   if(m?.paused) {
     const missing=m.players.some(id=>{const x=this.players.get(id);return x&&!x.ai&&!this.sockets.has(id);});
     if(!missing) {
       const elapsed=Date.now()-m.paused;
       if(m.deadline)m.deadline+=elapsed;
       if(m.aiAt)m.aiAt+=elapsed;
       m.paused=null;
     }
   }
   return was;
 }
 async disconnect(id) {
   const p=this.players.get(id);if(!p)return;
   this.queue=this.queue.filter(q=>q.id!==id);
   p.disconnectedAt=Date.now();
   const m=p.match&&this.matches.get(p.match);
   if(m && ["countdown","choose","reveal"].includes(m.phase)) {
     if(!m.paused)m.paused=Date.now();
     this.broadcast(m);
   } else if(m) this.broadcast(m);
 }
 code() {
   const alphabet="ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
   for(;;) {
     const c=[...crypto.getRandomValues(new Uint8Array(5))].map(n=>alphabet[n%alphabet.length]).join("");
     if(![...this.matches.values()].some(m=>m.code===c))return c;
   }
 }
 start(m) {
   m.phase="countdown";m.round=1;m.turn=1;m.score=[0,0];m.choices=[null,null];
   m.last=null;m.winner=null;m.reason=null;m.rating=null;m.rematch=[false,false];m.paused=null;m.aiAt=null;
   m.duration=3000;m.deadline=Date.now()+3000;m.updatedAt=Date.now();
   this.broadcast(m);
 }
 createMatch(ids,mode) {
   const m={id:crypto.randomUUID(),mode,code:mode==="private"?this.code():null,players:ids,phase:"waiting",round:0,turn:0,score:[0,0],choices:[null,null],last:null,deadline:Date.now()+30*60*1000,updatedAt:Date.now(),rematch:[false,false]};
   this.matches.set(m.id,m);
   for(const id of ids)this.players.get(id).match=m.id;
   if(ids.length===2)this.start(m);else this.broadcast(m);
   return m;
 }
 async message(id,d) {
   const p=this.players.get(id);if(!p)return;
   let m=p.match&&this.matches.get(p.match);
   if(d.type==="rename") {
     if(this.active(m)||this.queue.some(q=>q.id===id)||m?.phase==="waiting")return this.error(id,"Finish or leave your current duel before changing your callsign.");
     const handle=cleanHandle(d.handle);
     if(!handle)return this.error(id,"Choose a callsign of 2–18 letters or numbers, without offensive words.");
     p.profile=await call(board(this.env),"/rename",{id,handle});p.handle=handle;
     this.send(id,{type:"profile",profile:p.profile});
     if(m)this.broadcast(m);
     return;
   }
   if(d.type==="deleteProfile") {
     if(this.active(m))return this.error(id,"Leave your current duel before deleting your online record.");
     await this.leave(id);
     await call(board(this.env),"/delete",{id});
     p.profile=defaultProfile(id,p.handle);
     this.send(id,{type:"deleted",profile:p.profile});
     return;
   }
   if(d.type==="leave") {await this.leave(id);this.send(id,{type:"lobby"});return;}
   if(["quick","create","join"].includes(d.type)) {
     if(this.active(m))return this.error(id,"You are already in a duel.");
     if(m)await this.leave(id);
     this.queue=this.queue.filter(q=>q.id!==id);
     if(d.type==="create"){this.createMatch([id],"private");return;}
     if(d.type==="join") {
       const code=typeof d.code==="string"?d.code.trim().toUpperCase():"";
       if(!/^[A-HJ-NP-Z2-9]{5}$/.test(code))return this.error(id,"Enter the five-character room code.");
       const room=[...this.matches.values()].find(x=>x.code===code && x.phase==="waiting");
       if(!room)return this.error(id,"That room is unavailable. Check the code or ask your friend to create a new room.");
       if(room.players.includes(id))return this.error(id,"You cannot join your own room.");
       room.players.push(id);p.match=room.id;this.start(room);return;
     }
     const other=this.queue.find(q=>q.id!==id && this.sockets.has(q.id) && !this.players.get(q.id)?.match);
     if(other) {
       this.queue=this.queue.filter(q=>q.id!==other.id);
       this.createMatch([other.id,id],"quick");
     } else {
       const q={id,until:Date.now()+MATCHMAKING_MS};
       this.queue.push(q);
       this.send(id,{type:"queue",deadline:q.until,serverNow:Date.now()});
     }
     return;
   }
   if(!m || d.matchId!==m.id)return this.error(id,"This duel is no longer active.");
   const i=m.players.indexOf(id);
   if(d.type==="move") {
     if(m.phase!=="choose"||m.paused||d.turn!==m.turn)return;
     if(Date.now()>m.deadline){await this.tick();return;}
     if(!ONLINE_MOVES.includes(d.move))return this.error(id,"Choose Rock, Paper, or Scissors.");
     if(m.choices[i])return;
     m.choices[i]=d.move;
     if(m.choices.every(Boolean))await this.resolve(m);else this.broadcast(m);
     return;
   }
   if(d.type==="rematch") {
     if(m.phase!=="finished")return;
     if(m.left || m.players.some(pid=>{const x=this.players.get(pid);return !x || (!x.ai&&!this.sockets.has(pid));}))return this.error(id,"Your opponent has left. Find a new duel.");
     m.rematch[i]=true;
     m.players.forEach((pid,j)=>{if(this.players.get(pid)?.ai)m.rematch[j]=true;});
     if(m.rematch.every(Boolean)) {
       this.matches.delete(m.id);
       m.id=crypto.randomUUID();
       this.matches.set(m.id,m);
       for(const pid of m.players)this.players.get(pid).match=m.id;
       this.start(m);
     } else this.broadcast(m);
   }
 }
 async resolve(m) {
   const [a,b]=m.choices;
   const winner=resolveOnlineRound(a,b);
   if(winner>=0)m.score[winner]++;
   m.last={moves:[a,b],winner,round:m.round,timeout:[!a,!b]};
   m.aiAt=null;
   if(m.score.some(s=>s>=ONLINE_WINS)) {
     await this.finish(m,m.score[0]>=ONLINE_WINS?0:1,"completed");
   } else {
     m.phase="reveal";m.duration=1800;m.deadline=Date.now()+1800;m.updatedAt=Date.now();
     this.broadcast(m);
   }
 }
 async finish(m,winner,reason) {
   m.winner=winner;m.reason=reason;m.deadline=null;m.aiAt=null;m.paused=null;m.updatedAt=Date.now();
   const ps=m.players.map(id=>this.players.get(id));
   if(ps.length===2 && ps.every(p=>p&&!p.ai)) {
     m.phase="recording";
     this.broadcast(m);
     await this.record(m);
   } else {
     m.phase="finished";this.broadcast(m);
   }
 }
 async record(m) {
   try {
     const ps=m.players.map(id=>this.players.get(id));
     const result=await call(board(this.env),"/record",{matchId:m.id,winner:m.winner,players:ps.map(p=>({id:p.id,handle:p.handle}))});
     m.rating=result;
     ps.forEach((p,i)=>{p.profile=result.after[i];});
     m.phase="finished";m.updatedAt=Date.now();
     this.broadcast(m);
   } catch(e) {
     console.error("Leaderboard recording failed",e?.message||"unknown");
     m.phase="recording";
   }
 }
 removeMatch(m) {
   this.matches.delete(m.id);
   for(const id of m.players) {
     const p=this.players.get(id);
     if(p?.match===m.id)p.match=null;
     if(p?.ai)this.players.delete(id);
   }
 }
 async leave(id) {
   this.queue=this.queue.filter(q=>q.id!==id);
   const p=this.players.get(id);if(!p)return;
   const m=p.match&&this.matches.get(p.match);
   if(!m){p.match=null;return;}
   if(["countdown","choose","reveal"].includes(m.phase)) {
     await this.finish(m,1-m.players.indexOf(id),"forfeit");
   }
   if(m.phase==="recording") {m.left=true;p.match=null;return;}
   if(m.phase==="waiting") {
     this.removeMatch(m);
   } else {
     p.match=null;m.left=true;
     const remaining=m.players.filter(pid=>this.players.get(pid)?.match===m.id && !this.players.get(pid)?.ai);
     if(!remaining.length)this.removeMatch(m);
     else this.broadcast(m);
   }
   if(!this.sockets.has(id))this.players.delete(id);
 }
 async tick() {
   const now=Date.now();
   for(const p of [...this.players.values()]) {
     if(!p.ai && p.disconnectedAt && now>=p.disconnectedAt+RECONNECT_MS) {
       const m=p.match&&this.matches.get(p.match);
       if(m && ["countdown","choose","reveal"].includes(m.phase))await this.finish(m,1-m.players.indexOf(p.id),"disconnect");
       await this.leave(p.id);
       if([...this.matches.values()].some(x=>x.phase==="recording"&&x.players.includes(p.id)))p.disconnectedAt=now;else this.players.delete(p.id);
     }
   }
   for(const q of [...this.queue]) {
     if(now<q.until)continue;
     this.queue=this.queue.filter(x=>x!==q);
     const p=this.players.get(q.id);
     if(!p||p.match||!this.sockets.has(q.id))continue;
     const master=MASTERS[Math.floor(Math.random()*MASTERS.length)];
     const aiId="ai:"+crypto.randomUUID();
     this.players.set(aiId,{id:aiId,handle:master.name,look:master.look,ai:true,match:null,profile:{...defaultProfile(aiId,master.name),belt:"Dojo Master · AI"}});
     this.createMatch([q.id,aiId],"quick");
   }
   for(const m of [...this.matches.values()]) {
     if(m.phase==="recording"){await this.record(m);continue;}
     if(m.phase==="finished") {
       if(now>=m.updatedAt+30*60*1000) {
         const ids=[...m.players];this.removeMatch(m);ids.forEach(id=>this.send(id,{type:"lobby"}));
       }
       continue;
     }
     if(m.paused)continue;
     if(m.phase==="waiting") {
       if(now>=m.deadline){const ids=[...m.players];this.removeMatch(m);ids.forEach(id=>{this.error(id,"The private room expired. Create a new room to play.");this.send(id,{type:"lobby"});});}
       continue;
     }
     if(m.phase==="choose" && m.aiAt && now>=m.aiAt) {
       const ai=m.players.findIndex(id=>this.players.get(id)?.ai);
       m.aiAt=null;
       if(ai>=0)m.choices[ai]=ONLINE_MOVES[Math.floor(Math.random()*3)];
       if(m.choices.every(Boolean)){await this.resolve(m);continue;}
       this.broadcast(m);
     }
     if(!m.deadline || now<m.deadline)continue;
     if(m.phase==="countdown"||m.phase==="reveal") {
       if(m.phase==="reveal"){m.round++;m.turn++;}
       m.phase="choose";m.choices=[null,null];m.duration=ROUND_MS;m.deadline=Date.now()+ROUND_MS;
       m.aiAt=m.players.some(id=>this.players.get(id)?.ai)?Date.now()+1200+Math.floor(Math.random()*1800):null;
       this.broadcast(m);
     } else if(m.phase==="choose") await this.resolve(m);
   }
 }
 async alarm(){await this.run(()=>this.tick());}
}

export default {
 async fetch(req,env) {
   const url=new URL(req.url),headers=cors(req);
   if(!allowed(req.headers.get("Origin"),url.origin))return json({error:"Origin not allowed."},403,headers);
   if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
   try {
     if(req.method==="GET" && (url.pathname==="/"||url.pathname==="/health")) {
       const status=await call(arena(env),"/status");
       return json({ok:true,service:"dojo-three-hands-multiplayer",protocol:1,transport:"websocket",winsNeeded:ONLINE_WINS,matchmakingMs:MATCHMAKING_MS,...status},200,headers);
     }
     if(req.method==="GET"&&url.pathname==="/ws")return arena(env).fetch(req);
     if(req.method==="GET"&&url.pathname==="/leaderboard") {
       const id=url.searchParams.get("player");
       if(id && !/^[a-f0-9]{32}$/.test(id))return json({error:"Invalid player."},400,headers);
       return json(await call(board(env),"/list",{id}),200,headers);
     }
     return json({error:"Not found."},404,headers);
   } catch(e) {
     console.error("Dojo worker error",e?.message||"unknown");
     return json({error:"The online dojo is unavailable. Try again shortly."},503,headers);
   }
 }
};
