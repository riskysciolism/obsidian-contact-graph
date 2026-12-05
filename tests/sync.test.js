const test = require("node:test");
const assert = require("node:assert/strict");
const { loadPlugin, CONTACT_FOLDER, parseFrontmatter } = require("./helpers/env");

test("Vervollständigung ergänzt auch Arbeits-Gegenrichtungen", () => {
  const { plugin } = loadPlugin();
  const plan = plugin.planCompletion().filter((p) => p.kind === "relation");
  const kai = plan.find((p) => p.name === "Kai Kollege" && p.field === "work");
  assert.ok(kai, "Kai Kollege sollte die Gegenrichtung work bekommen");
  assert.ok(kai.add.includes("Ich Selbst"));
});

test("syncRelations schreibt die Gegenrichtung in die Zielnotiz", async () => {
  const { plugin, vault } = loadPlugin();
  const added = await plugin.syncRelations("Ich Selbst");
  assert.ok(added > 0, "syncRelations sollte Gegenrichtungen ergänzen");
  const kai = parseFrontmatter(vault.files.get(`${CONTACT_FOLDER}/Kai Kollege.md`));
  assert.ok(kai.work && kai.work.includes("[[Ich Selbst]]"), "work fehlt bei Kai Kollege");
});

test("syncRelations ist idempotent", async () => {
  const { plugin } = loadPlugin();
  await plugin.syncRelations("Ich Selbst");
  plugin.refresh();
  const second = await plugin.syncRelations("Ich Selbst");
  assert.equal(second, 0, "zweiter Lauf sollte nichts mehr ergänzen");
});

test("Konflikte zwischen Beziehungsgruppen werden als Warnung gemeldet", () => {
  const A = `---
type: contact
first_name: Andre
last_name: Test
partner:
  - "[[Stefan Test]]"
work:
  - "[[Stefan Test]]"
---

\`\`\`contact-card
\`\`\`
`;
  const S = `---
type: contact
first_name: Stefan
last_name: Test
---

\`\`\`contact-card
\`\`\`
`;
  const { plugin } = loadPlugin({
    files: new Map([
      [`${CONTACT_FOLDER}/Andre Test.md`, A],
      [`${CONTACT_FOLDER}/Stefan Test.md`, S],
    ]),
  });
  const conflicts = plugin.planCompletion().filter((p) => p.kind === "conflict");
  assert.equal(conflicts.length, 1, "ein Konflikt erwartet");
  assert.equal(conflicts[0].action, "warn");
  assert.deepEqual(conflicts[0].groups, ["family", "work"]);
  assert.equal(conflicts[0].name, "Andre Test");
  assert.equal(conflicts[0].other, "Stefan Test");
});

test("Eine einzige Gruppe ist kein Konflikt", () => {
  const { plugin } = loadPlugin();
  const conflicts = plugin.planCompletion().filter((p) => p.kind === "conflict");
  assert.deepEqual(conflicts, [], `unerwartete Konflikte: ${JSON.stringify(conflicts)}`);
});

test("Knotenrolle folgt dem übergebenen Primärtyp statt dem ersten Pfad", () => {
  const A = `---
type: contact
partner:
  - "[[Stefan Test]]"
work:
  - "[[Stefan Test]]"
---

\`\`\`contact-card
\`\`\`
`;
  const S = `---
type: contact
gender: m
---

\`\`\`contact-card
\`\`\`
`;
  const { plugin } = loadPlugin({
    files: new Map([
      [`${CONTACT_FOLDER}/Andre Test.md`, A],
      [`${CONTACT_FOLDER}/Stefan Test.md`, S],
    ]),
  });
  const { notes, rel } = plugin.buildGraph();
  const { found } = plugin.walk(rel, notes, "Andre Test", 2, false);
  const info = found.get("Stefan Test");
  assert.equal(plugin.roleFor("Stefan Test", info, notes, "Andre Test", "work"), "Kollege");
  assert.equal(plugin.roleFor("Stefan Test", info, notes, "Andre Test", "partner"), "Partner");
});
