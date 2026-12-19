"use strict";
// Lekken F1-F3 uit de beveiligingsscan: een gekoppelde client kan tekst in
// zijn eigen gegevens opslaan die bij de trainer als HTML werd uitgevoerd.
// Deze test draait de echte render-functies uit app.bundle.js met een
// kwaadaardige client en controleert dat er geen HTML-tag doorheen komt.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const bundle = fs.readFileSync(path.join(__dirname, "..", "..", "app.bundle.js"), "utf8");

function fnSource(name) {
  const start = bundle.indexOf(`\nfunction ${name}(`);
  assert.ok(start >= 0, `functie ${name} niet gevonden`);
  let i = bundle.indexOf("{", start);
  let depth = 0;
  for (; i < bundle.length; i += 1) {
    const ch = bundle[i];
    if (ch === "{") depth += 1;
    else if (ch === "}") {
      depth -= 1;
      if (depth === 0) return bundle.slice(start, i + 1);
    }
  }
  throw new Error(`einde van ${name} niet gevonden`);
}

const EVIL = '<img src=x onerror="alert(1)">';

function evilClient() {
  return {
    id: "c1",
    name: EVIL,
    email: EVIL,
    goal: EVIL,
    registered: true,
    profile: { phone: EVIL, city: "Utrecht", package: "" },
    goals: { steps: 8000, sleep: 8, kcalTraining: EVIL, kcalRest: EVIL },
    appointments: [{ date: EVIL, time: EVIL }],
    foodLog: [{ logType: "nutrition-log", date: "2026-12-19", mealType: "lunch", name: EVIL, note: EVIL, status: EVIL, unit: EVIL }]
  };
}

function makeContext(clients, role) {
  const written = {};
  const element = (sel) =>
    new Proxy(
      { value: "all", style: {}, elements: {}, classList: { add() {}, remove() {}, toggle() {} } },
      {
        get(target, key) {
          if (key in target) return target[key];
          if (typeof key === "string" && /^(querySelector|querySelectorAll|addEventListener|setAttribute|toggleAttribute|closest)$/.test(key)) {
            return () => (key === "querySelectorAll" ? [] : null);
          }
          return undefined;
        },
        set(target, key, val) {
          target[key] = val;
          if (key === "innerHTML") written[sel] = val;
          return true;
        }
      }
    );
  const els = {};
  const ctx = {
    state: { clients, ui: { selectedClientId: "c1" } },
    written,
    $: (sel) => (els[sel] ||= element(sel)),
    client: () => clients[0],
    isTrainer: () => role === "trainer",
    todayISO: () => "2026-12-19",
    weekArray: () => [],
    weekWater: () => 0,
    nextAppointment: (c) => c.appointments[0],
    statusClass: () => "ok",
    statusText: () => "ok",
    clientPackageLabel: () => "",
    formatLongDutchDate: (d) => d,
    sumFoodEntries: () => ({ kcal: 0, protein: 0, carbs: 0, fat: 0 }),
    mealTypeLabel: (m) => m
  };
  vm.createContext(ctx);
  for (const name of ["escapeHTML", "number", "fmt", "average", "renderClients", "renderFoodLogCards"]) {
    vm.runInContext(fnSource(name), ctx);
  }
  // Alleen het ledentabel-deel van het trainersdashboard: vanaf het filter tot de tabel.
  const dash = fnSource("renderTrainerDashboard");
  const from = dash.indexOf('const filter = $("#memberFilter").value;');
  const to = dash.indexOf("return selected;");
  assert.ok(from > 0 && to > from, "ledentabel-blok niet gevonden");
  vm.runInContext(`function renderMemberTable(){ const selected = client();\n${dash.slice(from, to)}}`, ctx);
  return ctx;
}

function assertNoTag(html, where) {
  assert.ok(typeof html === "string" && html.length > 0, `${where}: niets getekend`);
  assert.equal(/<img/i.test(html), false, `${where} laat een <img>-tag van de client door`);
}

test("F1: ledentabel van de trainer toont naam, e-mail, doel en afspraak als tekst", () => {
  const ctx = makeContext([evilClient()], "trainer");
  vm.runInContext("renderMemberTable()", ctx);
  assertNoTag(ctx.written["#memberTable"], "ledentabel");
  assert.match(ctx.written["#memberTable"], /&lt;img/);
});

test("F2: clientkaarten tonen naam, e-mail, telefoon en doel als tekst", () => {
  const ctx = makeContext([evilClient()], "trainer");
  vm.runInContext("renderClients()", ctx);
  assertNoTag(ctx.written["#clientCards"], "clientkaarten");
});

test("F3: eetdagboek toont naam, notitie, status en eenheid als tekst", () => {
  const ctx = makeContext([evilClient()], "trainer");
  const c = ctx.state.clients[0];
  const html = vm.runInContext("renderFoodLogCards", ctx)(c, c.foodLog);
  assertNoTag(html, "eetdagboek");
});

test("keuzelijsten met clientnamen zetten de naam niet als HTML neer", () => {
  // Alle <option>-lijsten met clientnamen gebruiken escapeHTML(item.name).
  const raw = bundle.match(/<option value="\$\{item\.id\}"[^`]*>\$\{item\.name\}/g) || [];
  assert.deepEqual(raw, []);
});

test("notitieveld in de voedingsweek zet de notitie niet als HTML neer", () => {
  assert.equal(bundle.includes('rows="2" placeholder="Opmerking">${entry.note || ""}</textarea>'), false);
});
