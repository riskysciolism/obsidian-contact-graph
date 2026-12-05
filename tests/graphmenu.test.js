const test = require("node:test");
const assert = require("node:assert/strict");
const { loadPlugin, CONTACT_FOLDER, parseFrontmatter } = require("./helpers/env");

function tools(env, center, name) {
  const testApi = require("../main.js").__test;
  const { Menu } = require("obsidian");
  const { notes, rel } = env.plugin.buildGraph();
  const { found, edges } = env.plugin.walk(rel, notes, center, 3, false);
  const menu = new Menu();
  testApi.buildNodeMenu(env.plugin, menu, { center, name, notes, found, edges });
  return menu.items;
}

const byTitle = (items, title) => items.find((i) => i.title === title);
const titles = (items) => items.filter((i) => !i.separator).map((i) => i.title);

const A_ONLY = `---
type: contact
friends:
  - "[[B Test]]"
---
`;
const B_ONLY = `---
type: contact
---
`;

test("Node-Menü: direkter Kontakt erlaubt Bearbeiten und Löschen", () => {
  const env = loadPlugin();
  const items = tools(env, "Ich Selbst", "Kai Kollege");
  const edit = byTitle(items, "Beziehung bearbeiten");
  const del = byTitle(items, "Beziehung löschen");
  const neu = byTitle(items, "Neue Beziehung");
  assert.ok(edit && !edit.disabled, "Bearbeiten sollte aktiv sein");
  assert.ok(del && !del.disabled, "Löschen sollte aktiv sein");
  assert.ok(neu && neu.disabled, "Neu sollte bei direkten ausgegraut sein");
  assert.ok(byTitle(items, "Kontakt bearbeiten"), "Kontakt bearbeiten fehlt");
});

test("Node-Menü: indirekter Kontakt: Bearbeiten/Löschen aus, Neu an", () => {
  const env = loadPlugin();
  const items = tools(env, "Ich Selbst", "Gustav Beispiel");
  assert.equal(byTitle(items, "Beziehung bearbeiten").disabled, true);
  assert.equal(byTitle(items, "Beziehung löschen").disabled, true);
  assert.equal(byTitle(items, "Neue Beziehung").disabled, false);
});

test("Node-Menü: Ghost bietet Kontakt anlegen statt bearbeiten", () => {
  const JAN = `---
type: contact
children:
  - "[[Lotta Blank]]"
---
`;
  const env = loadPlugin({
    files: new Map([[`${CONTACT_FOLDER}/Jan Test.md`, JAN]]),
  });
  const items = tools(env, "Jan Test", "Lotta Blank");
  assert.ok(byTitle(items, "Kontakt anlegen"), "Kontakt anlegen fehlt");
  assert.equal(byTitle(items, "Kontakt bearbeiten"), undefined);
});

test("Beziehung löschen entfernt beide Seiten", async () => {
  const env = loadPlugin({
    files: new Map([
      [`${CONTACT_FOLDER}/A Test.md`, A_ONLY],
      [`${CONTACT_FOLDER}/B Test.md`, B_ONLY],
    ]),
  });
  const del = byTitle(tools(env, "A Test", "B Test"), "Beziehung löschen");
  assert.ok(del && !del.disabled, "Löschen sollte aktiv sein");
  await del.onClickCb();
  const a = parseFrontmatter(env.vault.files.get(`${CONTACT_FOLDER}/A Test.md`));
  const b = parseFrontmatter(env.vault.files.get(`${CONTACT_FOLDER}/B Test.md`));
  assert.equal(a.friends, undefined, "friends bei A sollte weg sein");
  assert.equal(b.friends, undefined, "friends bei B sollte weg sein");
});

test("Beziehung bearbeiten ändert den Typ", async () => {
  const env = loadPlugin({
    files: new Map([
      [`${CONTACT_FOLDER}/A Test.md`, A_ONLY],
      [`${CONTACT_FOLDER}/B Test.md`, B_ONLY],
    ]),
  });
  const edit = byTitle(tools(env, "A Test", "B Test"), "Beziehung bearbeiten");
  assert.ok(edit && edit.submenu, "Typ-Untermenü fehlt");
  const colleague = byTitle(edit.submenu.items, "Kollege");
  assert.ok(colleague, "Typ Kollege fehlt im Untermenü");
  await colleague.onClickCb();
  const a = parseFrontmatter(env.vault.files.get(`${CONTACT_FOLDER}/A Test.md`));
  assert.equal(a.friends, undefined, "alte friends-Beziehung sollte weg sein");
  assert.ok(a.work && a.work.includes("[[B Test]]"), "work-Beziehung fehlt bei A");
});

test("Selbst-Beziehung bearbeiten setzt relation des Gegenübers", async () => {
  const SELF = `---
type: contact
first_name: Ich
last_name: Selbst
---
`;
  const X = `---
type: contact
relation: friend
---
`;
  const env = loadPlugin({
    settings: { selfNote: "Ich Selbst" },
    files: new Map([
      [`${CONTACT_FOLDER}/Ich Selbst.md`, SELF],
      [`${CONTACT_FOLDER}/X Test.md`, X],
    ]),
  });
  const edit = byTitle(tools(env, "Ich Selbst", "X Test"), "Beziehung bearbeiten");
  assert.ok(edit && !edit.disabled, "Bearbeiten sollte aktiv sein");
  const colleague = byTitle(edit.submenu.items, "Kollege");
  assert.ok(colleague, "Typ Kollege fehlt");
  await colleague.onClickCb();
  const fm = parseFrontmatter(env.vault.files.get(`${CONTACT_FOLDER}/X Test.md`));
  assert.equal(fm.relation, "colleague");
});

test("Leerraum-Menü bietet neue Beziehung und neu laden", () => {
  const env = loadPlugin();
  const testApi = require("../main.js").__test;
  const { Menu } = require("obsidian");
  const menu = new Menu();
  testApi.buildEmptyMenu(env.plugin, menu, { center: "Ich Selbst" });
  const labels = titles(menu.items);
  assert.ok(labels.includes("Neue Beziehung"));
  assert.ok(labels.includes("Graph neu laden"));
});
