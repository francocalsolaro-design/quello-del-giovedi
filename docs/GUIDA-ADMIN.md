# Guida per l'amministratore

## Ruoli
- **Amministratore**: gestisce tutto (giocatori, partite, pagelle, votazioni, squadre, stagioni, utenti).
- **Pagellista**: membro incaricato di dare i voti; può inserire e chiudere le pagelle, non può modificare le partite.
- **Membro**: consulta tutto e vota i premi.
- **In attesa**: si è registrato ma non vede nulla finché un amministratore non lo approva.

Tutto si gestisce dall'icona **ingranaggio** in alto (visibile solo agli amministratori).

## Prima configurazione (una volta)
1. **Gestione → Squadre**: dai nome e colore alle due squadre (si possono cambiare quando volete, lo storico resta).
2. **Gestione → Stagioni**: crea la stagione in corso (es. "2026/27", dal 1/9/2026 al 30/6/2027). Le partite vengono assegnate alla stagione in automatico in base alla data.
3. **Gestione → Appuntamento e campo**: giorno, ora e campo abituali.
4. **Giocatori → Nuovo**: inserisci i circa 20 partecipanti (nome, cognome, soprannome, ruolo, foto facoltativa).
5. **Gestione → Utenti**: approva gli amici man mano che si registrano, collega ciascuno al suo giocatore e nomina il pagellista.

## Registrare una partita (2-3 minuti)
Home → **Registra nuova partita**. La procedura ha 7 passi, si può saltare avanti e indietro toccando i passi in alto:
1. **Data** (proposta: l'ultimo giovedì), ora, campo, note.
2. **Presenti**: tocca i nomi di chi ha giocato. Cerca per nome. Per un ospite: "Aggiungi giocatore o ospite".
3. **Squadre**: l'app propone la squadra dell'ultima partita di ciascuno; tocca per cambiare.
4. **Risultato**: usa + e − per il punteggio. Compaiono tante righe quanti sono i gol: scegli il marcatore (o "Autogol di…" un avversario, o lascia "non indicato") e, se vuoi, assist e minuto.
5. **Portieri**: chi era in porta e quanti gol ha subito. Se avete cambiato portiere, "Cambio portiere" e dividi i gol subiti tra i turni.
6. **Pagelle** (facoltative ora, si possono dare dopo).
7. **Riepilogo**: errori in rosso (bloccano la conferma), avvisi in giallo (non bloccano). Tocca un messaggio per tornare al passo da correggere.

**Salva bozza** è disponibile in ogni passo: la bozza non conta nelle statistiche e si completa dopo (compare in Home e in Partite).

### Controlli automatici
L'app (e il database stesso) impediscono: giocatori inseriti due volte, marcatori non presenti o nella squadra sbagliata, risultato diverso dai gol registrati, gol subiti dai portieri che non tornano, voti fuori scala.

## Correggere una partita
Partite → apri la partita → **Modifica**. Salvando, tutte le statistiche e classifiche si ricalcolano da sole: non esistono doppioni. Ogni versione precedente resta nel **Registro modifiche**.
**Elimina** cancella la partita dall'archivio (con conferma); una copia resta comunque nel registro.

## Pagelle
- Voti da 1 a 10 con mezzi voti, commento facoltativo. Chi non ha voto non entra nella media.
- Il pagellista (o l'admin) li inserisce da: scheda partita → **Inserisci voti**.
- **Chiudi pagelle** blocca definitivamente i voti. Solo un amministratore può riaprirle.

## Votazioni e premi
1. **Premi → + Votazione**: scegli il premio (Pallone d'Oro, Bidone d'Oro, Miglior portiere, Simpatia, Più migliorato, Fair play), la stagione, i candidati e la scadenza.
2. Ogni membro abilitato vota **una sola volta**, in forma anonima. Nessuno, nemmeno l'admin, può vedere chi ha votato chi.
3. I risultati compaiono solo alla scadenza (o se chiudi prima con "Chiudi votazione adesso").
4. Premi **Proclama vincitore** per inserirlo nell'albo d'oro (in caso di pareggio puoi proclamare più vincitori).
- La **Scarpa d'Oro** è automatica: va al capocannoniere di ogni stagione.
- Premi di stagioni passate: Premi → Albo d'oro → **Aggiungi**.

## Stagioni
- Gestione → Stagioni → crea la nuova stagione a fine anno. I dati delle stagioni precedenti non vengono mai cancellati.
- Classifiche e schede giocatore hanno i filtri per stagione e **All Time**; "Confronta stagioni" mette due stagioni a confronto.

## Utenti
- **Approva accesso** per i nuovi registrati.
- Interruttori: Amministratore, Pagellista, Può votare; menu "Giocatore collegato".
- **Sospendi accesso** blocca un utente senza cancellare nulla.
- Per eliminare del tutto un account: Supabase → Authentication → Users → elimina l'utente.
- Deve sempre restare almeno un amministratore (l'app lo impedisce).

## Notizie e prossimo appuntamento
- Gestione → Notizie: brevi messaggi in Home (es. "Giovedì si gioca alle 20:30").
- Gestione → Appuntamento: se una settimana si gioca un altro giorno, imposta la data straordinaria con una nota.

## Backup
Gestione → **Scarica backup completo**: salva il file in un posto sicuro una volta al mese. Dettagli in `docs/INSTALLAZIONE.md`.
