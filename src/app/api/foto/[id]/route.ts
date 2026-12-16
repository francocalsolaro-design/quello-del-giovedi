import sharp from "sharp";
import { getViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

// Foto giocatore ridotta a miniatura (240 px, WebP, pochi KB).
// L'indirizzo contiene la versione della foto (?v=...): quando la foto cambia
// cambia anche l'indirizzo, quindi il telefono può tenerla in memoria a lungo
// invece di riscaricarla a ogni apertura della pagina.
const SIZE = 240;

export async function GET(_req: Request, ctx: RouteContext<"/api/foto/[id]">) {
  const viewer = await getViewer();
  if (!viewer?.isMember) return new Response("Non autorizzato", { status: 403 });
  const { id } = await ctx.params;

  const supabase = await createClient();
  const { data: player } = await supabase.from("players").select("photo_url").eq("id", id).maybeSingle();
  if (!player?.photo_url) return new Response("Foto non trovata", { status: 404 });

  const { data: file, error } = await supabase.storage.from("player-photos").download(player.photo_url);
  if (error || !file) return new Response("Foto non disponibile", { status: 404 });

  const thumb = await sharp(Buffer.from(await file.arrayBuffer()))
    .rotate()
    .resize(SIZE, SIZE, { fit: "cover" })
    .webp({ quality: 72 })
    .toBuffer();

  return new Response(new Uint8Array(thumb), {
    headers: {
      "Content-Type": "image/webp",
      "Cache-Control": "private, max-age=31536000, immutable",
    },
  });
}
