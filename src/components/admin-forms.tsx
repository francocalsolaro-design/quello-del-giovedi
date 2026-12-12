"use client";
import { useActionState, useState, useTransition, type ReactNode } from "react";
import {
  changePasswordAction,
  createAnnouncementAction,
  saveSeasonAction,
  saveSettingsAction,
  saveTeamsAction,
  updateMyNameAction,
  updateUserAction,
  type AdminFormState,
} from "@/app/(app)/gestione/actions";
import type { AppSettings, Profile, Season, Team } from "@/lib/types";
import { SubmitButton } from "./submit-button";
import { Badge, Notice } from "./ui";

function Feedback({ state }: { state: AdminFormState }) {
  if (state.error) return <Notice tone="error">{state.error}</Notice>;
  if (state.success) return <Notice tone="success">{state.success}</Notice>;
  return null;
}

export function TeamsForm({ teams }: { teams: Record<"A" | "B", Team> }) {
  const [state, action] = useActionState<AdminFormState, FormData>(saveTeamsAction, {});
  return (
    <form action={action} className="space-y-4">
      {(["A", "B"] as const).map((s) => (
        <div key={s} className="card space-y-3 p-4">
          <div className="text-xs uppercase tracking-wider text-muted">Squadra {s}</div>
          <div className="grid grid-cols-[1fr_auto] gap-3">
            <input name={`name_${s}`} defaultValue={teams[s].name} maxLength={40} required className="input" aria-label={`Nome squadra ${s}`} />
            <input name={`color_${s}`} type="color" defaultValue={teams[s].color} className="h-12 w-14 cursor-pointer rounded-xl border border-line bg-panel-2 p-1" aria-label={`Colore squadra ${s}`} />
          </div>
        </div>
      ))}
      <p className="text-xs text-muted">Il nome si può cambiare quando volete: tutto lo storico resta collegato alla squadra.</p>
      <Feedback state={state} />
      <SubmitButton>Salva squadre</SubmitButton>
    </form>
  );
}

export function SeasonForm({ season, onDone }: { season?: Season; onDone?: ReactNode }) {
  const [state, action] = useActionState<AdminFormState, FormData>(saveSeasonAction, {});
  return (
    <form action={action} className="space-y-3">
      {season && <input type="hidden" name="id" value={season.id} />}
      <div>
        <label className="label">Nome</label>
        <input name="name" defaultValue={season?.name} placeholder="es. 2026/27" required maxLength={40} className="input" />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="label">Inizio</label>
          <input name="start_date" type="date" defaultValue={season?.start_date} required className="input" />
        </div>
        <div>
          <label className="label">Fine</label>
          <input name="end_date" type="date" defaultValue={season?.end_date} required className="input" />
        </div>
      </div>
      <Feedback state={state} />
      <SubmitButton>{season ? "Salva" : "Crea stagione"}</SubmitButton>
      {onDone}
    </form>
  );
}

const WEEKDAYS = ["Domenica", "Lunedì", "Martedì", "Mercoledì", "Giovedì", "Venerdì", "Sabato"];

export function SettingsForm({ settings }: { settings: AppSettings }) {
  const [state, action] = useActionState<AdminFormState, FormData>(saveSettingsAction, {});
  return (
    <form action={action} className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="label" htmlFor="match_weekday">Giorno abituale</label>
          <select id="match_weekday" name="match_weekday" defaultValue={settings.match_weekday} className="input">
            {WEEKDAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="kickoff_time">Ora</label>
          <input id="kickoff_time" name="kickoff_time" type="time" defaultValue={settings.kickoff_time.slice(0, 5)} className="input" />
        </div>
      </div>
      <div>
        <label className="label" htmlFor="default_venue">Campo abituale</label>
        <input id="default_venue" name="default_venue" defaultValue={settings.default_venue ?? ""} maxLength={120} className="input" />
      </div>
      <div className="card space-y-3 p-4">
        <div className="text-sm font-semibold">Prossimo appuntamento straordinario</div>
        <p className="text-xs text-muted">Lascia vuoto per usare il prossimo giorno abituale. Una data passata viene ignorata.</p>
        <input name="next_match_date" type="date" defaultValue={settings.next_match_date ?? ""} className="input" aria-label="Data prossimo appuntamento" />
        <input name="next_match_note" defaultValue={settings.next_match_note ?? ""} maxLength={300} placeholder="Nota (es. si gioca mercoledì per la festa)" className="input" />
      </div>
      <Feedback state={state} />
      <SubmitButton>Salva impostazioni</SubmitButton>
    </form>
  );
}

export function AnnouncementForm() {
  const [state, action] = useActionState<AdminFormState, FormData>(createAnnouncementAction, {});
  return (
    <form action={action} className="space-y-3" key={state.success}>
      <input name="title" placeholder="Titolo" required maxLength={120} className="input" />
      <textarea name="body" placeholder="Testo (facoltativo)" maxLength={4000} className="input min-h-24" />
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="pinned" className="h-5 w-5 accent-lime" /> In evidenza
      </label>
      <Feedback state={state} />
      <SubmitButton>Pubblica</SubmitButton>
    </form>
  );
}

function Toggle({
  label,
  on,
  onChange,
  disabled,
  pending,
}: {
  label: string;
  on: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
  pending: boolean;
}) {
  return (
    <label className="flex min-h-11 items-center justify-between gap-3 text-sm">
      {label}
      <input type="checkbox" checked={on} disabled={pending || disabled} onChange={(e) => onChange(e.target.checked)} className="h-5 w-5 accent-lime" />
    </label>
  );
}

export function UserRow({
  profile,
  players,
  isSelf,
}: {
  profile: Profile;
  players: { id: string; label: string }[];
  isSelf: boolean;
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const patch = (p: Parameters<typeof updateUserAction>[1]) =>
    start(async () => {
      setError(null);
      const res = await updateUserAction(profile.id, p);
      if (res.error) setError(res.error);
    });
  return (
    <li className={`card space-y-2 p-4 ${pending ? "opacity-60" : ""}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="truncate font-semibold">{profile.display_name || "—"} {isSelf && <span className="text-xs text-muted">(tu)</span>}</div>
          <div className="truncate text-xs text-muted">{profile.email}</div>
        </div>
        <div className="flex shrink-0 gap-1">
          {!profile.approved && <Badge tone="warn">In attesa</Badge>}
          {profile.role === "admin" && <Badge tone="lime">Admin</Badge>}
          {profile.can_rate && profile.role !== "admin" && <Badge>Pagellista</Badge>}
        </div>
      </div>
      {!profile.approved ? (
        <button type="button" className="btn-primary w-full" disabled={pending} onClick={() => patch({ approved: true })}>
          Approva accesso
        </button>
      ) : (
        <div className="divide-y divide-line">
          <Toggle pending={pending} label="Amministratore" on={profile.role === "admin"} onChange={(v) => patch({ role: v ? "admin" : "member" })} />
          <Toggle pending={pending} label="Pagellista (inserisce i voti)" on={profile.can_rate || profile.role === "admin"} disabled={profile.role === "admin"} onChange={(v) => patch({ can_rate: v })} />
          <Toggle pending={pending} label="Può votare i premi" on={profile.can_vote} onChange={(v) => patch({ can_vote: v })} />
          <label className="flex min-h-11 items-center justify-between gap-3 text-sm">
            Giocatore collegato
            <select
              className="input max-w-44 py-2 text-sm"
              value={profile.player_id ?? ""}
              disabled={pending}
              onChange={(e) => patch({ player_id: e.target.value || null })}
            >
              <option value="">Nessuno</option>
              {players.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
            </select>
          </label>
          {!isSelf && (
            <div className="pt-2">
              <button type="button" className="btn-ghost w-full text-danger" disabled={pending} onClick={() => patch({ approved: false })}>
                Sospendi accesso
              </button>
            </div>
          )}
        </div>
      )}
      {error && <Notice tone="error">{error}</Notice>}
    </li>
  );
}

export function NameForm({ name }: { name: string }) {
  const [state, action] = useActionState<AdminFormState, FormData>(updateMyNameAction, {});
  return (
    <form action={action} className="space-y-3">
      <input name="display_name" defaultValue={name} maxLength={60} className="input" aria-label="Nome visualizzato" />
      <Feedback state={state} />
      <SubmitButton className="btn-secondary w-full">Salva nome</SubmitButton>
    </form>
  );
}

export function PasswordForm() {
  const [state, action] = useActionState<AdminFormState, FormData>(changePasswordAction, {});
  return (
    <form action={action} className="space-y-3">
      <input name="password" type="password" autoComplete="new-password" minLength={8} placeholder="Nuova password" className="input" required />
      <input name="confirm" type="password" autoComplete="new-password" minLength={8} placeholder="Ripeti password" className="input" required />
      <Feedback state={state} />
      <SubmitButton className="btn-secondary w-full">Cambia password</SubmitButton>
    </form>
  );
}
