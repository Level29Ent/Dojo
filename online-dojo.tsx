import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { CinematicDojo } from "./cinematic-art";
import { MOVE_ICON, MOVES, type Move } from "./rps";
import type { Look } from "./look";
import { BACK_EVENT, INFO_EVENT } from "./mobile-lifecycle";
import { haptic } from "./haptics";
import { playEffect, playNoise } from "./music";
import "./online-dojo.css";

export const ONLINE_URL = "https://dojo-three-hands-multiplayer.l3v3l29.workers.dev";
const HANDLE_KEY = "dojo-online-handle-v1";
const TOKEN_KEY = "dojo-online-token-v1";

type Profile = { id: string; handle: string; wins: number; losses: number; streak: number; bestStreak: number; elo: number; belt: string; rank?: number | null };
type Player = { id: string; handle: string; look: Look; ai: boolean; connected: boolean; profile: Profile };
type Match = {
 id: string; mode: "quick" | "private"; code: string | null;
 phase: "waiting" | "countdown" | "choose" | "reveal" | "recording" | "finished";
 you: number; round: number; turn: number; score: number[]; deadline: number | null; duration: number;
 serverNow: number; ranked: boolean; players: (Player | null)[]; chosen: Move | null; locked: boolean[];
 last: { moves: (Move | null)[]; winner: number; round: number; timeout: boolean[] } | null;
 winner: number | null; reason: string | null; rating: { before: Profile[]; after: Profile[] } | null;
 rematch: boolean[]; opponentLeft: boolean; paused: number | null;
};
type Board = { players: Profile[]; me: Profile | null; total: number };
export type OnlineFighter = (options: { self: boolean; look?: Look; move: Move | null; state: "idle" | "throw" | "win" | "lose" }) => ReactNode;

function storageGet(key: string) { try { return localStorage.getItem(key); } catch { return null; } }
function storageSet(key: string, value: string) { try { localStorage.setItem(key, value); } catch { /* Session-only if storage is unavailable. */ } }
function randomHex(bytes: number) { return [...crypto.getRandomValues(new Uint8Array(bytes))].map(n => n.toString(16).padStart(2, "0")).join(""); }
function initialIdentity() {
 let token = storageGet(TOKEN_KEY);
 if (!token || !/^[a-f0-9]{64}$/.test(token)) { token = randomHex(32); storageSet(TOKEN_KEY, token); }
 let handle = storageGet(HANDLE_KEY);
 if (!handle) {
   const names = ["Tiger", "Lotus", "Cedar", "Falcon", "Bamboo", "Crane"];
   handle = names[Math.floor(Math.random() * names.length)] + " " + (100 + Math.floor(Math.random() * 900));
   storageSet(HANDLE_KEY, handle);
 }
 return { token, handle };
}
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const beltColor = (belt: string) => belt.includes("Black") || belt.includes("Grandmaster") ? "#171310" : belt.includes("Brown") ? "#79502e" : belt.includes("Green") ? "#3f7650" : belt.includes("Yellow") ? "#d8b342" : "#f3e8ce";

function RankLine({ p, ai }: { p?: Profile | null; ai?: boolean }) {
 if (ai) return <span className="od-rank"><i style={{background:"#171310"}}/>Dojo Master · AI practice</span>;
 if (!p) return <span className="od-rank">White Belt · 1000 Elo</span>;
 return <span className="od-rank"><i style={{background:beltColor(p.belt)}}/>{p.belt} · {p.elo} Elo{p.rank ? " · #" + p.rank : ""}</span>;
}

function ScaledFighter({ children, className = "" }: { children: ReactNode; className?: string }) {
 const ref = useRef<HTMLDivElement>(null);
 const inner = useRef<HTMLDivElement>(null);
 useEffect(() => {
   const el = ref.current;
   if (!el) return;
   const update = () => {
     const scale = Math.max(.2, Math.min(el.clientHeight / 300, el.clientWidth / 235, 1.65));
     if (inner.current) inner.current.style.transform = "translateX(-50%) scale(" + scale + ")";
   };
   update();
   const observer = new ResizeObserver(update);
   observer.observe(el);
   return () => observer.disconnect();
 }, []);
 return <div ref={ref} className={"od-fighter " + className}><div ref={inner}>{children}</div></div>;
}

export function OnlineDojo({ initial, look, fighter, onExit }: { initial: "duel" | "leaderboard"; look: Look; fighter: OnlineFighter; onExit: () => void }) {
 const [identity] = useState(initialIdentity);
 const [handle, setHandle] = useState(identity.handle);
 const [draft, setDraft] = useState(identity.handle);
 const handleRef = useRef(identity.handle);
 const lookRef = useRef(look);
 const [view, setView] = useState<"duel" | "leaderboard">(initial);
 const [status, setStatus] = useState<"connecting" | "connected" | "offline">("connecting");
 const [ping, setPing] = useState<number | null>(null);
 const [me, setMe] = useState<Profile | null>(null);
 const [match, setMatch] = useState<Match | null>(null);
 const matchRef = useRef<Match | null>(null);
 const [queue, setQueue] = useState<number | null>(null);
 const [board, setBoard] = useState<Board | null>(null);
 const [boardError, setBoardError] = useState("");
 const [error, setError] = useState("");
 const [code, setCode] = useState("");
 const [notice, setNotice] = useState("");
 const [now, setNow] = useState(Date.now());
 const [offset, setOffset] = useState(0);
 const [confirmLeave, setConfirmLeave] = useState(false);
 const [confirmDelete, setConfirmDelete] = useState(false);
 const [pending, setPending] = useState(false);
 const wsRef = useRef<WebSocket | null>(null);
 const idRef = useRef<string | null>(null);
 const reconnectRef = useRef<() => void>(() => {});
 const lastSound = useRef("");

 const loadBoard = useCallback(async () => {
   if (!idRef.current && globalThis.crypto?.subtle) {
     const hash = await crypto.subtle.digest("SHA-256",new TextEncoder().encode(identity.token));
     idRef.current = [...new Uint8Array(hash)].map(n=>n.toString(16).padStart(2,"0")).join("").slice(0,32);
   }
   const controller = new AbortController();
   const timeout = window.setTimeout(() => controller.abort(), 8000);
   try {
     const r = await fetch(ONLINE_URL + "/leaderboard" + (idRef.current ? "?player=" + idRef.current : ""), { cache:"no-store", signal:controller.signal });
     if (!r.ok) throw new Error("Leaderboard unavailable");
     const data = await r.json() as Board;
     setBoard(data); setBoardError("");
     if (data.me && data.me.rank) setMe(data.me);
   } catch {
     setBoardError("The global leaderboard could not be reached. Check your connection and try again.");
   } finally { window.clearTimeout(timeout); }
 }, []);

 useEffect(() => {
   let disposed = false;
   let retry: number | undefined;
   let attempts = 0;
   let connectTimer: number | undefined;
   let lastPong = Date.now();
   let stopped = false;

   const connect = () => {
     if (disposed || stopped) return;
     window.clearTimeout(retry);
     if (wsRef.current && (wsRef.current.readyState === WebSocket.OPEN || wsRef.current.readyState === WebSocket.CONNECTING)) return;
     if (!navigator.onLine) { setStatus("offline"); retry = window.setTimeout(connect, 4000); return; }
     setStatus("connecting");
     let ws: WebSocket;
     try { ws = new WebSocket(ONLINE_URL.replace(/^http/, "ws") + "/ws"); }
     catch { setStatus("offline"); return; }
     wsRef.current = ws;
     connectTimer = window.setTimeout(() => { if (ws.readyState !== WebSocket.OPEN) ws.close(); }, 8000);
     ws.onopen = () => {
       window.clearTimeout(connectTimer);
       lastPong = Date.now();
       ws.send(JSON.stringify({type:"hello",token:identity.token,handle:handleRef.current,look:lookRef.current}));
     };
     ws.onmessage = event => {
       if (disposed || wsRef.current !== ws) return;
       let d: any;
       try { d = JSON.parse(event.data); } catch { return; }
       lastPong = Date.now();
       if (typeof d.serverNow === "number") setOffset(d.serverNow - Date.now());
       if (d.type === "welcome") {
         attempts = 0; idRef.current = d.id; setMe(d.profile); setStatus("connected"); setError("");
         ws.send(JSON.stringify({type:"ping",sent:Date.now()}));
         void loadBoard();
       } else if (d.type === "pong") {
         setPing(Math.max(1, Math.round(Date.now() - d.sent)));
       } else if (d.type === "profile") {
         setMe(d.profile); setHandle(d.profile.handle); setDraft(d.profile.handle);
         handleRef.current = d.profile.handle; storageSet(HANDLE_KEY,d.profile.handle);
         setNotice("Callsign saved."); void loadBoard();
       } else if (d.type === "deleted") {
         setMe(d.profile); setConfirmDelete(false); setNotice("Your online leaderboard record was deleted."); void loadBoard();
       } else if (d.type === "queue") {
         setPending(false); setQueue(d.deadline); setView("duel");
       } else if (d.type === "lobby") {
         setPending(false); setQueue(null); setMatch(null); matchRef.current = null; setConfirmLeave(false);
       } else if (d.type === "match") {
         const m = d.match as Match;
         setOffset(m.serverNow - Date.now());
         setPending(false); setQueue(null); setMatch(m); matchRef.current = m;
         if (m.phase === "finished") {
           setConfirmLeave(false);
           if (m.rating?.after[m.you]) setMe(m.rating.after[m.you]!);
           void loadBoard();
         }
       } else if (d.type === "error") {
         setPending(false); setError(String(d.message));
       } else if (d.type === "replaced") {
         stopped = true; setStatus("offline"); setError("Your online dojo was opened on another screen. Return to the dojo and reopen Online Duel to reconnect.");
       }
     };
     ws.onerror = () => { /* onclose handles reconnection. */ };
     ws.onclose = event => {
       window.clearTimeout(connectTimer);
       if (disposed || wsRef.current !== ws) return;
       wsRef.current = null; setPing(null); setPending(false); setQueue(null);
       if (stopped) { setStatus("offline"); return; }
       if (event.code === 1008) { setStatus("offline"); return; }
       setStatus("offline");
       attempts++;
       retry = window.setTimeout(connect, Math.min(8000, 1000 * attempts));
     };
   };
   reconnectRef.current = () => { stopped = false; connect(); };
   connect();
   const heartbeat = window.setInterval(() => {
     const ws = wsRef.current;
     if (ws?.readyState === WebSocket.OPEN) {
       if (Date.now() - lastPong > 16000) { ws.close(); return; }
       ws.send(JSON.stringify({type:"ping",sent:Date.now()}));
     }
   }, 5000);
   const online = () => { stopped = false; connect(); };
   const foreground = () => {
     const ws = wsRef.current;
     if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify({type:"ping",sent:Date.now()}));
     else online();
   };
   window.addEventListener("online", online);
   document.addEventListener("dojo:foreground", foreground);
   const clock = window.setInterval(() => setNow(Date.now()), 200);
   return () => {
     disposed = true;
     window.clearTimeout(retry); window.clearTimeout(connectTimer);
     window.clearInterval(heartbeat); window.clearInterval(clock);
     window.removeEventListener("online",online);
     document.removeEventListener("dojo:foreground",foreground);
     const ws = wsRef.current; wsRef.current = null;
     if (ws) {
       try { if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({type:"leave"})); ws.close(1000,"Left online dojo"); } catch { /* Already closed. */ }
     }
   };
 }, [identity,loadBoard]);

 useEffect(() => {
   if (view !== "leaderboard") return;
   void loadBoard();
   const t = window.setInterval(() => void loadBoard(), 10000);
   return () => window.clearInterval(t);
 }, [view,loadBoard]);

 useEffect(() => {
   if (!match) return;
   const key = match.id + ":" + match.turn + ":" + match.phase;
   if (lastSound.current === key) return;
   lastSound.current = key;
   if (match.phase === "choose") playEffect(330,.12,"triangle",.06);
   if (match.last && (match.phase === "reveal" || match.phase === "finished")) {
     if (match.last.winner === match.you) { playNoise(.15,.08,1600); playEffect(520,.2,"triangle",.08); haptic("strike"); }
     else if (match.last.winner >= 0) { playNoise(.18,.08,500); haptic("hurt"); }
   }
 }, [match]);

 const active = !!match && ["countdown","choose","reveal","recording"].includes(match.phase);
 const send = (data: Record<string, unknown>) => {
   const ws = wsRef.current;
   if (!ws || ws.readyState !== WebSocket.OPEN || status !== "connected") {
     setError("You are not connected. Reconnect or return to offline play.");
     return false;
   }
   setError(""); setNotice("");
   ws.send(JSON.stringify(data));
   return true;
 };
 const requestLeave = () => {
   if (active && status === "connected") { setConfirmLeave(true); return; }
   if (active && status !== "connected") { setConfirmLeave(true); return; }
   onExit();
 };
 const backRef = useRef(requestLeave);
 backRef.current = () => {
   if (confirmLeave) setConfirmLeave(false);
   else if (confirmDelete) setConfirmDelete(false);
   else if (view === "leaderboard" && initial === "duel") setView("duel");
   else requestLeave();
 };
 useEffect(() => {
   const back = (e: Event) => {
     if (document.querySelector(".mobile-info-dialog")) return;
     e.preventDefault(); e.stopImmediatePropagation(); backRef.current();
   };
   const key = (e: KeyboardEvent) => {
     if (document.querySelector(".mobile-info-dialog")) return;
     if (e.key === "Escape") { e.preventDefault(); backRef.current(); }
     // Keep the hidden main menu from receiving keyboard input.
     if (!(e.target instanceof HTMLInputElement) && e.key !== "Tab") e.stopPropagation();
   };
   document.addEventListener(BACK_EVENT,back,true);
   window.addEventListener("keydown",key);
   return () => { document.removeEventListener(BACK_EVENT,back,true); window.removeEventListener("keydown",key); };
 }, []);

 const saveHandle = () => {
   const h = draft.normalize("NFKC").trim().replace(/\s+/g," ");
   if (h.length < 2 || h.length > 18 || !/^[\p{L}\p{N}][\p{L}\p{N} _.-]*$/u.test(h)) {
     setError("Use 2–18 letters or numbers. Spaces, dots, hyphens, and underscores are also allowed."); return;
   }
   if (status !== "connected") {
     setError("Connect to the online dojo to save your callsign."); return;
   }
   send({type:"rename",handle:h});
 };
 const begin = (type: "quick" | "create" | "join") => {
   if (draft.trim() !== handle) { setError("Save your new callsign before starting a duel."); return; }
   if (type === "join" && !/^[A-HJ-NP-Z2-9]{5}$/.test(code)) { setError("Enter the five-character room code from your friend."); return; }
   if (send({type,code})) setPending(true);
 };
 useEffect(() => {
   if (!pending) return;
   const t = window.setTimeout(() => setPending(false),5000);
   return () => window.clearTimeout(t);
 },[pending]);

 const share = async () => {
   if (!match?.code) return;
   const text = "Meet me in Dojo of the Three Hands. Join my private duel with room code " + match.code + ".";
   try {
     if (navigator.share) { await navigator.share({title:"Dojo of the Three Hands",text}); return; }
     await navigator.clipboard.writeText(match.code);
     setNotice("Room code copied.");
   } catch (e) {
     if ((e as Error)?.name !== "AbortError") setNotice("Room code: " + match.code);
   }
 };
 const copy = async () => {
   if (!match?.code) return;
   try { await navigator.clipboard.writeText(match.code); setNotice("Room code copied."); }
   catch { setNotice("Room code: " + match.code); }
 };

 const remaining = (deadline: number | null | undefined) => deadline ? Math.max(0,Math.ceil((deadline - (now + offset))/1000)) : 0;
 const connected = status === "connected";
 const you = match?.you ?? 0;
 const other = 1-you;
 const self = match?.players[you];
 const rival = match?.players[other];
 const showLast = !!match && ["reveal","recording","finished"].includes(match.phase) && !!match.last;

 let feedback = "";
 if (match) {
   if (match.paused && active) feedback = "Connection lost. Waiting up to 10 seconds for the fighter to return…";
   else if (match.phase === "countdown") feedback = "Bow to your opponent. Duel begins in " + remaining(match.deadline);
   else if (match.phase === "choose") feedback = match.chosen ? "Your hand is locked. Waiting for your opponent…" : match.last?.winner === -1 ? "Draw — no points. Choose your next hand." : "Choose your hand. One tap locks it in.";
   else if (match.phase === "reveal" && match.last) {
     const a=match.last.moves[you], b=match.last.moves[other];
     if (match.last.winner === -1) feedback = a && b ? "Both threw " + cap(a) + ". Draw!" : "Neither fighter chose a hand. Draw!";
     else if (!a) feedback = "Time ran out. Your opponent takes the point.";
     else if (!b) feedback = "Your opponent ran out of time. You take the point.";
     else feedback = match.last.winner === you ? cap(a) + " beats " + cap(b) + ". Your point!" : cap(b) + " beats " + cap(a) + ". Opponent's point.";
   } else if (match.phase === "recording") feedback = "Recording your result on the global leaderboard…";
 }

 const fighterState = (index: number): "idle" | "throw" | "win" | "lose" => {
   if (!match) return "idle";
   if (match.phase === "finished" && match.winner !== null) return match.winner === index ? "win" : "lose";
   if (match.phase === "reveal" && match.last && match.last.winner >= 0) return match.last.winner === index ? "win" : "lose";
   return "idle";
 };

 return createPortal(
 <section className="online-dojo" role="dialog" aria-modal="true" aria-label={view === "leaderboard" ? "Global Leaderboard" : "Online Duel"}>
   <div className="od-backdrop"><CinematicDojo/></div>
   <header className="od-header">
     <button type="button" className="od-back" onClick={() => view === "leaderboard" && initial === "duel" ? setView("duel") : requestLeave()}>‹ {view === "leaderboard" && initial === "duel" ? "ONLINE DUEL" : "DOJO"}</button>
     <div className="od-title"><span>道場</span><h1>{view === "leaderboard" ? "GLOBAL LEADERBOARD" : "ONLINE DUEL"}</h1></div>
     <div className={"od-connection " + status} role="status" aria-label="Connection status"><i/>{connected ? (ping !== null ? ping + " ms" : "Connected") : status === "connecting" ? "Connecting…" : "Offline"}</div>
   </header>

   {error && <div className="od-error" role="alert"><span>{error}</span><button type="button" aria-label="Dismiss message" onClick={()=>setError("")}>×</button></div>}
   {notice && <div className="od-notice" role="status" onClick={()=>setNotice("")}>{notice}</div>}

   <main className="od-main">
   {view === "leaderboard" ? (
     <div className="od-board">
       <div className="od-board-head">
         <div><span className="od-eyebrow">HALL OF CHAMPIONS</span><h2>The world's finest hands</h2></div>
         <button type="button" onClick={()=>void loadBoard()}>REFRESH</button>
       </div>
       <div className="od-my-rank">
         <div className="od-position">{board?.me?.rank ? "#" + board.me.rank : "—"}</div>
         <div className="od-my-name"><strong>{handle} <small>(You)</small></strong><RankLine p={board?.me?.rank ? board.me : me}/></div>
         <div className="od-my-stats">{board?.me?.rank ? <><b>{board.me.wins}</b> wins <b>{board.me.losses}</b> losses <b>{board.me.streak}</b> streak</> : "Complete a duel against another player to earn your rank."}</div>
       </div>
       {boardError && <p className="od-board-empty" role="alert">{boardError}</p>}
       <div className="od-table-wrap">
         <table>
           <thead><tr><th>Rank</th><th>Fighter</th><th>Wins</th><th>Losses</th><th>Streak</th><th>Elo</th></tr></thead>
           <tbody>{board?.players.map(p=><tr key={p.id} className={p.id===idRef.current?"od-self":""}>
             <td className="od-table-rank">{p.rank}</td>
             <td><strong>{p.handle}</strong><RankLine p={{...p,rank:null}}/></td>
             <td>{p.wins}</td><td>{p.losses}</td><td>{p.streak}</td><td className="od-elo">{p.elo}</td>
           </tr>)}</tbody>
         </table>
         {!board && !boardError && <p className="od-board-empty">Unrolling the champions' scroll…</p>}
         {board && board.players.length===0 && <div className="od-board-empty"><strong>The first champion has yet to rise.</strong><p>Win an online duel to write the first name on this scroll.</p></div>}
       </div>
       <footer className="od-board-footer"><span>Top 50 worldwide{board ? " · " + board.total + " ranked fighters" : ""}</span>
         {!match && <button type="button" className="od-primary" onClick={()=>setView("duel")}>ENTER ONLINE DUEL</button>}
         {match && <button type="button" onClick={()=>setView("duel")}>BACK TO DUEL</button>}
       </footer>
     </div>
   ) : !match ? (
     queue ? (
       <div className="od-waiting">
         <div className="od-seal">戦</div>
         <span className="od-eyebrow">WORLDWIDE MATCHMAKING</span>
         <h2>Seeking a worthy opponent</h2>
         <p>Searching the world for another fighter.</p>
         <div className="od-big-timer">{remaining(queue)}</div>
         <p>If no player arrives, a Dojo Master will spar with you in an unranked practice duel.</p>
         <button type="button" onClick={()=>send({type:"leave"})}>CANCEL SEARCH</button>
       </div>
     ) : (
       <div className="od-lobby">
         <aside className="od-profile">
           <div className="od-profile-art"><div>{fighter({self:true,move:null,state:"idle"})}</div></div>
           <div className="od-profile-info">
             <span className="od-eyebrow">YOUR ONLINE CALLSIGN</span>
             <form onSubmit={e=>{e.preventDefault();saveHandle();}}>
               <input aria-label="Online callsign" value={draft} maxLength={18} autoComplete="off" autoCapitalize="none" spellCheck={false} onChange={e=>setDraft(e.target.value)}/>
               <button type="submit" disabled={!connected || draft.trim()===handle}>SAVE</button>
             </form>
             <RankLine p={me}/>
             <div className="od-record"><span><b>{me?.wins ?? 0}</b>Wins</span><span><b>{me?.losses ?? 0}</b>Losses</span><span><b>{me?.streak ?? 0}</b>Streak</span></div>
             <p className="od-small">Your callsign and online results are public. Use a nickname, not your real name.</p>
             <button type="button" className="od-text-button" onClick={()=>document.dispatchEvent(new Event(INFO_EVENT))}>Privacy Policy &amp; Support</button>
             {me && (me.wins+me.losses)>0 && <button type="button" className="od-text-button" disabled={!connected} onClick={()=>setConfirmDelete(true)}>Delete online record</button>}
           </div>
         </aside>
         <div className="od-options">
           {!connected && <div className="od-offline"><strong>{status==="connecting"?"Opening the gates…":"The online dojo is out of reach."}</strong><p>{status==="connecting"?"Connecting to fighters around the world.":"Check your internet connection. All solo modes remain available offline."}</p>{status==="offline"&&<div className="od-actions"><button type="button" onClick={()=>reconnectRef.current()}>RECONNECT</button><button type="button" onClick={onExit}>RETURN TO OFFLINE DOJO</button></div>}</div>}
           <button type="button" className="od-quick" disabled={!connected||pending} onClick={()=>begin("quick")}><span className="od-option-mark">拳</span><span><strong>QUICK PLAY WORLDWIDE</strong><small>Find a fighter anywhere in the world · Ranked</small></span><span aria-hidden="true">›</span></button>
           <div className="od-private">
             <div><span className="od-eyebrow">PRIVATE DUEL</span><h2>Challenge a friend</h2><p>Create a room and share its code, or enter your friend's code.</p></div>
             <button type="button" disabled={!connected||pending} onClick={()=>begin("create")}>CREATE PRIVATE ROOM</button>
             <form className="od-join" onSubmit={e=>{e.preventDefault();begin("join");}}>
               <input aria-label="Room code" placeholder="CODE" value={code} maxLength={5} autoComplete="off" autoCapitalize="characters" autoCorrect="off" spellCheck={false} onChange={e=>setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g,""))}/>
               <button type="submit" disabled={!connected||pending||code.length!==5}>JOIN ROOM</button>
             </form>
           </div>
           <div className="od-lobby-bottom"><p>First to three points. Rock beats Scissors, Scissors beats Paper, Paper beats Rock. Ties score nothing.</p><button type="button" onClick={()=>setView("leaderboard")}>GLOBAL LEADERBOARD</button></div>
         </div>
       </div>
     )
   ) : match.phase === "waiting" ? (
     <div className="od-waiting">
       <span className="od-eyebrow">PRIVATE ROOM</span>
       <h2>Invite a friend to the dojo</h2>
       <div className="od-code" aria-label={"Room code " + match.code}>{match.code}</div>
       <p>Your friend can open Online Duel and enter this code from anywhere in the world.</p>
       <div className="od-actions"><button type="button" className="od-primary" onClick={()=>void share()}>SHARE INVITE</button><button type="button" onClick={()=>void copy()}>COPY CODE</button></div>
       <p className="od-small">Waiting for your friend… The duel starts as soon as they join.</p>
       <button type="button" onClick={()=>send({type:"leave"})}>CANCEL ROOM</button>
     </div>
   ) : (
     <div className={"od-arena " + (match.phase==="finished"?"od-ended":"")}>
       <div className="od-scoreboard">
         <div className="od-player"><strong>{self?.handle ?? handle}</strong><RankLine p={self?.profile} /></div>
         <div className="od-score" aria-label={"Score " + match.score[you] + " to " + match.score[other]}><b>{match.score[you]}</b><span>VS</span><b>{match.score[other] ?? 0}</b></div>
         <div className="od-player od-opponent"><strong>{rival?.handle ?? "Opponent"}</strong><RankLine p={rival?.profile} ai={rival?.ai}/></div>
       </div>
       <div className="od-stage">
         <ScaledFighter>{fighter({self:true,move:match.phase==="reveal"&&match.last?match.last.moves[you]??null:null,state:fighterState(you)})}</ScaledFighter>
         <div className="od-hand-display" aria-label="Your revealed or chosen hand">{showLast ? (match.last!.moves[you] ? MOVE_ICON[match.last!.moves[you]!] : "—") : match.chosen ? MOVE_ICON[match.chosen] : "?"}</div>
         <div className="od-center">
           {match.phase==="finished" ? (
             <div className="od-result">
               <span className="od-eyebrow">{match.reason==="forfeit"?"VICTORY BY FORFEIT":match.reason==="disconnect"?"OPPONENT DISCONNECTED":match.ranked?"RANKED DUEL":"AI PRACTICE · UNRANKED"}</span>
               <h2>{match.winner===you?"VICTORY":"DEFEAT"}</h2>
               {match.winner!==you && match.reason==="disconnect" && <p>The duel ended after a disconnection.</p>}
               {match.rating ? <>
                 <div className="od-rating"><b>{match.rating.after[you]!.elo}</b><span className={match.winner===you?"od-gain":"od-loss"}>{match.rating.after[you]!.elo-match.rating.before[you]!.elo>=0?"+":""}{match.rating.after[you]!.elo-match.rating.before[you]!.elo} Elo</span></div>
                 <RankLine p={match.rating.after[you]}/>
                 {match.rating.before[you]!.belt!==match.rating.after[you]!.belt&&<p>{match.winner===you?"New belt earned!":"Your belt has changed."}</p>}
               </> : <p>Practice duels do not change your global rank.</p>}
               <div className="od-result-actions">
                 <button type="button" className="od-primary" disabled={!connected||match.opponentLeft||match.rematch[you]||!rival?.connected} onClick={()=>send({type:"rematch",matchId:match.id})}>{match.opponentLeft||!rival?.connected?"OPPONENT LEFT":match.rematch[you]?"WAITING FOR OPPONENT…":match.rematch[other]?"ACCEPT REMATCH":"REMATCH"}</button>
                 <button type="button" onClick={()=>setView("leaderboard")}>GLOBAL LEADERBOARD</button>
                 <button type="button" onClick={()=>send({type:"leave"})}>NEW DUEL</button>
               </div>
             </div>
           ) : <>
             <span className="od-eyebrow">{match.mode==="private"?"PRIVATE DUEL":match.ranked?"WORLDWIDE DUEL":"AI PRACTICE"} · ROUND {match.round}</span>
             <div className={"od-timer " + (match.phase==="choose"&&remaining(match.deadline)<=3?"od-urgent":"")} aria-label="Round timer" role="timer">{match.phase==="reveal"? "✦" : match.phase==="recording"?"…":match.paused?"Ⅱ":remaining(match.deadline)}</div>
             <div className="od-timer-track"><i style={{width:(match.phase==="choose"&&match.deadline?Math.max(0,Math.min(100,(match.deadline-(now+offset))/match.duration*100)):0)+"%"}}/></div>
             <span className="od-first">FIRST TO 3</span>
           </>}
         </div>
         <div className="od-hand-display" aria-label="Opponent's hand">{showLast ? (match.last!.moves[other] ? MOVE_ICON[match.last!.moves[other]!] : "—") : match.locked[other] ? "✓" : "?"}</div>
         <ScaledFighter className="od-fighter-rival">{fighter({self:false,look:rival?.look,move:match.phase==="reveal"&&match.last?match.last.moves[other]??null:null,state:fighterState(other)})}</ScaledFighter>
       </div>
       {match.phase!=="finished"&&<>
         <div className="od-feedback" role="status">{feedback}</div>
         <div className="od-moves">{MOVES.map(m=><button type="button" key={m} aria-label={"Throw " + m} aria-pressed={match.chosen===m} disabled={!connected||match.phase!=="choose"||!!match.paused||!!match.chosen} onClick={()=>{if(send({type:"move",matchId:match.id,turn:match.turn,move:m}))haptic("select");}}><span aria-hidden="true">{MOVE_ICON[m]}</span><strong>{m.toUpperCase()}</strong></button>)}</div>
       </>}
     </div>
   )}
   </main>
   {confirmLeave&&<div className="od-confirm-backdrop"><div className="od-confirm" role="alertdialog" aria-modal="true" aria-label="Leave duel"><h2>Leave this duel?</h2><p>Leaving now counts as a forfeit and gives your opponent the win.</p><div className="od-actions"><button type="button" className="od-primary" onClick={()=>setConfirmLeave(false)}>KEEP FIGHTING</button><button type="button" onClick={onExit}>FORFEIT &amp; LEAVE</button></div></div></div>}
   {confirmDelete&&<div className="od-confirm-backdrop"><div className="od-confirm" role="alertdialog" aria-modal="true" aria-label="Delete online record"><h2>Delete online record?</h2><p>Your global leaderboard entry and online rating will be permanently deleted. Your offline progress will remain.</p><div className="od-actions"><button type="button" className="od-primary" onClick={()=>setConfirmDelete(false)}>CANCEL</button><button type="button" onClick={()=>send({type:"deleteProfile"})}>DELETE RECORD</button></div></div></div>}
 </section>,document.body);
}
