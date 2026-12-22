// Numero: place random numbers into a list so it stays in order, lowest at the top.
/* global RELEASES */

const SPRING = "cubic-bezier(0.3, 1.5, 0.5, 1)";
const PHONE = "(max-width: 640px)";
// Long enough to see the finished board before the card covers it
const CARD_DELAY = 1800;
// The daily challenge has the same rules for everyone
const DAILY_ROWS = 20;
const DAILY_MAX = 1000;
const GAME_URL = "https://nkalaitzian.github.io/numero/";
// Tone loudness for muted, low, medium and high
const GAINS = [0, 0.03, 0.08, 0.16];
// The last release before What's new existed: players from then have everything up to it read
const BEFORE_NEWS = "1.7";
// The background loop, one note a second. Notes are MIDI numbers, 0 is a rest, and length is in seconds.
const MUSIC_STEP = 1;
const MUSIC = [
  { wave: "sine", gain: 0.09, length: 1.33, notes: [69, 76, 72, 76, 69, 76, 72, 76, 65, 72, 69, 72, 65, 72, 69, 72, 67, 74, 71, 74, 67, 74, 71, 74, 64, 71, 67, 71, 64, 71, 68, 71] },
  { wave: "triangle", gain: 0.035, length: 8, notes: [57, 0, 0, 0, 0, 0, 0, 0, 53, 0, 0, 0, 0, 0, 0, 0, 55, 0, 0, 0, 0, 0, 0, 0, 52, 0, 0, 0, 0, 0, 0, 0] },
  { wave: "triangle", gain: 0.035, length: 8, notes: [64, 0, 0, 0, 0, 0, 0, 0, 60, 0, 0, 0, 0, 0, 0, 0, 62, 0, 0, 0, 0, 0, 0, 0, 59, 0, 0, 0, 0, 0, 0, 0] },
];

// Page elements, looked up once the page has loaded
let numberTile = null;
let messageLabel = null;
let darkModeButton = null;

// The game. A spot holds the number placed in that row, or 0 while it is empty.
let spots = [];
let currentNumber = 0;
let maxNumber = 1000;
let lost = false;
// The number thrown away with this game's one skip, or 0 while the skip is unused
let skipped = 0;
let showHints = true;
let soundOn = true;
// The loudness picked, 1 to 3, kept while muted
let soundLevel = 2;
let audio = null;
let musicOn = true;
// The sounds of the moves, and the vibration with them
let effectsOn = true;
// The music's output while it plays, otherwise null
let music = null;
let musicTimer = 0;
// Browsers only allow audio after a click or key press
let interacted = false;
// The date of the daily challenge being played, or "" in free play
let dailyDate = "";
// The seed of the challenge being played with a friend, or "" otherwise
let challenge = "";
// The challenge waiting for the player to agree to start over
let pendingChallenge = null;

let fittedWidth = 0;
let cardTimer = 0;
let shareImage = null;

window.onload = function () {
  numberTile = document.getElementById("rngText");
  messageLabel = document.getElementById("rngLabel");
  darkModeButton = document.getElementById("darkModeToggleButton");
  darkModeButton.addEventListener("click", () => {
    toggleDarkMode();
    saveDarkMode();
  });
  // The device decides until the player picks one with the button
  const picked = getCookie("darkMode");
  if (picked ? picked == "on" : window.matchMedia("(prefers-color-scheme: dark)").matches) {
    toggleDarkMode();
  }
  if (picked) {
    saveDarkMode();
  }

  document.getElementById("helpButton").addEventListener("click", showHelp);
  document.getElementById("muteButton").addEventListener("click", toggleSound);
  document.getElementById("volumeSlider").addEventListener("input", changeVolume);
  soundOn = getCookie("sound") != "off";
  soundLevel = Number(getCookie("volume")) || soundLevel;
  document.getElementById("musicButton").addEventListener("click", toggleMusic);
  musicOn = getCookie("music") != "off";
  document.getElementById("effectsButton").addEventListener("click", toggleEffects);
  effectsOn = getCookie("effects") != "off";
  showVolume();
  showMusic();
  showEffects();
  ["click", "keydown"].forEach((type) => document.addEventListener(type, startMusic));
  document.addEventListener("visibilitychange", updateMusic);
  // The settings cookie is written on every visit, so it marks someone who has played
  const firstVisit = !readStored("seenHelp") && !getCookie("listSize");

  document.getElementById("newsButton").addEventListener("click", showNews);
  // Before anything is saved, as that is how a new player is told apart
  if (!readStored("seen")) {
    writeStored("seen", firstVisit ? RELEASES[0].version : BEFORE_NEWS);
  }
  showNewsCount();

  showHints = getCookie("hints") != "off";
  document.getElementById("hintsToggle").checked = showHints;

  const savedGame = readStored("game");
  restoreSetting("listSize", savedGame ? savedGame.listSize : getCookie("listSize"));
  restoreSetting("maxNumber", savedGame ? savedGame.maxNumber : getCookie("maxNumber"));
  applySettings();
  showScore();
  if (savedGame) {
    resumeGame(savedGame);
  }

  document.getElementById("newGameButton").addEventListener("click", newGame);
  document.getElementById("playAgainButton").addEventListener("click", newGame);
  document.getElementById("discardButton").addEventListener("click", startGame);
  document.getElementById("challengeButton").addEventListener("click", challengeFriend);
  document.getElementById("dailyButton").addEventListener("click", playDaily);
  document.getElementById("shareButton").addEventListener("click", shareResult);
  document.getElementById("skipButton").addEventListener("click", skipNumber);
  document.getElementById("hintsToggle").addEventListener("change", toggleHints);
  document.addEventListener("keydown", moveWithArrows);
  fitBoard();
  window.addEventListener("resize", refitBoard);
  openChallengeLink();
  // Not available to a page opened from disk, which needs no connection anyway
  if (window.location.protocol != "file:") {
    navigator.serviceWorker?.register("sw.js").catch((error) => console.warn("No offline play", error));
  }
  if (firstVisit) {
    showHelp();
  }
};

// ---- Rules ----

// The rows of the closest numbers already placed: the last smaller one (or -1)
// and the first larger one (or the length of the board)
function neighbourRows(board, number) {
  const lastSmaller = board.reduce((last, spot, row) => (spot && spot < number ? row : last), -1);
  const firstLarger = board.findIndex((spot) => spot > number);
  return [lastSmaller, firstLarger == -1 ? board.length : firstLarger];
}

// The empty rows where the number keeps the list in order
function openRows(board, number) {
  const [above, below] = neighbourRows(board, number);
  return board
    .map((spot, row) => row)
    .filter((row) => row > above && row < below && !board[row]);
}

// A number that is not on the board yet.
// Every number range must be larger than the longest list, or this never finishes.
function drawNumber() {
  if (dailyDate) {
    return dailyNumbers(dailyDate)[filledCount() + (skipped ? 1 : 0)];
  }
  if (challenge) {
    return seededNumbers(challenge, spots.length, maxNumber)[filledCount() + (skipped ? 1 : 0)];
  }
  let number;
  do {
    number = Math.floor(Math.random() * maxNumber) + 1;
  } while (spots.includes(number) || number == skipped);
  return number;
}

// The numbers of one day's challenge, in the order they come up. Changing this
// changes the challenge for everyone, including games already under way.
function dailyNumbers(date) {
  return seededNumbers(date, DAILY_ROWS, DAILY_MAX);
}

function seededNumbers(seed, rows, highest) {
  const random = seededRandom(seed);
  const numbers = new Set();
  // One more than the rows, for the skip
  while (numbers.size <= rows) {
    numbers.add(Math.floor(random() * highest) + 1);
  }
  return [...numbers];
}

// Like Math.random, but the same seed always gives the same sequence (mulberry32)
function seededRandom(seed) {
  let state = [...seed].reduce((hash, char) => Math.imul(hash ^ char.charCodeAt(0), 16777619), 2166136261);
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), state | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function filledCount() {
  return spots.filter(Boolean).length;
}

// How many rows a simple player fills with these numbers. It puts each one where the hints
// would: as far down the open rows as the number is between the ones placed around them.
function computerScore(numbers, rows, highest) {
  const board = new Array(rows).fill(0);
  let skipUsed = false;
  for (const number of numbers) {
    const open = openRows(board, number);
    if (open.length) {
      const low = board[open[0] - 1] || 0;
      const high = board[open.at(-1) + 1] || highest + 1;
      board[open[Math.floor(((number - low - 1) / (high - low - 1)) * open.length)]] = number;
    } else if (skipUsed) {
      break;
    } else {
      skipUsed = true;
    }
  }
  return board.filter(Boolean).length;
}

// ---- Turns ----

function newGame() {
  closeEndCard();
  pendingChallenge = null;
  const saved = readStored("game");
  const chosen = (name) => Number(document.getElementById(name + "Select").value);
  // Coming back from the daily challenge picks up the free game it interrupted
  if (dailyDate && saved?.listSize == chosen("listSize") && saved.maxNumber == chosen("maxNumber")) {
    dailyDate = "";
    applySettings();
    resumeGame(saved);
  } else {
    newGameOr(null);
  }
}

// Start a new game, or the given challenge, asking first if a game in progress would be lost
function newGameOr(next) {
  closeEndCard();
  pendingChallenge = next;
  const saved = readStored("game");
  if (saved?.skipped || saved?.spots?.some(Boolean)) {
    document.getElementById("confirmCard").showModal();
  } else {
    startGame();
  }
}

function startGame() {
  closeEndCard();
  document.getElementById("confirmCard").close();
  dailyDate = "";
  const next = pendingChallenge;
  pendingChallenge = null;
  if (next) {
    restoreSetting("listSize", next.rows);
    restoreSetting("maxNumber", next.max);
  }
  applySettings();
  challenge = next?.seed || "";
  showNumber(drawNumber());
  updateGame();
  if (next?.share) {
    shareChallenge();
  }
}

// ---- Challenge a friend ----

// Share the challenge being played, or start a new one and share that
function challengeFriend() {
  if (challenge && !dailyDate) {
    shareChallenge();
    return;
  }
  newGameOr({
    seed: Math.random().toString(36).slice(2, 8),
    rows: document.getElementById("listSizeSelect").value,
    max: document.getElementById("maxNumberSelect").value,
    share: true,
  });
}

// A link looks like ?challenge=seed-rows-max. It comes from outside, so only offered settings are accepted.
function openChallengeLink() {
  const url = new URL(window.location.href);
  const match = /^([a-z0-9]{1,12})-(\d+)-(\d+)$/.exec(url.searchParams.get("challenge"));
  if (!match) {
    return;
  }
  // So that a reload carries on with the game instead of opening the link again
  url.searchParams.delete("challenge");
  window.history.replaceState(null, "", url);
  const [, seed, rows, max] = match;
  const offered = (name, value) => Array.from(document.getElementById(name + "Select").options).some((option) => option.value == value);
  const playing = challenge == seed && spots.length == rows && maxNumber == max;
  if (offered("listSize", rows) && offered("maxNumber", max) && !playing) {
    newGameOr({ seed, rows, max });
  }
}

function challengeLink() {
  const page = window.location.protocol == "file:" ? GAME_URL : window.location.origin + window.location.pathname;
  return `${page}?challenge=${challenge}-${spots.length}-${maxNumber}`;
}

// Use the device's share sheet, otherwise copy the link, otherwise show it
async function shareChallenge() {
  const url = challengeLink();
  try {
    if (navigator.share) {
      await navigator.share({ text: "Can you beat me at Numero? Same numbers for both of us.", url });
    } else {
      await navigator.clipboard.writeText(url);
      document.getElementById("challengeButton").textContent = "Link copied!";
    }
  } catch (error) {
    // Closing the share sheet is not a failure
    if (error.name != "AbortError") {
      window.prompt("Send this link to a friend:", url);
    }
  }
}

// Start today's challenge, or go back to it. It can only be played once.
function playDaily() {
  closeEndCard();
  dailyDate = today();
  setBoard(DAILY_ROWS, DAILY_MAX);
  const saved = readStored("daily");
  if (saved?.date == dailyDate) {
    skipped = saved.skipped || 0;
    saved.spots.forEach((number, row) => {
      if (number) {
        fillSpot(row, number);
      }
    });
  }
  if (filledCount() < spots.length) {
    showNumber(drawNumber());
  }
  updateGame();
}

// The player's local date, as 2026-12-22
function today() {
  return dayString(new Date());
}

function dayString(date) {
  const pad = (part) => String(part).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function dayBefore(day) {
  // Noon, so a clock change cannot skip a day
  const date = new Date(`${day}T12:00`);
  date.setDate(date.getDate() - 1);
  return dayString(date);
}

// event.detail is 0 when a button is pressed with the keyboard
function placeNumber(row, event) {
  const spotText = fillSpot(row, currentNumber);
  spotButtons().forEach((button) => {
    button.disabled = true;
  });
  flyToSpot(spotText);
  // A full board is a win, so there is no next number to draw
  if (filledCount() < spots.length) {
    showNumber(drawNumber());
  }
  updateGame({ played: true });
  if (event.detail == 0) {
    focusNear(row);
  }
}

function skipNumber() {
  skipped = currentNumber;
  showNumber(drawNumber());
  updateGame({ played: true });
}

// Show the number to be placed and open the rows that can take it
function showNumber(number) {
  currentNumber = number;
  numberTile.textContent = number;
  document.body.style.setProperty("--v", number / maxNumber);
  animate(numberTile, [{ transform: "scale(0.6) rotate(-6deg)" }, { transform: "none" }], { duration: 450, easing: SPRING });

  const rows = openRows(spots, number);
  // With the skip unused, a number with no room can still be thrown away
  lost = rows.length == 0 && skipped != 0;
  const buttons = spotButtons();
  rows.forEach((row) => {
    buttons[row].disabled = false;
  });
}

// Save the progress and show where the game stands. "played" marks a move just made,
// as opposed to a game being brought back, which is not counted or announced again.
function updateGame({ played = false } = {}) {
  const score = filledCount();
  if (!dailyDate && score > bestScore()) {
    writeStored(bestScoreKey(), score);
  }
  saveGame();
  showScore();
  showSkip();
  updateHints();
  showMessage(score);
  if (played) {
    announceMove(score);
  }
  if (lost) {
    const detail = markMissedGap();
    messageLabel.innerHTML = `<strong>You lost :(</strong><br>${detail}`;
    showEndCard("You lost", detail);
  } else if (score == spots.length) {
    showEndCard("You won!", "Every row is filled, in order.");
  }
}

// Sound and vibration for the move, and the stats once it ends the game
function announceMove(score) {
  const won = score == spots.length;
  if (won || lost) {
    recordResult(score, won);
  }
  if (won) {
    playSound([523, 659, 784, 1047], [40, 60, 40, 60, 80]);
  } else if (lost) {
    playSound([330, 247, 165], [200]);
  } else {
    playSound([660], [20]);
  }
}

// ---- Settings ----

// Select the saved choice, unless it is no longer one of the options
function restoreSetting(name, saved) {
  const select = document.getElementById(name + "Select");
  if (Array.from(select.options).some((option) => option.value == saved)) {
    select.value = saved;
  }
}

// Read the chosen settings, remember them and lay out an empty board
function applySettings() {
  const listSize = parseInt(document.getElementById("listSizeSelect").value);
  maxNumber = parseInt(document.getElementById("maxNumberSelect").value);
  setCookie("listSize", listSize);
  setCookie("maxNumber", maxNumber);
  setBoard(listSize, maxNumber);
}

// Lay out an empty board
function setBoard(listSize, highest) {
  maxNumber = highest;
  spots = new Array(listSize).fill(0);
  currentNumber = 0;
  skipped = 0;
  lost = false;
  challenge = "";
  document.getElementById("challengeButton").textContent = "Challenge a friend";
  buildBoard();
  showSkip();
  updateHints();
}

// ---- Board ----

function buildBoard() {
  const board = document.getElementById("board");
  board.innerHTML = spots.map((spot, row) => `<tr>
      <th>${row + 1}</th>
      <td>
        <span class="spotText" id="spotText${row + 1}"></span>
        <button class="spotButton" id="spotButton${row + 1}" disabled><span class="hint"></span><span class="plus">+</span></button>
      </td>
    </tr>`).join("");
  spotButtons().forEach((button, row) => {
    button.addEventListener("click", (event) => placeNumber(row, event));
  });
  fitBoard();
}

function spotButtons() {
  return Array.from(document.querySelectorAll(".spotButton"));
}

// Put a number in a row, in place of its button
function fillSpot(row, number) {
  spots[row] = number;
  const spotText = document.getElementById(`spotText${row + 1}`);
  spotText.textContent = number;
  spotText.style.setProperty("--v", number / maxNumber);
  spotButtons()[row].classList.add("hidden");
  return spotText;
}

// Split the rows into as many columns as it takes to see them all without scrolling
function fitBoard() {
  const board = document.getElementById("board");
  const phone = window.matchMedia(PHONE).matches;
  const gap = parseFloat(window.getComputedStyle(board.querySelector("tbody")).rowGap);
  const rowHeight = board.querySelector("tr").offsetHeight + gap;
  // On a phone the footer can stay below the fold
  const below = phone ? 16 : document.querySelector("footer").offsetHeight + 24;
  const room = window.innerHeight - board.getBoundingClientRect().top - window.scrollY - below;
  board.style.setProperty("--per-column", rowsPerColumn(spots.length, Math.floor((room + gap) / rowHeight)));
  fittedWidth = window.innerWidth;
}

// shortcut: 4 columns at most, so very short windows still scroll
function rowsPerColumn(rows, fit) {
  const columns = Math.min(4, Math.ceil(rows / Math.max(1, fit)));
  return Math.ceil(rows / columns);
}

// A phone's address bar changes the height while scrolling; don't reshuffle the board for that
function refitBoard() {
  if (window.innerWidth != fittedWidth || !window.matchMedia(PHONE).matches) {
    fitBoard();
  }
}

// ---- Skip and hints ----

function showSkip() {
  const button = document.getElementById("skipButton");
  button.disabled = !currentNumber || skipped != 0 || lost || filledCount() == spots.length;
  button.textContent = skipped ? "Skipped" : "Skip";
}

// For each empty row, an even share of the numbers between the ones placed around it
function rowHints(board, highest) {
  const hints = board.map(() => "");
  let low = 0;
  let first = 0;
  [...board, highest + 1].forEach((high, end) => {
    if (!high) {
      return;
    }
    const share = (high - low - 1) / (end - first);
    for (let row = first; row < end; row++) {
      const from = low + 1 + Math.floor((row - first) * share);
      const to = low + Math.floor((row - first + 1) * share);
      if (from <= to) {
        hints[row] = from == to ? `${from}` : `${from}–${to}`;
      }
    }
    low = high;
    first = end + 1;
  });
  return hints;
}

function updateHints() {
  const hints = showHints ? rowHints(spots, maxNumber) : [];
  spotButtons().forEach((button, row) => {
    const hint = hints[row] || "";
    button.querySelector(".hint").textContent = hint;
    button.setAttribute("aria-label", `Place in row ${row + 1}${hint && `, for about ${hint}`}`);
  });
}

function toggleHints(event) {
  showHints = event.target.checked;
  setCookie("hints", showHints ? "on" : "off");
  updateHints();
}

// ---- Stats and help ----

function statsKey() {
  return dailyDate ? "stats-daily" : `stats-${spots.length}-${maxNumber}`;
}

function readStats() {
  return readStored(statsKey()) || { played: 0, total: 0, streak: 0 };
}

function recordResult(score, won) {
  const { played, total, streak, days = 0, lastDay } = readStats();
  const stats = { played: played + 1, total: total + score, streak: won ? streak + 1 : 0 };
  if (dailyDate) {
    stats.days = lastDay == dayBefore(dailyDate) ? days + 1 : 1;
    stats.lastDay = dailyDate;
  }
  writeStored(statsKey(), stats);
}

function statsText() {
  const { played, total, streak, days, lastDay } = readStats();
  const average = played ? Math.round((total / played) * 10) / 10 : 0;
  const text = `Played ${played} · Average ${average} · Win streak ${streak}`;
  if (!dailyDate) {
    return text;
  }
  // Today's challenge can still be played, so yesterday keeps the streak alive
  const alive = lastDay == today() || lastDay == dayBefore(today());
  return `${text} · Day streak ${alive ? days : 0}`;
}

function showHelp() {
  const mode = dailyDate ? "Daily challenge" : `${spots.length} rows, 1–${maxNumber}`;
  document.getElementById("helpStats").textContent = `${mode}: ${statsText()}`;
  writeStored("seenHelp", true);
  document.getElementById("helpCard").showModal();
}

// ---- What's new ----

// A version this build does not know, saved by a newer one, counts as read
function unreadCount() {
  const seen = readStored("seen");
  return Math.max(0, RELEASES.findIndex((release) => release.version == seen));
}

function showNewsCount() {
  const unread = unreadCount();
  const count = document.getElementById("newsCount");
  count.textContent = unread || "";
  count.hidden = !unread;
  const button = document.getElementById("newsButton");
  button.classList.toggle("unread", unread > 0);
  if (unread) {
    button.setAttribute("aria-label", `What's new, ${unread} unread`);
  } else {
    button.removeAttribute("aria-label");
  }
}

// Opening the card marks everything as read; the "New" tags stay until the next time
function showNews() {
  const unread = unreadCount();
  const articles = RELEASES.map((release, i) => {
    const date = new Date(`${release.date}T00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
    return `<article class="${i < unread ? "unread" : ""}">
      <p class="release-meta">v${release.version} · ${date}${i < unread ? "<span>New</span>" : ""}</p>
      <b>${release.title}</b>
      <ul>${release.items.map((item) => `<li>${item}</li>`).join("")}</ul>
    </article>`;
  });
  if (unread) {
    articles.splice(unread, 0, '<p class="earlier">Earlier updates</p>');
    writeStored("seen", RELEASES[0].version);
    showNewsCount();
  }
  const list = document.getElementById("newsList");
  list.innerHTML = articles.join("");
  document.getElementById("newsCard").showModal();
  list.scrollTop = 0;
}

// ---- Sound ----

// Short generated tones, so there are no sound files to load
function playSound(notes, vibration) {
  if (!soundOn || !effectsOn) {
    return;
  }
  navigator.vibrate?.(vibration);
  if (!window.AudioContext) {
    return;
  }
  // Browsers only allow audio to start after a click or key press, so create it late
  audio ??= new AudioContext();
  notes.forEach((frequency, i) => {
    const start = audio.currentTime + i * 0.11;
    const tone = audio.createOscillator();
    const volume = audio.createGain();
    tone.frequency.value = frequency;
    volume.gain.setValueAtTime(GAINS[soundLevel], start);
    volume.gain.exponentialRampToValueAtTime(0.001, start + 0.1);
    tone.connect(volume).connect(audio.destination);
    tone.start(start);
    tone.stop(start + 0.1);
  });
}

function toggleSound() {
  soundOn = !soundOn;
  setCookie("sound", soundOn ? "on" : "off");
  showVolume();
}

// Sliding to 0 mutes, and leaves the level to come back to
function changeVolume(event) {
  const level = Number(event.target.value);
  soundOn = level > 0;
  if (soundOn) {
    soundLevel = level;
    setCookie("volume", level);
  }
  setCookie("sound", soundOn ? "on" : "off");
  showVolume();
}

function showVolume() {
  const level = soundOn ? soundLevel : 0;
  const slider = document.getElementById("volumeSlider");
  slider.value = level;
  slider.setAttribute("aria-valuetext", ["Muted", "Low", "Medium", "High"][level]);
  document.querySelector(".volume").dataset.level = level;
  const button = document.getElementById("muteButton");
  const label = soundOn ? "Mute" : "Unmute";
  button.setAttribute("aria-label", label);
  button.title = label;
  updateMusic();
}

function toggleEffects() {
  effectsOn = !effectsOn;
  setCookie("effects", effectsOn ? "on" : "off");
  showEffects();
}

function showEffects() {
  const button = document.getElementById("effectsButton");
  button.setAttribute("aria-pressed", effectsOn);
  button.title = effectsOn ? "Turn sound effects off" : "Turn sound effects on";
}

// ---- Music ----

function startMusic() {
  interacted = true;
  updateMusic();
}

function toggleMusic() {
  musicOn = !musicOn;
  setCookie("music", musicOn ? "on" : "off");
  showMusic();
  updateMusic();
}

function showMusic() {
  const button = document.getElementById("musicButton");
  button.setAttribute("aria-pressed", musicOn);
  button.title = musicOn ? "Turn music off" : "Turn music on";
}

// Play, stop or change the volume, to match the settings and whether the page is in view
function updateMusic() {
  if (!interacted || !soundOn || !musicOn || document.hidden || !window.AudioContext) {
    clearInterval(musicTimer);
    music?.disconnect();
    music = null;
    return;
  }
  audio ??= new AudioContext();
  audio.resume();
  const playing = music != null;
  music ??= audio.createGain();
  music.gain.value = GAINS[soundLevel] * 7.5;
  if (playing) {
    return;
  }
  music.connect(audio.destination);
  let step = 0;
  let next = audio.currentTime + 0.1;
  const schedule = () => {
    // Queued a little ahead, so a late timer leaves no gap
    for (; next < audio.currentTime + 1.5; next += MUSIC_STEP, step++) {
      MUSIC.forEach(playMusicNote.bind(null, step, next));
    }
  };
  schedule();
  musicTimer = setInterval(schedule, 200);
}

function playMusicNote(step, start, part) {
  const note = part.notes[step % part.notes.length];
  if (!note) {
    return;
  }
  const tone = audio.createOscillator();
  const volume = audio.createGain();
  tone.type = part.wave;
  tone.frequency.value = 440 * 2 ** ((note - 69) / 12);
  volume.gain.setValueAtTime(0.0001, start);
  volume.gain.exponentialRampToValueAtTime(part.gain, start + 0.02);
  volume.gain.exponentialRampToValueAtTime(0.0001, start + part.length);
  tone.connect(volume).connect(music);
  tone.start(start);
  tone.stop(start + part.length);
}

// ---- Keyboard ----

function openButtons() {
  return spotButtons().filter((button) => !button.disabled && !button.classList.contains("hidden"));
}

// Up and down go to the previous and next open row, left and right to another column
function moveWithArrows(event) {
  const buttons = spotButtons();
  const current = buttons.indexOf(document.activeElement);
  const open = openButtons().map((button) => buttons.indexOf(button));
  // Leave the arrows alone in the settings and the end card
  if (!open.length || (current == -1 && document.activeElement != document.body)) {
    return;
  }
  const perColumn = Number(document.getElementById("board").style.getPropertyValue("--per-column"));
  const step = { ArrowUp: -1, ArrowDown: 1, ArrowLeft: -perColumn, ArrowRight: perColumn }[event.key];
  if (!step) {
    return;
  }
  event.preventDefault();
  let target;
  if (current == -1) {
    target = step > 0 ? open[0] : open[open.length - 1];
  } else {
    // The open row closest to one step away, in that direction
    const ahead = open.filter((row) => (row - current) * step > 0);
    target = ahead.sort((a, b) => Math.abs(a - current - step) - Math.abs(b - current - step))[0];
  }
  buttons[target]?.focus();
}

// Keep the keyboard on the board after placing a number
function focusNear(row) {
  const buttons = spotButtons();
  openButtons()
    .sort((a, b) => Math.abs(buttons.indexOf(a) - row) - Math.abs(buttons.indexOf(b) - row))[0]
    ?.focus();
}

// ---- Score and messages ----

function bestScoreKey() {
  return `best-${spots.length}-${maxNumber}`;
}

function bestScore() {
  return readStored(bestScoreKey()) || 0;
}

function showScore() {
  document.getElementById("scoreLabel").innerHTML = scoreMarkup();
}

function scoreMarkup() {
  const extra = dailyDate ? "Daily" : `Best <strong>${bestScore()}</strong>`;
  return `Score <strong>${filledCount()}</strong>/${spots.length} <span>${extra}</span>`;
}

function showMessage(score) {
  document.body.classList.toggle("lost", lost);
  let message = dailyDate && score == 0 ? "Daily challenge: everyone gets these numbers today." : "";
  if (lost) {
    animate(numberTile, [0, -10, 10, -7, 7, 0].map((x) => ({ transform: `translateX(${x}px)` })), { duration: 450 });
  } else if (currentNumber && score < spots.length && !openRows(spots, currentNumber).length) {
    message = `No room for ${currentNumber}. Skip it to carry on.`;
  } else if (score == Math.round(spots.length / 4)) {
    message = "Keep at it!";
  } else if (score == Math.round(spots.length / 2)) {
    message = "Halfway point!";
  } else if (score == Math.round(spots.length * 3 / 4)) {
    message = "You're almost there!";
  } else if (score == spots.length) {
    message = "You won! Here's a star.";
    numberTile.textContent = "⭐";
    celebrate();
  }
  messageLabel.innerHTML = message && `<strong>${message}</strong>`;
}

// ---- End of the game ----

// Light up the rows the last number had to fit between, and say where that was
function markMissedGap() {
  const [above, below] = neighbourRows(spots, currentNumber);
  const mark = (row, name) => document.getElementById(`spotText${row + 1}`)?.classList.add(name);
  mark(above, "gap-below");
  mark(below, "gap-above");
  let place = `between rows ${above + 1} and ${below + 1}`;
  if (above == -1) {
    place = "above row 1";
  } else if (below == spots.length) {
    place = `below row ${spots.length}`;
  }
  return `${currentNumber} had to go ${place}.`;
}

function showEndCard(title, detail) {
  document.getElementById("endTitle").textContent = title;
  document.getElementById("endDetail").textContent = detail;
  document.getElementById("endScore").innerHTML = scoreMarkup();
  document.getElementById("endStats").textContent = statsText();
  showRival();
  document.getElementById("shareButton").hidden = !dailyDate;
  document.getElementById("shareButton").textContent = "Share";
  if (dailyDate) {
    // Drawn ahead of the click: browsers only allow sharing right after one
    shareImage = drawShareImage();
  }
  document.getElementById("playAgainButton").textContent = dailyDate ? "Free play" : "Play again";
  cardTimer = setTimeout(() => document.getElementById("endCard").showModal(), CARD_DELAY);
}

// The computer can only play the same numbers when they are known from a seed
function showRival() {
  const rival = document.getElementById("endRival");
  const seed = dailyDate || challenge;
  rival.hidden = !seed;
  if (seed) {
    const score = computerScore(seededNumbers(seed, spots.length, maxNumber), spots.length, maxNumber);
    rival.textContent = `The computer got ${score}/${spots.length} with these numbers.`;
  }
}

function closeEndCard() {
  clearTimeout(cardTimer);
  document.getElementById("endCard").close();
}

// A picture of the score and which rows were filled, without giving the numbers away
async function drawShareImage() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1080;
  const context = canvas.getContext("2d");
  const font = window.getComputedStyle(document.body).fontFamily;
  const write = (text, x, y, size, color, align = "center") => {
    context.font = `700 ${size}px ${font}`;
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(text, x, y);
  };

  context.fillStyle = "#171b40";
  context.fillRect(0, 0, 1080, 1080);

  // Opened straight from disk, a picture with an image file in it cannot be exported
  if (window.location.protocol == "file:") {
    write("Numero", 540, 160, 90, "#eceffe");
  } else {
    const logo = new Image();
    logo.src = "images/logo/png/horizontal-dark.png";
    await logo.decode();
    context.drawImage(logo, 340, 60, 400, 128);
  }

  write(`Daily challenge · ${dailyDate}`, 540, 260, 40, "#a9b1de");
  write(`${filledCount()}/${spots.length}`, 540, 380, 110, "#eceffe");

  // Two columns of ten, like the board
  spots.forEach((spot, row) => {
    const x = row < 10 ? 190 : 610;
    const y = 430 + (row % 10) * 52;
    context.fillStyle = spot ? "#ffa4ba" : "#2a3064";
    context.beginPath();
    context.roundRect(x, y, 340, 40, 10);
    context.fill();
    write(row + 1, x - 14, y + 30, 26, "#a9b1de", "right");
  });

  write(GAME_URL.replace("https://", "").replace(/\/$/, ""), 540, 1030, 34, "#a9b1de");
  return new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
}

// Use the device's share sheet if it takes pictures, otherwise copy it, otherwise download it
async function shareResult() {
  const button = document.getElementById("shareButton");
  const image = await shareImage;
  const file = new File([image], `numero-${dailyDate}.png`, { type: "image/png" });
  try {
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], text: GAME_URL });
    } else {
      await navigator.clipboard.write([new ClipboardItem({ "image/png": image })]);
      button.textContent = "Copied!";
    }
  } catch (error) {
    // Closing the share sheet is not a failure
    if (error.name != "AbortError") {
      downloadImage(file);
      button.textContent = "Saved!";
    }
  }
}

function downloadImage(file) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(file);
  link.download = file.name;
  link.click();
  URL.revokeObjectURL(link.href);
}

// ---- Animation ----

function animate(element, keyframes, options) {
  if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    element.animate(keyframes, options);
  }
}

// Move the placed number from the panel into its row
function flyToSpot(spotText) {
  const from = numberTile.getBoundingClientRect();
  const to = spotText.getBoundingClientRect();
  const x = from.left + from.width / 2 - (to.left + to.width / 2);
  const y = from.top + from.height / 2 - (to.top + to.height / 2);
  animate(spotText, [
    { transform: `translate(${x}px, ${y}px) scale(0.5, 1.6)`, zIndex: 2 },
    { transform: "none", zIndex: 2 },
  ], { duration: 480, easing: "cubic-bezier(0.3, 1.2, 0.4, 1)" });
}

// Send a wave down the finished board
function celebrate() {
  document.querySelectorAll(".spotText").forEach((spotText, row) => {
    animate(spotText, [
      { transform: "none" },
      { transform: "translateX(3%) scale(1.02)", filter: "brightness(1.12)" },
      { transform: "none" },
    ], { duration: 600, delay: 450 + row * 45, iterations: 2, easing: "ease-in-out" });
  });
}

// ---- Dark mode ----

function toggleDarkMode() {
  const dark = document.body.classList.toggle("dark-mode");
  const label = dark ? "Switch to light mode" : "Switch to dark mode";
  darkModeButton.setAttribute("aria-label", label);
  darkModeButton.title = label;
}

function saveDarkMode() {
  setCookie("darkMode", document.body.classList.contains("dark-mode") ? "on" : "off");
}

// ---- Storage ----

// Storage can be blocked or hold broken data. The game must still work, just without memory.
function readStored(key) {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
}

function writeStored(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (error) {
    console.warn("Could not save " + key, error);
  }
}

// Only an ongoing game can be resumed, so a finished one is cleared
function saveGame() {
  // A daily challenge is kept even when finished, so it cannot be replayed
  if (dailyDate) {
    writeStored("daily", { date: dailyDate, spots, skipped });
    return;
  }
  const ongoing = !lost && filledCount() < spots.length;
  writeStored("game", ongoing ? {
    listSize: spots.length,
    maxNumber,
    current: currentNumber,
    skipped,
    spots,
    challenge,
  } : null);
}

function resumeGame(game) {
  // Skip a game saved with settings that are no longer offered
  if (game.listSize != spots.length || game.maxNumber != maxNumber) {
    return;
  }
  skipped = game.skipped || 0;
  challenge = game.challenge || "";
  game.spots.forEach((number, row) => {
    if (number) {
      fillSpot(row, number);
    }
  });
  showNumber(game.current);
  updateGame();
}

function getCookie(name) {
  const prefix = name + "=";
  const cookie = decodeURIComponent(document.cookie)
    .split(";")
    .map((part) => part.trimStart())
    .find((part) => part.startsWith(prefix));
  return cookie ? cookie.slice(prefix.length) : "";
}

function setCookie(name, value) {
  const expires = new Date(Date.now() + 180 * 24 * 60 * 60 * 1000);
  document.cookie = `${name}=${value};expires=${expires.toUTCString()};path=/`;
}
