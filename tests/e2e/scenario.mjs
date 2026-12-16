// Test end-to-end: usa l'app vera in un browser (Chrome) come farebbe un utente.
// Richiede: database e2e pronto, fake-supabase avviato, app su BASE_URL.
// Dati FITTIZI, solo per test. Uso: node tests/e2e/scenario.mjs
import { chromium, devices } from "playwright";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import sharp from "sharp";

const BASE = process.env.BASE_URL ?? "http://localhost:3100";
const SHOTS = process.env.SHOTS_DIR ?? "/tmp/shots";
const CHROME = process.env.CHROME_PATH ?? "/usr/bin/google-chrome";
await mkdir(SHOTS, { recursive: true });

const browser = await chromium.launch({ executablePath: CHROME });
const results = [];
async function step(name, fn) {
  const t = Date.now();
  try {
    await fn();
    results.push(`✔ ${name} (${Date.now() - t} ms)`);
    console.log(`✔ ${name}`);
  } catch (e) {
    results.push(`✘ ${name}: ${e.message}`);
    console.log(`✘ ${name}\n${e.stack}`);
    await browser.close();
    process.exit(1);
  }
}
async function newPhone(device = "iPhone 13") {
  const ctx = await browser.newContext({ ...devices[device], locale: "it-IT", timezoneId: "Europe/Rome" });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => console.log("  [errore pagina]", e.message));
  page.on("console", (m) => m.type() === "error" && console.log("  [console]", m.text()));
  page.on("requestfailed", (r) => console.log("  [richiesta fallita]", r.url(), r.failure()?.errorText));
  return page;
}
const shot = (page, name) => page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: false });
const match = (t, re, msg) => assert.match(t, new RegExp(re.source, "i"), msg);
const noMatch = (t, re, msg) => assert.doesNotMatch(t, new RegExp(re.source, "i"), msg);
// Attende che la schermata di caricamento sia sparita prima di leggere la pagina.
const settled = async (page) => {
  await page.waitForLoadState("load");
  await page.locator('[aria-busy="true"]').first().waitFor({ state: "detached", timeout: 15000 }).catch(() => {});
};
const text = async (page) => {
  await settled(page);
  return (await page.locator("main").innerText()).replace(/\s+/g, " ");
};

async function signUp(page, name, email) {
  await page.goto(`${BASE}/registrati`);
  await page.fill("#display_name", name);
  await page.fill("#email", email);
  await page.fill("#password", "password-di-test");
  await page.click("button[type=submit]");
  await page.waitForURL((u) => !u.pathname.startsWith("/registrati"), { timeout: 15000 });
}

const admin = await newPhone("iPhone 13");
const PLAYERS = Array.from({ length: 10 }, (_, i) => ({ first: `Test${i + 1}`, last: "Prova" }));
const P = (i) => `Test${i} P.`; // nome visualizzato

await step("1. Il primo account diventa amministratore", async () => {
  await signUp(admin, "Admin Test", "admin@test.local");
  assert.equal(new URL(admin.url()).pathname, "/");
  await admin.getByRole("link", { name: "Gestione" }).waitFor({ state: "visible", timeout: 10000 });
  await shot(admin, "01-home-vuota");
});

await step("2. Creazione stagione", async () => {
  await admin.goto(`${BASE}/gestione/stagioni`);
  await admin.fill("input[name=name]", "2026/27");
  await admin.fill("input[name=start_date]", "2026-09-01");
  await admin.fill("input[name=end_date]", "2027-06-30");
  await admin.getByRole("button", { name: "Crea stagione" }).click();
  await admin.getByText("Stagione creata").waitFor();
  // stagione sovrapposta rifiutata con messaggio chiaro
  await admin.fill("input[name=name]", "Doppia");
  await admin.fill("input[name=start_date]", "2027-01-01");
  await admin.fill("input[name=end_date]", "2027-12-31");
  await admin.getByRole("button", { name: "Crea stagione" }).click();
  await admin.getByText("si sovrappongono").waitFor();
});

await step("3. Nomi delle squadre", async () => {
  await admin.goto(`${BASE}/gestione/squadre`);
  await admin.fill("input[name=name_A]", "Leoni");
  await admin.fill("input[name=name_B]", "Tigri");
  await admin.getByRole("button", { name: "Salva squadre" }).click();
  await admin.getByText("Squadre aggiornate").waitFor();
});

await step("4. Anagrafica: 10 giocatori", async () => {
  for (const [i, p] of PLAYERS.entries()) {
    await admin.goto(`${BASE}/giocatori/nuovo`);
    await admin.fill("#first_name", p.first);
    await admin.fill("#last_name", p.last);
    if (i === 0) {
      // Foto (immagine generata al momento, 1200x900)
      const png = await sharp({ create: { width: 1200, height: 900, channels: 3, background: "#3b82f6" } }).png().toBuffer();
      await admin.locator('input[type="file"]').setInputFiles({ name: "foto.png", mimeType: "image/png", buffer: png });
      await admin.getByText("Cambia foto").waitFor();
    }
    await admin.getByRole("button", { name: "Crea giocatore" }).click();
    await admin.waitForURL(/\/giocatori\/[0-9a-f-]{36}$/);
  }
  await admin.goto(`${BASE}/giocatori`);
  match(await text(admin), /10 in anagrafica/);
  // Miniatura della foto: indirizzo stabile, WebP leggero, tenuta in memoria dal telefono
  const src = await admin.locator('img[src^="/api/foto/"]').first().getAttribute("src");
  assert.ok(src, "la foto compare nell'elenco giocatori");
  const photo = await admin.request.get(`${BASE}${src}`);
  assert.equal(photo.status(), 200);
  assert.equal(photo.headers()["content-type"], "image/webp");
  match(photo.headers()["cache-control"], /immutable/);
  assert.ok((await photo.body()).length < 30_000, "miniatura leggera");
  // doppione rifiutato
  await admin.goto(`${BASE}/giocatori/nuovo`);
  await admin.fill("#first_name", "test1");
  await admin.fill("#last_name", "prova");
  await admin.getByRole("button", { name: "Crea giocatore" }).click();
  await admin.getByText("Esiste già un giocatore").waitFor();
  await shot(admin, "02-giocatori");
});

let matchUrl = "";
await step("5. Registrazione partita completa con la procedura guidata", async () => {
  await admin.goto(`${BASE}/partite/nuova`);
  await admin.locator("[data-ready]").waitFor();
  await admin.fill("#played_on", "2026-12-10");
  await admin.getByRole("button", { name: "Avanti" }).click();
  // Presenti: 10 giocatori + 1 ospite aggiunto al volo
  for (let i = 1; i <= 10; i++) await admin.getByRole("button", { name: new RegExp(`^${P(i)}`) }).click();
  await admin.getByRole("button", { name: "Aggiungi giocatore o ospite" }).click();
  await admin.getByPlaceholder("Nome *").fill("Ospite");
  await admin.getByPlaceholder("Cognome").fill("Occasionale");
  await admin.getByRole("button", { name: "Aggiungi", exact: true }).click();
  await admin.getByText("Ospite O.").waitFor();
  await shot(admin, "03-presenti");
  await admin.getByRole("button", { name: "Avanti" }).click();
  // Squadre: 1-5 Leoni, 6-10 + ospite Tigri
  const assign = async (label, team) =>
    admin.locator("li", { hasText: label }).getByRole("button", { name: team }).click();
  for (let i = 1; i <= 5; i++) await assign(P(i), "Leoni");
  for (let i = 6; i <= 10; i++) await assign(P(i), "Tigri");
  await assign("Ospite O.", "Tigri");
  await shot(admin, "04-squadre");
  await admin.getByRole("button", { name: "Avanti" }).click();
  // Risultato 3-2
  for (let i = 0; i < 3; i++) await admin.getByRole("button", { name: "Gol Leoni: più uno" }).click();
  for (let i = 0; i < 2; i++) await admin.getByRole("button", { name: "Gol Tigri: più uno" }).click();
  const selects = admin.locator("select[aria-label^='Marcatore gol']");
  assert.equal(await selects.count(), 5);
  await selects.nth(0).selectOption({ label: P(1) });
  await admin.locator("select[aria-label='Assist gol 1']").first().selectOption({ label: `Assist ${P(2)}` });
  await selects.nth(1).selectOption({ label: P(1) });
  await selects.nth(2).selectOption({ label: `Autogol ${P(6)}` });
  await selects.nth(3).selectOption({ label: P(7) });
  // quinto gol (Tigri) lasciato senza marcatore
  await shot(admin, "05-gol");
  await admin.getByRole("button", { name: "Avanti" }).click();
  // Portieri: Leoni cambio portiere (1+1), Tigri un portiere (3 automatici)
  await admin.getByRole("button", { name: "Aggiungi portiere" }).first().click();
  await admin.locator("select[aria-label='Portiere Leoni turno 1']").selectOption({ label: P(3) });
  await admin.getByRole("button", { name: "Cambio portiere (nuovo turno)" }).click();
  await admin.locator("select[aria-label='Portiere Leoni turno 2']").selectOption({ label: P(4) });
  const conceded = admin.locator("label:has-text('Gol subiti') input");
  await conceded.nth(0).fill("1");
  await conceded.nth(1).fill("1");
  await admin.getByRole("button", { name: "Aggiungi portiere" }).click();
  await admin.locator("select[aria-label='Portiere Tigri turno 1']").selectOption({ label: P(8) });
  assert.equal(await conceded.nth(2).inputValue(), "3");
  await shot(admin, "06-portieri");
  await admin.getByRole("button", { name: "Avanti" }).click();
  // Pagelle
  await admin.locator(`select[aria-label='Voto ${P(1)}']`).selectOption("8.5");
  await admin.locator(`input[aria-label='Commento ${P(1)}']`).fill("Doppietta da bomber");
  await admin.locator(`select[aria-label='Voto ${P(2)}']`).selectOption("7");
  await admin.locator(`select[aria-label='Voto ${P(6)}']`).selectOption("4.5");
  await admin.getByRole("button", { name: "Avanti" }).click();
  // Riepilogo: solo avvisi (gol non attribuito, voti mancanti)
  match(await text(admin), /1 gol senza marcatore indicato/);
  await shot(admin, "07-riepilogo");
  await admin.getByRole("button", { name: "Conferma partita" }).click();
  await admin.waitForURL(/\/partite\/[0-9a-f-]{36}$/);
  matchUrl = admin.url();
  const t = await text(admin);
  match(t, /Partita #1/);
  match(t, /3:2/);
  match(t, /Stagione 2026\/27/);
  await shot(admin, "08-scheda-partita");
});

await step("5b. Foto della partita: caricamento, miniatura, sostituzione", async () => {
  await admin.goto(matchUrl);
  await admin.waitForLoadState("networkidle"); // pagina pronta a reagire alla scelta del file
  const big = await sharp({ create: { width: 4000, height: 3000, channels: 3, background: "#16a34a" } }).jpeg().toBuffer();
  await admin.locator('input[type="file"]').setInputFiles({ name: "partita.jpg", mimeType: "image/jpeg", buffer: big });
  await admin.getByText("Cambia foto").waitFor({ timeout: 20000 });
  await admin.locator('img[src^="/api/foto-partita/"]').waitFor();
  const src = await admin.locator('img[alt="Foto della partita"]').getAttribute("src");
  assert.ok(src?.startsWith("/api/foto-partita/"), "dopo il salvataggio la foto arriva dal server");
  const full = await admin.request.get(`${BASE}${src}`);
  assert.equal(full.status(), 200);
  assert.equal(full.headers()["content-type"], "image/webp");
  match(full.headers()["cache-control"], /immutable/);
  const meta = await sharp(await full.body()).metadata();
  assert.equal(meta.width, 1200, "foto intera ridotta a 1200 px");
  await shot(admin, "08b-foto-partita");
  // Elenco partite: miniatura leggera
  await admin.goto(`${BASE}/partite`);
  const mini = await admin.locator('img[src*="f=mini"]').first().getAttribute("src");
  assert.ok(mini, "miniatura nell'elenco partite");
  const thumb = await admin.request.get(`${BASE}${mini}`);
  assert.equal(thumb.status(), 200);
  assert.ok((await thumb.body()).length < 15_000, "miniatura leggera");
  // Sostituzione: cambia l'indirizzo (nuova versione)
  await admin.goto(matchUrl);
  await admin.waitForLoadState("networkidle");
  const png = await sharp({ create: { width: 800, height: 600, channels: 3, background: "#dc2626" } }).png().toBuffer();
  await admin.locator('input[type="file"]').setInputFiles({ name: "altra.png", mimeType: "image/png", buffer: png });
  await admin.waitForFunction(
    (old) => document.querySelector('img[alt="Foto della partita"]')?.getAttribute("src") !== old &&
      document.querySelector('img[alt="Foto della partita"]')?.getAttribute("src")?.startsWith("/api/foto-partita/"),
    src,
    { timeout: 20000 },
  );
  // Rimozione e nuovo caricamento (resta una foto per i controlli successivi)
  await admin.getByRole("button", { name: "Rimuovi foto" }).click();
  await admin.getByRole("button", { name: "Rimuovi", exact: true }).click();
  await admin.getByText("Aggiungi foto della partita").waitFor();
  assert.equal(await admin.locator('img[alt="Foto della partita"]').count(), 0);
  assert.equal((await admin.request.get(`${BASE}${src}`)).status(), 404);
  await admin.locator('input[type="file"]').setInputFiles({ name: "partita.jpg", mimeType: "image/jpeg", buffer: big });
  await admin.getByText("Cambia foto").waitFor({ timeout: 20000 });
});

await step("6. Statistiche e classifiche aggiornate", async () => {
  await admin.goto(`${BASE}/classifiche`);
  let t = await text(admin);
  match(t, /Leoni 1 1 0 0 3 2 \+1/, "bilancio Leoni");
  match(t, new RegExp(`1 ${P(1)} 1 2`), "capocannoniere");
  await shot(admin, "09-classifiche");
  await admin.goto(`${BASE}/classifiche?tipo=goalkeepers`);
  t = await text(admin);
  match(t, new RegExp(`${P(3)} 1 1 1,00`));
  await admin.goto(`${BASE}/classifiche?tipo=own_goals`);
  match(await text(admin), new RegExp(`${P(6)} 1 1`));
  await admin.goto(`${BASE}/giocatori`);
  await admin.getByRole("link", { name: /Test1 P\. Test1 Prova/ }).click();
  await admin.waitForURL(/\/giocatori\/[0-9a-f-]{36}$/);
  t = await text(admin);
  match(t, /Presenze 1 Gol 2 Assist 0 Media gol 2,00 Autogol 0 Media voto 8,50 1 voti/);
  await shot(admin, "10-scheda-giocatore");
  await admin.goto(`${BASE}/`);
  t = await text(admin);
  match(t, /Migliore della settimana/);
  match(t, new RegExp(`${P(1)}.*8,5`));
  await shot(admin, "11-home");
});

await step("7. Modifica partita: nessuna duplicazione, statistiche ricalcolate", async () => {
  await admin.goto(`${matchUrl}/modifica`);
  await admin.locator("[data-ready]").waitFor();
  await admin.getByRole("button", { name: /Risultato/ }).click();
  await admin.locator("select[aria-label^='Marcatore gol']").nth(1).selectOption({ label: P(2) });
  await admin.getByRole("button", { name: /Riepilogo/ }).click();
  await admin.getByRole("button", { name: "Salva modifiche" }).click();
  await admin.waitForURL(matchUrl);
  await admin.goto(`${BASE}/classifiche`);
  const t = await text(admin);
  match(t, new RegExp(`1 ${P(1)} 1 1`));
  match(t, new RegExp(`1 ${P(2)} 1 1`));
  match(t, /Leoni 1 1 0 0 3 2/, "una sola partita, nessun duplicato");
});

await step("8. Cambio formazione tra una partita e l'altra + bozza", async () => {
  await admin.goto(`${BASE}/partite/nuova`);
  await admin.locator("[data-ready]").waitFor();
  await admin.fill("#played_on", "2026-12-17");
  await admin.getByRole("button", { name: "Avanti" }).click();
  await admin.getByRole("button", { name: new RegExp(`^${P(1)}`) }).click();
  await admin.getByRole("button", { name: new RegExp(`^${P(6)}`) }).click();
  await admin.getByRole("button", { name: "Avanti" }).click();
  // proposta automatica dall'ultima partita: P1 Leoni, P6 Tigri → li scambio
  assert.equal(await admin.locator("li", { hasText: P(1) }).getByRole("button", { name: "Leoni" }).getAttribute("aria-pressed"), "true");
  await admin.locator("li", { hasText: P(1) }).getByRole("button", { name: "Tigri" }).click();
  await admin.locator("li", { hasText: P(6) }).getByRole("button", { name: "Leoni" }).click();
  await admin.getByRole("button", { name: "Salva bozza" }).click();
  await admin.waitForURL(/\/partite\/[0-9a-f-]{36}$/);
  match(await text(admin), /bozza/i);
  await admin.goto(`${BASE}/classifiche?tipo=appearances`);
  match(await text(admin), new RegExp(`${P(1)} 1 1`), "la bozza non conta nelle presenze");
  await admin.goto(`${BASE}/partite`);
  match(await text(admin), /Bozze da completare/);
});

await step("9. Controlli: partita incoerente non confermabile", async () => {
  await admin.goto(`${BASE}/partite`);
  await admin.getByText("Bozze da completare").waitFor();
  await admin.locator("a", { hasText: "Bozza" }).first().click();
  await admin.waitForURL(/modifica$/);
  await admin.locator("[data-ready]").waitFor();
  await admin.getByRole("button", { name: /Risultato/ }).click();
  await admin.getByRole("button", { name: "Gol Leoni: più uno" }).click();
  await admin.getByRole("button", { name: /Portieri/ }).click();
  await admin.getByRole("button", { name: "Aggiungi portiere" }).first().click();
  await admin.locator("select[aria-label='Portiere Leoni turno 1']").selectOption({ label: P(6) });
  await admin.getByRole("button", { name: "Cambio portiere (nuovo turno)" }).click();
  // secondo turno senza portiere = errore
  await admin.getByRole("button", { name: /Riepilogo/ }).click();
  match(await text(admin), /Scegli il portiere della squadra A/);
  assert.equal(await admin.getByRole("button", { name: "Conferma partita" }).isDisabled(), true);
  await shot(admin, "12-errori");
});

const member = await newPhone("Pixel 7");
await step("10. Nuovo utente in attesa, approvazione dell'admin", async () => {
  await signUp(member, "Mario Test", "mario@test.local");
  await member.goto(`${BASE}/`);
  await member.waitForURL(/\/attesa$/);
  await shot(member, "13-attesa-android");
  await member.goto(`${BASE}/gestione`);
  await member.waitForURL(/\/attesa$/, { timeout: 10000 }).catch(() => {});
  match(member.url(), /\/attesa$/, "non approvato non entra in gestione");
  await admin.goto(`${BASE}/gestione/utenti`);
  await admin.getByRole("button", { name: "Approva accesso" }).click();
  await admin.getByText("Approva accesso").waitFor({ state: "detached" });
  await member.goto(`${BASE}/`);
  assert.equal(new URL(member.url()).pathname, "/");
  match(await text(member), /Ultima partita/);
  await settled(member);
  assert.equal(await member.getByRole("link", { name: "Gestione" }).count(), 0);
  await member.goto(`${BASE}/gestione`);
  // Con la schermata di caricamento il rinvio alla Home arriva in streaming:
  // si attende l'indirizzo finale e si verifica che la gestione non compaia.
  await member.waitForURL((u) => u.pathname === "/", { timeout: 10000 }).catch(() => {});
  assert.equal(new URL(member.url()).pathname, "/", "un membro non entra in gestione");
  noMatch(await text(member), /Scarica backup/, "un membro non vede la gestione");
  await member.goto(`${BASE}/partite/nuova`);
  await member.waitForURL((u) => u.pathname === "/", { timeout: 10000 }).catch(() => {});
  assert.equal(new URL(member.url()).pathname, "/", "un membro non registra partite");
  await shot(member, "14-home-android");
  // Il membro vede la foto della partita ma non può cambiarla
  await member.goto(matchUrl);
  await member.locator('img[alt="Foto della partita"]').waitFor();
  assert.equal(await member.getByText("Cambia foto").count(), 0, "un membro non cambia la foto");
  assert.equal(await member.locator('input[type="file"]').count(), 0);
});

await step("11. Votazione anonima: un voto a testa, risultati solo a chiusura", async () => {
  await admin.goto(`${BASE}/premi/votazioni/nuova`);
  await admin.getByRole("button", { name: "Apri votazione" }).click();
  await admin.waitForURL(/\/premi\/votazioni\/[0-9a-f-]{36}$/);
  const pollUrl = admin.url();
  await admin.getByRole("radio").first().waitFor();
  await admin.locator("label", { hasText: P(1) }).click();
  await admin.getByRole("button", { name: "Conferma il mio voto" }).click();
  await admin.getByText("Hai già votato").waitFor();
  await member.goto(pollUrl);
  await member.locator("label", { hasText: P(2) }).click();
  await member.getByRole("button", { name: "Conferma il mio voto" }).click();
  await member.getByText("Hai già votato").waitFor();
  noMatch(await text(member), /voti · \d+%/, "risultati nascosti finché aperta");
  await shot(member, "15-votato");
  await admin.goto(pollUrl);
  await admin.getByRole("button", { name: "Chiudi votazione adesso" }).click();
  await admin.getByRole("dialog").getByRole("button", { name: "Chiudi" }).click();
  await admin.getByRole("heading", { name: "Risultati" }).waitFor();
  const t = await text(admin);
  match(t, /1 voti · 50%/);
  await shot(admin, "16-risultati");
  await admin.getByRole("button", { name: "Proclama vincitore" }).first().click();
  await admin.getByRole("dialog").getByRole("button", { name: "Proclama" }).click();
  await admin.getByText("Nell'albo d'oro").waitFor();
  await member.goto(`${BASE}/premi`);
  const m = await text(member);
  match(m, /Albo d'oro/);
  match(m, /Pallone d'Oro/);
  match(m, new RegExp(`2026/27 ${P(1)}, ${P(2)} 1 gol|2026/27 .*1 gol`), "Scarpa d'Oro automatica");
  await shot(member, "17-premi");
});

await step("12. Chiusura pagelle", async () => {
  await admin.goto(matchUrl);
  await admin.getByRole("button", { name: "Chiudi pagelle" }).click();
  await admin.getByRole("dialog").getByRole("button", { name: "Chiudi pagelle" }).click();
  await admin.getByText("Pagelle chiuse").waitFor();
  await admin.goto(`${matchUrl}/pagelle`);
  match(await text(admin), /sono chiuse/);
});

await step("13. Vista computer (desktop) e manifest PWA", async () => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  await page.goto(`${BASE}/login`);
  await page.fill("#email", "admin@test.local");
  await page.fill("#password", "password-di-test");
  await page.click("button[type=submit]");
  await page.waitForURL(`${BASE}/`);
  await page.goto(`${BASE}/classifiche`);
  await shot(page, "18-desktop-classifiche");
  const manifest = await (await page.request.get(`${BASE}/manifest.webmanifest`)).json();
  assert.equal(manifest.display, "standalone");
  assert.equal(manifest.icons.length, 3);
  const sw = await page.request.get(`${BASE}/sw.js`);
  assert.equal(sw.status(), 200);
  const html = await (await page.request.get(`${BASE}/login`)).text();
  match(html, /apple-touch-startup-image/);
  match(html, /apple-mobile-web-app-capable|mobile-web-app-capable/);
});

await browser.close();
console.log("\n" + results.join("\n"));
