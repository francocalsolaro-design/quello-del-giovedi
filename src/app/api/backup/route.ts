import { NextResponse } from "next/server";
import { getViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

// Backup completo in JSON, scaricabile solo dagli amministratori.
// I voti delle votazioni sono esclusi per garantirne l'anonimato.
const TABLES = [
  "players", "teams", "seasons", "matches", "match_photos", "match_players", "goals", "goalkeeper_spells", "ratings",
  "awards", "polls", "poll_candidates", "award_winners", "announcements", "app_settings", "profiles", "audit_log",
] as const;

export async function GET() {
  const viewer = await getViewer();
  if (!viewer?.isAdmin) return NextResponse.json({ error: "Non autorizzato" }, { status: 403 });
  const supabase = await createClient();
  const out: Record<string, unknown> = { exported_at: new Date().toISOString(), app: "quelli-del-giovedi", version: 1 };
  for (const t of TABLES) {
    const rows: unknown[] = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await supabase.from(t).select("*").range(from, from + 999);
      // match_photos esiste solo dopo la migrazione 6: se manca, la si salta
      if (error && t === "match_photos") break;
      if (error) return NextResponse.json({ error: `Errore su ${t}: ${error.message}` }, { status: 500 });
      rows.push(...(data ?? []));
      if (!data || data.length < 1000) break;
    }
    out[t] = rows;
  }
  const date = new Date().toISOString().slice(0, 10);
  return new NextResponse(JSON.stringify(out, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="quelli-del-giovedi-backup-${date}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
