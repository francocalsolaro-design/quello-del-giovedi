"use client";
import { useActionState, useMemo, useState } from "react";
import { addWinnerAction, castVoteAction, createPollAction, type PollFormState } from "@/app/(app)/premi/actions";
import { SubmitButton } from "./submit-button";
import { Avatar, Notice } from "./ui";

interface Opt {
  id: string;
  label: string;
}

export function VoteForm({
  pollId,
  candidates,
}: {
  pollId: string;
  candidates: { id: string; name: string; first_name: string; last_name: string; nickname: string | null }[];
}) {
  const [state, action] = useActionState<PollFormState, FormData>(castVoteAction.bind(null, pollId), {});
  const [choice, setChoice] = useState<string>("");
  return (
    <form action={action} className="space-y-3">
      <fieldset className="space-y-2">
        <legend className="sr-only">Candidati</legend>
        {candidates.map((c) => (
          <label
            key={c.id}
            className={`card flex min-h-16 cursor-pointer items-center gap-3 px-4 transition ${
              choice === c.id ? "border-lime bg-lime/10" : ""
            }`}
          >
            <input
              type="radio"
              name="candidate"
              value={c.id}
              checked={choice === c.id}
              onChange={() => setChoice(c.id)}
              className="h-5 w-5 accent-lime"
            />
            <Avatar player={c} size={36} />
            <span className="font-semibold">{c.name}</span>
          </label>
        ))}
      </fieldset>
      {state.error && <Notice tone="error">{state.error}</Notice>}
      <p className="text-xs text-muted">Il voto è anonimo e definitivo: hai un solo voto per questo premio.</p>
      <SubmitButton pendingText="Invio voto…">Conferma il mio voto</SubmitButton>
    </form>
  );
}

export function NewPollForm({
  awards,
  seasons,
  players,
  defaultSeason,
}: {
  awards: Opt[];
  seasons: Opt[];
  players: (Opt & { regular: boolean })[];
  defaultSeason: string | null;
}) {
  const [state, action] = useActionState<PollFormState, FormData>(createPollAction, {});
  const [award, setAward] = useState(awards[0]?.id ?? "");
  const [season, setSeason] = useState(defaultSeason ?? "");
  const [title, setTitle] = useState("");
  const [touchedTitle, setTouchedTitle] = useState(false);
  const [closes, setCloses] = useState(() => {
    const d = new Date(Date.now() + 7 * 864e5);
    d.setHours(23, 59, 0, 0);
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  });
  const [selected, setSelected] = useState<Set<string>>(() => new Set(players.filter((p) => p.regular).map((p) => p.id)));
  const autoTitle = useMemo(() => {
    const a = awards.find((x) => x.id === award)?.label ?? "";
    const s = seasons.find((x) => x.id === season)?.label;
    return s ? `${a} ${s}` : a;
  }, [award, season, awards, seasons]);
  const closesIso = closes ? new Date(closes).toISOString() : "";

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="closes_at_iso" value={closesIso} />
      <div>
        <label className="label" htmlFor="award_id">Premio</label>
        <select id="award_id" name="award_id" className="input" value={award} onChange={(e) => setAward(e.target.value)}>
          {awards.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
        </select>
      </div>
      <div>
        <label className="label" htmlFor="season_id">Stagione</label>
        <select id="season_id" name="season_id" className="input" value={season} onChange={(e) => setSeason(e.target.value)}>
          <option value="">Nessuna</option>
          {seasons.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
        </select>
      </div>
      <div>
        <label className="label" htmlFor="title">Titolo</label>
        <input
          id="title"
          name="title"
          className="input"
          maxLength={120}
          value={touchedTitle ? title : autoTitle}
          onChange={(e) => { setTouchedTitle(true); setTitle(e.target.value); }}
        />
      </div>
      <div>
        <label className="label" htmlFor="description">Descrizione (facoltativa)</label>
        <textarea id="description" name="description" className="input min-h-20" maxLength={1000} />
      </div>
      <div>
        <label className="label" htmlFor="closes">Scadenza</label>
        <input id="closes" type="datetime-local" className="input" value={closes} onChange={(e) => setCloses(e.target.value)} required />
      </div>
      <div>
        <div className="mb-2 flex items-center justify-between">
          <span className="label mb-0">Candidati ({selected.size})</span>
          <div className="flex gap-3 text-sm">
            <button type="button" className="text-lime" onClick={() => setSelected(new Set(players.map((p) => p.id)))}>Tutti</button>
            <button type="button" className="text-muted" onClick={() => setSelected(new Set())}>Nessuno</button>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {players.map((p) => {
            const on = selected.has(p.id);
            return (
              <label key={p.id} className={`flex min-h-12 items-center gap-2 rounded-xl border px-3 text-sm ${on ? "border-lime bg-lime/10" : "border-line bg-panel"}`}>
                <input
                  type="checkbox"
                  name="candidates"
                  value={p.id}
                  checked={on}
                  onChange={() =>
                    setSelected((s) => {
                      const n = new Set(s);
                      if (n.has(p.id)) n.delete(p.id);
                      else n.add(p.id);
                      return n;
                    })
                  }
                  className="h-4 w-4 accent-lime"
                />
                <span className="truncate">{p.label}</span>
              </label>
            );
          })}
        </div>
      </div>
      {state.error && <Notice tone="error">{state.error}</Notice>}
      <SubmitButton pendingText="Apertura…">Apri votazione</SubmitButton>
    </form>
  );
}

export function AddWinnerForm({ awards, seasons, players }: { awards: Opt[]; seasons: Opt[]; players: Opt[] }) {
  const [state, action] = useActionState<PollFormState, FormData>(addWinnerAction, {});
  return (
    <form action={action} className="space-y-4">
      <div>
        <label className="label" htmlFor="w_award">Premio</label>
        <select id="w_award" name="award_id" className="input" required>
          {awards.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
        </select>
      </div>
      <div>
        <label className="label" htmlFor="w_season">Stagione</label>
        <select id="w_season" name="season_id" className="input">
          <option value="">Nessuna</option>
          {seasons.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
        </select>
      </div>
      <div>
        <label className="label" htmlFor="w_player">Vincitore</label>
        <select id="w_player" name="player_id" className="input" required>
          {players.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
        </select>
      </div>
      <div>
        <label className="label" htmlFor="w_notes">Motivazione (facoltativa)</label>
        <input id="w_notes" name="notes" className="input" maxLength={500} />
      </div>
      {state.error && <Notice tone="error">{state.error}</Notice>}
      <SubmitButton>Aggiungi all&apos;albo d&apos;oro</SubmitButton>
    </form>
  );
}
