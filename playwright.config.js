const { defineConfig } = require("@playwright/test");

module.exports = defineConfig({
  testDir: "test",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  use: { baseURL: "http://127.0.0.1:4173", reducedMotion: "reduce" },
  webServer: { command: "node test/serve.js", url: "http://127.0.0.1:4173", reuseExistingServer: !process.env.CI },
});
