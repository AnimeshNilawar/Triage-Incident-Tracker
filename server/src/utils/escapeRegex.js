// Makes user input safe to embed in a RegExp, so a search for "a.b" or "(*"
// matches those characters literally.
const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

module.exports = escapeRegex;
