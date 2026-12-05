const { ItemView, Notice, TFile } = require("obsidian");
const { VIEW_TYPE, DEFAULT_REL_TYPES, settingsTypeKey } = require("./constants");
const { asList, attachZoom, iconButton } = require("./util");
const { t: tr } = require("./i18n");
const { ghostFrontmatter } = require("./markdown");
const { PresetModal } = require("./modals");

class ContactGraphView extends ItemView {
  constructor(leaf, plugin) {
    super(leaf);
    this.plugin = plugin;
  }

  getViewType() { return VIEW_TYPE; }
  getDisplayText() { return tr("ui.viewTitle"); }
  getIcon() { return "share-2"; }

  async onOpen() {
    this.render();
  }

  async render() {
    const p = this.plugin;
    const container = this.contentEl;
    container.empty();
    container.addClass("cg-root");

    const active = p.app.workspace.getActiveFile();
    const fromFile = active && active.path.startsWith(p.settings.folder + "/") ? active.basename : null;
    const center = this.pinnedCenter || fromFile || p.settings.selfNote;

    const { notes, rel } = p.buildGraph();
    if (!notes[center]) {
      container.createEl("p", { text: `No contact note found for "${center}".`, cls: "cg-hint" });
      return;
    }

    /* Circle filter: family, work, friends … */
    this.circles = this.circles || new Set();
    const circleCount = new Map();
    for (const n of Object.keys(notes)) {
      for (const k of p.circleOf(n, notes)) circleCount.set(k, (circleCount.get(k) || 0) + 1);
    }

    let viewNotes = notes, viewRel = rel;
    if (this.circles.size) {
      const allowed = new Set([center]);
      for (const n of Object.keys(notes)) {
        if (p.circleOf(n, notes).some((k) => this.circles.has(k))) allowed.add(n);
      }
      viewNotes = {};
      for (const n of allowed) if (notes[n]) viewNotes[n] = notes[n];
      viewRel = {};
      for (const n of allowed) {
        if (!rel[n]) continue;
        const entry = {};
        for (const [kind, list] of Object.entries(rel[n])) entry[kind] = list.filter((x) => allowed.has(x));
        viewRel[n] = entry;
      }
    }

    const depth = this.depth || p.settings.defaultDepth;
    const { found, edges } = p.walk(viewRel, viewNotes, center, depth);

    /* Kopfzeile */
    const head = container.createDiv({ cls: "cg-head" });
    head.createEl("div", { text: center, cls: "cg-title" });
    const sub = head.createDiv({ cls: "cg-sub" });
    const ghostCount = [...found.keys()].filter((n) => notes[n] && notes[n].ghost).length;
    sub.setText(`${found.size - 1 - ghostCount} contacts`
      + (ghostCount ? ` · ${ghostCount} placeholder(s)` : "")
      + ` · Depth ${depth}`);

    /* Werkzeugleiste */
    const bar = container.createDiv({ cls: "cg-bar" });

    const depthBtn = (label, d) => {
      const b = bar.createEl("button", { text: label, cls: "cg-btn" + (d === depth ? " on" : "") });
      b.onclick = () => { this.depth = d; this.render(); };
    };
    depthBtn("direct", 1);
    depthBtn("2nd degree", 2);
    depthBtn("3rd degree", 3);

    const toggle = bar.createEl("button", {
      text: p.settings.showPhotos ? "Photos" : "Names",
      cls: "cg-btn on",
    });
    toggle.onclick = async () => {
      p.settings.showPhotos = !p.settings.showPhotos;
      await p.saveData(p.settings);
      this.render();
    };

    /* Presets */
    const presets = p.settings.presets || [];
    if (presets.length) {
      const pick = bar.createEl("select", { cls: "cg-select" });
      pick.createEl("option", { text: "Preset …", value: "" });
      for (const pr of presets) pick.createEl("option", { text: pr.name, value: pr.name });
      pick.onchange = () => {
        if (!pick.value) return;
        this.applyPreset(pick.value);
        pick.value = "";
      };
    }

    const saveBtn = bar.createEl("button", { text: "Save preset", cls: "cg-btn" });
    saveBtn.onclick = () => {
      new PresetModal(p.app, `Preset for ${center}`, async (name) => {
        if (!name) return;
        const preset = {
          name,
          center,
          depth: this.depth || p.settings.defaultDepth,
          mode: this.mode || "relation",
          sel: [...(this.sel || [])],
          photos: !!p.settings.showPhotos,
          types: Object.fromEntries(Object.entries(p.settings.types).map(([k, v]) => [k, v.enabled !== false])),
        };
        p.settings.presets = (p.settings.presets || []).filter((x) => x.name !== name).concat([preset]);
        await p.saveData(p.settings);
        new Notice(`Preset "${name}" saved`);
        this.render();
      }).open();
    };

    const reloadViewBtn = iconButton(bar, "refresh-cw", tr("ui.reloadCard"), null);
    reloadViewBtn.setAttribute("aria-label", "Reload view and notes");
    reloadViewBtn.onclick = () => p.refreshAll();

    const saveBlockBtn = bar.createEl("button", { text: "To note", cls: "cg-btn" });
    saveBlockBtn.setAttribute("aria-label", "Write configuration as code block into the open note");
    saveBlockBtn.onclick = async () => {
      const disabled = Object.entries(p.settings.types).filter(([, v]) => v.enabled === false).map(([k]) => k);
      const path = await p.saveConfigToNote(center, {
        depth, mode: this.mode || "relation", sel: [...(this.sel || [])],
        photos: p.settings.showPhotos, types: disabled,
      });
      if (path) new Notice(`Configuration written to ${path}`);
    };

    const pngBtn = bar.createEl("button", { text: "PNG", cls: "cg-btn" });
    pngBtn.onclick = async () => {
      pngBtn.setText("…");
      try {
        const file = await this.exportPNG(container.querySelector("svg"), center);
        new Notice(`Saved: ${file}`);
      } catch (err) {
        new Notice(`Export failed: ${err.message}`);
      }
      pngBtn.setText("PNG");
    };

    if (center !== p.settings.selfNote) {
      const back = bar.createEl("button", { text: "to me", cls: "cg-btn" });
      back.onclick = () => {
        const f = p.app.vault.getAbstractFileByPath(p.store.path(p.settings.selfNote));
        if (f instanceof TFile) p.app.workspace.getLeaf(false).openFile(f);
      };
    }

    /* Circle chips */
    if (circleCount.size > 1) {
      const circleBar = container.createDiv({ cls: "cg-bar cg-chips" });
      const allBtn = circleBar.createEl("button", {
        text: "all circles",
        cls: "cg-btn" + (this.circles.size === 0 ? " on" : ""),
      });
      allBtn.onclick = () => { this.circles.clear(); this.render(); };
      for (const [k, count] of [...circleCount.entries()].sort((a, b) => b[1] - a[1])) {
        const on = this.circles.has(k);
        const chip = circleBar.createEl("button", { text: `${k} (${count})`, cls: "cg-btn" + (on ? " on" : "") });
        chip.onclick = () => {
          if (this.circles.has(k)) this.circles.delete(k); else this.circles.add(k);
          this.render();
        };
      }
    }

    /* Attribute switch */
    this.mode = this.mode || "relation";
    this.sel = this.sel || new Set();
    const fields = String(p.settings.attrFields || "").split(",").map((x) => x.trim()).filter(Boolean);

    const modeBar = container.createDiv({ cls: "cg-bar" });
    const modeBtn = (key, label) => {
      const b = modeBar.createEl("button", {
        text: label,
        cls: "cg-btn" + (this.mode === key ? " on" : ""),
      });
      b.onclick = () => { this.mode = key; this.sel.clear(); this.render(); };
    };
    modeBtn("relation", "Relation type");
    for (const f of fields) modeBtn(f, f.charAt(0).toUpperCase() + f.slice(1));

    /* Werte-Chips */
    if (this.mode !== "relation") {
      const values = new Map();
      for (const name of found.keys()) {
        for (const v of p.attrValues(name, notes, this.mode)) {
          values.set(v, (values.get(v) || 0) + 1);
        }
      }
      if (values.size) {
        const chipBar = container.createDiv({ cls: "cg-bar cg-chips" });
        const all = chipBar.createEl("button", {
          text: "all",
          cls: "cg-btn" + (this.sel.size === 0 ? " on" : ""),
        });
        all.onclick = () => { this.sel.clear(); this.render(); };
        for (const [v, n] of [...values.entries()].sort((a, b) => b[1] - a[1])) {
          const on = this.sel.has(v);
          const c = chipBar.createEl("button", { text: `${v} (${n})`, cls: "cg-btn" + (on ? " on" : "") });
          c.onclick = () => {
            if (this.sel.has(v)) this.sel.delete(v); else this.sel.add(v);
            this.render();
          };
        }
      } else {
        container.createEl("p", {
          text: `No values in field "${this.mode}" — add it to the frontmatter of your contacts.`,
          cls: "cg-hint",
        });
      }
    }

    /* Diagram */
    const wrap = container.createDiv({ cls: "cg-canvas" });
    wrap.innerHTML = p.svg(center, notes, found, edges, {
      photos: p.settings.showPhotos,
      depth,
      mode: this.mode,
      sel: this.sel,
    });

    /* Interaction */
    const svgEl = wrap.querySelector("svg");
    if (svgEl) {
      svgEl.addEventListener("click", (ev) => {
        if (ev.target.closest && ev.target.closest(".cg-node")) return;
        if (!this.pinnedCenter) return;
        this.pinnedCenter = null;
        this.render();
      });
      p.attachGraphContextMenu(svgEl, { center, notes, found, edges });
      attachZoom(wrap, svgEl, p._zoomState || (p._zoomState = { z: 1 }));
      svgEl.querySelectorAll(".cg-node").forEach((node) => {
        const name = node.getAttribute("data-name");
        node.addEventListener("mouseenter", () => this.highlight(svgEl, node));
        node.addEventListener("mouseleave", () => this.clearHighlight(svgEl));
        node.addEventListener("click", () => {
          if (notes[name] && notes[name].ghost) {
            this.createGhost(name, notes);
            return;
          }
          if (name === center) return;
          this.pinnedCenter = name;
          this.render();
        });
        node.addEventListener("dblclick", (ev) => {
          ev.preventDefault();
          const f = p.app.vault.getAbstractFileByPath(p.store.path(name));
          if (f instanceof TFile) p.app.workspace.getLeaf(false).openFile(f);
        });
      });
    }
  }



  /* ---------------- Set relations ---------------- */

  /* ---------------- Placeholders ---------------- */

  async createGhost(name, notes) {
    const p = this.plugin;
    const path = p.store.path(name);
    const existing = p.app.vault.getAbstractFileByPath(path);
    if (existing) {
      p.app.workspace.getLeaf(false).openFile(existing);
      return;
    }

    let source = null, field = null;
    for (const [n, data] of Object.entries(notes)) {
      if (data.ghost) continue;
      const fields = [...new Set((p.settings.relTypes || DEFAULT_REL_TYPES).map((r) => r.field))];
      for (const f of fields) {
        if (asList(data.fm[f]).includes(name)) { source = n; field = f; break; }
      }
      if (source) break;
    }

    const today = new Date().toISOString().slice(0, 10);
    const content = ghostFrontmatter(name, source, field, source ? notes[source].fm : {}, today);
    try {
      const file = await p.app.vault.create(path, content);
      new Notice(`Note "${name}" created`);
      p.app.workspace.getLeaf(false).openFile(file);
    } catch (err) {
      new Notice(`Creation failed: ${err.message}`);
    }
  }

  /* ---------------- Phase 3 ---------------- */

  applyPreset(name) {
    const p = this.plugin;
    const preset = (p.settings.presets || []).find((x) => x.name === name);
    if (!preset) return;
    this.pinnedCenter = preset.center || null;
    this.depth = preset.depth || p.settings.defaultDepth;
    this.mode = preset.mode || "relation";
    this.sel = new Set(preset.sel || []);
    p.settings.showPhotos = !!preset.photos;
    if (preset.types) {
      for (const [k, on] of Object.entries(preset.types)) {
        const mapped = settingsTypeKey(k);
        if (p.settings.types[mapped]) p.settings.types[mapped].enabled = on;
      }
    }
    p.saveData(p.settings);
    this.render();
    new Notice(`Preset "${name}" applied`);
  }

  async exportPNG(svgEl, center) {
    if (!svgEl) throw new Error("no graph visible");
    const p = this.plugin;
    const clone = svgEl.cloneNode(true);
    clone.querySelectorAll(".cg-edge-label").forEach((t) => t.remove());
    clone.setAttribute("font-family", "Inter, -apple-system, 'Segoe UI', Roboto, sans-serif");

    const cs = getComputedStyle(document.body);
    let xml = new XMLSerializer().serializeToString(clone);
    // Resolve every used theme variable, otherwise the PNG stays blank
    const names = new Set([...xml.matchAll(/var\((--[a-z0-9-]+)\)/g)].map((m) => m[1]));
    for (const name of names) {
      const value = (cs.getPropertyValue(name) || "").trim() || "#888888";
      xml = xml.split(`var(${name})`).join(value);
    }

    const vb = svgEl.viewBox && svgEl.viewBox.baseVal;
    const W = Math.round((vb && vb.width) || svgEl.clientWidth || 900);
    const H = Math.round((vb && vb.height) || svgEl.clientHeight || 760);
    const scale = 2;

    const img = new Image();
    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = () => reject(new Error("SVG could not be rendered"));
      img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(xml);
    });

    const canvas = document.createElement("canvas");
    canvas.width = W * scale;
    canvas.height = H * scale;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = (cs.getPropertyValue("--background-primary") || "").trim() || "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!blob) throw new Error("Canvas produced no image");
    const buf = await blob.arrayBuffer();

    const dir = (p.settings.exportFolder || "30_Resources/34_Assets/Beziehungen").replace(/\/+$/, "");
    if (!(await p.app.vault.adapter.exists(dir))) {
      await p.app.vault.adapter.mkdir(dir, true);
    }
    const now = new Date();
    const stamp = now.getFullYear().toString()
      + String(now.getMonth() + 1).padStart(2, "0")
      + String(now.getDate()).padStart(2, "0") + "-"
      + String(now.getHours()).padStart(2, "0")
      + String(now.getMinutes()).padStart(2, "0");
    const slug = String(center).normalize("NFD").replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "");
    const path = `${dir}/graph-${slug}-${stamp}.png`;
    await p.app.vault.adapter.writeBinary(path, buf);
    return path;
  }

  renderCentered(name) {
    const p = this.plugin;
    const f = p.app.vault.getAbstractFileByPath(p.store.path(name));
    if (f instanceof TFile) p.app.workspace.getLeaf(false).openFile(f);
  }

  highlight(svgEl, node) {
    this.clearHighlight(svgEl);
    const path = (node.getAttribute("data-path") || "").split("|").filter(Boolean);
    if (path.length < 2) return;
    const set = new Set(path);
    svgEl.classList.add("cg-hovering");
    svgEl.querySelectorAll(".cg-node").forEach((n) => {
      n.classList.toggle("cg-on-path", set.has(n.getAttribute("data-name")));
    });
    svgEl.querySelectorAll(".cg-edge").forEach((e) => {
      const a = e.getAttribute("data-a"), b = e.getAttribute("data-b");
      let on = false, step = 0;
      for (let i = 0; i < path.length - 1; i++) {
        if ((path[i] === a && path[i + 1] === b) || (path[i] === b && path[i + 1] === a)) { on = true; step = i; }
      }
      if (!on) return;
      e.classList.add("cg-hl");
      const t = document.createElementNS("http://www.w3.org/2000/svg", "text");
      t.setAttribute("class", "cg-edge-label");
      const x1 = +e.getAttribute("x1"), y1 = +e.getAttribute("y1");
      const x2 = +e.getAttribute("x2"), y2 = +e.getAttribute("y2");
      t.setAttribute("x", ((x1 + x2) / 2).toFixed(1));
      t.setAttribute("y", ((y1 + y2) / 2 - 5).toFixed(1));
      t.setAttribute("text-anchor", "middle");
      let label = e.getAttribute("data-label") || "";
      if (e.getAttribute("data-kind") === "parent") {
        label = path[step] === a ? "Child" : "Parent";
      }
      t.textContent = label;
      svgEl.appendChild(t);
    });
  }

  clearHighlight(svgEl) {
    svgEl.classList.remove("cg-hovering");
    svgEl.querySelectorAll(".cg-node").forEach((n) => n.classList.remove("cg-on-path"));
    svgEl.querySelectorAll(".cg-edge").forEach((e) => e.classList.remove("cg-hl"));
    svgEl.querySelectorAll(".cg-edge-label").forEach((t) => t.remove());
  }
}

/* ------------------------------------------------------------------ */


module.exports = { ContactGraphView };
