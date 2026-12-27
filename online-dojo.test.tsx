// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { applyElo, beltFor, cleanHandle, cleanLook, defaultProfile, resolveOnlineRound } from "./online-rules.js";
import { beats, MOVES } from "./rps";
import { App } from "./main-app";

let root: Root | undefined;
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
beforeEach(() => {
 localStorage.clear();
 Object.defineProperty(window,"innerWidth",{configurable:true,value:844});
 Object.defineProperty(window,"innerHeight",{configurable:true,value:390});
});
afterEach(async () => {
 if(root) await act(()=>root!.unmount());
 root=undefined;
 document.body.innerHTML="";
 vi.unstubAllGlobals();
});

it("uses the same three-hand combat rules as solo Dojo",()=>{
 for(const a of MOVES) for(const b of MOVES) {
   expect(resolveOnlineRound(a,b)).toBe(a===b ? -1 : beats(a,b) ? 0 : 1);
   expect(resolveOnlineRound(a,null)).toBe(0);
   expect(resolveOnlineRound(null,b)).toBe(1);
 }
 expect(resolveOnlineRound(null,null)).toBe(-1);
});

it("updates Elo, records, streaks, and belts",()=>{
 const a=defaultProfile("a","Tiger"),b={...defaultProfile("b","Lotus"),elo:1090,streak:4,bestStreak:4};
 const [winner,loser]=applyElo(a,b,0);
 expect(winner).toMatchObject({wins:1,losses:0,streak:1});
 expect(loser).toMatchObject({wins:0,losses:1,streak:0,bestStreak:4});
 expect(winner!.elo).toBeGreaterThan(1000);
 expect(loser!.elo).toBeLessThan(1090);
 expect(beltFor(1100)).toBe("Yellow Belt");
 expect(beltFor(1500)).toBe("Black Belt");
 expect(beltFor(1700)).toBe("Grandmaster");
});

it("validates public callsigns and character appearances",()=>{
 expect(cleanHandle("  Jade   Tiger ")).toBe("Jade Tiger");
 expect(cleanHandle("<script>")).toBeNull();
 expect(cleanHandle("x")).toBeNull();
 expect(cleanHandle("a".repeat(19))).toBeNull();
 expect(cleanHandle("sh1t")).toBeNull();
 expect(cleanLook({skin:999,body:1,extra:"bad"})).toMatchObject({skin:6,body:1});
 expect(cleanLook({skin:999})).not.toHaveProperty("extra");
});

it("keeps the main menu offline and offers offline play when online is unavailable",async()=>{
 const socket=vi.fn(()=>{throw new Error("offline");});
 vi.stubGlobal("WebSocket",Object.assign(socket,{OPEN:1,CONNECTING:0}));
 vi.stubGlobal("fetch",vi.fn(async()=>{throw new Error("offline");}));
 const el=document.createElement("div");document.body.append(el);root=createRoot(el);
 await act(async()=>root!.render(<App/>));
 expect(socket).not.toHaveBeenCalled();
 expect(fetch).not.toHaveBeenCalled();
 const find=(text:string)=>[...document.querySelectorAll<HTMLButtonElement>("button")].find(b=>b.textContent?.trim()===text);
 expect(find("ONLINE DUEL")).toBeDefined();
 expect(find("GLOBAL LEADERBOARD")).toBeDefined();
 await act(async()=>{find("ONLINE DUEL")!.click();});
 await act(async()=>{await new Promise(r=>setTimeout(r,50));});
 expect(document.querySelector('[aria-label="Online Duel"]')).not.toBeNull();
 expect(find("RETURN TO OFFLINE DOJO")).toBeDefined();
 expect(document.querySelector(".online-dojo")!.textContent).not.toMatch(/press (the )?(key|space)|keyboard|WASD/i);
 await act(async()=>{find("RETURN TO OFFLINE DOJO")!.click();});
 expect(document.querySelector('[aria-label="Dojo main menu"]')).not.toBeNull();
});
