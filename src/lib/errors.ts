// Traduce gli errori del database in messaggi comprensibili.
interface DbError {
  code?: string;
  message?: string;
  details?: string | null;
}

const BY_CONSTRAINT: Record<string, string> = {
  players_identity_uq: "Esiste già un giocatore con lo stesso nome, cognome e soprannome.",
  seasons_no_overlap: "Le date si sovrappongono a un'altra stagione.",
  seasons_name_key: "Esiste già una stagione con questo nome.",
  award_winners_uq: "Questo giocatore ha già ricevuto questo premio per la stessa stagione.",
  goals_scorer_fk: "Un marcatore non risulta tra i giocatori presenti.",
  goals_assist_fk: "Un assist è attribuito a un giocatore non presente.",
  gk_player_fk: "Un portiere non risulta tra i giocatori presenti.",
  ratings_rating_check: "I voti devono essere tra 1 e 10, con mezzi voti.",
  poll_candidates_pkey: "Candidato inserito due volte.",
};

export function friendlyError(error: DbError | null | undefined): string {
  if (!error) return "Errore sconosciuto.";
  const text = `${error.message ?? ""} ${error.details ?? ""}`;
  for (const [constraint, msg] of Object.entries(BY_CONSTRAINT)) {
    if (text.includes(constraint)) return msg;
  }
  switch (error.code) {
    case "42501":
      return error.message && !error.message.includes("row-level security")
        ? error.message
        : "Non hai i permessi per questa operazione.";
    case "23503":
      return text.includes("delete") || text.includes("update or delete")
        ? "Impossibile eliminare: ci sono partite, voti o premi collegati. Puoi disattivarlo invece."
        : "Dato collegato non valido.";
    case "23505":
      return error.message?.startsWith("Giocatore") || error.message?.startsWith("Hai già")
        ? error.message
        : "Questo dato esiste già.";
    case "PGRST301":
    case "PGRST303":
      return "Sessione scaduta: accedi di nuovo.";
  }
  if (error.message?.includes("Failed to fetch") || error.message?.includes("fetch failed")) {
    return "Connessione assente o instabile. Riprova tra poco.";
  }
  return error.message || "Si è verificato un errore.";
}
