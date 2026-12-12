# Test (Fase 5)

Tre livelli di test automatici, tutti eseguibili in locale con dati **fittizi** su un database usa-e-getta.

| Comando | Cosa verifica | Esito |
|---|---|---|
| `npm test` | 23 test unitari: regole della procedura "nuova partita" (risultato/gol, doppioni, marcatore assente o nella squadra sbagliata, autogol, cambio portiere, voti validi, pulizia dopo cambio formazione), classifiche (pari merito, minimo presenze, portieri), Scarpa d'Oro, calendario, formattazione | ✅ tutti superati |
| `npm run test:db` | Migrazioni applicate a PostgreSQL 16 + test SQL: primo utente admin, utenti in attesa senza accesso, protezione ruoli e ultimo admin, permessi RLS per membro/pagellista/admin, inserimento e modifica partita senza duplicazioni, cambio squadra, ospiti, bozze escluse dalle statistiche, controlli di coerenza, medie voto e gol, statistiche per stagione e All Time, squadre, pagelle e loro chiusura, giocatore con storico non cancellabile, votazioni anonime (un voto a testa, risultati solo a chiusura, voti illeggibili anche dall'admin), stagioni sovrapposte rifiutate, registro modifiche | ✅ tutti superati |
| `npm run test:e2e` | L'app vera, compilata per la produzione, usata in Chrome con viewport **iPhone 13**, **Pixel 7 (Android)** e **desktop**, collegata al database tramite un finto server Supabase che applica le stesse regole RLS | ✅ 13 scenari superati |

## Scenari end-to-end
1. Il primo account diventa amministratore
2. Creazione stagione (e rifiuto di una stagione sovrapposta)
3. Nomi delle squadre
4. Anagrafica di 10 giocatori (e rifiuto di un doppione)
5. Registrazione completa di una partita con la procedura guidata: presenti, ospite aggiunto al volo, squadre, 3-2 con assist, autogol, gol non attribuito, cambio portiere con gol subiti divisi, pagelle
6. Statistiche e classifiche aggiornate (bilancio squadre, marcatori, portieri, autogol, scheda giocatore, migliore della settimana in Home)
7. Modifica della partita: nessuna duplicazione, statistiche ricalcolate
8. Cambio formazione tra una partita e l'altra (squadre proposte dall'ultima partita) e salvataggio in bozza esclusa dalle statistiche
9. Partita incoerente non confermabile
10. Nuovo utente in attesa su Android, approvazione dell'admin, nessun accesso alla Gestione per i membri
11. Votazione anonima: voto di admin e membro, risultati nascosti fino alla chiusura, chiusura anticipata, proclamazione del vincitore, Scarpa d'Oro automatica
12. Chiusura delle pagelle
13. Vista desktop, manifest PWA, service worker, splash screen iOS

## Cosa non è stato possibile verificare da qui
- **iPhone e Android fisici**: i test usano Chrome con le dimensioni e il comportamento touch di iPhone 13 e Pixel 7. L'installazione sulla schermata Home e le splash screen vanno provate sui telefoni veri dopo la pubblicazione (vedi `docs/INSTALLA-APP.md`). In particolare Safari su iPhone non è stato provato direttamente.
- **Supabase reale**: i test usano PostgreSQL locale con le stesse migrazioni e un finto server che imita Supabase. Il primo collaudo sul progetto Supabase vero (registrazione con email di conferma, recupero password, caricamento foto) va fatto dopo l'installazione.
- **Sincronizzazione tra dispositivi**: l'app non tiene dati sul telefono (il service worker conserva solo grafica), quindi due dispositivi leggono sempre lo stesso database; nei test due sessioni diverse (admin e membro) hanno visto e modificato gli stessi dati.

## Collaudo consigliato dopo la pubblicazione (10 minuti)
1. Registra il tuo account (diventi admin) e conferma l'email.
2. Da un secondo telefono (meglio se Android, se il primo è iPhone) registra un altro account e approvalo.
3. Installa l'app su entrambi i telefoni.
4. Inserisci 2-3 giocatori veri e una partita di prova; controlla che compaia sull'altro telefono.
5. Elimina la partita di prova (Partite → partita → Elimina) prima di iniziare l'archivio vero.
