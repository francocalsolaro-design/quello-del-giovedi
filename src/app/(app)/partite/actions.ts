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
  const { data: photo } = await supabase.from("match_photos").select("path").eq("match_id", id).maybeSingle();
  const { error } = await supabase.from("matches").delete().eq("id", id);
  if (error) return { error: friendlyError(error) };
  if (photo?.path) await supabase.storage.from("match-photos").remove([photo.path]);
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

/** Foto della partita: arriva già ridimensionata dal browser come data URL JPEG. */
export async function saveMatchPhotoAction(matchId: string, dataUrl: string): Promise<{ error?: string }> {
  await requireAdmin();
  const m = /^data:(image\/(jpeg|png|webp));base64,(.+)$/.exec(dataUrl);
  if (!m) return { error: "Formato foto non valido. Usa una foto JPEG o PNG." };
  const bytes = Buffer.from(m[3], "base64");
  if (bytes.length > 5 * 1024 * 1024) return { error: "Foto troppo grande." };

  const supabase = await createClient();
  const { data: old } = await supabase.from("match_photos").select("path").eq("match_id", matchId).maybeSingle();
  const path = `${matchId}/${Date.now()}.${m[2] === "jpeg" ? "jpg" : m[2]}`;
  const up = await supabase.storage.from("match-photos").upload(path, bytes, { contentType: m[1], upsert: false });
  if (up.error) return { error: `La foto non è stata caricata: ${up.error.message}` };
  const { error } = old
    ? await supabase.from("match_photos").update({ path }).eq("match_id", matchId)
    : await supabase.from("match_photos").insert({ match_id: matchId, path });
  if (error) {
    await supabase.storage.from("match-photos").remove([path]);
    return { error: friendlyError(error) };
  }
  if (old?.path) await supabase.storage.from("match-photos").remove([old.path]);
  revalidatePath("/", "layout");
  return {};
}

export async function removeMatchPhotoAction(matchId: string): Promise<{ error?: string }> {
  await requireAdmin();
  const supabase = await createClient();
  const { data: old } = await supabase.from("match_photos").select("path").eq("match_id", matchId).maybeSingle();
  const { error } = await supabase.from("match_photos").delete().eq("match_id", matchId);
  if (error) return { error: friendlyError(error) };
  if (old?.path) await supabase.storage.from("match-photos").remove([old.path]);
  revalidatePath("/", "layout");
  return {};
}
