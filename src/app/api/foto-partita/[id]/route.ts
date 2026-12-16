import sharp from "sharp";
import { getViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

// Foto della partita in due formati, WebP leggero:
//   ?f=mini   → miniatura quadrata per l'elenco partite
//   (default) → foto intera per la scheda partita (lato lungo 1200 px)
// L'indirizzo contiene la versione della foto (?v=...): quando la foto cambia
// cambia anche l'indirizzo, quindi il telefono può tenerla in memoria a lungo.
export async function GET(req: Request, ctx: RouteContext<"/api/foto-partita/[id]">) {
  const viewer = await getViewer();
  if (!viewer?.isMember) return new Response("Non autorizzato", { status: 403 });
  const { id } = await ctx.params;
  const mini = new URL(req.url).searchParams.get("f") === "mini";

  const supabase = await createClient();
  const { data: row } = await supabase.from("match_photos").select("path").eq("match_id", id).maybeSingle();
  if (!row?.path) return new Response("Foto non trovata", { status: 404 });

  const { data: file, error } = await supabase.storage.from("match-photos").download(row.path);
  if (error || !file) return new Response("Foto non disponibile", { status: 404 });

  const img = sharp(Buffer.from(await file.arrayBuffer())).rotate();
  const out = await (mini
    ? img.resize(160, 160, { fit: "cover" }).webp({ quality: 70 })
    : img.resize(1200, 1200, { fit: "inside", withoutEnlargement: true }).webp({ quality: 80 })
  ).toBuffer();

  return new Response(new Uint8Array(out), {
    headers: {
      "Content-Type": "image/webp",
      "Cache-Control": "private, max-age=31536000, immutable",
    },
  });
}
