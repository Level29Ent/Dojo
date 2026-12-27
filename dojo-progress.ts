import { z } from "zod";

const count = z.number().int().nonnegative().default(0);
export const roundDetailsSchema = z.object({
  rock: count, paper: count, scissors: count,
  reads: count, blocks: count, parries: count, roundsWon: count,
});
export type RoundDetails = z.infer<typeof roundDetailsSchema>;
export const emptyDetails = (): RoundDetails => ({ rock: 0, paper: 0, scissors: 0, reads: 0, blocks: 0, parries: 0, roundsWon: 0 });

export const progressSchema = z.object({
  day: z.string().default(""),
  daily: z.record(z.string(), z.number().int().nonnegative()).default(() => ({})),
  claimed: z.array(z.string()).default(() => []),
  week: z.string().default(""),
  weekWins: count,
  weekClaimed: z.boolean().default(false),
  total: roundDetailsSchema.default(emptyDetails),
  rivals: z.record(z.string(), z.object({ won: count, lost: count })).default(() => ({})),
  tutorialDone: z.boolean().default(false),
}).default(() => ({
  day: "", daily: {}, claimed: [], week: "", weekWins: 0, weekClaimed: false,
  total: emptyDetails(), rivals: {}, tutorialDone: false,
}));
export type DojoProgress = z.infer<typeof progressSchema>;

export type TaskMetric = "played" | "won" | "reads" | "defense" | "roundsWon" | "variety" | "rock" | "paper" | "scissors";
export interface DojoTask { id: string; name: string; metric: TaskMetric; target: number; coins: number; xp: number; }

const FIRST: DojoTask[] = [
  { id: "play", name: "Finish 2 matches", metric: "played", target: 2, coins: 35, xp: 20 },
  { id: "rounds", name: "Win 5 rounds", metric: "roundsWon", target: 5, coins: 35, xp: 20 },
];
const SECOND: DojoTask[] = [
  { id: "read", name: "Win 3 rounds by reading a tell", metric: "reads", target: 3, coins: 50, xp: 30 },
  { id: "variety", name: "Use all 3 hands in a single match", metric: "variety", target: 1, coins: 45, xp: 30 },
  { id: "rock", name: "Throw Rock 4 times", metric: "rock", target: 4, coins: 40, xp: 25 },
  { id: "paper", name: "Throw Paper 4 times", metric: "paper", target: 4, coins: 40, xp: 25 },
  { id: "scissors", name: "Throw Scissors 4 times", metric: "scissors", target: 4, coins: 40, xp: 25 },
];
const THIRD: DojoTask[] = [
  { id: "win", name: "Win a match", metric: "won", target: 1, coins: 60, xp: 35 },
  { id: "win2", name: "Win 2 matches", metric: "won", target: 2, coins: 80, xp: 45 },
];

export function tasksForDay(day: string): DojoTask[] {
  const n = Number(day.replaceAll("-", "")) || 0;
  return [FIRST[n % FIRST.length]!, SECOND[n % SECOND.length]!, THIRD[n % THIRD.length]!];
}

export function freshProgress(p: DojoProgress, day: string, week: string): DojoProgress {
  const next: DojoProgress = JSON.parse(JSON.stringify(p));
  if (next.day < day) { next.day = day; next.daily = {}; next.claimed = []; }
  if (next.week < week) { next.week = week; next.weekWins = 0; next.weekClaimed = false; }
  return next;
}

export function recordProgress(p: DojoProgress, day: string, week: string, match: { won: boolean; rival: string; details: RoundDetails; forfeited?: boolean }): { progress: DojoProgress; coins: number; xp: number; lines: string[] } {
  const next = freshProgress(p, day, week);
  const d = match.details;
  for (const k of Object.keys(d) as (keyof RoundDetails)[]) next.total[k] += d[k];
  const rec = next.rivals[match.rival] ?? { won: 0, lost: 0 };
  if (match.won) rec.won++; else rec.lost++;
  next.rivals[match.rival] = rec;
  let coins = 0, xp = 0;
  const lines: string[] = [];
  const add = (k: string, v: number) => { next.daily[k] = (next.daily[k] ?? 0) + v; };
  if (!match.forfeited) {
    add("played", 1);
    add("won", Number(match.won));
    add("reads", d.reads);
    add("defense", d.blocks + d.parries);
    add("roundsWon", d.roundsWon);
    add("rock", d.rock); add("paper", d.paper); add("scissors", d.scissors);
    add("variety", Number(d.rock > 0 && d.paper > 0 && d.scissors > 0));
    for (const task of tasksForDay(next.day)) {
      if (!next.claimed.includes(task.id) && (next.daily[task.metric] ?? 0) >= task.target) {
        next.claimed.push(task.id);
        coins += task.coins; xp += task.xp;
        lines.push("DAILY TASK COMPLETE: " + task.name + " (+" + task.coins + " coins, +" + task.xp + " XP)");
      }
    }
    if (next.claimed.length === 3 && !next.claimed.includes("bonus")) {
      next.claimed.push("bonus");
      coins += 50; xp += 25;
      lines.push("ALL DAILY TASKS COMPLETE: +50 coins, +25 XP");
    }
    if (match.won) next.weekWins++;
    if (next.weekWins >= 5 && !next.weekClaimed) {
      next.weekClaimed = true;
      coins += 150; xp += 75;
      lines.push("WEEKLY DOJO CHALLENGE: 5 wins (+150 coins, +75 XP)");
    }
  }
  return { progress: next, coins, xp, lines };
}

export function resetTimeLabel(now = Date.now()): string {
  const d = new Date(now);
  const next = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1));
  return next.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}
