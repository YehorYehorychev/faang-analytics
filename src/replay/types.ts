export type Verification = {
  playerId: string;
  salt: string;
  me: number;
  map: string;
  score: number[];
  names: string[];
  hashes: string[];
};
export async function fingerprint(salt: string, id: string) {
  const bytes = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(salt + "|" + id),
  );
  return Array.from(new Uint8Array(bytes), (x) =>
    x.toString(16).padStart(2, "0"),
  ).join("");
}

export type Point = { x: number; y: number; z?: number };
export type Position = Point & {
  yaw: number;
  hp: number;
  z?: number;
  place?: string;
  cash?: number;
  held?: string;
  carried?: string;
  armor?: number;
  kit?: boolean;
  helmet?: boolean;
  c4?: boolean;
  zeus?: boolean;
  utility?: string;
};
export type Frame = {
  t: number;
  players: (Position | null)[];
  droppedC4?: Point;
};
export type Marker = Point & {
  t: number;
  by: number;
  target: number;
  kind:
    | "death"
    | "fire"
    | "smoke"
    | "flash"
    | "decoy"
    | "he"
    | "bomb"
    | "hit"
    | "burn"
    | "blind"
    | "arc";
  end?: number;
  id?: number;
  angle?: number;
  head?: boolean;
  item?: string;
  amount?: number;
  dest?: Point;
  smokeCells?: Point[];
  path?: (Point & { t: number })[];
};
export type Buy = {
  cash: number;
  spent: number;
  equipment?: number;
  armor: number;
  helmet: boolean;
  kit: boolean;
  items: string[];
  utility: string;
};
export type Economy = { players: (Buy | null)[]; losses: (number | null)[] };
export type Attempt = {
  at: number;
  player: number;
  length?: number;
  stopped?: number;
};
export type Plant = {
  site?: "A" | "B";
  at: number;
  length?: number;
  attempts: Attempt[];
  outcome?: { kind: "defused" | "exploded"; at: number };
};
export type Round = {
  limit?: number;
  placements?: Attempt[];
  plant?: Plant;
  economy?: Economy;
  frames: Frame[];
  events: Marker[];
  side: number;
  winner: number;
  duration: number;
};
export type Replay = {
  centers?: Partial<Record<"A" | "B", Point>>;
  rounds: Round[];
  names: string[];
  map: string;
  me: number;
};
export type DemoMode = "replay" | "summary" | "positions";
export type Update =
  | { progress: number }
  | { error: "format" | "zip" | "large" | "mismatch" | "broken" }
  | { summary: import("./insights").MatchInsights }
  | { snapshots: ReturnType<typeof import("./scouting").snapshots> }
  | { result: Replay };
