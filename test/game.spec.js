const { test, expect } = require("@playwright/test");

let errors;

test.beforeEach(async ({ page }) => {
  errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  // Tests queue the numbers to be drawn in window.draws, as values for Math.random
  await page.addInitScript(() => {
    const random = Math.random;
    window.draws = [];
    Math.random = () => (window.draws.length ? window.draws.shift() : random());
  });
  await page.goto("/");
});

test.afterEach(() => expect(errors).toEqual([]));

function queue(page, numbers, max = 1000) {
  return page.evaluate((values) => { window.draws = values; }, numbers.map((n) => (n - 0.5) / max));
}

async function start(page, numbers, { rows = 10, max = 1000 } = {}) {
  await page.selectOption("#listSizeSelect", String(rows));
  await page.selectOption("#maxNumberSelect", String(max));
  await queue(page, numbers, max);
  await page.click("#newGameButton");
}

const place = (page, row) => page.click(`#spotButton${row}`);
const openRows = (page) => page.$$eval(".spotButton:enabled", (buttons) => buttons.map((b) => Number(b.id.replace("spotButton", ""))));
const board = (page) => page.$$eval(".spotText", (spots) => spots.map((s) => Number(s.textContent)));
const stored = (page, key) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), key);
const range = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

async function seed(page, items) {
  await page.evaluate((entries) => {
    for (const [key, value] of entries) localStorage.setItem(key, value);
  }, Object.entries(items));
  await page.reload();
}

test("only rows that keep the list in order are open", async ({ page }) => {
  await start(page, [500, 700, 600, 100]);
  expect(await openRows(page)).toEqual(range(1, 10));
  await place(page, 5);
  expect(await openRows(page)).toEqual(range(6, 10));
  await place(page, 8);
  expect(await openRows(page)).toEqual([6, 7]);
  await place(page, 6);
  expect(await openRows(page)).toEqual(range(1, 4));
  await expect(page.locator("#rngText")).toHaveText("100");
});

test("a number below the first row ends the game", async ({ page }) => {
  await start(page, [500, 400]);
  await place(page, 1);
  expect(await openRows(page)).toEqual([]);
  await expect(page.locator("#rngLabel")).toContainText("You lost");
  await expect(page.locator("body")).toHaveClass(/lost/);
  expect(await stored(page, "game")).toBeNull();
});

test("a number above the last row ends the game", async ({ page }) => {
  await start(page, [500, 600]);
  await place(page, 10);
  expect(await openRows(page)).toEqual([]);
  await expect(page.locator("#rngLabel")).toContainText("You lost");
});

test("a number with no empty row between its neighbours ends the game", async ({ page }) => {
  await start(page, [500, 700, 600]);
  await place(page, 4);
  await place(page, 5);
  await expect(page.locator("#rngLabel")).toContainText("You lost");
});

test("filling every row wins, with encouragement on the way", async ({ page }) => {
  await start(page, [...range(1, 10).map((n) => n * 10), 999]);
  const messages = { 1: "", 3: "Keep at it!", 5: "Halfway point!", 8: "You're almost there!", 10: "You won! Here's a star." };
  for (const row of range(1, 10)) {
    await place(page, row);
    if (row in messages) await expect(page.locator("#rngLabel")).toHaveText(messages[row]);
  }
  await expect(page.locator("#rngText")).toHaveText("⭐");
  await expect(page.locator("#scoreLabel")).toContainText("Score 10/10 Best 10");
  expect(await page.evaluate(() => window.draws.length)).toBe(1);
  expect(await stored(page, "game")).toBeNull();
});

test("a number already on the board is drawn again", async ({ page }) => {
  await start(page, [500, 500, 700]);
  await place(page, 5);
  await expect(page.locator("#rngText")).toHaveText("700");
});

test("an ongoing game resumes after a reload", async ({ page }) => {
  await start(page, [50, 90, 70], { rows: 15, max: 100 });
  await place(page, 3);
  await place(page, 9);
  await page.reload();
  await expect(page.locator("#rngText")).toHaveText("70");
  await expect(page.locator("#scoreLabel")).toContainText("Score 2/15");
  await expect(page.locator("#listSizeSelect")).toHaveValue("15");
  await expect(page.locator("#maxNumberSelect")).toHaveValue("100");
  expect(await openRows(page)).toEqual(range(4, 8));
  expect((await board(page)).filter(Boolean)).toEqual([50, 90]);
});

test("a finished game is not resumed", async ({ page }) => {
  await start(page, [500, 400]);
  await place(page, 1);
  await page.reload();
  await expect(page.locator("#rngText")).toBeEmpty();
  await expect(page.locator("#scoreLabel")).toContainText("Score 0/10 Best 1");
});

// Players already have these in their browsers, so the formats must keep working
test("a saved game and best score are read in their stored format", async ({ page }) => {
  await seed(page, {
    game: JSON.stringify({ listSize: 10, maxNumber: 500, current: 250, spots: [100, 0, 0, 0, 400, 0, 0, 0, 0, 0] }),
    "best-10-500": "7",
  });
  await expect(page.locator("#rngText")).toHaveText("250");
  await expect(page.locator("#scoreLabel")).toContainText("Score 2/10 Best 7");
  expect(await openRows(page)).toEqual([2, 3, 4]);
});

for (const [name, game] of [
  ["broken data", "{nope"],
  ["settings no longer offered", JSON.stringify({ listSize: 99, maxNumber: 1000, current: 5, spots: [] })],
]) {
  test(`a saved game with ${name} is ignored`, async ({ page }) => {
    await seed(page, { game });
    await expect(page.locator("#rngText")).toBeEmpty();
    await start(page, [500]);
    await expect(page.locator("#rngText")).toHaveText("500");
  });
}

test("best scores are kept per combination of settings", async ({ page }) => {
  await start(page, [500, 600]);
  await place(page, 1);
  expect(await stored(page, "best-10-1000")).toBe(1);
  await start(page, [50], { rows: 15, max: 100 });
  await expect(page.locator("#scoreLabel")).toContainText("Score 0/15 Best 0");
});

test("settings and dark mode are remembered", async ({ page }) => {
  await page.click("#darkModeToggleButton");
  await start(page, [500, 400], { rows: 25, max: 5000 });
  await place(page, 1);
  await page.reload();
  await expect(page.locator("#listSizeSelect")).toHaveValue("25");
  await expect(page.locator("#maxNumberSelect")).toHaveValue("5000");
  await expect(page.locator("body")).toHaveClass(/dark-mode/);
  await expect(page.locator("#darkModeToggleButton")).toHaveAttribute("aria-label", "Switch to light mode");
  await page.click("#darkModeToggleButton");
  await page.reload();
  await expect(page.locator("body")).not.toHaveClass(/dark-mode/);
});

for (const viewport of [{ width: 320, height: 640 }, { width: 1100, height: 700 }]) {
  test(`30 rows and the settings fit at ${viewport.width}x${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await start(page, [500], { rows: 30 });
    const bottoms = await page.$$eval("#board tr", (rows) => rows.map((r) => r.getBoundingClientRect().bottom));
    expect(Math.max(...bottoms)).toBeLessThanOrEqual(viewport.height);
    const panel = await page.locator(".panel").boundingBox();
    for (const select of await page.locator("select").all()) {
      const box = await select.boundingBox();
      expect(box.x + box.width).toBeLessThanOrEqual(panel.x + panel.width);
    }
  });
}

test.describe("with animations on", () => {
  test.use({ reducedMotion: "no-preference" });

  test("placing, winning and losing run without errors", async ({ page }) => {
    await start(page, range(1, 10).map((n) => n * 10));
    for (const row of range(1, 10)) await place(page, row);
    await expect(page.locator("#rngText")).toHaveText("⭐");
    await start(page, [500, 400]);
    await place(page, 1);
    await expect(page.locator("#rngLabel")).toContainText("You lost");
  });
});

for (const viewport of [{ width: 320, height: 640 }, { width: 555, height: 780 }, { width: 1100, height: 700 }]) {
  test(`cells have space between them at ${viewport.width}x${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await start(page, [500], { rows: 20 });
    const [first, second] = await page.$$eval(".spotButton", (cells) => cells.slice(0, 2).map((c) => c.getBoundingClientRect().toJSON()));
    expect(second.top - first.bottom).toBeGreaterThanOrEqual(8);
  });
}

const marked = (page, name) => page.$$eval(`.spotText.${name}`, (spots) => spots.map((s) => Number(s.id.replace("spotText", ""))));

for (const [where, numbers, rows, sentence, above, below] of [
  ["between two rows", [500, 700, 600], [4, 5], "600 had to go between rows 4 and 5.", [4], [5]],
  ["above the first row", [500, 400], [1], "400 had to go above row 1.", [], [1]],
  ["below the last row", [500, 600], [10], "600 had to go below row 10.", [10], []],
]) {
  test(`a loss shows the number had to go ${where}`, async ({ page }) => {
    await start(page, numbers);
    for (const row of rows) await place(page, row);
    await expect(page.locator("#rngLabel")).toContainText(sentence);
    expect(await marked(page, "gap-below")).toEqual(above);
    expect(await marked(page, "gap-above")).toEqual(below);
    await expect(page.locator("#endCard")).toBeVisible();
    await expect(page.locator("#endTitle")).toHaveText("You lost");
    await expect(page.locator("#endDetail")).toHaveText(sentence);
    await expect(page.locator("#endScore")).toHaveText(`Score ${rows.length}/10 Best ${rows.length}`);
  });
}

test("a win shows the card, and Play again starts a new game", async ({ page }) => {
  await start(page, [...range(1, 10).map((n) => n * 10), 321]);
  for (const row of range(1, 10)) await place(page, row);
  await expect(page.locator("#endTitle")).toHaveText("You won!");
  await expect(page.locator("#endScore")).toHaveText("Score 10/10 Best 10");
  await page.click("#playAgainButton");
  await expect(page.locator("#endCard")).toBeHidden();
  await expect(page.locator("#rngText")).toHaveText("321");
  expect((await board(page)).filter(Boolean)).toEqual([]);
});

test("See board closes the card and keeps the finished board", async ({ page }) => {
  await start(page, [500, 400]);
  await place(page, 1);
  await page.click("#seeBoardButton");
  await expect(page.locator("#endCard")).toBeHidden();
  expect((await board(page)).filter(Boolean)).toEqual([500]);
});

test("starting a new game straight away cancels the card", async ({ page }) => {
  await page.clock.install();
  await page.reload();
  await start(page, [500, 400]);
  await place(page, 1);
  await page.click("#newGameButton");
  await page.clock.runFor(5000);
  await expect(page.locator("#endCard")).toBeHidden();
});
