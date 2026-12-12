"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin, requireMember } from "@/lib/auth";
import { friendlyError } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";

export interface PollFormState {
  error?: string;
}

export async function createPollAction(_: PollFormState, fd: FormData): Promise<PollFormState> {
  const viewer = await requireAdmin();
  const awardId = String(fd.get("award_id") ?? "");
  const seasonId = String(fd.get("season_id") ?? "") || null;
  const title = String(fd.get("title") ?? "").trim();
  const description = String(fd.get("description") ?? "").trim() || null;
  const closesAt = String(fd.get("closes_at_iso") ?? "");
  const candidates = fd.getAll("candidates").map(String);
  if (!awardId) return { error: "Scegli il premio." };
  if (!title) return { error: "Scrivi un titolo." };
  if (!closesAt || Number.isNaN(Date.parse(closesAt))) return { error: "Indica la scadenza." };
  if (Date.parse(closesAt) <= Date.now()) return { error: "La scadenza deve essere nel futuro." };
  if (candidates.length < 2) return { error: "Servono almeno due candidati." };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("polls")
    .insert({ award_id: awardId, season_id: seasonId, title, description, closes_at: closesAt, created_by: viewer.userId })
    .select("id")
    .single();
  if (error) return { error: friendlyError(error) };
  const { error: cErr } = await supabase
    .from("poll_candidates")
    .insert(candidates.map((player_id) => ({ poll_id: data.id, player_id })));
  if (cErr) {
    await supabase.from("polls").delete().eq("id", data.id);
    return { error: friendlyError(cErr) };
  }
  revalidatePath("/premi");
  redirect(`/premi/votazioni/${data.id}`);
}

export async function castVoteAction(pollId: string, _: PollFormState, fd: FormData): Promise<PollFormState> {
  await requireMember();
  const candidate = String(fd.get("candidate") ?? "");
  if (!candidate) return { error: "Scegli un candidato." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("cast_vote", { p_poll_id: pollId, p_candidate_id: candidate });
  if (error) return { error: friendlyError(error) };
  revalidatePath(`/premi/votazioni/${pollId}`);
  revalidatePath("/premi");
  return {};
}

export async function closePollAction(pollId: string): Promise<{ error?: string }> {
  await requireAdmin();
  const supabase = await createClient();
  const { error } = await supabase.rpc("close_poll", { p_poll_id: pollId });
  if (error) return { error: friendlyError(error) };
  revalidatePath("/premi", "layout");
  return {};
}

export async function deletePollAction(pollId: string): Promise<{ error?: string }> {
  await requireAdmin();
  const supabase = await createClient();
  const { error } = await supabase.from("polls").delete().eq("id", pollId);
  if (error) return { error: friendlyError(error) };
  revalidatePath("/premi", "layout");
  redirect("/premi");
}

export async function proclaimWinnerAction(input: {
  award_id: string;
  season_id: string | null;
  player_id: string;
  poll_id: string | null;
  notes?: string | null;
}): Promise<{ error?: string }> {
  await requireAdmin();
  const supabase = await createClient();
  const { error } = await supabase.from("award_winners").insert({ ...input, notes: input.notes ?? null });
  if (error) return { error: friendlyError(error) };
  revalidatePath("/", "layout");
  return {};
}

export async function addWinnerAction(_: PollFormState, fd: FormData): Promise<PollFormState> {
  const res = await proclaimWinnerAction({
    award_id: String(fd.get("award_id") ?? ""),
    season_id: String(fd.get("season_id") ?? "") || null,
    player_id: String(fd.get("player_id") ?? ""),
    poll_id: null,
    notes: String(fd.get("notes") ?? "").trim() || null,
  });
  if (res.error) return res;
  redirect("/premi");
}

export async function removeWinnerAction(id: string): Promise<{ error?: string }> {
  await requireAdmin();
  const supabase = await createClient();
  const { error } = await supabase.from("award_winners").delete().eq("id", id);
  if (error) return { error: friendlyError(error) };
  revalidatePath("/", "layout");
  return {};
}
