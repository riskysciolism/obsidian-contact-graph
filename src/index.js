/* Entry point: bundles the modules into main.js */
const ContactGraph = require("./plugin");
const { ContactGraphView } = require("./view");
const { parseJournal, formatJournal, ghostFrontmatter } = require("./markdown");
const { esc } = require("./util");
const i18n = require("./i18n");
const { buildNodeMenu, buildEmptyMenu } = require("./graphmenu");

module.exports = ContactGraph;

/* Test-only */
module.exports.__test = { parseJournal, formatJournal, esc, ghostFrontmatter, ContactGraphView, i18n, buildNodeMenu, buildEmptyMenu };
