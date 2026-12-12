"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin, requireRater } from "@/lib/auth";
import { friendlyError } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";
import type { Player } from "@/lib/types";

export async function saveMatchAction(
  payload: Record<string, unknown>,
): Promise<{ id?: string; error?: string }> {
  await requireAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("save_match", { p: payload });
  if (error) return { error: friendlyError(error) };
  revalidatePath("/", "layout");
  return { id: data as string };
}

export async function deleteMatchAction(id: string): Promise<{ error?: string }> {
  await requireAdmin();
  const supabase = await createClient();
  const { error } = await supabase.from("matches").delete().eq("id", id);
  if (error) return { error: friendlyError(error) };
  revalidatePath("/", "layout");
  redirect("/partite");
}

export async function saveRatingsAction(
  matchId: string,
  ratings: { player_id: string; rating: number | null; comment: string | null }[],
): Promise<{ error?: string }> {
  await requireRater();
  const supabase = await createClient();
  const { error } = await supabase.rpc("save_ratings", { p_match_id: matchId, p_ratings: ratings });
  if (error) return { error: friendlyError(error) };
  revalidatePath("/", "layout");
  return {};
}

export async function setRatingsLockedAction(matchId: string, locked: boolean): Promise<{ error?: string }> {
  await requireRater();
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_ratings_locked", { p_match_id: matchId, p_locked: locked });
  if (error) return { error: friendlyError(error) };
  revalidatePath("/", "layout");
  return {};
}

/** Aggiunta rapida di un giocatore (anche occasionale) durante la registrazione di una partita. */
export async function quickAddPlayerAction(input: {
  first_name: string;
  last_name: string;
  nickname: string;
  is_guest: boolean;
}): Promise<{ player?: Player; error?: string }> {
  await requireAdmin();
  const first = input.first_name.trim();
  if (!first) return { error: "Il nome è obbligatorio." };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("players")
    .insert({
      first_name: first,
      last_name: input.last_name.trim(),
      nickname: input.nickname.trim() || null,
      is_guest: input.is_guest,
      joined_on: new Date().toISOString().slice(0, 10),
    })
    .select("*")
    .single();
  if (error) return { error: friendlyError(error) };
  revalidatePath("/giocatori");
  return { player: data as Player };
}
