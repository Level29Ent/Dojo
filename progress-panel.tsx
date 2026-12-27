import { createPortal } from "react-dom";
import type { Profile } from "./economy";
import { dayKey, levelInfo, weekKey, WINS_PER_DIAMOND } from "./economy";
import { FRIENDS } from "./friends";
import { RIVALS } from "./rps";
import { freshProgress, resetTimeLabel, tasksForDay } from "./dojo-progress";

export function ProgressPanel({ p, onClose }: { p: Profile; onClose(): void }) {
  const now = Date.now();
  const d = freshProgress(p.dojo, dayKey(now), weekKey(now));
  const hands = d.total.rock + d.total.paper + d.total.scissors;
  const favorite = hands ? (["rock", "paper", "scissors"] as const).reduce((a, b) => d.total[b] > d.total[a] ? b : a) : null;
  return createPortal(<section className="expansion-screen dojo-dialog" role="dialog" aria-modal="true" aria-label="Daily tasks and progress">
    <header className="dojo-dialog-header"><div><span className="dojo-kicker">NEW TASKS AT {resetTimeLabel(now)}</span><h1>Dojo tasks & progress</h1></div><button type="button" onClick={onClose}>BACK TO DOJO</button></header>
    <div className="progress-columns">
      <div>
        <h2>Today's three tasks</h2>
        {tasksForDay(d.day).map(t => {
          const n = Math.min(t.target, d.daily[t.metric] ?? 0);
          const done = d.claimed.includes(t.id);
          return <article className="progress-card" key={t.id}><div><strong>{done ? "✓ " : ""}{t.name}</strong><span>{n}/{t.target}</span></div><progress value={n} max={t.target}/><small>{done ? "Reward received" : "+" + t.coins + " coins · +" + t.xp + " XP"}</small></article>;
        })}
        <p>Complete all three for +50 coins and +25 XP. Rewards are added automatically after each match.</p>
        <article className="progress-card"><div><strong>Weekly challenge: win 5 matches</strong><span>{Math.min(5,d.weekWins)}/5</span></div><progress value={Math.min(5,d.weekWins)} max={5}/><small>{d.weekClaimed ? "Reward received" : "+150 coins · +75 XP"}</small></article>
      </div>
      <div>
        <h2>Unlock roadmap</h2>
        <article className="progress-card"><div><strong>Next diamond</strong><span>{p.diamondWins % WINS_PER_DIAMOND}/{WINS_PER_DIAMOND} wins</span></div><progress value={p.diamondWins % WINS_PER_DIAMOND} max={WINS_PER_DIAMOND}/></article>
        {FRIENDS.filter(f => f.wins > p.diamondWins).slice(0,3).map(f => <article className="progress-card" key={f.id}><div><strong>{f.name}</strong><span>{f.wins-p.diamondWins} wins to go</span></div><progress value={p.diamondWins} max={f.wins}/><small>Equip unlocked friends from Friends.</small></article>)}
        {RIVALS.map((r,i) => <article className="progress-card" key={r.name}><div><strong>{r.name}</strong><span>{p.beaten.includes(i) ? "✓ Master look unlocked" : "Beat to unlock master look"}</span></div><small>Your record: {d.rivals[r.name]?.won ?? 0} wins · {d.rivals[r.name]?.lost ?? 0} losses</small></article>)}
        <h2>Your record</h2>
        <div className="stats-grid">
          <div><b>{p.stats.played ? Math.round(100*p.stats.won/p.stats.played) : 0}%</b><span>Ladder win rate</span></div>
          <div><b>{p.bestMatchStreak}</b><span>Best win streak</span></div>
          <div><b>{d.total.reads}</b><span>Tells read correctly</span></div>
          <div><b>{d.total.blocks + d.total.parries}</b><span>Blocks & parries</span></div>
          <div><b>{favorite ? favorite[0]!.toUpperCase()+favorite.slice(1) : "—"}</b><span>Favorite hand</span></div>
          <div><b>{levelInfo(p.xp).level}</b><span>Fighter level</span></div>
        </div>
      </div>
    </div>
  </section>,document.body);
}
