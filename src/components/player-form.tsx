"use client";
import { useActionState, useState } from "react";
import { savePlayerAction, type PlayerFormState } from "@/app/(app)/giocatori/actions";
import { PLAYER_ROLES, type Player } from "@/lib/types";
import { SubmitButton } from "./submit-button";
import { Notice } from "./ui";

/** Ridimensiona la foto nel browser (max 600px, JPEG) per caricarla velocemente anche da telefono. */
async function resize(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = () => rej(new Error("Immagine non leggibile"));
      i.src = url;
    });
    const max = 600;
    const scale = Math.min(1, max / Math.max(img.width, img.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.85);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function PlayerForm({ player, photoUrl }: { player?: Player; photoUrl?: string | null }) {
  const [state, action] = useActionState<PlayerFormState, FormData>(savePlayerAction, {});
  const [preview, setPreview] = useState<string | null>(photoUrl ?? null);
  const [photoData, setPhotoData] = useState("");
  const [photoError, setPhotoError] = useState<string | null>(null);

  return (
    <form action={action} className="space-y-4">
      {player && <input type="hidden" name="id" value={player.id} />}
      <input type="hidden" name="photo_data" value={photoData} />

      <div className="flex items-center gap-4">
        {preview ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={preview} alt="" className="h-20 w-20 rounded-full object-cover ring-1 ring-line" />
        ) : (
          <div className="flex h-20 w-20 items-center justify-center rounded-full bg-panel-2 text-xs text-muted ring-1 ring-line">
            Nessuna foto
          </div>
        )}
        <div className="flex-1 space-y-2">
          <label className="btn-secondary w-full cursor-pointer">
            {preview ? "Cambia foto" : "Aggiungi foto"}
            <input
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                try {
                  setPhotoError(null);
                  const data = await resize(f);
                  setPhotoData(data);
                  setPreview(data);
                } catch {
                  setPhotoError("Non riesco a leggere questa immagine. Prova con una foto JPEG o PNG.");
                }
              }}
            />
          </label>
          {player?.photo_url && (
            <label className="flex items-center gap-2 text-sm text-muted">
              <input type="checkbox" name="remove_photo" className="h-4 w-4 accent-lime" /> Rimuovi foto
            </label>
          )}
        </div>
      </div>
      {photoError && <Notice tone="error">{photoError}</Notice>}

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="label" htmlFor="first_name">Nome *</label>
          <input id="first_name" name="first_name" required maxLength={60} defaultValue={player?.first_name} className="input" />
        </div>
        <div>
          <label className="label" htmlFor="last_name">Cognome</label>
          <input id="last_name" name="last_name" maxLength={60} defaultValue={player?.last_name} className="input" />
        </div>
      </div>
      <div>
        <label className="label" htmlFor="nickname">Soprannome</label>
        <input id="nickname" name="nickname" maxLength={40} defaultValue={player?.nickname ?? ""} className="input" />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="label" htmlFor="preferred_role">Ruolo preferito</label>
          <select id="preferred_role" name="preferred_role" defaultValue={player?.preferred_role ?? ""} className="input">
            <option value="">—</option>
            {PLAYER_ROLES.map((r) => (
              <option key={r.value} value={r.value}>{r.label}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="joined_on">Nel gruppo dal</label>
          <input id="joined_on" name="joined_on" type="date" defaultValue={player?.joined_on ?? ""} className="input" />
        </div>
      </div>
      <div className="card divide-y divide-line">
        <label className="flex min-h-14 items-center justify-between px-4">
          <span>
            <span className="block font-medium">Attivo</span>
            <span className="text-xs text-muted">Compare tra i convocabili</span>
          </span>
          <input type="checkbox" name="is_active" defaultChecked={player?.is_active ?? true} className="h-6 w-6 accent-lime" />
        </label>
        <label className="flex min-h-14 items-center justify-between px-4">
          <span>
            <span className="block font-medium">Occasionale (ospite)</span>
            <span className="text-xs text-muted">Gioca ogni tanto, non fa parte del gruppo fisso</span>
          </span>
          <input type="checkbox" name="is_guest" defaultChecked={player?.is_guest ?? false} className="h-6 w-6 accent-lime" />
        </label>
      </div>
      <div>
        <label className="label" htmlFor="notes">Note</label>
        <textarea id="notes" name="notes" maxLength={1000} defaultValue={player?.notes ?? ""} className="input min-h-24" />
      </div>
      {state.error && <Notice tone="error">{state.error}</Notice>}
      <SubmitButton>{player ? "Salva modifiche" : "Crea giocatore"}</SubmitButton>
    </form>
  );
}
