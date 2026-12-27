export const ONLINE_MOVES: string[];
export const ONLINE_WINS: number;
export const MATCHMAKING_MS: number;
export const ROUND_MS: number;
export const RECONNECT_MS: number;
export function resolveOnlineRound(a: string | null, b: string | null): number;
export function beltFor(elo: number): string;
export function cleanHandle(value: unknown): string | null;
export function cleanLook(raw: unknown): Record<string, number>;
export interface OnlineProfile {
 id: string; handle: string; wins: number; losses: number; streak: number; bestStreak: number; elo: number; belt: string;
}
export function defaultProfile(id: string, handle?: string): OnlineProfile;
export function applyElo(a: OnlineProfile, b: OnlineProfile, winner: number): OnlineProfile[];
