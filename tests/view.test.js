const test = require("node:test");
const assert = require("node:assert/strict");
const { loadPlugin, makeView } = require("./helpers/env");

test("Seitenleiste rendert den Graphen über dieselbe svg-Methode", async () => {
  const { plugin } = loadPlugin();
  const view = makeView(plugin);
  await view.render();
  const svg = view.contentEl.querySelector("svg.cg-svg");
  assert.ok(svg, "kein SVG im Seitenleisten-Graphen");
  assert.ok(view.contentEl.querySelector(".cg-node"), "keine Knoten im Seitenleisten-Graphen");
  assert.ok(view.contentEl.querySelector(".cg-edge"), "keine Kanten im Seitenleisten-Graphen");
});
