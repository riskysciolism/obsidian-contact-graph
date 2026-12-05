# Contact Manager

Turn plain contact notes into a relationship manager: a relationship graph, profile cards,
journal entries, gift ideas and address sections — rendered from the notes themselves, with no
database and no account.

Everything lives in the note: frontmatter for facts, `## …` sections for prose. The plugin
supplies the presentation, the notes stay readable on their own — in other tools, on a phone,
in a plain text editor.

## Why it exists

Most contact plugins treat the vault as a backend for their own data. This one goes the other
way: the vault is the source of truth, the plugin is a view on top of it. Delete the plugin and
every contact, relation and note is still there — only the diagram is gone.

## Features

### Relationship graph

- Sidebar view, or embedded in a note as a `contact-graph` code block, centred on any contact
- Sector layout: family, friends, work, acquaintances — the first step decides the branch
- Radial family tree: ancestors and descendants in separate halves, generation by generation
- Blob hulls around people sharing an attribute (circle, gender, any frontmatter field)
- Hover highlights the path back to the centre, click re-centres, clicking empty space resets
- Zoom by buttons, `Ctrl`+wheel or two-finger pinch, pan, and PNG export to a configurable folder
- Placeholders for wikilinks without a note: dashed and orange, clicking creates the note with
  the inverse relation already filled in
- Context menu per node: open note, set as centre, add relation, edit contact, copy link

### Contact cards

- Rendered from a `contact-card` code block; the design lives in the plugin, not in the notes
- Profile image with crop, zoom and drag — pointer events, so it also works with touch
- Contact block with birthday and age, address, e-mail, phone, company, last contact
- Relation chips that open the linked note; drag an image onto the card to set it as picture

### Sections

Configured once in the settings, rendered as boxes in the card; the raw headings are hidden in
reading view.

| Type | Content |
| --- | --- |
| `text` | Free Markdown with links, lists and formatting |
| `address` | Address plus a map (opt-in, see Privacy) |
| `journal` | Structured entries: date, type, title, participants, place, summary |
| `gifts` | Gift ideas with description, link, price and a done checkbox |
| `graph` | An embedded relationship graph with its own configuration |

Sections with no content stay hidden — except journal, gifts, address and graph, which keep
their empty state so they stay reachable. Section titles are translated keys, not data:
switching the language renames nothing in your files.

### Contacts and relations

- Full relation catalogue, gendered: partner, parents, children, siblings, step relations,
  grandparents, cousins, godparents and godchildren, uncles and aunts, nephews and nieces,
  in-laws, relatives, friends, colleagues, neighbours, acquaintances, former relations
- Inverse relations are written automatically: parents ↔ children, godparents ↔ godchildren
- Labels follow the gender in the note: Cousin/Cousine, Patenonkel/Patentante,
  Bruder/Schwester, Kollege/Kollegin
- Circles for filtering the graph, derived from the relation to your own note when not set
- German and English UI, following Obsidian's language setting

### Workflows

- **Completion run** — adds missing inverse relations, sibling parents, grandparents, name
  fields and profile images; reports duplicate names instead of guessing
- **Bulk edit** — set relation and circle for many contacts at once
- **Duplicate names** — the file name is the identity, so the plugin asks for a suffix instead
  of silently creating a second note with the same name

## Installation

Community directory: *Settings → Community plugins → Browse → "Contact Manager"*.

Manual: copy `main.js`, `manifest.json` and `styles.css` into
`<vault>/.obsidian/plugins/contact-manager/`, reload Obsidian and enable the plugin.

> Earlier development builds used the id `contact-graph`. Move
> `…/.obsidian/plugins/contact-graph/` to `…/.obsidian/plugins/contact-manager/` — `data.json`
> with your settings comes along.

## Data model

Frontmatter keys and section headings are English, always. There are no legacy aliases: a note
with `verhaeltnis:` simply has no relation.

```yaml
---
type: contact
first_name: Andrea
last_name: Beispiel
aliases: [Andrea]
gender: w            # m / w / empty
relation: neighbor   # relation to the "me" note, a key from the catalogue
circle: family       # family / friends / work / acquaintances
birthday: 1990-12-09
met: 2020-03-01
image: "[[Andrea Beispiel.png]]"
image_position: 50% 50%
image_scale: 1
partner: ["[[Kim Beispiel]]"]
parents: ["[[Alex Beispiel]]"]
children: []
siblings: []
---
```

| Field | Meaning |
| --- | --- |
| `first_name`, `last_name`, `aliases` | name; the file name is the linking key |
| `gender` | `m` / `w`, drives gendered relation labels |
| `relation` | relation to the "me" note, stored as catalogue key |
| `circle` | sector used by the graph layout |
| `birthday`, `met`, `last_contact` | real date fields (`YYYY-MM-DD`) |
| `image`, `image_position`, `image_scale` | profile picture, crop focus and zoom |
| `partner`, `parents`, `children`, `siblings` | core relations (wikilinks) |
| `step_parents`, `step_children`, `step_siblings` | step relations |
| `ex_partner`, `ex_friends`, `ex_colleagues`, `ex_neighbors` | former relations |
| `relatives`, `cousins`, `godparents`, `godchildren` | extended family |
| `grandparents`, `grandchildren` | grandparent relations |
| `friends`, `work`, `neighbors`, `acquaintances`, `other` | remaining relations |

Relations are flat lists of wikilinks:

```yaml
children:
  - "[[Alex Beispiel]]"
```

Sections are headings with a technical prefix:

```markdown
## cg-links
## cg-details
## cg-address
## cg-interests
## cg-family
## cg-journal
## cg-gifts
## cg-graph
```

Custom sections are allowed; the label comes from the locale files when the id is known,
otherwise the heading is shown as written. Old German headings (`## Verlauf`) are renamed to
`## cg-journal` on first read.

### Duplicate names

The file name is the key for links, graph and relations. Two people with the same name get a
suffix in the file name (`Thomas Müller (Feuerwehr).md`) while `first_name`/`last_name` stay
clean. Creating a contact checks the name pair first and asks for a suffix instead of failing
silently.

## Code blocks

````markdown
```contact-card
```
````

```contact-graph
center: Alex Beispiel
depth: 2
mode: circle
photos: true
height: 420
```

Without `center`, the note itself is the centre. `mode` takes a frontmatter field or
`relation`; `sel` filters on its values.

## Privacy

- **No telemetry, no account, no server.** The plugin contacts nothing on its own.
- **The map is opt-in.** An address is only sent to OpenStreetMap
  (`nominatim.openstreetmap.org`) after you allow it — in the settings under *Privacy*, or
  directly in the address section, where a disabled map is replaced by an explanation and a
  button. Until then the address never leaves your vault.
- **Once allowed,** the address is sent to OpenStreetMap for geocoding and the map is embedded
  from `openstreetmap.org`. Nothing else leaves the device.
- Notes, relations and profile images never leave the vault.
- Revoke at any time by switching *Map and geocoding* off again.

## Development

Requirements: Node.js 20+.

```bash
npm install
npm run build   # bundles src/ into main.js (esbuild)
npm run watch   # rebuild on change
npm test        # node:test + jsdom, no Obsidian needed
```

`main.js` is generated — never edit it by hand. It is committed so the plugin can be installed
straight from the repo.

### Layout

```
src/
  index.js       entry point, exports plugin + test hooks
  plugin.js      plugin class: commands, card and section rendering
  view.js        sidebar view and code block renderers
  settings.js    settings tab
  modals.js      dialogs (contact, relation picker, journal, gifts, image, bulk, graph)
  store.js       ContactStore — reading and writing notes
  graph.js       GraphBuilder — relations, sectors, roles, completion plan
  layout.js      radial placement and sectors
  markdown.js    section, journal and gift parsing
  constants.js   relation catalogue, colours, defaults
  i18n.js        t(), locale detection
  locales/       de.js, en.js
  util.js        helpers (clean, zoom, hover, icon buttons)
tests/           node:test suites plus a jsdom Obsidian mock
```

### Conventions

- **English, always:** frontmatter keys, section headings, code identifiers, commit messages,
  test names.
- **No German fallbacks.** If a key is missing, it is missing — no alias maps for old fields.
- **Every user-facing string goes through `t()`** and exists in `de.js` **and** `en.js`.
  English is the fallback for missing keys and missing locales.
- **No real names** in code, fixtures, comments or docs. Test data is invented
  (`Andrea Beispiel`, `Kim Beispiel`, …).
- **Icons are Lucide**, rendered with `setIcon()` via `iconButton()` / `textIconButton()` in
  `src/util.js` — no emoji in buttons.
- **Dates** use `<input type="date">`, stored as `YYYY-MM-DD`.

See `AGENTS.md` for the rules an automated agent has to follow when working on this repo.

## License

MIT
