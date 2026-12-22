// Numero: place random numbers into a list so it stays in order, lowest at the top.

const SPRING = "cubic-bezier(0.3, 1.5, 0.5, 1)";
const PHONE = "(max-width: 640px)";
// Long enough to see the finished board before the card covers it
const CARD_DELAY = 1800;

// Page elements, looked up once the page has loaded
let numberTile = null;
let messageLabel = null;
let darkModeButton = null;

// The game. A spot holds the number placed in that row, or 0 while it is empty.
let spots = [];
let currentNumber = 0;
let maxNumber = 1000;
let lost = false;

let fittedWidth = 0;
let cardTimer = 0;

window.onload = function () {
  numberTile = document.getElementById("rngText");
  messageLabel = document.getElementById("rngLabel");
  darkModeButton = document.getElementById("darkModeToggleButton");
  darkModeButton.addEventListener("click", toggleDarkMode);
  if (getCookie("darkMode") == "on") {
    toggleDarkMode();
  }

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
  fitBoard();
  window.addEventListener("resize", refitBoard);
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
  let number;
  do {
    number = Math.floor(Math.random() * maxNumber) + 1;
  } while (spots.includes(number));
  return number;
}

function filledCount() {
  return spots.filter(Boolean).length;
}

// ---- Turns ----

function newGame() {
  clearTimeout(cardTimer);
  document.getElementById("endCard").close();
  applySettings();
  lost = false;
  showNumber(drawNumber());
  updateGame();
}

function placeNumber(row) {
  const spotText = fillSpot(row, currentNumber);
  spotButtons().forEach((button) => {
    button.disabled = true;
  });
  flyToSpot(spotText);
  // A full board is a win, so there is no next number to draw
  if (filledCount() < spots.length) {
    showNumber(drawNumber());
  }
  updateGame();
}

// Show the number to be placed and open the rows that can take it
function showNumber(number) {
  currentNumber = number;
  numberTile.textContent = number;
  document.body.style.setProperty("--v", number / maxNumber);
  animate(numberTile, [{ transform: "scale(0.6) rotate(-6deg)" }, { transform: "none" }], { duration: 450, easing: SPRING });

  const rows = openRows(spots, number);
  lost = rows.length == 0;
  const buttons = spotButtons();
  rows.forEach((row) => {
    buttons[row].disabled = false;
  });
}

// Save the progress and show where the game stands
function updateGame() {
  const score = filledCount();
  if (score > bestScore()) {
    writeStored(bestScoreKey(), score);
  }
  saveGame();
  showScore();
  showMessage(score);
  if (lost) {
    const detail = markMissedGap();
    messageLabel.innerHTML = `<strong>You lost :(</strong><br>${detail}`;
    showEndCard("You lost", detail);
  } else if (score == spots.length) {
    showEndCard("You won!", "Every row is filled, in order.");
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
  spots = new Array(listSize).fill(0);
  buildBoard();
}

// ---- Board ----

function buildBoard() {
  const board = document.getElementById("board");
  board.innerHTML = spots.map((spot, row) => `<tr>
      <th>${row + 1}</th>
      <td>
        <span class="spotText" id="spotText${row + 1}"></span>
        <button class="spotButton" id="spotButton${row + 1}" aria-label="Place in row ${row + 1}" disabled>+</button>
      </td>
    </tr>`).join("");
  spotButtons().forEach((button, row) => {
    button.addEventListener("click", () => placeNumber(row));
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
  return `Score <strong>${filledCount()}</strong>/${spots.length} <span>Best <strong>${bestScore()}</strong></span>`;
}

function showMessage(score) {
  document.body.classList.toggle("lost", lost);
  let message = "";
  if (lost) {
    animate(numberTile, [0, -10, 10, -7, 7, 0].map((x) => ({ transform: `translateX(${x}px)` })), { duration: 450 });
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
  cardTimer = setTimeout(() => document.getElementById("endCard").showModal(), CARD_DELAY);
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
  setCookie("darkMode", dark ? "on" : "off");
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
  const ongoing = !lost && filledCount() < spots.length;
  writeStored("game", ongoing ? {
    listSize: spots.length,
    maxNumber,
    current: currentNumber,
    spots,
  } : null);
}

function resumeGame(game) {
  // Skip a game saved with settings that are no longer offered
  if (game.listSize != spots.length || game.maxNumber != maxNumber) {
    return;
  }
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
