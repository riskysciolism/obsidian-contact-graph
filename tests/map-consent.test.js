const test = require("node:test");
const assert = require("node:assert/strict");
const { loadPlugin } = require("./helpers/env");

function box() {
  return document.createElement("div");
}

test("Karte ist standardmäßig aus und fragt nicht ab", async () => {
  const { plugin } = loadPlugin();
  plugin.settings.mapEnabled = false;

  let calls = 0;
  global.fetch = async () => { calls++; return { json: async () => [] }; };

  const el = box();
  await plugin.renderAddress(el, "Lettengasse 7, 69493 Hirschberg");

  assert.equal(calls, 0, "ohne Zustimmung darf nichts gesendet werden");
  assert.ok(el.querySelector(".cg-map-consent"), "statt der Karte steht der Hinweis");
  assert.ok(el.querySelector(".cg-map-consent-btn"), "mit Knopf zum Erlauben");
  assert.equal(el.querySelector("iframe"), null);
});

test("Zustimmen im Abschnitt schaltet die Karte frei", async () => {
  const { plugin } = loadPlugin();
  plugin.settings.mapEnabled = false;
  global.fetch = async () => ({ json: async () => [{ lat: "49.5", lon: "8.6" }] });

  const el = box();
  await plugin.renderAddress(el, "Irgendwo 1, 12345 Stadt");
  const btn = el.querySelector(".cg-map-consent-btn");
  assert.ok(btn);
  btn.click();
  assert.equal(plugin.settings.mapEnabled, true, "Klick setzt die Einstellung");
});

test("Mit Zustimmung wird geokodiert und die Karte eingebettet", async () => {
  const { plugin } = loadPlugin();
  plugin.settings.mapEnabled = true;

  const urls = [];
  global.fetch = async (url) => {
    urls.push(url);
    return { json: async () => [{ lat: "49.5", lon: "8.6" }] };
  };

  const el = box();
  await plugin.renderAddress(el, "Irgendwo 1, 12345 Stadt");

  assert.equal(urls.length, 1, "genau eine Abfrage");
  assert.match(urls[0], /nominatim\.openstreetmap\.org/);
  assert.ok(el.querySelector("iframe"), "Karte ist eingebettet");
  assert.equal(el.querySelector(".cg-map-consent"), null);
});

test("Ohne Treffer bleibt es bei einer Meldung, kein iframe", async () => {
  const { plugin } = loadPlugin();
  plugin.settings.mapEnabled = true;
  global.fetch = async () => ({ json: async () => [] });

  const el = box();
  await plugin.renderAddress(el, "Nirgendwo");
  assert.equal(el.querySelector("iframe"), null);
  assert.match(el.textContent, /Keine Koordinaten/);
});
