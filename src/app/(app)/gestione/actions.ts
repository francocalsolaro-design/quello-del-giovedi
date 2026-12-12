"use server";
import { revalidatePath } from "next/cache";
import { requireAdmin, requireMember } from "@/lib/auth";
import { friendlyError } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";

export interface AdminFormState {
  error?: string;
  success?: string;
}

const done = (msg: string): AdminFormState => {
  revalidatePath("/", "layout");
  return { success: msg };
};

/* --- Utenti --- */
export async function updateUserAction(
  userId: string,
  patch: Partial<{ approved: boolean; role: "admin" | "member"; can_vote: boolean; can_rate: boolean; player_id: string | null }>,
): Promise<{ error?: string }> {
  await requireAdmin();
  const supabase = await createClient();
  const { error } = await supabase.from("profiles").update(patch).eq("id", userId);
  if (error) return { error: friendlyError(error) };
  revalidatePath("/gestione/utenti");
  return {};
}

/* --- Squadre --- */
export async function saveTeamsAction(_: AdminFormState, fd: FormData): Promise<AdminFormState> {
  await requireAdmin();
  const supabase = await createClient();
  for (const side of ["A", "B"]) {
    const name = String(fd.get(`name_${side}`) ?? "").trim();
    const color = String(fd.get(`color_${side}`) ?? "");
    if (!name) return { error: "Il nome della squadra è obbligatorio." };
    const { error } = await supabase.from("teams").update({ name, color }).eq("side", side);
    if (error) return { error: friendlyError(error) };
  }
  return done("Squadre aggiornate.");
}

/* --- Stagioni --- */
export async function saveSeasonAction(_: AdminFormState, fd: FormData): Promise<AdminFormState> {
  await requireAdmin();
  const id = String(fd.get("id") ?? "") || null;
  const record = {
    name: String(fd.get("name") ?? "").trim(),
    start_date: String(fd.get("start_date") ?? ""),
    end_date: String(fd.get("end_date") ?? ""),
  };
  if (!record.name || !record.start_date || !record.end_date) return { error: "Compila nome, inizio e fine." };
  if (record.end_date < record.start_date) return { error: "La data di fine deve essere successiva all'inizio." };
  const supabase = await createClient();
  const { error } = id
    ? await supabase.from("seasons").update(record).eq("id", id)
    : await supabase.from("seasons").insert(record);
  if (error) return { error: friendlyError(error) };
  return done(id ? "Stagione aggiornata." : "Stagione creata: le partite nel periodo sono state attribuite automaticamente.");
}

export async function deleteSeasonAction(id: string): Promise<{ error?: string }> {
  await requireAdmin();
  const supabase = await createClient();
  const { error } = await supabase.from("seasons").delete().eq("id", id);
  if (error) return { error: friendlyError(error) };
  revalidatePath("/", "layout");
  return {};
}

/* --- Impostazioni --- */
export async function saveSettingsAction(_: AdminFormState, fd: FormData): Promise<AdminFormState> {
  await requireAdmin();
  const supabase = await createClient();
  const { error } = await supabase
    .from("app_settings")
    .update({
      match_weekday: Number(fd.get("match_weekday") ?? 4),
      kickoff_time: String(fd.get("kickoff_time") ?? "21:00") || "21:00",
      default_venue: String(fd.get("default_venue") ?? "").trim() || null,
      next_match_date: String(fd.get("next_match_date") ?? "") || null,
      next_match_note: String(fd.get("next_match_note") ?? "").trim() || null,
    })
    .eq("id", 1);
  if (error) return { error: friendlyError(error) };
  return done("Impostazioni salvate.");
}

/* --- Notizie --- */
export async function createAnnouncementAction(_: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const viewer = await requireAdmin();
  const title = String(fd.get("title") ?? "").trim();
  if (!title) return { error: "Il titolo è obbligatorio." };
  const supabase = await createClient();
  const { error } = await supabase.from("announcements").insert({
    title,
    body: String(fd.get("body") ?? "").trim() || null,
    pinned: fd.get("pinned") === "on",
    created_by: viewer.userId,
  });
  if (error) return { error: friendlyError(error) };
  return done("Notizia pubblicata.");
}

export async function deleteAnnouncementAction(id: string): Promise<{ error?: string }> {
  await requireAdmin();
  const supabase = await createClient();
  const { error } = await supabase.from("announcements").delete().eq("id", id);
  if (error) return { error: friendlyError(error) };
  revalidatePath("/", "layout");
  return {};
}

/* --- Account personale --- */
export async function updateMyNameAction(_: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const viewer = await requireMember();
  const name = String(fd.get("display_name") ?? "").trim();
  if (!name) return { error: "Il nome non può essere vuoto." };
  const supabase = await createClient();
  const { error } = await supabase.from("profiles").update({ display_name: name }).eq("id", viewer.userId);
  if (error) return { error: friendlyError(error) };
  return done("Nome aggiornato.");
}

export async function changePasswordAction(_: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const password = String(fd.get("password") ?? "");
  const confirm = String(fd.get("confirm") ?? "");
  if (password.length < 8) return { error: "La password deve avere almeno 8 caratteri." };
  if (password !== confirm) return { error: "Le due password non coincidono." };
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { error: error.message };
  return { success: "Password aggiornata." };
}
