export const ONLINE_MOVES = ["rock", "paper", "scissors"];
export const ONLINE_WINS = 3;
export const MATCHMAKING_MS = 11000;
export const ROUND_MS = 10000;
export const RECONNECT_MS = 10000;

export function resolveOnlineRound(a, b) {
  if (!a && !b) return -1;
  if (!a) return 1;
  if (!b) return 0;
  if (a === b) return -1;
  return (a === "rock" && b === "scissors") ||
    (a === "paper" && b === "rock") ||
    (a === "scissors" && b === "paper") ? 0 : 1;
}

export function beltFor(elo) {
  if (elo >= 1700) return "Grandmaster";
  if (elo >= 1500) return "Black Belt";
  if (elo >= 1350) return "Brown Belt";
  if (elo >= 1200) return "Green Belt";
  if (elo >= 1100) return "Yellow Belt";
  return "White Belt";
}

const blocked = ["fuck","shit","bitch","cunt","nigger","nigga","faggot","whore","slut","hitler","porn","rape","nazi","asshole","dickhead"];
export function cleanHandle(value) {
  if (typeof value !== "string") return null;
  const h = value.normalize("NFKC").trim().replace(/\s+/g, " ");
  if (h.length < 2 || h.length > 18) return null;
  if (!/^[\p{L}\p{N}][\p{L}\p{N} _.-]*$/u.test(h)) return null;
  const compact = h.toLowerCase().replace(/[013457@$]/g, c => ({"0":"o","1":"i","3":"e","4":"a","5":"s","7":"t","@":"a","$":"s"}[c] || c)).replace(/[^\p{L}\p{N}]/gu, "");
  if (blocked.some(w => compact.includes(w))) return null;
  return h;
}

export function cleanLook(raw) {
  const counts = {body:2,head:10,hair:32,hairColor:41,eye:12,eyeColor:20,skin:12,pattern:32,outfit:32};
  const out = {body:0,head:0,hair:1,hairColor:1,eye:0,eyeColor:1,skin:6,pattern:0,outfit:6};
  if (!raw || typeof raw !== "object") return out;
  for (const [k,n] of Object.entries(counts)) {
    const v = raw[k];
    if (Number.isInteger(v) && v >= (k === "outfit" ? -1 : 0) && v < n) out[k] = v;
  }
  return out;
}

export function defaultProfile(id, handle = "Fighter") {
  return {id,handle,wins:0,losses:0,streak:0,bestStreak:0,elo:1000,belt:"White Belt"};
}

export function applyElo(a, b, winner) {
  const ea = 1 / (1 + Math.pow(10, (b.elo - a.elo) / 400));
  const delta = Math.max(1, Math.round(32 * (winner === 0 ? 1 - ea : ea)));
  const next = [{...a},{...b}];
  next.forEach((p,i) => {
    if (i === winner) {
      p.wins++; p.streak++; p.bestStreak = Math.max(p.bestStreak || 0,p.streak);
      p.elo += delta;
    } else {
      p.losses++; p.streak = 0; p.elo = Math.max(0,p.elo-delta);
    }
    p.belt = beltFor(p.elo);
  });
  return next;
}
