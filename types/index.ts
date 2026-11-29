// ─── Court ───────────────────────────────────────────────────────────────────

export interface Court {
  id: string;
  name: string;
}

// ─── Player ──────────────────────────────────────────────────────────────────

export type PlayerRating = number | "NR";

export type PlayerStatus =
  "Available" | "Idle" | "Stacked" | "Playing" | "Inactive";

export type MatchResult = "win" | "loss";

export interface MatchRecord {
  date: string; // ISO string
  result: MatchResult;
  teammateIds: string[];
  opponentIds: string[];
  gameStartedAt?: string | null; // ISO; absent on records saved before durations were tracked
  // Full lineup in court order (stack team1/team2), so the game log can show
  // teams as played; absent on records saved before it was tracked.
  teams?: { team1: string[]; team2: string[] };
}

/** One leaderboard row, derived by utils/standings.ts — never stored. */
export interface StandingRow {
  player: Player;
  wins: number;
  losses: number;
  matches: number;
  /** wins / matches (0–1); null for players with no games. Shown only, not used for ranking. */
  winRate: number | null;
  /** 1-based rank that counts groups, not players: two players tied for 1st are both 1, and the next is 2. null for players with no games, who aren't ranked. */
  rank: number | null;
  /** True when another player has the same record, and so the same rank. */
  tied: boolean;
  /** First row of its rank group — the only one that shows the rank number, medal and caption, so a blank rank cell below it reads as a tie. */
  firstInRank: boolean;
  /**
   * What puts this player above the next rank down, for the explainer line:
   * "wins" = more wins, "losses" = same wins but fewer losses. null for the
   * last ranked group (nobody below) and unranked players.
   */
  edge: { by: "wins" | "losses"; margin: number; over: string[] } | null;
}

// One finished game, reconstructed from the 4 players' MatchRecords (there is
// no separate game log — see utils/matchLog.ts).
export interface GameLogEntry {
  date: string; // ISO string — when the game ended
  gameStartedAt: string | null; // null when unknown (older records)
  winnerIds: string[];
  loserIds: string[];
  // Court order. For older records without a saved lineup, team1 = winners.
  team1Ids: string[];
  team2Ids: string[];
  winningTeam: 1 | 2;
}

export interface Player {
  id: string;
  name: string;
  rating: PlayerRating;
  status: PlayerStatus;
  matches: number;
  lastPlayed: string | null;
  history: MatchRecord[];
  /** Id of the player this player is lock-paired with for the session, or null if unpaired. */
  lockedPartnerId: string | null;
}

// ─── Stack ───────────────────────────────────────────────────────────────────

export interface Team {
  playerIds: string[];
}

export type StackType = "default" | "winners" | "losers";

export interface Stack {
  id: string;
  courtId: string | null;
  type: StackType;
  team1: Team;
  team2: Team;
  createdAt: string;
  /** Set when the stack is assigned to a court (game start); cleared when it leaves the court. */
  gameStartedAt: string | null;
}

// ─── Team ────────────────────────────────────────────────────────────────────

export interface TeamMember {
  id: string;
  name: string;
  rating: PlayerRating;
  active: boolean;
}

// ─── Settings ────────────────────────────────────────────────────────────────

export interface Settings {
  shufflePlayers: boolean;
  autoStackPlayers: boolean;
  multiGroupStack: boolean;
}

// A text-to-speech voice installed on this device, as shown in the announcer
// voice picker. `id` is the engine's voice identifier passed to expo-speech.
export interface AnnouncerVoice {
  id: string;
  label: string; // e.g. "English (US) · Voice 2"
  language: string; // e.g. "en-US"
  enhanced: boolean; // engine reports higher-than-normal quality
}

// ─── Quorum ──────────────────────────────────────────────────────────────────

export interface Quorum {
  id: string;
  /** Exactly 4 player ids, fixed at creation. */
  playerIds: string[];
  /** The stack currently holding all 4 members together, or null while still waiting on someone. */
  stackId: string | null;
  createdAt: string;
}

/** A device/cloud file picked for Import from Reclub, remembered so it can be re-read (or the picker reopened there) next time. */
export interface ReclubImportFile {
  /** Android content:// URI the app holds a persisted read permission for. */
  uri: string;
  /** Human-readable name for the UI (Drive URIs carry no filename). */
  label: string;
}

// ─── Drag and drop ───────────────────────────────────────────────────────────

/** Which screen a drag belongs to; drops only land on targets of the same scope. */
export type DragScope = "stack" | "court";

/** One seat on a stack/court card, as a drag source or drop target. `playerId` is absent for an empty seat. */
export interface PlayerSlot {
  /** The stack occupying the seat (on the Court screen, the court's running game). */
  containerId: string;
  team: 1 | 2;
  index: number;
  playerId?: string;
}

// ─── Session Sync ────────────────────────────────────────────────────────────

export type SessionRole = "host" | "guest" | null;

export interface GuestPresence {
  id: string;
  name: string;
}

/** Everything a guest needs to render read-only Court/Stack screens, pushed by the host on every relevant store change. */
export interface SessionSnapshot {
  courts: Court[];
  stacks: Stack[];
  players: Player[];
  pinnedStackId: string | null;
  quorums: Quorum[];
  /** Host's multi-group (Beginner/Advanced) stacking setting — guests mirror the host's queue layout rather than their own local preference. */
  multiGroupStack: boolean;
}

/** Result of a guest entering the host's 4-digit transfer code (`claim_host_transfer` RPC); "error" = network/server failure. */
export type HostTransferResult =
  | "ok"
  | "wrong_code"
  | "locked"
  | "expired"
  | "error";

/** Host-only: a hand-over offered to one watching guest, waiting for them to enter `code`. */
export interface PendingHostTransfer {
  guestId: string;
  guestName: string;
  code: string;
}
