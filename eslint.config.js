const js = require("@eslint/js");
const globals = require("globals");

module.exports = [
  { ignores: ["test-results/", "playwright-report/", ".playwright-mcp/"] },
  js.configs.recommended,
  // The game is a classic script, so that index.html also works opened straight from disk
  { files: ["javascripts/**/*.js"], languageOptions: { sourceType: "script", globals: globals.browser } },
  { files: ["sw.js"], languageOptions: { sourceType: "script", globals: globals.serviceworker } },
  // The tests run in Node, and pass functions to run in the browser
  { files: ["test/**/*.js", "*.config.js"], languageOptions: { sourceType: "commonjs", globals: { ...globals.node, ...globals.browser } } },
];
