const { t } = require("./i18n");

const VIEW_TYPE = "contact-graph-view";

const DEFAULT_SETTINGS = {
  selfNote: "",   // set in the settings tab
  folder: "20_Areas/24_Contacts",
  maxDepth: 3,
  defaultDepth: 2,
  showPhotos: false,
  exclude: "conflict",
  attrFields: "circle,gender,relation,met,tags",
  blobOpacity: 0.18,
  blobPad: 46,
  presets: [],
  themeColors: true,
  expandFamily: true,
  sections: [
    { id: "links", heading: "cg-links", type: "text" },
    { id: "details", heading: "cg-details", type: "text" },
    { id: "address", heading: "cg-address", type: "address" },
    { id: "interests", heading: "cg-interests", type: "text" },
    { id: "family", heading: "cg-family", type: "text" },
    { id: "journal", heading: "cg-journal", type: "journal" },
    { id: "gifts", heading: "cg-gifts", type: "gifts" },
  ],
  relTypes: null,   // null = use the default catalogue below
  circleField: "circle",
  mapEnabled: false,   // opt-in: sends the address to OpenStreetMap/Nominatim
  circleFallback: true,
  exportFolder: "30_Resources/34_Assets/Relations",
  types: {
    partner: { label: "Partner", color: "#b5563f", dashed: false, enabled: true },
    parent: { label: "Parent / Child", color: "#4a7fb5", dashed: false, enabled: true },
    sibling: { label: "Sibling", color: "#7a8b4a", dashed: true, enabled: true },
    relation: { label: "Relation", color: "#8b7fb5", dashed: false, enabled: true },
  },
};

const ROLE = {
  "children": "child",
  "siblings": "sibling",
  "partner": "partner",
  "parents": "parent",
  "children,children": "grandchild",
  "parents,parents": "grandparent",
  "parents,siblings": "uncle_aunt",
  "siblings,children": "nephew_niece",
  "partner,parents": "parent_in_law",
  "partner,siblings": "sibling_in_law",
  "siblings,partner": "sibling_in_law",
  "children,partner": "child_in_law",
  "parents,siblings,children": "cousin",
  "parents,parents,siblings": "great_uncle_aunt",
  "siblings,children,children": "great_nephew_niece",
};

const ROLE_M = {
  "children": "child", "siblings": "sibling", "partner": "partner", "parents": "parent",
  "children,children": "grandchild", "parents,parents": "grandparent", "parents,siblings": "uncle_aunt",
  "siblings,children": "nephew_niece", "partner,parents": "parent_in_law",
  "partner,siblings": "sibling_in_law", "siblings,partner": "sibling_in_law",
  "children,partner": "child_in_law", "parents,siblings,children": "cousin",
  "parents,parents,siblings": "great_uncle_aunt", "siblings,children,children": "great_nephew_niece",
};

const ROLE_W = {
  "children": "child", "siblings": "sibling", "partner": "partner", "parents": "parent",
  "children,children": "grandchild", "parents,parents": "grandparent", "parents,siblings": "uncle_aunt",
  "siblings,children": "nephew_niece", "partner,parents": "parent_in_law",
  "partner,siblings": "sibling_in_law", "siblings,partner": "sibling_in_law",
  "children,partner": "child_in_law", "parents,siblings,children": "cousin",
  "parents,parents,siblings": "great_uncle_aunt", "siblings,children,children": "great_nephew_niece",
};

const SECTORS = [
  { id: "family", label: () => t("groups.family") },
  { id: "friends", label: () => t("groups.friends") },
  { id: "work", label: () => t("groups.work") },
  { id: "acquaintances", label: () => t("groups.acquaintances") },
];

const SECTOR_PRIO = { family: 0, friends: 1, work: 2, acquaintances: 3 };

const PALETTE = ["#6ea8e8", "#d98b6a", "#7fbf8a", "#c79be0", "#e0c060", "#6fc3c3", "#e08a9a", "#9aa8d0"];

/* Colors from the Obsidian theme instead of fixed values */

const THEME_PALETTE = ["var(--color-blue)", "var(--color-orange)", "var(--color-green)",
  "var(--color-purple)", "var(--color-yellow)", "var(--color-cyan)", "var(--color-pink)", "var(--color-red)"];

const THEME_GROUP_COLOR = {
  family: "var(--color-blue)",
  friends: "var(--color-green)",
  work: "var(--color-orange)",
  neighborhood: "var(--color-cyan)",
  acquaintances: "var(--color-purple)",
  other: "var(--text-faint)",
};

const THEME_KIND = {
  partner: "var(--color-red)",
  parent: "var(--color-blue)",
  siblings: "var(--color-green)",
  relation: "var(--color-purple)",
};

/* convex hull (Andrew monotone chain) */

const rel = (field, key, group, inverse, aliases) => {
  const entry = { field, key, group, inverse: inverse || field };
  if (aliases) entry.aliases = aliases;
  Object.defineProperties(entry, {
    n: { get() { return t(`relations.${key}.n`); }, enumerable: true },
    m: { get() { return t(`relations.${key}.m`); }, enumerable: true },
    w: { get() { return t(`relations.${key}.w`); }, enumerable: true },
    pl: { get() { return t(`relations.${key}.pl`); }, enumerable: true },
  });
  return entry;
};

const DEFAULT_REL_TYPES = [
  /* family */
  rel("partner", "partner", "family", "partner"),
  rel("partner_ex", "ex_partner", "family", "partner_ex",
    ["ex", "ex-partner", "ex-partnerin", "ehemaliger partner", "ehemalige partnerin"]),
  rel("parents", "parent", "family", "children"),
  rel("step_parents", "step_parent", "family", "step_children"),
  rel("children", "child", "family", "parents"),
  rel("step_children", "step_child", "family", "step_parents"),
  rel("siblings", "sibling", "family", "siblings"),
  rel("step_siblings", "step_sibling", "family", "step_siblings"),
  rel("relatives", "relative", "family", "relatives"),
  rel("cousins", "cousin", "family", "cousins",
    ["cousine", "vetter", "base", "cousin ersten grades"]),
  rel("godparents", "godparent", "family", "godchildren",
    ["patenonkel", "patentante", "pate", "patin", "gode"]),
  rel("godchildren", "godchild", "family", "godparents",
    ["patenkind", "patenjunge", "patenmädchen"]),

  /* friends */
  rel("friends", "friend", "friends", "friends"),
  rel("ex_friends", "ex_friend", "friends", "ex_friends",
    ["ehemaliger freund", "ehemalige freundin", "ex-freundin"]),

  /* work */
  rel("work", "colleague", "work", "work"),
  rel("ex_colleagues", "ex_colleague", "work", "ex_colleagues",
    ["ehemaliger arbeitskollege", "ehemalige arbeitskollegin", "ehemaliger kollege", "ehemalige kollegin", "ex-arbeitskollege"]),

  /* neighbourhood */
  rel("neighbors", "neighbor", "neighborhood", "neighbors"),
  rel("ex_neighbors", "ex_neighbor", "neighborhood", "ex_neighbors",
    ["ehemaliger nachbar", "ehemalige nachbarin"]),

  /* acquaintances */
  rel("acquaintances", "acquaintance", "acquaintances", "acquaintances"),
  rel("other", "other", "other", "other"),
];

const circleDefaultValues = () => ["Familie", "Arbeit", "Freunde", "Nachbarn", "Verein"];

/* Old settings stored German keys for relation-type toggles and colors. */
const SETTINGS_TYPE_KEY = {
  partner: "partner",
  parents: "parent", children: "parent", parent: "parent",
  step_parents: "parent", step_children: "parent",
  siblings: "sibling", step_siblings: "sibling",
  relation: "relation",
  // Legacy German keys that may still exist in user data
  eltern: "parent", kinder: "parent", geschwister: "sibling", verhaeltnis: "relation",
};

function settingsTypeKey(kind) {
  return SETTINGS_TYPE_KEY[kind] || kind;
}

function migrateTypes(types) {
  const out = {};
  for (const [key, value] of Object.entries(types || {})) {
    const newKey = settingsTypeKey(key);
    if (!out[newKey]) {
      out[newKey] = Object.assign({}, value);
    } else {
      out[newKey] = Object.assign({}, value, out[newKey]);
    }
  }
  return out;
}



/* No frontmatter-key aliasing: only English keys are valid. */
const LEGACY_FIELDS = {};


/* Reads frontmatter using English keys; old German keys are treated as missing. */
function normalizeFm(fm) {
  return Object.assign({}, fm || {});
}


/* Sections: id in code, heading in the note, display label translated */
const DEFAULT_SECTIONS = [
  { id: "links", heading: "cg-links", type: "text", aliases: ["Links", "Verknüpfungen"] },
  { id: "details", heading: "cg-details", type: "text", aliases: ["Details"] },
  { id: "address", heading: "cg-address", type: "address", aliases: ["Address", "Adresse"] },
  { id: "interests", heading: "cg-interests", type: "text", aliases: ["Interests", "Interessen"] },
  { id: "family", heading: "cg-family", type: "text", aliases: ["Family", "Familie"] },
  { id: "journal", heading: "cg-journal", type: "journal", aliases: ["Journal", "Verlauf"] },
  { id: "gifts", heading: "cg-gifts", type: "gifts", aliases: ["Gifts", "Geschenkideen"] },
  { id: "graph", heading: "cg-graph", type: "graph", aliases: ["Graph"] },
];

function sectionHeading(sec) {
  if (!sec) return "";
  if (sec.heading) return sec.heading;
  const known = sec.id && DEFAULT_SECTIONS.find((d) => d.id === sec.id);
  if (known) return known.heading;
  return sec.title || "";
}

function sectionLabel(sec) {
  if (sec && sec.id) {
    const label = t(`sections.${sec.id}`);
    if (label && !label.startsWith("sections.")) return label;
  }
  return (sec && (sec.title || sec.heading)) || "";
}

/* Content of a section: heading, title, id or old name */
function canonicalHeading(title) {
  const known = DEFAULT_SECTIONS.find((d) => d.heading === title || d.aliases.includes(title));
  return known ? known.heading : title;
}

function sectionText(sections, sec) {
  const defaults = DEFAULT_SECTIONS.find((d) => d.id === (sec && sec.id))
    || DEFAULT_SECTIONS.find((d) => d.heading === (sec && sec.heading))
    || DEFAULT_SECTIONS.find((d) => (sec && sec.title) && (d.heading === sec.title || d.aliases.includes(sec.title)))
    || DEFAULT_SECTIONS.find((d) => (sec && sec.title) && (d.aliases.includes(sec.title)));
  const names = [
    sec && sec.heading,
    defaults && defaults.heading,
    sec && sec.title,
    sec && sec.id,
    ...((defaults && defaults.aliases) || []),
    ...((sec && sec.aliases) || []),
  ].filter(Boolean);
  for (const name of names) if (sections.has(name)) return sections.get(name);
  return undefined;
}


/* Map old values (German labels) to keys */
const GROUP_ALIASES = {
  familie: "family", freunde: "friends", arbeit: "work", nachbarschaft: "neighborhood",
  bekannte: "acquaintances", sonstige: "other", verein: "other",
};

function normalizeGroup(value) {
  const raw = String(value || "").trim();
  if (!raw) return "";
  const key = raw.toLowerCase();
  if (GROUP_ALIASES[key]) return GROUP_ALIASES[key];
  if (Object.values(GROUP_ALIASES).includes(key)) return key;
  return key;
}

function groupLabel(value) {
  if (!value) return "";
  const key = normalizeGroup(value);
  const label = t(`groups.${key}`);
  return label && !label.startsWith("groups.") ? label : String(value);
}

function relTypeByValue(value) {
  const raw = String(value || "").trim();
  if (!raw) return null;
  const norm = raw.toLowerCase();
  for (const rt of DEFAULT_REL_TYPES) {
    if (rt.key === norm || rt.field === norm) return rt;
    const forms = [rt.n, rt.m, rt.w];
    if (forms.some((f) => f && f.toLowerCase() === norm)) return rt;
    if ((rt.aliases || []).some((a) => String(a).toLowerCase() === norm)) return rt;
  }
  return null;
}

module.exports = { canonicalHeading,
  VIEW_TYPE, DEFAULT_SETTINGS, ROLE, ROLE_M, ROLE_W, SECTORS, SECTOR_PRIO,
  PALETTE, THEME_PALETTE, THEME_GROUP_COLOR, THEME_KIND, DEFAULT_REL_TYPES,
  circleDefaultValues, settingsTypeKey, migrateTypes, normalizeGroup, relTypeByValue,
  LEGACY_FIELDS, normalizeFm, DEFAULT_SECTIONS, sectionHeading, sectionLabel, sectionText, groupLabel,
};
