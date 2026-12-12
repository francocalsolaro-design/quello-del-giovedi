"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import { quickAddPlayerAction, saveMatchAction } from "@/app/(app)/partite/actions";
import {
  autoFillConceded,
  cleanupAfterLineupChange,
  newKey,
  RATING_VALUES,
  syncGoalsWithScore,
  teamPlayers,
  toPayload,
  validateDraft,
  type DraftGoal,
  type DraftKeeper,
  type MatchDraft,
} from "@/lib/match-form";
import { formatDateLong, formatRating, playerName } from "@/lib/format";
import type { Player, Side, Team } from "@/lib/types";
import { IconAlert, IconCheck, IconPlus, IconSearch, IconTrash } from "./icons";
import { Notice, TeamDot } from "./ui";

const STEPS = ["Data", "Presenti", "Squadre", "Risultato", "Portieri", "Pagelle", "Riepilogo"] as const;

interface Props {
  initial: MatchDraft;
  players: Player[];
  teams: Record<Side, Team>;
  /** squadra dell'ultima partita di ogni giocatore, per proporre le formazioni */
  lastSide: Record<string, Side>;
  isCompleted: boolean;
}

export function MatchWizard({ initial, players: initialPlayers, teams, lastSide, isCompleted }: Props) {
  const router = useRouter();
  const [draft, setDraft] = useState<MatchDraft>(initial);
  const [players, setPlayers] = useState<Player[]>(initialPlayers);
  const [step, setStep] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [ready, setReady] = useState(false);
  // segnala quando la procedura è interattiva (usato anche dai test automatici)
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setReady(true), []);

  const byId = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);
  const issues = useMemo(() => validateDraft(draft), [draft]);
  const errors = issues.filter((i) => i.level === "error");
  const warnings = issues.filter((i) => i.level === "warning");
  const name = (id: string | null) => (id ? playerName(byId.get(id)) : "");

  const update = (fn: (d: MatchDraft) => MatchDraft) => setDraft((d) => fn(d));

  function save(status: "draft" | "completed") {
    setError(null);
    start(async () => {
      const res = await saveMatchAction(toPayload(draft, status));
      if (res.error) {
        setError(res.error);
        return;
      }
      router.push(`/partite/${res.id}`);
      router.refresh();
    });
  }

  return (
    <div data-ready={ready ? "1" : undefined}>
      {/* Indicatore passi */}
      <ol className="-mx-4 mb-5 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
        {STEPS.map((s, i) => (
          <li key={s}>
            <button
              type="button"
              onClick={() => setStep(i)}
              className={`chip shrink-0 ${i === step ? "chip-active" : i < step ? "text-fg" : ""}`}
            >
              <span className="tabular text-xs opacity-70">{i + 1}</span> {s}
            </button>
          </li>
        ))}
      </ol>

      {step === 0 && <StepInfo draft={draft} update={update} />}
      {step === 1 && (
        <StepPresent
          draft={draft}
          players={players}
          lastSide={lastSide}
          update={update}
          onAdded={(p) => setPlayers((ps) => [...ps, p].sort((a, b) => a.first_name.localeCompare(b.first_name)))}
        />
      )}
      {step === 2 && <StepTeams draft={draft} teams={teams} name={name} update={update} />}
      {step === 3 && <StepScore draft={draft} teams={teams} name={name} update={update} />}
      {step === 4 && <StepKeepers draft={draft} teams={teams} name={name} update={update} />}
      {step === 5 && <StepRatings draft={draft} teams={teams} name={name} update={update} />}
      {step === 6 && (
        <StepSummary draft={draft} teams={teams} name={name} errors={errors} warnings={warnings} goTo={setStep} />
      )}

      {error && (
        <div className="mt-4">
          <Notice tone="error">{error}</Notice>
        </div>
      )}

      {/* Barra azioni */}
      <div className="sticky bottom-[calc(env(safe-area-inset-bottom)+4rem)] z-20 -mx-4 mt-6 border-t border-line bg-ink/95 px-4 py-3 backdrop-blur">
        {step < STEPS.length - 1 ? (
          <div className="grid grid-cols-[auto_1fr_1fr] gap-2">
            <button type="button" className="btn-ghost px-2 text-sm" onClick={() => setStep((s) => Math.max(0, s - 1))} disabled={step === 0}>
              Indietro
            </button>
            {!isCompleted ? (
              <button type="button" className="btn-secondary whitespace-nowrap px-3 text-sm" disabled={pending} onClick={() => save("draft")}>
                {pending ? "…" : "Salva bozza"}
              </button>
            ) : (
              <span />
            )}
            <button type="button" className="btn-primary" onClick={() => setStep((s) => s + 1)}>
              Avanti
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            {!isCompleted ? (
              <button type="button" className="btn-secondary" disabled={pending} onClick={() => save("draft")}>
                Salva bozza
              </button>
            ) : (
              <button type="button" className="btn-ghost" onClick={() => setStep(0)}>
                Torna all&apos;inizio
              </button>
            )}
            <button
              type="button"
              className="btn-primary"
              disabled={pending || errors.length > 0}
              onClick={() => save("completed")}
            >
              {pending ? "Salvataggio…" : isCompleted ? "Salva modifiche" : "Conferma partita"}
            </button>
          </div>
        )}
        {step === STEPS.length - 1 && errors.length > 0 && (
          <p className="mt-2 text-center text-xs text-danger">Correggi gli errori per confermare, oppure salva come bozza.</p>
        )}
      </div>
    </div>
  );
}

type Update = (fn: (d: MatchDraft) => MatchDraft) => void;
type NameFn = (id: string | null) => string;

/* ------------------------------------------------------------------ */
function StepInfo({ draft, update }: { draft: MatchDraft; update: Update }) {
  return (
    <div className="space-y-4">
      <div>
        <label className="label" htmlFor="played_on">Data della partita</label>
        <input
          id="played_on"
          type="date"
          className="input"
          value={draft.played_on}
          onChange={(e) => update((d) => ({ ...d, played_on: e.target.value }))}
          required
        />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="label" htmlFor="kickoff">Ora (facoltativa)</label>
          <input
            id="kickoff"
            type="time"
            className="input"
            value={draft.kickoff_time}
            onChange={(e) => update((d) => ({ ...d, kickoff_time: e.target.value }))}
          />
        </div>
        <div>
          <label className="label" htmlFor="venue">Campo (facoltativo)</label>
          <input
            id="venue"
            className="input"
            value={draft.venue}
            maxLength={120}
            onChange={(e) => update((d) => ({ ...d, venue: e.target.value }))}
          />
        </div>
      </div>
      <div>
        <label className="label" htmlFor="notes">Note (facoltative)</label>
        <textarea
          id="notes"
          className="input min-h-28"
          value={draft.notes}
          maxLength={4000}
          placeholder="Episodi, infortuni, terzo tempo…"
          onChange={(e) => update((d) => ({ ...d, notes: e.target.value }))}
        />
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
function StepPresent({
  draft,
  players,
  lastSide,
  update,
  onAdded,
}: {
  draft: MatchDraft;
  players: Player[];
  lastSide: Record<string, Side>;
  update: Update;
  onAdded: (p: Player) => void;
}) {
  const [q, setQ] = useState("");
  const [showAll, setShowAll] = useState(false);
  const [adding, setAdding] = useState(false);
  const selected = new Set(draft.players.map((p) => p.player_id));
  const query = q.trim().toLowerCase();
  const visible = players.filter((p) => {
    if (query) {
      return `${p.first_name} ${p.last_name} ${p.nickname ?? ""}`.toLowerCase().includes(query);
    }
    return showAll || selected.has(p.id) || (p.is_active && !p.is_guest);
  });

  function toggle(id: string) {
    update((d) => {
      const exists = d.players.some((p) => p.player_id === id);
      const next = exists
        ? d.players.filter((p) => p.player_id !== id)
        : [...d.players, { player_id: id, side: lastSide[id] ?? null }];
      return cleanupAfterLineupChange({ ...d, players: next });
    });
  }

  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <p className="text-sm text-muted">Tocca chi ha giocato.</p>
        <span className="tabular font-display text-2xl font-bold text-lime">{draft.players.length}</span>
      </div>
      <div className="relative mb-3">
        <IconSearch className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" width={18} height={18} />
        <input
          className="input pl-10"
          placeholder="Cerca giocatore…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          type="search"
          aria-label="Cerca giocatore"
        />
      </div>
      <div className="grid grid-cols-2 gap-2">
        {visible.map((p) => {
          const on = selected.has(p.id);
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => toggle(p.id)}
              className={`flex min-h-14 items-center gap-2 rounded-xl border px-3 text-left transition ${
                on ? "border-lime bg-lime/10 text-fg" : "border-line bg-panel text-muted"
              }`}
              aria-pressed={on}
            >
              <span
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border ${
                  on ? "border-lime bg-lime text-ink" : "border-line"
                }`}
              >
                {on && <IconCheck width={14} height={14} />}
              </span>
              <span className="min-w-0">
                <span className="block truncate font-medium">{playerName(p)}</span>
                {(p.is_guest || !p.is_active) && (
                  <span className="text-[11px] text-muted">{p.is_guest ? "ospite" : "non attivo"}</span>
                )}
              </span>
            </button>
          );
        })}
      </div>
      {visible.length === 0 && <p className="py-4 text-center text-sm text-muted">Nessun giocatore trovato.</p>}
      <div className="mt-4 flex flex-col gap-2">
        {!query && (
          <button type="button" className="btn-ghost" onClick={() => setShowAll((v) => !v)}>
            {showAll ? "Mostra solo i titolari attivi" : "Mostra anche ospiti e non attivi"}
          </button>
        )}
        <button type="button" className="btn-secondary" onClick={() => setAdding(true)}>
          <IconPlus /> Aggiungi giocatore o ospite
        </button>
      </div>
      {adding && (
        <QuickAddPlayer
          initialName={q}
          onClose={() => setAdding(false)}
          onAdded={(p) => {
            onAdded(p);
            update((d) => ({ ...d, players: [...d.players, { player_id: p.id, side: null }] }));
            setAdding(false);
            setQ("");
          }}
        />
      )}
    </div>
  );
}

function QuickAddPlayer({
  initialName,
  onClose,
  onAdded,
}: {
  initialName: string;
  onClose: () => void;
  onAdded: (p: Player) => void;
}) {
  const [first, setFirst] = useState(initialName);
  const [last, setLast] = useState("");
  const [nick, setNick] = useState("");
  const [guest, setGuest] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-4 sm:items-center" role="dialog" aria-modal="true">
      <div className="card w-full max-w-md space-y-3 p-5">
        <h2 className="h-display text-xl">Nuovo giocatore</h2>
        <input className="input" placeholder="Nome *" value={first} onChange={(e) => setFirst(e.target.value)} autoFocus />
        <input className="input" placeholder="Cognome" value={last} onChange={(e) => setLast(e.target.value)} />
        <input className="input" placeholder="Soprannome" value={nick} onChange={(e) => setNick(e.target.value)} />
        <label className="flex min-h-12 items-center gap-3 text-sm">
          <input type="checkbox" className="h-5 w-5 accent-lime" checked={guest} onChange={(e) => setGuest(e.target.checked)} />
          Giocatore occasionale (ospite)
        </label>
        {error && <Notice tone="error">{error}</Notice>}
        <div className="grid grid-cols-2 gap-3 pt-2">
          <button type="button" className="btn-secondary" onClick={onClose} disabled={pending}>
            Annulla
          </button>
          <button
            type="button"
            className="btn-primary"
            disabled={pending || !first.trim()}
            onClick={() =>
              start(async () => {
                const res = await quickAddPlayerAction({ first_name: first, last_name: last, nickname: nick, is_guest: guest });
                if (res.error || !res.player) setError(res.error ?? "Errore");
                else onAdded(res.player);
              })
            }
          >
            {pending ? "…" : "Aggiungi"}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
function StepTeams({ draft, teams, name, update }: { draft: MatchDraft; teams: Record<Side, Team>; name: NameFn; update: Update }) {
  const setSide = (id: string, side: Side) =>
    update((d) =>
      cleanupAfterLineupChange({ ...d, players: d.players.map((p) => (p.player_id === id ? { ...p, side } : p)) }),
    );
  const nA = teamPlayers(draft, "A").length;
  const nB = teamPlayers(draft, "B").length;
  const sorted = [...draft.players].sort((a, b) => name(a.player_id).localeCompare(name(b.player_id)));

  if (draft.players.length === 0) return <Notice>Prima seleziona i giocatori presenti.</Notice>;
  return (
    <div>
      <div className="mb-4 grid grid-cols-2 gap-3 text-center">
        {(["A", "B"] as Side[]).map((s) => (
          <div key={s} className="card p-3">
            <div className="flex items-center justify-center gap-2 text-sm font-semibold">
              <TeamDot team={teams[s]} /> {teams[s].name}
            </div>
            <div className="tabular font-display text-3xl font-bold">{s === "A" ? nA : nB}</div>
          </div>
        ))}
      </div>
      <p className="mb-3 text-sm text-muted">Le squadre sono proposte in base all&apos;ultima partita di ciascuno: tocca per cambiare.</p>
      <ul className="space-y-2">
        {sorted.map((p) => (
          <li key={p.player_id} className="card flex items-center gap-2 p-2 pl-4">
            <span className="flex-1 truncate font-medium">{name(p.player_id)}</span>
            <div className="grid grid-cols-2 gap-1 rounded-xl bg-panel-2 p-1">
              {(["A", "B"] as Side[]).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setSide(p.player_id, s)}
                  className={`min-h-11 min-w-20 truncate rounded-lg px-2 text-sm font-semibold transition ${
                    p.side === s ? "bg-lime text-ink" : "text-muted"
                  }`}
                  aria-pressed={p.side === s}
                >
                  {teams[s].name}
                </button>
              ))}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ------------------------------------------------------------------ */
function Stepper({ value, onChange, label }: { value: number | null; onChange: (v: number) => void; label: string }) {
  const v = value ?? 0;
  return (
    <div className="flex items-center justify-center gap-1.5" aria-label={label}>
      <button type="button" className="btn-secondary h-11 min-h-11 w-11 px-0 text-2xl" onClick={() => onChange(Math.max(0, v - 1))} aria-label={`${label}: meno uno`}>
        −
      </button>
      <span className="tabular w-11 text-center font-display text-5xl font-extrabold">{value ?? "–"}</span>
      <button type="button" className="btn-secondary h-11 min-h-11 w-11 px-0 text-2xl" onClick={() => onChange(Math.min(99, v + 1))} aria-label={`${label}: più uno`}>
        +
      </button>
    </div>
  );
}

function StepScore({ draft, teams, name, update }: { draft: MatchDraft; teams: Record<Side, Team>; name: NameFn; update: Update }) {
  const setScore = (side: Side, v: number) =>
    update((d) => {
      const next = { ...d, [side === "A" ? "score_a" : "score_b"]: v } as MatchDraft;
      next.goals = syncGoalsWithScore(d.goals, side, v);
      next.goalkeepers = autoFillConceded(next);
      return next;
    });
  const setGoal = (key: string, patch: Partial<DraftGoal>) =>
    update((d) => ({ ...d, goals: d.goals.map((g) => (g.key === key ? { ...g, ...patch } : g)) }));

  return (
    <div>
      <div className="card grid grid-cols-2 gap-1 px-2 py-4">
        {(["A", "B"] as Side[]).map((s) => (
          <div key={s} className="text-center">
            <div className="mb-2 flex items-center justify-center gap-2 text-sm font-semibold">
              <TeamDot team={teams[s]} /> <span className="truncate">{teams[s].name}</span>
            </div>
            <Stepper value={s === "A" ? draft.score_a : draft.score_b} onChange={(v) => setScore(s, v)} label={`Gol ${teams[s].name}`} />
          </div>
        ))}
      </div>
      <p className="mt-3 text-sm text-muted">Per ogni gol scegli il marcatore. Per un autogol scegli il giocatore avversario che l&apos;ha commesso.</p>

      {(["A", "B"] as Side[]).map((side) => {
        const list = draft.goals.filter((g) => g.side === side);
        if (list.length === 0) return null;
        const mates = teamPlayers(draft, side);
        const opponents = teamPlayers(draft, side === "A" ? "B" : "A");
        return (
          <div key={side} className="mt-5">
            <h3 className="mb-2 flex items-center gap-2 font-display text-lg font-bold uppercase">
              <TeamDot team={teams[side]} /> Gol {teams[side].name}
            </h3>
            <ol className="space-y-2">
              {list.map((g, i) => {
                const scorerValue = g.scorer_id ? `${g.is_own_goal ? "og" : "p"}:${g.scorer_id}` : "";
                return (
                  <li key={g.key} className="card space-y-2 p-3">
                    <div className="flex items-center gap-2">
                      <span className="tabular w-6 font-display text-lg font-bold text-lime">{i + 1}</span>
                      <select
                        className="input"
                        aria-label={`Marcatore gol ${i + 1}`}
                        value={scorerValue}
                        onChange={(e) => {
                          const [kind, id] = e.target.value.split(":");
                          if (!e.target.value) setGoal(g.key, { scorer_id: null, is_own_goal: false });
                          else
                            setGoal(g.key, {
                              scorer_id: id,
                              is_own_goal: kind === "og",
                              assist_id: kind === "og" || g.assist_id === id ? null : g.assist_id,
                            });
                        }}
                      >
                        <option value="">Marcatore non indicato</option>
                        <optgroup label={`Marcatore (${teams[side].name})`}>
                          {mates.map((id) => (
                            <option key={id} value={`p:${id}`}>{name(id)}</option>
                          ))}
                        </optgroup>
                        <optgroup label="Autogol di…">
                          {opponents.map((id) => (
                            <option key={id} value={`og:${id}`}>Autogol {name(id)}</option>
                          ))}
                        </optgroup>
                      </select>
                    </div>
                    {!g.is_own_goal && (
                      <div className="grid grid-cols-[1fr_5.5rem] gap-2 pl-8">
                        <select
                          className="input py-2.5 text-sm"
                          aria-label={`Assist gol ${i + 1}`}
                          value={g.assist_id ?? ""}
                          onChange={(e) => setGoal(g.key, { assist_id: e.target.value || null })}
                        >
                          <option value="">Nessun assist</option>
                          {mates
                            .filter((id) => id !== g.scorer_id)
                            .map((id) => (
                              <option key={id} value={id}>Assist {name(id)}</option>
                            ))}
                        </select>
                        <input
                          className="input py-2.5 text-sm"
                          type="number"
                          inputMode="numeric"
                          min={0}
                          max={200}
                          placeholder="Min."
                          aria-label={`Minuto gol ${i + 1}`}
                          value={g.minute ?? ""}
                          onChange={(e) => setGoal(g.key, { minute: e.target.value === "" ? null : Number(e.target.value) })}
                        />
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>
          </div>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------ */
function StepKeepers({ draft, teams, name, update }: { draft: MatchDraft; teams: Record<Side, Team>; name: NameFn; update: Update }) {
  const setK = (key: string, patch: Partial<DraftKeeper>) =>
    update((d) => ({ ...d, goalkeepers: d.goalkeepers.map((k) => (k.key === key ? { ...k, ...patch } : k)) }));
  const add = (side: Side) =>
    update((d) => {
      const next = {
        ...d,
        goalkeepers: [
          ...d.goalkeepers,
          { key: newKey("k"), side, player_id: null, goals_conceded: 0, from_minute: null, to_minute: null },
        ],
      };
      // con un solo portiere i gol subiti si compilano da soli
      return { ...next, goalkeepers: autoFillConceded(next) };
    });
  const remove = (key: string) =>
    update((d) => {
      const next = { ...d, goalkeepers: d.goalkeepers.filter((k) => k.key !== key) };
      return { ...next, goalkeepers: autoFillConceded(next) };
    });

  return (
    <div className="space-y-6">
      <p className="text-sm text-muted">
        Indica chi è stato in porta. Se avete cambiato portiere, aggiungi un turno e dividi i gol subiti tra i due.
      </p>
      {(["A", "B"] as Side[]).map((side) => {
        const list = draft.goalkeepers.filter((k) => k.side === side);
        const mates = teamPlayers(draft, side);
        const opp = side === "A" ? draft.score_b : draft.score_a;
        const sum = list.reduce((s, k) => s + (k.goals_conceded || 0), 0);
        return (
          <div key={side}>
            <h3 className="mb-2 flex items-center gap-2 font-display text-lg font-bold uppercase">
              <TeamDot team={teams[side]} /> Porta {teams[side].name}
              {list.length > 0 && (
                <span className={`ml-auto text-sm font-normal normal-case ${sum === (opp ?? 0) ? "text-muted" : "text-danger"}`}>
                  {sum}/{opp ?? 0} gol subiti
                </span>
              )}
            </h3>
            <div className="space-y-2">
              {list.map((k, i) => (
                <div key={k.key} className="card space-y-2 p-3">
                  <div className="flex items-center gap-2">
                    <select
                      className="input"
                      aria-label={`Portiere ${teams[side].name} turno ${i + 1}`}
                      value={k.player_id ?? ""}
                      onChange={(e) => setK(k.key, { player_id: e.target.value || null })}
                    >
                      <option value="">Scegli portiere…</option>
                      {mates.map((id) => (
                        <option key={id} value={id}>{name(id)}</option>
                      ))}
                    </select>
                    <button type="button" className="btn-ghost px-3" onClick={() => remove(k.key)} aria-label="Elimina turno">
                      <IconTrash width={18} height={18} />
                    </button>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <label className="text-xs text-muted">
                      Gol subiti
                      <input
                        className="input mt-1 py-2.5"
                        type="number"
                        inputMode="numeric"
                        min={0}
                        max={99}
                        value={k.goals_conceded}
                        onChange={(e) => setK(k.key, { goals_conceded: Math.max(0, Number(e.target.value) || 0) })}
                      />
                    </label>
                    <label className="text-xs text-muted">
                      Dal minuto
                      <input
                        className="input mt-1 py-2.5"
                        type="number"
                        inputMode="numeric"
                        min={0}
                        placeholder="—"
                        value={k.from_minute ?? ""}
                        onChange={(e) => setK(k.key, { from_minute: e.target.value === "" ? null : Number(e.target.value) })}
                      />
                    </label>
                    <label className="text-xs text-muted">
                      Al minuto
                      <input
                        className="input mt-1 py-2.5"
                        type="number"
                        inputMode="numeric"
                        min={0}
                        placeholder="—"
                        value={k.to_minute ?? ""}
                        onChange={(e) => setK(k.key, { to_minute: e.target.value === "" ? null : Number(e.target.value) })}
                      />
                    </label>
                  </div>
                </div>
              ))}
              <button type="button" className="btn-secondary w-full" onClick={() => add(side)} disabled={mates.length === 0}>
                <IconPlus /> {list.length === 0 ? "Aggiungi portiere" : "Cambio portiere (nuovo turno)"}
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------ */
function StepRatings({ draft, teams, name, update }: { draft: MatchDraft; teams: Record<Side, Team>; name: NameFn; update: Update }) {
  if (draft.ratings_locked) {
    return <Notice>Le pagelle di questa partita sono chiuse: i voti non vengono modificati.</Notice>;
  }
  const set = (pid: string, patch: Partial<{ rating: number | null; comment: string }>) =>
    update((d) => ({
      ...d,
      ratings: { ...d.ratings, [pid]: { ...(d.ratings[pid] ?? { rating: null, comment: "" }), ...patch } },
    }));
  return (
    <div className="space-y-6">
      <p className="text-sm text-muted">Facoltativo: i voti si possono inserire anche dopo, dalla scheda della partita. Chi resta senza voto non entra nella media.</p>
      {(["A", "B"] as Side[]).map((side) => (
        <div key={side}>
          <h3 className="mb-2 flex items-center gap-2 font-display text-lg font-bold uppercase">
            <TeamDot team={teams[side]} /> {teams[side].name}
          </h3>
          <RatingRows ids={teamPlayers(draft, side)} name={name} ratings={draft.ratings} set={set} />
        </div>
      ))}
    </div>
  );
}

export function RatingRows({
  ids,
  name,
  ratings,
  set,
}: {
  ids: string[];
  name: NameFn;
  ratings: Record<string, { rating: number | null; comment: string }>;
  set: (pid: string, patch: Partial<{ rating: number | null; comment: string }>) => void;
}) {
  return (
    <ul className="space-y-2">
      {ids.map((pid) => {
        const r = ratings[pid];
        return (
          <li key={pid} className="card space-y-2 p-3">
            <div className="flex items-center gap-3">
              <span className="flex-1 truncate font-medium">{name(pid)}</span>
              <select
                className="input w-24 py-2.5 text-center font-display text-xl font-bold"
                aria-label={`Voto ${name(pid)}`}
                value={r?.rating ?? ""}
                onChange={(e) => set(pid, { rating: e.target.value === "" ? null : Number(e.target.value) })}
              >
                <option value="">—</option>
                {RATING_VALUES.map((v) => (
                  <option key={v} value={v}>{formatRating(v)}</option>
                ))}
              </select>
            </div>
            <input
              className="input py-2.5 text-sm"
              placeholder="Commento (facoltativo)"
              maxLength={500}
              aria-label={`Commento ${name(pid)}`}
              value={r?.comment ?? ""}
              onChange={(e) => set(pid, { comment: e.target.value })}
            />
          </li>
        );
      })}
    </ul>
  );
}

/* ------------------------------------------------------------------ */
function StepSummary({
  draft,
  teams,
  name,
  errors,
  warnings,
  goTo,
}: {
  draft: MatchDraft;
  teams: Record<Side, Team>;
  name: NameFn;
  errors: { code: string; message: string }[];
  warnings: { code: string; message: string }[];
  goTo: (s: number) => void;
}) {
  const stepFor = (code: string) =>
    /date/.test(code) ? 0 : /duplicate|empty|unassigned|unbalanced/.test(code) ? 2 : /gk|goalkeeper/.test(code) ? 4 : /rating|unrated/.test(code) ? 5 : 3;
  return (
    <div className="space-y-4">
      <div className="card p-5 text-center">
        <div className="mb-3 text-sm capitalize text-muted">{draft.played_on ? formatDateLong(draft.played_on) : "Data mancante"}</div>
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
          <span className="truncate text-right font-semibold">{teams.A.name}</span>
          <span className="tabular font-display text-5xl font-extrabold">
            {draft.score_a ?? "–"}:{draft.score_b ?? "–"}
          </span>
          <span className="truncate text-left font-semibold">{teams.B.name}</span>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-4 text-left text-sm">
          {(["A", "B"] as Side[]).map((s) => (
            <div key={s}>
              <div className="mb-1 text-xs uppercase tracking-wider text-muted">Formazione</div>
              <div>{teamPlayers(draft, s).map(name).join(", ") || "—"}</div>
              <div className="mb-1 mt-3 text-xs uppercase tracking-wider text-muted">Gol</div>
              <div>
                {draft.goals
                  .filter((g) => g.side === s)
                  .map((g) => (g.scorer_id ? (g.is_own_goal ? `${name(g.scorer_id)} (aut.)` : name(g.scorer_id)) : "n.d."))
                  .join(", ") || "—"}
              </div>
            </div>
          ))}
        </div>
      </div>

      {errors.length === 0 && warnings.length === 0 && (
        <Notice tone="success">Tutto coerente: puoi confermare la partita.</Notice>
      )}
      {errors.map((e) => (
        <button key={e.code + e.message} type="button" onClick={() => goTo(stepFor(e.code))} className="block w-full text-left">
          <Notice tone="error">
            <span className="flex items-start gap-2"><IconAlert width={18} height={18} className="shrink-0" /> {e.message}</span>
          </Notice>
        </button>
      ))}
      {warnings.map((w) => (
        <button key={w.code} type="button" onClick={() => goTo(stepFor(w.code))} className="block w-full text-left">
          <Notice tone="warn">{w.message}</Notice>
        </button>
      ))}
    </div>
  );
}
