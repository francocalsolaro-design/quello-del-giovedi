# Quelli del Giovedì: progettazione tecnica (Fase 1)

Questo documento descrive le scelte tecniche, il modello dati, i permessi, le schermate e i flussi operativi dell'app. Ogni scelta difficile da cambiare in futuro è motivata qui.

## 1. Architettura

```
 iPhone / Android / Tablet / PC
 ┌───────────────────────────────┐
 │  PWA (Next.js, React, TS,      │   installabile dalla schermata Home,
 │  Tailwind) + service worker    │   funziona in Safari e Chrome
 └──────────────┬────────────────┘
                │ HTTPS
 ┌──────────────▼────────────────┐
 │  Vercel (hosting Next.js)      │   pagine renderizzate lato server,
 │  Server Components + Actions   │   sessione in cookie sicuri
 └──────────────┬────────────────┘
                │ supabase-js (chiave pubblica + JWT dell'utente)
 ┌──────────────▼────────────────┐
 │  Supabase                      │
 │  • Auth (email + password)     │
 │  • PostgreSQL + RLS            │   regole di accesso nel database
 │  • Storage (foto giocatori)    │
 └───────────────────────────────┘
```

| Scelta | Motivazione |
|---|---|
| **PWA invece di app native** | Una sola base di codice per iPhone, Android, tablet e computer; installazione senza store; aggiornamenti immediati per tutti. |
| **Next.js (App Router) + TypeScript** | Rendering lato server: i dati arrivano già pronti, pagine veloci anche su telefoni economici. TypeScript riduce gli errori. |
| **Tailwind CSS** | Interfaccia coerente, mobile-first, tema scuro facile da mantenere. |
| **Supabase (PostgreSQL)** | Database relazionale vero, autenticazione pronta, regole di accesso (Row Level Security) applicate dal database stesso: anche chiamando le API direttamente non si aggirano i permessi. Piano gratuito sufficiente per 30 persone. |
| **Vercel** | Hosting nativo per Next.js, piano gratuito, HTTPS automatico (necessario per la PWA). |
| **Login con email + password** | I "magic link" via email su iPhone si aprono in Safari e non nell'app installata, creando confusione. Email + password funziona ovunque. Il recupero password passa comunque dall'email. |
| **Statistiche calcolate, mai salvate** | Ogni numero (gol, medie, classifiche, bilanci di squadra) è calcolato al momento dalle partite registrate tramite funzioni SQL. Correggere una partita aggiorna tutto e non possono esistere duplicazioni o disallineamenti. Con 30 giocatori e centinaia di partite il calcolo richiede pochi millisecondi. |
| **Salvataggio partita atomico** | L'intera partita (formazioni, gol, portieri, voti) viene inviata in un'unica chiamata `save_match` e salvata in una sola transazione: o tutto o niente. |
| **Controlli nel database** | Vincoli e trigger impediscono dati incoerenti anche se l'interfaccia avesse un bug. |
| **Registro modifiche (audit)** | Ogni inserimento, modifica o cancellazione dei dati principali è copiata in `audit_log`: nessuna correzione fa perdere lo storico. |

**Sincronizzazione tra dispositivi**: tutti leggono e scrivono lo stesso database online. Il service worker mette in cache solo grafica e file statici, mai i dati: ogni apertura di pagina mostra i dati aggiornati.

**Offline**: senza connessione l'app mostra una pagina "Sei offline". L'inserimento offline non è previsto nella prima versione (rischio di conflitti tra dispositivi).

## 2. Modello dati

```
players ─┬─< match_players >─ matches ─< goals
         │        │                  └─< goalkeeper_spells
         │        └─< ratings
         ├─< poll_candidates >─ polls ─< votes (anonimi)
         ├─< award_winners >─ awards
         └── profiles (account collegato al giocatore, facoltativo)
teams (A, B)     seasons (intervalli di date)     announcements     app_settings     audit_log
```

| Tabella | Contenuto | Vincoli principali |
|---|---|---|
| `players` | Anagrafica: nome, cognome, soprannome, foto, ruolo preferito, data di ingresso, attivo, occasionale | Niente doppioni (nome+cognome+soprannome). Non si cancella un giocatore che ha partite: si disattiva. |
| `profiles` | Un record per ogni account: ruolo (admin/membro), approvato, può votare, pagellista, giocatore collegato | Solo un admin cambia ruoli e permessi; deve restare almeno un admin. |
| `teams` | Le due squadre (lato A e lato B), nome e colore modificabili | Sempre esattamente due. Rinominare non tocca lo storico. |
| `seasons` | Nome, data inizio, data fine | Le stagioni non possono sovrapporsi. La stagione di una partita si ricava dalla data. |
| `matches` | Data, ora, luogo, stato (bozza/completata), risultato, note, pagelle chiuse | Una partita completata deve avere il risultato. |
| `match_players` | Formazione effettiva: giocatore e squadra in quella partita | Chiave (partita, giocatore): impossibile inserire due volte lo stesso giocatore. Un giocatore può cambiare squadra di settimana in settimana. |
| `goals` | Un record per gol: squadra beneficiaria, marcatore, assist, autogol, minuto | Marcatore e assist devono essere tra i presenti e nella squadra giusta. Autogol: commesso da un avversario, senza assist. Marcatore vuoto = gol non attribuito. |
| `goalkeeper_spells` | Turni in porta: giocatore, squadra, gol subiti, minuti (facoltativi) | Più turni per partita: così si registrano i cambi di portiere e i gol subiti vanno a chi era in porta. |
| `ratings` | Pagella: voto 1-10 a mezzi punti, commento | Solo per chi ha giocato. Bloccata quando le pagelle sono chiuse. |
| `awards` | Catalogo premi (Pallone d'Oro, Scarpa d'Oro automatica, Bidone d'Oro, ecc.) | |
| `polls`, `poll_candidates`, `votes` | Votazioni: premio, stagione, scadenza, candidati, voti | Un voto per persona per votazione. Voti illeggibili da chiunque; i totali si vedono solo a votazione chiusa. |
| `award_winners` | Albo d'oro: premio, stagione, vincitore, votazione di origine | |
| `announcements` | Notizie in Home | |
| `app_settings` | Giorno e ora abituali, campo, prossimo appuntamento | Riga unica. |
| `audit_log` | Copia di ogni modifica ai dati principali | Leggibile solo dagli admin. |

### Regole di coerenza di una partita completata
Verificate da `validate_match` e imposte al salvataggio (vincolo differito sul database):
- ogni squadra ha almeno un giocatore;
- il risultato coincide con i gol registrati (gol + autogol avversari, compresi quelli senza marcatore);
- se sono indicati i portieri di una squadra, la somma dei loro gol subiti coincide con i gol avversari;
- marcatori e assist appartengono alla squadra corretta.

Avvisi non bloccanti: portieri mancanti, gol senza marcatore, squadre sbilanciate, giocatori senza voto.
Una **bozza** si salva sempre, anche incompleta, e non entra nelle statistiche.

### Motore statistico
Funzioni SQL in `supabase/migrations/20261212000200_stats_and_functions.sql`:
- `player_stats(stagione?)`: presenze, gol, assist, autogol, media gol, numero voti, media voto, miglior/peggior voto, presenze e gol subiti da portiere, porte inviolate;
- `team_stats(stagione?)`: giocate, vinte, pareggiate, perse, gol fatti, subiti, differenza reti;
- `player_match_rows`: storico partita per partita di ogni giocatore (andamento ultime 5);
- `matches_view`: partite con stagione e numero progressivo (ordine cronologico delle partite disputate).

Regole applicate: presenza = partita completata in formazione; media gol = gol / presenze; media voto = solo sui voti ricevuti; autogol separati; assist separati; nessuna classifica individuale delle vittorie.

## 3. Permessi

| Azione | Ospite non approvato | Membro | Pagellista | Admin |
|---|---|---|---|---|
| Vedere partite, statistiche, classifiche, premi | ✗ | ✓ | ✓ | ✓ |
| Votare i premi | ✗ | ✓ (se abilitato) | ✓ | ✓ |
| Inserire e modificare pagelle | ✗ | ✗ | ✓ | ✓ |
| Chiudere le pagelle | ✗ | ✗ | ✓ | ✓ |
| Riaprire le pagelle | ✗ | ✗ | ✗ | ✓ |
| Giocatori, partite, squadre, stagioni, votazioni, notizie | ✗ | ✗ | ✗ | ✓ |
| Gestire utenti e altri admin | ✗ | ✗ | ✗ | ✓ |

Flusso account: chiunque abbia il link può registrarsi, ma resta "in attesa" e non vede nulla finché un admin non lo approva. **Il primo account registrato diventa automaticamente amministratore.**

## 4. Schermate

Navigazione a schede in basso (pollice-friendly): **Home · Partite · Giocatori · Classifiche · Premi**. In alto: menu account e, per gli admin, "Gestione".

- **Home**: logo, ultima partita (data e risultato), prossimo appuntamento, partite disputate, top 5 marcatori, migliore della settimana (voto più alto dell'ultima partita), notizie e ultimi premi, pulsante "Nuova partita" (admin).
- **Partite**: elenco con filtri (stagione, giocatore, squadra, intervallo di date); scheda partita completa; registrazione/modifica guidata in passi; bozze.
- **Giocatori**: elenco con ricerca, filtro attivi/occasionali; scheda personale con statistiche stagionali e storiche, andamento voti ultime 5 partite, storico partite; aggiunta rapida.
- **Classifiche**: marcatori, assist, presenze, autogol, media voto, media gol, portieri; bilancio squadre; filtro stagione/All Time e minimo presenze; confronto tra stagioni.
- **Premi**: votazioni aperte (vota), votazioni chiuse (risultati), albo d'oro, Scarpa d'Oro automatica per stagione.
- **Gestione** (admin): utenti, squadre, stagioni, impostazioni e prossimo appuntamento, notizie, registro modifiche, backup.

## 5. Flussi operativi

**Registrare una partita** (admin, 2-3 minuti):
1. Data (proposta: ultimo giovedì) → 2. Presenti: ricerca e tocco sui nomi, aggiunta rapida di un ospite → 3. Squadre: tocco per spostare tra A e B → 4. Portieri e gol subiti (cambio portiere con "+ turno") → 5. Risultato e gol: per ogni gol marcatore, assist o autogol → 6. Pagelle (facoltative) → 7. Riepilogo con errori e avvisi → **Salva bozza** o **Conferma partita**.

**Votazione premi**: admin crea votazione (premio, stagione, candidati, scadenza) → i membri votano una volta → alla scadenza (o chiusura anticipata) risultati visibili → admin proclama il vincitore → albo d'oro.

**Nuova stagione**: Gestione → Stagioni → nome, inizio, fine. Le partite già registrate nel periodo vengono attribuite automaticamente.

## 6. Predisposizione per il futuro
Le funzioni future (convocazioni, notifiche push, condivisione grafiche su WhatsApp, PDF) si appoggiano agli stessi dati senza cambiare lo schema: ad esempio le convocazioni saranno una nuova tabella `call_ups` collegata a `matches`, le notifiche useranno il service worker già presente.

## 7. Backup
- Supabase piano gratuito: nessun backup automatico garantito. Per questo l'app ha in Gestione un pulsante **Scarica backup** (file JSON con tutti i dati) e la guida spiega come fare un `pg_dump` completo.
- Piano Pro di Supabase: backup giornalieri automatici.

## Velocità

- Le funzioni server di Vercel girano a **Francoforte** (`vercel.json`, `regions: ["fra1"]`), nella stessa zona del database Supabase. Senza questa impostazione Vercel le esegue negli Stati Uniti e ogni pagina attraversa l'oceano più volte (una per ogni lettura dal database).
- `src/app/loading.tsx` mostra il logo all'apertura dell'app mentre si verifica l'accesso (niente schermata bianca); lo sfondo scuro è impostato anche direttamente su `<html>`.
- `src/app/(app)/loading.tsx` mostra subito uno scheletro della pagina al tocco di un link, mentre i dati arrivano.

## Foto delle partite

- Una foto per partita, tabella `match_photos` (chiave = partita) + bucket privato `match-photos` (migrazione 6). La vedono i membri approvati, la gestisce l'admin dalla scheda partita.
- Il browser riduce la foto (lato lungo 1600 px, JPEG) prima dell'invio; `/api/foto-partita/[id]` la serve in WebP: intera (1200 px) nella scheda, miniatura (`?f=mini`, 160 px) nell'elenco partite. Indirizzo con versione e cache lunga, come le foto dei giocatori.
- Eliminando la partita si eliminano anche il riferimento e il file.
