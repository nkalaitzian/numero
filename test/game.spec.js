/* global RELEASES */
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
    // Most tests are about a returning player, who is not shown "How to play"
    localStorage.setItem("seenHelp", "true");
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
  if (await page.locator("#confirmCard").isVisible()) await page.click("#discardButton");
}

const place = (page, row) => page.click(`#spotButton${row}`);
const openRows = (page) => page.$$eval(".spotButton:enabled", (buttons) => buttons.map((b) => Number(b.id.replace("spotButton", ""))));
const board = (page) => page.$$eval(".spotText", (spots) => spots.map((s) => Number(s.textContent)));
const stored = (page, key) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), key);
const range = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

// For games meant to end: draw a number first and throw it away
async function startWithoutSkip(page, numbers, options) {
  await start(page, [999, ...numbers], options);
  await page.click("#skipButton");
}

// Take the first open row, or skip, until the game ends
async function playOut(page) {
  for (;;) {
    const open = await openRows(page);
    if (open.length) await place(page, open[0]);
    else if (await page.locator("#skipButton").isEnabled()) await page.click("#skipButton");
    else return;
  }
}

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
  await startWithoutSkip(page, [500, 400]);
  await place(page, 1);
  expect(await openRows(page)).toEqual([]);
  await expect(page.locator("#rngLabel")).toContainText("You lost");
  await expect(page.locator("body")).toHaveClass(/lost/);
  expect(await stored(page, "game")).toBeNull();
});

test("a number above the last row ends the game", async ({ page }) => {
  await startWithoutSkip(page, [500, 600]);
  await place(page, 10);
  expect(await openRows(page)).toEqual([]);
  await expect(page.locator("#rngLabel")).toContainText("You lost");
});

test("a number with no empty row between its neighbours ends the game", async ({ page }) => {
  await startWithoutSkip(page, [500, 700, 600]);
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
  await startWithoutSkip(page, [500, 400]);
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
    await startWithoutSkip(page, [500, 400]);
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
    await startWithoutSkip(page, numbers);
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
  await startWithoutSkip(page, [500, 400]);
  await place(page, 1);
  await page.click("#seeBoardButton");
  await expect(page.locator("#endCard")).toBeHidden();
  expect((await board(page)).filter(Boolean)).toEqual([500]);
});

test("starting a new game straight away cancels the card", async ({ page }) => {
  await page.clock.install();
  await page.reload();
  await startWithoutSkip(page, [500, 400]);
  await place(page, 1);
  await page.click("#newGameButton");
  await page.clock.runFor(5000);
  await expect(page.locator("#endCard")).toBeHidden();
});

test.describe("daily challenge", () => {
  const today = new Date(2026, 11, 22, 12);

  test.beforeEach(async ({ page }) => {
    await page.clock.install({ time: today });
    await page.reload();
  });

  const current = (page) => page.locator("#rngText").textContent();

  test("has its own rules, and the same numbers for everyone that day", async ({ page }) => {
    await page.selectOption("#listSizeSelect", "10");
    await page.click("#dailyButton");
    expect(await openRows(page)).toEqual(range(1, 20));
    await expect(page.locator("#rngLabel")).toContainText("Daily challenge");
    const first = await current(page);
    await place(page, 10);
    const second = await current(page);

    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await page.click("#dailyButton");
    expect(await current(page)).toBe(first);
    await place(page, 3);
    expect(await current(page)).toBe(second);
  });

  test("changes the next day", async ({ page }) => {
    await page.click("#dailyButton");
    const first = [await current(page)];
    await place(page, 10);
    first.push(await current(page));
    await page.clock.setSystemTime(new Date(2026, 11, 23, 12));
    await page.click("#dailyButton");
    expect((await board(page)).filter(Boolean)).toEqual([]);
    const next = [await current(page)];
    await place(page, 10);
    next.push(await current(page));
    expect(next).not.toEqual(first);
  });

  test("is resumed where it was left, without touching free play or best scores", async ({ page }) => {
    await start(page, [500, 600]);
    await place(page, 5);
    await page.click("#dailyButton");
    await place(page, 10);
    const spots = await board(page);
    const next = await current(page);
    await page.reload();
    await expect(page.locator("#rngText")).toHaveText("600");
    await page.click("#dailyButton");
    expect(await board(page)).toEqual(spots);
    expect(await current(page)).toBe(next);
    expect(await stored(page, "best-20-1000")).toBeNull();
  });

  test("can only be played once a day", async ({ page }) => {
    await page.click("#dailyButton");
    await playOut(page);
    const spots = await board(page);
    await page.reload();
    await page.click("#dailyButton");
    expect(await board(page)).toEqual(spots);
    expect(await openRows(page)).toEqual([]);
    await page.clock.runFor(100);
    await expect(page.locator("#endCard")).toBeVisible();
  });

  // Finish the challenge with a stand-in for the device's sharing
  async function finishWith(page, { canShare, copyFails = false }) {
    await page.evaluate(([sheet, fails]) => {
      navigator.canShare = () => sheet;
      navigator.share = async ({ files }) => { window.shared = files[0]; };
      navigator.clipboard.write = async (items) => {
        if (fails) throw new Error("blocked");
        window.shared = await items[0].getType("image/png");
      };
    }, [canShare, copyFails]);
    await page.click("#dailyButton");
    await playOut(page);
    await page.clock.runFor(2000);
  }

  // The size of the shared picture, and which of its 20 row tiles are filled in
  const sharedPicture = (page) => page.evaluate(async () => {
    const bitmap = await createImageBitmap(window.shared);
    const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext("2d");
    context.drawImage(bitmap, 0, 0);
    const rows = Array.from({ length: 20 }, (_, row) => {
      const [red] = context.getImageData(row < 10 ? 360 : 780, 450 + (row % 10) * 52, 1, 1).data;
      return red > 200;
    });
    return { type: window.shared.type, width: bitmap.width, height: bitmap.height, rows };
  });

  for (const [how, canShare, label] of [["sent to the share sheet", true, "Share"], ["copied without a share sheet", false, "Copied!"]]) {
    test(`Share gives a picture of the filled rows, ${how}`, async ({ page }) => {
      await finishWith(page, { canShare });
      const filled = (await board(page)).map(Boolean);
      await page.click("#shareButton");
      await page.waitForFunction(() => window.shared);
      expect(await sharedPicture(page)).toEqual({ type: "image/png", width: 1080, height: 1080, rows: filled });
      await expect(page.locator("#shareButton")).toHaveText(label);
    });
  }

  test("Share downloads the picture when it cannot be shared or copied", async ({ page }) => {
    await finishWith(page, { canShare: false, copyFails: true });
    const download = page.waitForEvent("download");
    await page.click("#shareButton");
    expect((await download).suggestedFilename()).toBe("numero-2026-12-22.png");
    await expect(page.locator("#shareButton")).toHaveText("Saved!");
  });

  test("a free game has no Share button", async ({ page }) => {
    await startWithoutSkip(page, [500, 400]);
    await place(page, 1);
    await page.clock.runFor(2000);
    await expect(page.locator("#endCard")).toBeVisible();
    await expect(page.locator("#shareButton")).toBeHidden();
  });

  test("the header fits on a small phone", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    const button = await page.locator("#darkModeToggleButton").boundingBox();
    expect(button.x + button.width).toBeLessThanOrEqual(320);
    expect((await page.locator("header").boundingBox()).height).toBeLessThan(80);
  });
});

test("Share also works with the page opened straight from disk", async ({ page }) => {
  await page.goto(require("node:url").pathToFileURL(require("node:path").resolve("index.html")).href);
  await page.evaluate(() => {
    navigator.canShare = () => false;
    navigator.clipboard.write = async () => { throw new Error("blocked"); };
  });
  await page.click("#dailyButton");
  await playOut(page);
  const download = page.waitForEvent("download");
  await page.click("#shareButton");
  expect((await download).suggestedFilename()).toContain(".png");
});

const hints = (page) => page.$$eval(".spotButton .hint", (all) => all.map((h) => h.textContent));

test("empty rows hint at the numbers that belong there, between the ones placed", async ({ page }) => {
  await start(page, [500, 900]);
  expect((await hints(page)).slice(0, 2)).toEqual(["1–100", "101–200"]);
  await place(page, 3);
  expect(await hints(page)).toEqual(["1–249", "250–499", "", "501–571", "572–642", "643–714", "715–785", "786–857", "858–928", "929–1000"]);
  await expect(page.locator("#spotButton1")).toHaveAttribute("aria-label", "Place in row 1, for about 1–249");
});

test("hints can be turned off, and stay off", async ({ page }) => {
  await start(page, [500]);
  await page.uncheck("#hintsToggle");
  expect((await hints(page)).join("")).toBe("");
  await expect(page.locator("#spotButton1")).toHaveText("+");
  await page.reload();
  await expect(page.locator("#hintsToggle")).not.toBeChecked();
  expect((await hints(page)).join("")).toBe("");
});

test("a number can be skipped once per game", async ({ page }) => {
  await expect(page.locator("#skipButton")).toBeDisabled();
  await start(page, [500, 500, 700]);
  await page.click("#skipButton");
  await expect(page.locator("#rngText")).toHaveText("700");
  await expect(page.locator("#skipButton")).toBeDisabled();
  await page.reload();
  await expect(page.locator("#rngText")).toHaveText("700");
  await expect(page.locator("#skipButton")).toBeDisabled();
  await start(page, [5]);
  await expect(page.locator("#skipButton")).toBeEnabled();
});

test("a number with no room waits to be skipped, then the game goes on", async ({ page }) => {
  await start(page, [500, 400, 600]);
  await place(page, 1);
  await expect(page.locator("#rngLabel")).toContainText("No room for 400. Skip it to carry on.");
  await page.reload();
  await expect(page.locator("#rngLabel")).toContainText("No room for 400");
  await queue(page, [600]);
  await page.click("#skipButton");
  await expect(page.locator("#rngText")).toHaveText("600");
  expect(await openRows(page)).toEqual(range(2, 10));
});

test("the daily challenge allows one skip, remembered after a reload", async ({ page }) => {
  await page.click("#dailyButton");
  const first = await page.locator("#rngText").textContent();
  await page.click("#skipButton");
  const second = await page.locator("#rngText").textContent();
  expect(second).not.toBe(first);
  await page.reload();
  await page.click("#dailyButton");
  await expect(page.locator("#rngText")).toHaveText(second);
  await expect(page.locator("#skipButton")).toBeDisabled();
});

test("arrow keys move between open rows only, and Enter places", async ({ page }) => {
  const focused = () => page.evaluate(() => document.activeElement.id);
  await start(page, [500, 700, 600]);
  await page.locator("#newGameButton").blur();
  await page.keyboard.press("ArrowDown");
  expect(await focused()).toBe("spotButton1");
  for (let i = 0; i < 4; i++) await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  expect((await board(page))[4]).toBe(500);
  // Rows 6 to 10 are open for 700, and the focus moves to one of them
  expect(await focused()).toBe("spotButton6");
  await page.keyboard.press("ArrowUp");
  expect(await focused()).toBe("spotButton6");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  expect((await board(page))[7]).toBe(700);
  await page.keyboard.press("ArrowDown");
  expect(await focused()).toBe("spotButton7");
});

test("left and right arrows move between columns", async ({ page }) => {
  await page.setViewportSize({ width: 1100, height: 700 });
  await start(page, [500], { rows: 20 });
  await page.locator("#spotButton3").focus();
  await page.keyboard.press("ArrowRight");
  expect(await page.evaluate(() => document.activeElement.id)).toBe("spotButton13");
  await page.keyboard.press("ArrowLeft");
  expect(await page.evaluate(() => document.activeElement.id)).toBe("spotButton3");
});

test("How to play opens for a first-time visitor only", async ({ browser, baseURL }) => {
  const page = await browser.newPage({ baseURL });
  await page.goto("/");
  await expect(page.locator("#helpCard")).toBeVisible();
  await page.click("#closeHelpButton");
  await page.reload();
  await expect(page.locator("#helpCard")).toBeHidden();
  await page.click("#helpButton");
  await expect(page.locator("#helpCard")).toContainText("lowest at the top");
  // Someone who played before "How to play" existed is not a first-time visitor
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.locator("#helpCard")).toBeHidden();
  await page.close();
});

test("stats count finished games, separately for each setting and the daily challenge", async ({ page }) => {
  const stats = page.locator("#helpStats");
  // An abandoned game does not count
  await start(page, [500]);
  await place(page, 1);
  await start(page, range(1, 10).map((n) => n * 10));
  for (const row of range(1, 10)) await place(page, row);
  await expect(page.locator("#endStats")).toHaveText("Played 1 · Average 10 · Win streak 1");
  await startWithoutSkip(page, [500, 400]);
  await place(page, 1);
  await expect(page.locator("#endStats")).toHaveText("Played 2 · Average 5.5 · Win streak 0");
  await page.reload();
  await page.click("#helpButton");
  await expect(stats).toHaveText("10 rows, 1–1000: Played 2 · Average 5.5 · Win streak 0");
  await page.click("#closeHelpButton");

  await page.click("#dailyButton");
  await playOut(page);
  const score = (await board(page)).filter(Boolean).length;
  // Looking at a finished challenge again does not count it again
  await page.reload();
  await page.click("#dailyButton");
  await page.locator("#endCard").waitFor();
  await page.click("#seeBoardButton");
  await page.click("#helpButton");
  await expect(stats).toContainText(`Daily challenge: Played 1 · Average ${score} ·`);
});

test("placing and losing make sounds and vibrate, unless muted", async ({ page }) => {
  await page.addInitScript(() => {
    window.tones = 0;
    window.buzzes = [];
    navigator.vibrate = (pattern) => window.buzzes.push(pattern);
    const start = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (when) {
      window.tones += 1;
      start.call(this, when);
    };
  });
  // Music would add tones of its own
  await page.context().addCookies([{ name: "music", value: "off", url: page.url() }]);
  await page.reload();
  const heard = () => page.evaluate(() => [window.tones, window.buzzes.length]);
  await startWithoutSkip(page, [500, 600]);
  const [tones, buzzes] = await heard();
  await place(page, 5);
  expect(await heard()).toEqual([tones + 1, buzzes + 1]);
  await page.click("#muteButton");
  await place(page, 10);
  expect(await heard()).toEqual([tones + 1, buzzes + 1]);
  await page.reload();
  await expect(page.locator("#volumeSlider")).toHaveValue("0");
});

test("the volume bar opens on hover, and remembers the level through muting", async ({ page }) => {
  const volume = page.locator(".volume");
  const slider = page.locator("#volumeSlider");
  await expect(volume).toHaveAttribute("data-level", "2");
  await expect(slider).toHaveCSS("width", "0px");
  await page.hover("#muteButton");
  await expect(slider).not.toHaveCSS("width", "0px");
  await slider.fill("3");
  await page.click("#muteButton");
  await expect(volume).toHaveAttribute("data-level", "0");

  // A mouse click does not hold the bar open once the pointer leaves
  await page.mouse.move(0, 500);
  await expect(slider).toHaveCSS("width", "0px");

  await page.reload();
  await expect(volume).toHaveAttribute("data-level", "0");
  await page.click("#muteButton");
  await expect(volume).toHaveAttribute("data-level", "3");

  await slider.fill("0");
  await expect(volume).toHaveAttribute("data-level", "0");
  await page.click("#muteButton");
  await expect(volume).toHaveAttribute("data-level", "3");
});

test("music starts after a click, follows the mute and music buttons, and stays off", async ({ page }) => {
  await page.addInitScript(() => {
    window.tones = 0;
    const start = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (when) {
      window.tones += 1;
      start.call(this, when);
    };
  });
  await page.reload();
  // music is a variable of the game's script, null while nothing plays
  const playing = () => page.evaluate("music !== null");
  expect(await playing()).toBe(false);
  await page.click("h2");
  expect(await playing()).toBe(true);
  await expect.poll(() => page.evaluate(() => window.tones)).toBeGreaterThan(3);

  await page.click("#muteButton");
  expect(await playing()).toBe(false);
  await page.click("#muteButton");
  expect(await playing()).toBe(true);

  const hide = (hidden) => page.evaluate((value) => {
    Object.defineProperty(document, "hidden", { value, configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
  }, hidden);
  await hide(true);
  expect(await playing()).toBe(false);
  await hide(false);
  expect(await playing()).toBe(true);

  await page.click("#musicButton");
  expect(await playing()).toBe(false);
  await page.reload();
  await page.click("h2");
  expect(await playing()).toBe(false);
  await expect(page.locator("#musicButton")).toHaveAttribute("aria-pressed", "false");
});

test("sound effects can be turned off on their own, and stay off", async ({ page }) => {
  await page.addInitScript(() => {
    window.buzzes = 0;
    navigator.vibrate = () => (window.buzzes += 1);
  });
  await page.reload();
  await page.hover("#muteButton");
  await page.click("#effectsButton");
  await page.reload();
  await expect(page.locator("#effectsButton")).toHaveAttribute("aria-pressed", "false");
  await start(page, [500, 600]);
  await place(page, 5);
  expect(await page.evaluate(() => window.buzzes)).toBe(0);
  // The music is not affected
  expect(await page.evaluate("music !== null")).toBe(true);
});

test("the volume bar works from the keyboard", async ({ page }) => {
  await page.locator("#muteButton").focus();
  await page.keyboard.press("Tab");
  await expect(page.locator("#volumeSlider")).toBeFocused();
  await page.keyboard.press("ArrowLeft");
  await expect(page.locator(".volume")).toHaveAttribute("data-level", "1");
});

test.describe("what's new", () => {
  const button = "#newsButton";

  test("a returning player has the newer releases to read, until the card is opened", async ({ page }) => {
    const unread = await page.evaluate(() => RELEASES.findIndex((release) => release.version == "1.7"));
    await expect(page.locator(button)).toHaveAccessibleName(`What's new, ${unread} unread`);
    await page.click(button);
    await expect(page.locator("#newsList article.unread")).toHaveCount(unread);
    await expect(page.locator("#newsList .earlier")).toBeVisible();
    await page.click("#closeNewsButton");
    await expect(page.locator(button)).toHaveText("What's new");
    await page.reload();
    await expect(page.locator(button)).toHaveText("What's new");
  });

  test("a brand-new player has nothing unread", async ({ page }) => {
    // Runs after the setup that marks the player as returning
    await page.addInitScript(() => localStorage.clear());
    await page.context().clearCookies();
    await page.reload();
    await page.click("#closeHelpButton");
    await expect(page.locator(button)).toHaveText("What's new");
  });
});

test("leaving the daily challenge brings back the free game it interrupted", async ({ page }) => {
  await start(page, [500, 600]);
  await place(page, 5);
  await page.click("#dailyButton");
  await playOut(page);
  await page.click("#playAgainButton");
  await expect(page.locator("#rngText")).toHaveText("600");
  expect((await board(page)).filter(Boolean)).toEqual([500]);
  await expect(page.locator("#confirmCard")).toBeHidden();
});

test("New Game asks before throwing away a game in progress", async ({ page }) => {
  await start(page, [500, 600]);
  await place(page, 5);
  await page.click("#newGameButton");
  await page.click("#keepButton");
  await expect(page.locator("#rngText")).toHaveText("600");
  expect((await board(page)).filter(Boolean)).toEqual([500]);
  await queue(page, [321]);
  await page.click("#newGameButton");
  await page.click("#discardButton");
  await expect(page.locator("#rngText")).toHaveText("321");
  expect((await board(page)).filter(Boolean)).toEqual([]);
});

test("the day streak counts daily challenges finished on days in a row", async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 11, 31, 12) });
  await page.reload();
  const finishOn = async (date) => {
    await page.clock.setSystemTime(date);
    await page.click("#dailyButton");
    await playOut(page);
    await page.clock.runFor(2000);
    await expect(page.locator("#endCard")).toBeVisible();
    const text = await page.locator("#endStats").textContent();
    await page.click("#seeBoardButton");
    return text;
  };
  expect(await finishOn(new Date(2026, 11, 31, 12))).toContain("Day streak 1");
  expect(await finishOn(new Date(2027, 0, 1, 12))).toContain("Day streak 2");
  // A missed day ends the streak
  await page.clock.setSystemTime(new Date(2027, 0, 3, 12));
  await page.click("#dailyButton");
  await page.click("#helpButton");
  await expect(page.locator("#helpStats")).toContainText("Day streak 0");
  await page.click("#closeHelpButton");
  await playOut(page);
  await page.clock.runFor(2000);
  await expect(page.locator("#endStats")).toContainText("Day streak 1");
});

test.describe("challenge a friend", () => {
  // Stand in for the clipboard, on a device without a share sheet
  const fakeClipboard = (page) => page.evaluate(() => {
    navigator.share = undefined;
    navigator.clipboard.writeText = async (text) => { window.copied = text; };
  });
  const playTwo = async (page) => {
    const numbers = [await page.locator("#rngText").textContent()];
    await place(page, (await openRows(page))[0]);
    numbers.push(await page.locator("#rngText").textContent());
    return numbers;
  };

  test("the link gives the same numbers and settings", async ({ page }) => {
    await fakeClipboard(page);
    await page.selectOption("#listSizeSelect", "15");
    await page.click("#challengeButton");
    await expect(page.locator("#challengeButton")).toHaveText("Link copied!");
    const link = await page.evaluate(() => window.copied);
    expect(link).toMatch(/\?challenge=[a-z0-9]+-15-1000$/);
    const mine = await playTwo(page);

    await page.evaluate(() => localStorage.clear());
    await page.context().clearCookies();
    await page.goto(link);
    await expect(page.locator("#listSizeSelect")).toHaveValue("15");
    await expect(page).not.toHaveURL(/challenge/);
    expect(await playTwo(page)).toEqual(mine);
    const next = await page.locator("#rngText").textContent();
    // Opening the link again, or reloading, carries on
    await page.goto(link);
    await expect(page.locator("#confirmCard")).toBeHidden();
    await expect(page.locator("#rngText")).toHaveText(next);
  });

  test("a link asks before replacing a game in progress", async ({ page }) => {
    await start(page, [500, 600]);
    await place(page, 5);
    await page.goto("/?challenge=abc-15-500");
    await page.click("#keepButton");
    await expect(page.locator("#rngText")).toHaveText("600");
    await page.goto("/?challenge=abc-15-500");
    await page.click("#discardButton");
    await expect(page.locator("#maxNumberSelect")).toHaveValue("500");
    expect((await board(page)).filter(Boolean)).toEqual([]);
  });

  test("a link with settings the game does not offer is ignored", async ({ page }) => {
    await page.goto("/?challenge=abc-99-1000");
    await expect(page.locator("#rngText")).toBeEmpty();
  });

  test("the daily numbers stay as they were", async ({ page }) => {
    expect(await page.evaluate(() => window.dailyNumbers("2026-12-22").slice(0, 4))).toEqual([657, 80, 927, 965]);
  });
});

test("a shared link has a title, description and picture", async ({ page, request }) => {
  const content = (name) => page.locator(`meta[property="og:${name}"]`).getAttribute("content");
  expect(await content("title")).toBe("Numero");
  expect(await content("image:alt")).toBeTruthy();
  // With og:url, Facebook would treat a challenge link as the plain game
  await expect(page.locator('meta[property="og:url"]')).toHaveCount(0);
  expect(await content("description")).toBeTruthy();
  const image = await content("image");
  expect((await request.get(new URL(image).pathname.replace("/numero", ""))).ok()).toBe(true);
});

test("dark mode follows the device until the player picks one", async ({ page }) => {
  const dark = /dark-mode/;
  await page.emulateMedia({ colorScheme: "dark" });
  await page.reload();
  await expect(page.locator("body")).toHaveClass(dark);
  await page.emulateMedia({ colorScheme: "light" });
  await page.reload();
  await expect(page.locator("body")).not.toHaveClass(dark);
  await page.emulateMedia({ colorScheme: "dark" });
  await page.reload();
  await page.click("#darkModeToggleButton");
  await page.reload();
  await expect(page.locator("body")).not.toHaveClass(dark);
});

test("the computer player places numbers where the hints would", async ({ page }) => {
  const score = (numbers) => page.evaluate((n) => window.computerScore(n, 10, 1000), numbers);
  expect(await score(range(0, 10).map((n) => n * 100 + 50))).toBe(10);
  // 500 takes row 5, the next five fill rows 6 to 10, one is skipped and the next ends it
  expect(await score(range(500, 510))).toBe(6);
});

test("a challenge ends with the computer's score, a free game does not", async ({ page }) => {
  await page.evaluate(() => { navigator.share = async () => {}; });
  await page.click("#challengeButton");
  await playOut(page);
  await expect(page.locator("#endRival")).toHaveText(/The computer got \d+\/20 with these numbers\./);
  await page.click("#playAgainButton");
  await playOut(page);
  await expect(page.locator("#endRival")).toBeHidden();
});

test("every file kept for offline play can be fetched and is stored", async ({ page }) => {
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => null));
  const kept = await page.evaluate(async () => (await (await caches.open("numero")).keys()).map((r) => new URL(r.url).pathname));
  for (const file of ["/", "/javascripts/site.js", "/javascripts/changelog.js", "/stylesheets/site.css"]) {
    expect(kept).toContain(file);
  }
});
