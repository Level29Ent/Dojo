import { z } from "zod";
import { roundDetailsSchema } from "./dojo-progress";

export const MATCH_KEY = "dojo-active-match-v1";
const move = z.enum(["rock", "paper", "scissors"]);
export const matchSaveSchema = z.object({
  version: z.literal(1),
  id: z.string().min(1).max(160),
  mode: z.enum(["ladder", "tower", "daily", "rescue"]),
  level: z.number().int().nonnegative(),
  score: z.object({ p: z.number().int().min(0).max(3), r: z.number().int().min(0).max(3) }),
  history: z.array(z.object({ player: move, rival: move })).max(1000),
  rivalMove: move,
  tell: z.object({ text: z.string().max(200), hint: move }),
  pick: move.nullable(),
  peek: move.nullable(),
  peekUsed: z.boolean(),
  guardArmed: z.boolean(),
  guardUsed: z.boolean(),
  clash: z.boolean(),
  day: z.string(),
  ladderLost: z.boolean(),
  trailed: z.boolean(),
  stats: z.object({ rounds: z.number().int().nonnegative(), wins: z.number().int().nonnegative() }),
  details: roundDetailsSchema,
  finished: z.boolean(),
  parryArmed: z.boolean().default(false),
  parryUsed: z.boolean().default(false),
});
export type MatchSave = z.infer<typeof matchSaveSchema>;

export function loadMatch(): MatchSave | null {
  try {
    const raw = localStorage.getItem(MATCH_KEY);
    if (!raw) return null;
    const parsed = matchSaveSchema.safeParse(JSON.parse(raw));
    if (!parsed.success) return null;
    const m = parsed.data;
    if (m.mode === "ladder" && m.level > 3) return null;
    if (m.mode === "rescue" && m.level > 5) return null;
    return m;
  } catch { return null; }
}
export function saveMatch(m: MatchSave): void {
  try { localStorage.setItem(MATCH_KEY, JSON.stringify({ ...m, history: m.history.slice(-1000) })); } catch { /* profile saving reports storage errors */ }
}
export function clearMatch(): void {
  try { localStorage.removeItem(MATCH_KEY); } catch { /* storage unavailable */ }
}
