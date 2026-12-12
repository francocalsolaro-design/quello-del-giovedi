import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "./supabase/server";
import type { Profile } from "./types";

export interface Viewer {
  userId: string;
  email: string | null;
  profile: Profile | null;
  isMember: boolean;
  isAdmin: boolean;
  canRate: boolean;
}

/** Utente corrente e suo profilo (una sola lettura per richiesta). */
export const getViewer = cache(async (): Promise<Viewer | null> => {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const sub = claims?.claims?.sub;
  if (!sub) return null;
  const { data } = await supabase.rpc("my_profile");
  const profile = (Array.isArray(data) ? data[0] : data) as Profile | undefined;
  const approved = !!profile?.approved;
  return {
    userId: sub,
    email: (claims?.claims?.email as string | undefined) ?? profile?.email ?? null,
    profile: profile ?? null,
    isMember: approved,
    isAdmin: approved && profile?.role === "admin",
    canRate: approved && (profile?.role === "admin" || !!profile?.can_rate),
  };
});

/** Pagine riservate ai membri approvati. */
export async function requireMember(): Promise<Viewer> {
  const viewer = await getViewer();
  if (!viewer) redirect("/login");
  if (!viewer.isMember) redirect("/attesa");
  return viewer;
}

/** Pagine e azioni riservate agli amministratori. */
export async function requireAdmin(): Promise<Viewer> {
  const viewer = await requireMember();
  if (!viewer.isAdmin) redirect("/");
  return viewer;
}

export async function requireRater(): Promise<Viewer> {
  const viewer = await requireMember();
  if (!viewer.canRate) redirect("/");
  return viewer;
}
