// Tipi che rispecchiano le tabelle e le funzioni del database
// (vedi supabase/migrations). Tenerli allineati quando cambia lo schema.

export type Side = "A" | "B";
export type PlayerRole = "portiere" | "difensore" | "centrocampista" | "attaccante" | "jolly";
export type MatchStatus = "draft" | "completed";
export type AppRole = "admin" | "member";

export const PLAYER_ROLES: { value: PlayerRole; label: string }[] = [
  { value: "portiere", label: "Portiere" },
  { value: "difensore", label: "Difensore" },
  { value: "centrocampista", label: "Centrocampista" },
  { value: "attaccante", label: "Attaccante" },
  { value: "jolly", label: "Jolly" },
];

export interface Player {
  id: string;
  first_name: string;
  last_name: string;
  nickname: string | null;
  photo_url: string | null;
  preferred_role: PlayerRole | null;
  joined_on: string | null;
  is_active: boolean;
  is_guest: boolean;
  notes: string | null;
}

export interface Profile {
  id: string;
  email: string | null;
  display_name: string;
  role: AppRole;
  approved: boolean;
  can_vote: boolean;
  can_rate: boolean;
  player_id: string | null;
}

export interface Team {
  side: Side;
  name: string;
  color: string;
}

export interface Season {
  id: string;
  name: string;
  start_date: string;
  end_date: string;
}

export interface MatchRow {
  id: string;
  played_on: string;
  kickoff_time: string | null;
  venue: string | null;
  status: MatchStatus;
  score_a: number | null;
  score_b: number | null;
  ratings_locked: boolean;
  notes: string | null;
  season_id: string | null;
  season_name: string | null;
  match_number: number | null;
  outcome: "A" | "B" | "X" | null;
}

export interface MatchPlayer {
  match_id: string;
  player_id: string;
  side: Side;
}

export interface Goal {
  id: string;
  match_id: string;
  side: Side;
  scorer_id: string | null;
  assist_id: string | null;
  is_own_goal: boolean;
  minute: number | null;
}

export interface GoalkeeperSpell {
  id: string;
  match_id: string;
  player_id: string;
  side: Side;
  goals_conceded: number;
  from_minute: number | null;
  to_minute: number | null;
}

export interface Rating {
  match_id: string;
  player_id: string;
  rating: number;
  comment: string | null;
}

export interface PlayerStats {
  player_id: string;
  appearances: number;
  goals: number;
  assists: number;
  own_goals: number;
  goals_per_match: number | null;
  ratings_count: number;
  avg_rating: number | null;
  best_rating: number | null;
  worst_rating: number | null;
  gk_appearances: number;
  gk_goals_conceded: number;
  gk_conceded_per_match: number | null;
  gk_clean_sheets: number;
}

export interface TeamStats {
  side: Side;
  name: string;
  color: string;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  goals_for: number;
  goals_against: number;
  goal_diff: number;
}

export interface PlayerMatchRow {
  match_id: string;
  player_id: string;
  side: Side;
  played_on: string;
  match_number: number | null;
  season_id: string | null;
  goals_for: number;
  goals_against: number;
  team_result: "V" | "P" | "S";
  goals: number;
  assists: number;
  own_goals: number;
  rating: number | null;
  rating_comment: string | null;
  was_goalkeeper: boolean;
  gk_goals_conceded: number | null;
}

export interface Award {
  id: string;
  code: string;
  name: string;
  description: string | null;
  is_automatic: boolean;
  sort_order: number;
  is_active: boolean;
}

export interface Poll {
  id: string;
  award_id: string;
  season_id: string | null;
  title: string;
  description: string | null;
  opens_at: string;
  closes_at: string;
  closed_at: string | null;
  created_at: string;
}

export interface AwardWinner {
  id: string;
  award_id: string;
  season_id: string | null;
  player_id: string;
  poll_id: string | null;
  awarded_on: string;
  notes: string | null;
}

export interface Announcement {
  id: string;
  title: string;
  body: string | null;
  pinned: boolean;
  created_at: string;
}

export interface AppSettings {
  match_weekday: number;
  kickoff_time: string;
  default_venue: string | null;
  next_match_date: string | null;
  next_match_note: string | null;
}

export interface ValidationIssue {
  level: "error" | "warning";
  code: string;
  message: string;
}
