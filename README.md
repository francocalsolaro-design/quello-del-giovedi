# Quelli del Giovedì

App installabile (PWA) per il calcetto del giovedì: archivio partite, formazioni, marcatori, assist, autogol, portieri, pagelle, statistiche e classifiche, stagioni, votazioni anonime per i premi di fine stagione. Funziona su iPhone, Android, tablet e computer.

**Stack**: Next.js 16 (App Router, React 19, TypeScript) · Tailwind CSS 4 · Supabase (PostgreSQL, Auth, Storage, Row Level Security) · hosting Vercel.

## Documentazione
- [Progettazione tecnica](docs/ARCHITETTURA.md): architettura, database, permessi, schermate, flussi
- [Installazione, configurazione e pubblicazione](docs/INSTALLAZIONE.md)
- [Installare l'app su iPhone e Android](docs/INSTALLA-APP.md)
- [Guida per l'amministratore](docs/GUIDA-ADMIN.md)
- [Test eseguiti e collaudo](docs/TEST.md)

## Struttura delle cartelle
```
supabase/migrations/     schema del database, motore statistico, regole di accesso, storage
src/
  app/
    (auth)/              accesso, registrazione, password dimenticata
    (app)/               area riservata con barra di navigazione
      page.tsx           Home
      partite/           archivio, scheda, nuova/modifica (procedura guidata), pagelle
      giocatori/         anagrafica e schede personali
      classifiche/       classifiche individuali, squadre, confronto stagioni
      premi/             votazioni, risultati, albo d'oro, Scarpa d'Oro
      gestione/          utenti, squadre, stagioni, appuntamento, notizie, registro
      account/           profilo personale e password
    api/backup/          backup JSON (solo admin)
    auth/callback/       link dalle email (conferma, recupero password)
    manifest.ts          manifest PWA
  components/            interfaccia (procedura partita, form, logo, icone…)
  lib/                   accesso ai dati, regole partita, classifiche, formattazione
  proxy.ts               rinnovo sessione e protezione delle pagine
public/                  service worker, icone, splash screen iOS
scripts/                 generazione icone e splash dal logo
tests/
  unit/                  test unitari (Vitest)
  sql/                   test del database (PostgreSQL)
  e2e/                   test nel browser + finto server Supabase per i test
```

## Comandi
```bash
npm run dev        # sviluppo locale
npm run build      # build di produzione
npm run typecheck && npm run lint && npm test
npm run test:db    # richiede PostgreSQL locale
npm run test:e2e   # richiede PostgreSQL locale e Google Chrome
```
