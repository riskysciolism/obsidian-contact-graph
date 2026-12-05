const { Menu, Notice } = require("obsidian");
const { t: tr } = require("./i18n");
const { DEFAULT_REL_TYPES } = require("./constants");
const { ContactModal, RelationPickerModal } = require("./modals");

function genderOf(notes, name) {
  const fm = (notes[name] && notes[name].fm) || {};
  return String(fm.gender || "").toLowerCase();
}

/* If one of the two contacts is the self note, the non-self one carries the
   "relation to me" scalar. Returns that contact, or null. */
function nonSelfFor(center, name, selfNote) {
  if (!selfNote) return null;
  if (center === selfNote && name !== selfNote) return name;
  if (name === selfNote && center !== selfNote) return center;
  return null;
}

function edgeLabel(plugin, edge, notes) {
  const selfNote = plugin.settings.selfNote;
  if (edge.kind === "parent") {
    return plugin.relLabel("children", genderOf(notes, edge.to)) || tr("relations.child.n");
  }
  if (edge.kind === "relation") {
    const nonSelf = edge.from === selfNote ? edge.to : edge.from;
    const raw = (notes[nonSelf] && notes[nonSelf].fm && notes[nonSelf].fm.relation) || "";
    return plugin.relationLabel(String(raw), genderOf(notes, nonSelf)) || String(raw) || tr("field.relation");
  }
  return plugin.relLabel(edge.kind, genderOf(notes, edge.to)) || edge.kind;
}

async function removeEdge(plugin, center, name, edge) {
  const selfNote = plugin.settings.selfNote;
  if (edge.kind === "relation") {
    const nonSelf = edge.from === selfNote ? edge.to : edge.from;
    if (nonSelf) await plugin.store.patchFrontmatter(nonSelf, (fm) => { delete fm.relation; });
    return;
  }
  if (edge.kind === "parent") {
    await plugin.store.removeRelation(edge.from, "children", edge.to);
    return;
  }
  await plugin.store.removeRelation(edge.from, edge.kind, edge.to);
}

async function retypeEdge(plugin, center, name, edge, rt) {
  const selfNote = plugin.settings.selfNote;
  const nonSelf = nonSelfFor(center, name, selfNote);
  if (edge.kind === "relation" && nonSelf) {
    await plugin.store.patchFrontmatter(nonSelf, (fm) => { fm.relation = rt.key; });
  } else {
    await removeEdge(plugin, center, name, edge);
    await plugin.addRelation(center, rt.field, name);
  }
}

async function addNewRelation(plugin, center, name, rt) {
  const nonSelf = nonSelfFor(center, name, plugin.settings.selfNote);
  if (nonSelf) {
    await plugin.store.patchFrontmatter(nonSelf, (fm) => { fm.relation = rt.key; });
  } else {
    await plugin.addRelation(center, rt.field, name);
  }
}

function addTypeSubmenu(plugin, menu, { center, name, notes, edge }) {
  const gender = genderOf(notes, name);
  const types = plugin.settings.relTypes || DEFAULT_REL_TYPES;
  for (const rt of types) {
    menu.addItem((item) => item
      .setTitle(plugin.relLabel(rt.field, gender) || rt.field)
      .onClick(async () => {
        if (edge) {
          await retypeEdge(plugin, center, name, edge, rt);
          new Notice(tr("ui.relationChanged"));
        } else {
          await addNewRelation(plugin, center, name, rt);
          new Notice(tr("ui.relationAdded"));
        }
        plugin.refreshAll();
      }));
  }
}

function buildNodeMenu(plugin, menu, { center, name, notes, found, edges }) {
  const info = found.get(name);
  const isCenter = name === center;
  const direct = !isCenter && !!(info && info.path && info.path.length === 1);
  const isGhost = !!(notes[name] && notes[name].ghost);
  const rels = isCenter ? [] : [...edges.values()].filter((e) =>
    (e.from === center && e.to === name) || (e.from === name && e.to === center));

  /* Edit relation */
  menu.addItem((item) => {
    item.setTitle(tr("ui.menuEditRelation")).setDisabled(!direct || !rels.length);
    if (direct && rels.length) {
      if (rels.length === 1) {
        addTypeSubmenu(plugin, item.setSubmenu(), { center, name, notes, edge: rels[0] });
      } else {
        const sub = item.setSubmenu();
        for (const e of rels) {
          sub.addItem((it) => {
            it.setTitle(edgeLabel(plugin, e, notes));
            addTypeSubmenu(plugin, it.setSubmenu(), { center, name, notes, edge: e });
          });
        }
      }
    }
  });

  /* Delete relation */
  menu.addItem((item) => {
    item.setTitle(tr("ui.menuDeleteRelation")).setDisabled(!direct || !rels.length);
    if (direct && rels.length) {
      if (rels.length === 1) {
        item.onClick(async () => {
          await removeEdge(plugin, center, name, rels[0]);
          new Notice(tr("ui.relationDeleted"));
          plugin.refreshAll();
        });
      } else {
        const sub = item.setSubmenu();
        for (const e of rels) {
          sub.addItem((it) => it.setTitle(edgeLabel(plugin, e, notes)).onClick(async () => {
            await removeEdge(plugin, center, name, e);
            new Notice(tr("ui.relationDeleted"));
            plugin.refreshAll();
          }));
        }
      }
    }
  });

  /* New relation (only for indirect nodes) */
  menu.addItem((item) => {
    item.setTitle(tr("ui.menuNewRelation")).setDisabled(direct || isCenter);
    if (!direct && !isCenter) {
      addTypeSubmenu(plugin, item.setSubmenu(), { center, name, notes, edge: null });
    }
  });

  menu.addSeparator();

  /* Contact info: edit, or create for a placeholder */
  menu.addItem((item) => item
    .setTitle(isGhost ? tr("ui.menuCreateContact") : tr("ui.menuEditContact"))
    .onClick(() => {
      if (isGhost) new ContactModal(plugin.app, plugin, { isNew: true, name }).open();
      else new ContactModal(plugin.app, plugin, { name }).open();
    }));
}

function buildEmptyMenu(plugin, menu, { center }) {
  menu.addItem((item) => item
    .setTitle(tr("ui.menuNewRelation"))
    .onClick(() => new RelationPickerModal(plugin.app, plugin, center, null,
      () => plugin.refreshAll()).open()));
  menu.addItem((item) => item
    .setTitle(tr("ui.menuReloadGraph"))
    .onClick(() => plugin.refreshAll()));
}

function attachGraphContextMenu(plugin, svgEl, { center, notes, found, edges }) {
  if (!svgEl) return;
  svgEl.querySelectorAll(".cg-node").forEach((nodeEl) => {
    nodeEl.addEventListener("contextmenu", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      const name = nodeEl.getAttribute("data-name");
      const menu = new Menu();
      buildNodeMenu(plugin, menu, { center, name, notes, found, edges });
      menu.showAtMouseEvent(ev);
    });
  });
  svgEl.addEventListener("contextmenu", (ev) => {
    if (ev.target && ev.target.closest && ev.target.closest(".cg-node")) return;
    ev.preventDefault();
    const menu = new Menu();
    buildEmptyMenu(plugin, menu, { center });
    menu.showAtMouseEvent(ev);
  });
}

module.exports = { attachGraphContextMenu, buildNodeMenu, buildEmptyMenu, nonSelfFor };
