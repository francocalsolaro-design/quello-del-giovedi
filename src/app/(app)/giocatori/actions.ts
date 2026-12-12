"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { friendlyError } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";
import type { PlayerRole } from "@/lib/types";

export interface PlayerFormState {
  error?: string;
}

const ROLES: PlayerRole[] = ["portiere", "difensore", "centrocampista", "attaccante", "jolly"];

export async function savePlayerAction(_: PlayerFormState, fd: FormData): Promise<PlayerFormState> {
  await requireAdmin();
  const id = String(fd.get("id") ?? "") || null;
  const role = String(fd.get("preferred_role") ?? "");
  const record = {
    first_name: String(fd.get("first_name") ?? "").trim(),
    last_name: String(fd.get("last_name") ?? "").trim(),
    nickname: String(fd.get("nickname") ?? "").trim() || null,
    preferred_role: ROLES.includes(role as PlayerRole) ? role : null,
    joined_on: String(fd.get("joined_on") ?? "") || null,
    is_active: fd.get("is_active") === "on",
    is_guest: fd.get("is_guest") === "on",
    notes: String(fd.get("notes") ?? "").trim() || null,
  };
  if (!record.first_name) return { error: "Il nome è obbligatorio." };

  const supabase = await createClient();
  let playerId = id;
  if (id) {
    const { error } = await supabase.from("players").update(record).eq("id", id);
    if (error) return { error: friendlyError(error) };
  } else {
    const { data, error } = await supabase.from("players").insert(record).select("id").single();
    if (error) return { error: friendlyError(error) };
    playerId = data.id as string;
  }

  // Foto: arriva già ridimensionata dal browser come data URL JPEG
  const photo = String(fd.get("photo_data") ?? "");
  const removePhoto = fd.get("remove_photo") === "on";
  if (photo.startsWith("data:image/")) {
    const match = /^data:(image\/(jpeg|png|webp));base64,(.+)$/.exec(photo);
    if (!match) return { error: "Formato foto non valido." };
    const bytes = Buffer.from(match[3], "base64");
    if (bytes.length > 3 * 1024 * 1024) return { error: "Foto troppo grande." };
    const path = `${playerId}/${Date.now()}.${match[2] === "jpeg" ? "jpg" : match[2]}`;
    const up = await supabase.storage.from("player-photos").upload(path, bytes, { contentType: match[1], upsert: false });
    if (up.error) return { error: `Giocatore salvato, ma la foto non è stata caricata: ${up.error.message}` };
    const { data: old } = await supabase.from("players").select("photo_url").eq("id", playerId).single();
    await supabase.from("players").update({ photo_url: path }).eq("id", playerId);
    if (old?.photo_url) await supabase.storage.from("player-photos").remove([old.photo_url]);
  } else if (removePhoto) {
    const { data: old } = await supabase.from("players").select("photo_url").eq("id", playerId).single();
    await supabase.from("players").update({ photo_url: null }).eq("id", playerId);
    if (old?.photo_url) await supabase.storage.from("player-photos").remove([old.photo_url]);
  }

  revalidatePath("/", "layout");
  redirect(`/giocatori/${playerId}`);
}

export async function deletePlayerAction(id: string): Promise<{ error?: string }> {
  await requireAdmin();
  const supabase = await createClient();
  const { data: old } = await supabase.from("players").select("photo_url").eq("id", id).single();
  const { error } = await supabase.from("players").delete().eq("id", id);
  if (error) return { error: friendlyError(error) };
  if (old?.photo_url) await supabase.storage.from("player-photos").remove([old.photo_url]);
  revalidatePath("/", "layout");
  redirect("/giocatori");
}
