"use client";
import { useState, useTransition, type ReactNode } from "react";

/**
 * Pulsante che chiede conferma prima di un'operazione irreversibile
 * e poi esegue un'azione del server. Mostra l'errore se qualcosa va storto.
 */
export function ConfirmAction({
  label,
  title,
  message,
  confirmLabel = "Conferma",
  action,
  className = "btn-danger",
  danger = true,
}: {
  label: ReactNode;
  title: string;
  message: ReactNode;
  confirmLabel?: string;
  action: () => Promise<{ error?: string } | void>;
  className?: string;
  danger?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  return (
    <>
      <button type="button" className={className} onClick={() => { setError(null); setOpen(true); }}>
        {label}
      </button>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-4 sm:items-center" role="dialog" aria-modal="true">
          <div className="card w-full max-w-md p-5">
            <h2 className="h-display text-xl">{title}</h2>
            <div className="mt-2 text-sm text-muted">{message}</div>
            {error && <div className="mt-3 rounded-xl border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger">{error}</div>}
            <div className="mt-5 grid grid-cols-2 gap-3">
              <button type="button" className="btn-secondary" onClick={() => setOpen(false)} disabled={pending}>
                Annulla
              </button>
              <button
                type="button"
                className={danger ? "btn-danger" : "btn-primary"}
                disabled={pending}
                onClick={() =>
                  start(async () => {
                    const res = await action();
                    if (res && res.error) setError(res.error);
                    else setOpen(false);
                  })
                }
              >
                {pending ? "Attendi…" : confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
