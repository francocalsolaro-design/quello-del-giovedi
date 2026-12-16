# Installazione, configurazione e pubblicazione

Tempo richiesto: circa 30 minuti, una volta sola. Servono tre account gratuiti: **GitHub** (c'è già), **Supabase** (database e login) e **Vercel** (pubblicazione dell'app).

> Nessuna chiave o password è inclusa nel codice: le crei tu nei passaggi qui sotto. La chiave "publishable" di Supabase è pensata per stare nel browser ed è protetta dalle regole di accesso del database. **Non usare mai la chiave "secret" / "service_role" nell'app.**

## 1. Crea il database su Supabase

1. Vai su <https://supabase.com>, accedi (puoi usare "Continue with GitHub") e premi **New project**.
2. Nome: `quelli-del-giovedi`. **Database password**: generane una robusta e salvala in un gestore di password (serve solo per backup/manutenzione).
3. Region: **Central EU (Frankfurt)**, la più vicina all'Italia. Piano: Free.
4. Attendi un paio di minuti che il progetto sia pronto.

## 2. Crea le tabelle (migrazioni)

Opzione A, senza installare nulla (consigliata):
1. In Supabase apri **SQL Editor** → **New query**.
2. Apri dal repository il file `supabase/migrations/20261212000100_schema.sql`, copia tutto il contenuto, incollalo e premi **Run**. Deve comparire "Success".
3. Ripeti, **nell'ordine**, con:
   - `supabase/migrations/20261212000200_stats_and_functions.sql`
   - `supabase/migrations/20261212000300_security.sql`
   - `supabase/migrations/20261212000400_storage.sql`
   - `supabase/migrations/20261212000500_grants.sql` (indispensabile sui progetti Supabase creati dal 2026: senza, l'app mostra "A server error occurred")

Opzione B, da terminale (per chi è pratico):
```bash
npx supabase login
npx supabase link --project-ref <ID-PROGETTO>
npx supabase db push
```

Poi esegui anche `supabase/migrations/20261212000600_match_photos.sql` (foto delle partite). Se l'app è già in uso basta eseguire solo questo file: si può rilanciare senza problemi.

Le migrazioni creano solo la struttura e il catalogo dei premi. **Non inseriscono giocatori o partite di prova**: l'archivio parte vuoto.

## 3. Configura l'accesso (Authentication)

In Supabase → **Authentication**:
1. **Sign In / Providers → Email**: deve essere attivo. Lascia attiva **Confirm email** (chi si registra conferma l'indirizzo con un link).
2. **URL Configuration** (da completare dopo il passo 5, quando conosci l'indirizzo dell'app):
   - **Site URL**: `https://<il-tuo-indirizzo>.vercel.app`
   - **Redirect URLs**: aggiungi `https://<il-tuo-indirizzo>.vercel.app/auth/callback`
3. **Email**: il servizio email incluso in Supabase ha un limite basso di invii all'ora, sufficiente per un gruppo di 20-30 persone se le registrazioni non avvengono tutte nello stesso momento. Se serve, in **Authentication → Emails → SMTP Settings** si può collegare un servizio email esterno (es. Brevo o Resend, con piano gratuito).

## 4. Copia le chiavi

Supabase → **Project Settings → API Keys** (e **Data API** per l'URL):
- **Project URL** → sarà `NEXT_PUBLIC_SUPABASE_URL`
- **Publishable key** (`sb_publishable_…`) → sarà `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
  (sui progetti più vecchi si chiama "anon public key": va bene uguale, usa la variabile `NEXT_PUBLIC_SUPABASE_ANON_KEY`).

## 5. Pubblica l'app su Vercel

1. Vai su <https://vercel.com>, accedi con GitHub.
2. **Add New → Project** → importa il repository `quello-del-giovedi`.
3. Framework: Next.js (rilevato da solo). In **Environment Variables** inserisci le due variabili del passo 4.
4. Premi **Deploy**. Dopo 1-2 minuti ottieni l'indirizzo, ad esempio `https://quello-del-giovedi.vercel.app`.
5. Torna al passo 3.2 e inserisci questo indirizzo in Site URL e Redirect URLs.
6. (Facoltativo) In Vercel → Settings → Domains puoi collegare un dominio tuo.

Da qui in poi, ogni modifica unita (merge) nel ramo `main` di GitHub viene pubblicata automaticamente.

## 6. Primo accesso: diventi amministratore

1. Apri l'indirizzo dell'app, premi **Crea account** e registrati.
2. Conferma l'email dal link ricevuto, poi accedi.
3. **Il primo account registrato diventa automaticamente amministratore.** Fallo prima di condividere il link con il gruppo.
4. Condividi il link nel gruppo WhatsApp: chi si registra resta "in attesa" finché non lo approvi da **Gestione → Utenti**.

Se per errore il primo account non è il tuo, in Supabase → SQL Editor esegui (sostituendo l'email):
```sql
update public.profiles set role = 'admin', approved = true where email = 'tua@email.it';
```

## 7. Backup

- Dall'app: **Gestione → Scarica backup completo (JSON)**. Consigliato una volta al mese, conservandolo ad esempio su Google Drive.
- Backup completo del database da terminale (richiede la password del passo 1.2 e PostgreSQL installato):
  ```bash
  pg_dump "postgresql://postgres:<PASSWORD>@db.<ID-PROGETTO>.supabase.co:5432/postgres" --no-owner -n public -f backup.sql
  ```
- Il piano gratuito di Supabase non garantisce backup automatici; il piano Pro li include ogni giorno.
- Il piano gratuito mette in pausa i progetti inattivi per circa una settimana: con le partite settimanali non dovrebbe succedere, ma se accade basta riattivarlo dalla dashboard di Supabase (i dati restano).

## 8. Sviluppo in locale (per chi modifica il codice)

Requisiti: Node.js 22 o successivo.
```bash
npm install
cp .env.example .env.local   # e inserisci URL e chiave del progetto Supabase
npm run dev                  # http://localhost:3000
```

Controlli automatici:
```bash
npm run typecheck   # tipi TypeScript
npm run lint        # qualità del codice
npm test            # test unitari (regole di inserimento partita, classifiche, date)
npm run test:db     # test del database: richiede PostgreSQL 15+ locale
npm run test:e2e    # test completi nel browser: richiede PostgreSQL locale e Google Chrome
```
I test usano un database locale usa-e-getta con dati fittizi: non toccano mai il database reale.

## 9. Aggiornare l'icona o le splash screen

Il logo è disegnato in `scripts/generate-icons.mjs`. Dopo una modifica:
```bash
node scripts/generate-icons.mjs
```
