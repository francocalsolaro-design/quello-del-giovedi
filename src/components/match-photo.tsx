"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { removeMatchPhotoAction, saveMatchPhotoAction } from "@/app/(app)/partite/actions";
import { resizeImage } from "@/lib/resize-image";
import { ConfirmAction } from "./confirm-action";
import { Notice } from "./ui";

/** Foto della partita: la vedono tutti, l'amministratore la aggiunge, cambia o rimuove. */
export function MatchPhoto({ matchId, url, canEdit }: { matchId: string; url: string | null; canEdit: boolean }) {
  const router = useRouter();
  // Anteprima locale mostrata mentre la foto si carica; vale solo finché
  // l'indirizzo della foto salvata non cambia (poi si mostra quella vera).
  const [preview, setPreview] = useState<{ data: string; forUrl: string | null } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const shown = preview && preview.forUrl === url ? preview.data : url;

  if (!shown && !canEdit) return null;

  async function onFile(f: File) {
    setError(null);
    let data: string;
    try {
      data = await resizeImage(f, 1600);
    } catch {
      setError("Non riesco a leggere questa immagine. Prova con una foto JPEG o PNG.");
      return;
    }
    setPreview({ data, forUrl: url });
    start(async () => {
      const res = await saveMatchPhotoAction(matchId, data);
      if (res.error) {
        setError(res.error);
        setPreview(null);
      } else {
        router.refresh();
      }
    });
  }

  return (
    <div className="mt-4">
      {shown && (
        <a href={url ?? undefined} target="_blank" rel="noreferrer" className="block">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={shown}
            alt="Foto della partita"
            decoding="async"
            className={`w-full rounded-2xl object-cover ring-1 ring-line ${pending ? "opacity-60" : ""}`}
            style={{ maxHeight: "70vh" }}
          />
        </a>
      )}
      {canEdit && (
        <div className={`mt-3 grid gap-3 ${url ? "grid-cols-2" : "grid-cols-1"}`}>
          <label className={`btn-secondary cursor-pointer ${pending ? "pointer-events-none opacity-60" : ""}`}>
            {pending ? "Caricamento…" : url ? "Cambia foto" : "📷 Aggiungi foto della partita"}
            <input
              type="file"
              accept="image/*"
              className="sr-only"
              disabled={pending}
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (f) void onFile(f);
              }}
            />
          </label>
          {url && (
            <ConfirmAction
              className="btn-secondary"
              label="Rimuovi foto"
              title="Rimuovere la foto?"
              message="La foto della partita verrà eliminata."
              confirmLabel="Rimuovi"
              action={async () => {
                const res = await removeMatchPhotoAction(matchId);
                if (!res.error) router.refresh();
                return res;
              }}
            />
          )}
        </div>
      )}
      {error && <div className="mt-3"><Notice tone="error">{error}</Notice></div>}
    </div>
  );
}
