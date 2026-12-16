// Test end-to-end della pagina Rivalità. Gira dopo scenario.mjs e ne riusa i dati
// (partita #1: Leoni 3-2 Tigri, Test1-5 nei Leoni, Test6-10 nelle Tigri). Dati FITTIZI.
import { chromium, devices } from "playwright";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";

const BASE = process.env.BASE_URL ?? "http://localhost:3100";
const SHOTS = process.env.SHOTS_DIR ?? "/tmp/shots";
const CHROME = process.env.CHROME_PATH ?? "/usr/bin/google-chrome";
await mkdir(SHOTS, { recursive: true });

const browser = await chromium.launch({ executablePath: CHROME });
const ctx = await browser.newContext({ ...devices["iPhone 13"], locale: "it-IT", timezoneId: "Europe/Rome" });
const page = await ctx.newPage();
page.on("pageerror", (e) => console.log("  [errore pagina]", e.message));
const text = async () => (await page.locator("main").innerText()).replace(/\s+/g, " ");
const has = (t, s) => assert.ok(t.toLowerCase().includes(s.toLowerCase()), `manca: «${s}»\nin: ${t}`);
const results = [];
async function step(name, fn) {
  try {
    await fn();
    results.push(`✔ ${name}`);
    console.log(`✔ ${name}`);
  } catch (e) {
    console.log(`✘ ${name}\n${e.stack}`);
    await page.screenshot({ path: `${SHOTS}/errore-rivalita.png` });
    await browser.close();
    process.exit(1);
  }
}

await page.goto(`${BASE}/login`);
await page.fill("#email", "admin@test.local");
await page.fill("#password", "password-di-test");
await page.click("button[type=submit]");
await page.waitForURL(`${BASE}/`);

await step("R1. Elenco delle sfide più frequenti", async () => {
  await page.goto(`${BASE}/giocatori`);
  await page.getByRole("link", { name: "⚔️ Rivalità" }).click();
  await page.waitForURL(/\/giocatori\/rivalita$/);
  const t = await text();
  has(t, "Le sfide più frequenti");
  has(t, "1-0 1 sfida");
  await page.screenshot({ path: `${SHOTS}/r1-rivalita-elenco.png` });
});

await step("R2. Testa a testa tra avversari con sfottò", async () => {
  await page.goto(`${BASE}/giocatori`);
  await page.getByRole("link", { name: /Test1 P\. Test1 Prova/ }).click();
  await page.getByRole("link", { name: "⚔️ Sfida un rivale" }).click();
  await page.locator("select[name=b]").selectOption({ label: "Test6 P." });
  await page.getByRole("button", { name: "Sfida" }).click();
  await page.waitForURL(/b=/);
  const t = await text();
  has(t, "1-0 1 sfida · 0 pari");
  has(t, "Testa a testa tirato, ma per ora comanda Test1 P.: 1 vittoria a 0.");
  has(t, "Test6 P. contro Test1 P. ha segnato anche un autogol");
  has(t, "In pagella non c'è storia: Test1 P. 8,5 di media, Test6 P. 4,5.");
  has(t, "Mai insieme nella stessa squadra");
  has(t, "Test1 P. 3-2 Test6 P.");
  await page.screenshot({ path: `${SHOTS}/r2-rivalita-avversari.png`, fullPage: true });
  // invertendo i giocatori i numeri si girano
  const before = page.url();
  await page.getByRole("link", { name: "Inverti i giocatori" }).click();
  await page.waitForURL((u) => u.href !== before);
  has(await text(), "0-1 1 sfida");
});

await step("R3. Compagni di squadra: assist tra loro", async () => {
  await page.goto(`${BASE}/giocatori/rivalita`);
  await page.locator("select[name=a]").selectOption({ label: "Test1 P." });
  await page.locator("select[name=b]").selectOption({ label: "Test2 P." });
  await page.getByRole("button", { name: "Sfida" }).click();
  await page.waitForURL(/b=/);
  const t = await text();
  has(t, "mai affrontati: sempre nella stessa squadra");
  has(t, "Eppure Test2 P. ha servito un assist a Test1 P.");
  has(t, "1 partite 1-0-0 V-N-S 1 assist tra loro");
  await page.screenshot({ path: `${SHOTS}/r3-rivalita-compagni.png`, fullPage: true });
});

await browser.close();
console.log("\n" + results.join("\n"));
