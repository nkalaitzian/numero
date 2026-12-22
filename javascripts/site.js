// This is where it all goes :)

window.onload = function () {
  init();
};

let titleParagraph = null;
let rngText = null;
let rngLabel = null;
let spotButtons = [];
let listSize = 20;
let maxNumber = 1000;
let assignedNumbers = [];
let score = 0;
let lost = false;
let darkModeButton = null;

function init() {
  rngText = document.getElementById("rngText");
  rngLabel = document.getElementById("rngLabel");
  titleParagraph = document.getElementById("titleParagraph");
  darkModeButton = document.getElementById('darkModeToggleButton');
  darkModeButton.addEventListener('click', darkModeToggle);
  if (getCookie('darkMode') == 'on') {
    darkModeToggle();
  }
  titleParagraph.innerHTML = "Numbers Game";
  restoreSetting("listSize");
  restoreSetting("maxNumber");
  applySettings();
  updateScoreLabel();
  document.getElementById("newGameButton").addEventListener("click", newGame);
}

// Select the saved choice, unless it is no longer one of the options
function restoreSetting(name) {
  const select = document.getElementById(name + "Select");
  const saved = getCookie(name);
  if (Array.from(select.options).some((option) => option.value == saved)) {
    select.value = saved;
  }
}

// Read the chosen settings, remember them and lay out an empty board.
// Every number range must be larger than the longest list, or generateRng never finishes.
function applySettings() {
  listSize = parseInt(document.getElementById("listSizeSelect").value);
  maxNumber = parseInt(document.getElementById("maxNumberSelect").value);
  setCookie("listSize", listSize);
  setCookie("maxNumber", maxNumber);
  buildBoard();
}

function buildBoard() {
  let rows = "";
  for (let i = 1; i <= listSize; i++) {
    rows += `<tr>
      <th>${i}</th>
      <td>
        <span class="spotText" id="spotText${i}"></span>
        <button class="spotButton" id="spotButton${i}" aria-label="Place in row ${i}" data-text-target="spotText${i}" disabled>+</button>
      </td>
    </tr>`;
  }
  document.getElementById("board").innerHTML = rows;
  spotButtons = Array.from(document.getElementsByClassName("spotButton"));
  spotButtons.forEach((spotButton) => {
    spotButton.addEventListener("click", assignNumber);
  });
}

// Massively enable all assign buttons
function toggleSpotButtons(toggleState) {
  spotButtons.forEach((spotButton) => {
    if (toggleState) {
      enableSpotButton(spotButton);
    } else {
      disableSpotButton(spotButton);
    }
  });
}

// Check if the RNG is inside the bounds of the already assigned numbers
function canAssignRngValue(rngValue) {
  firstButtonText = buttonSpotText(spotButtons[0]);
  lastButtonText = buttonSpotText(spotButtons[spotButtons.length - 1]);

  if (firstButtonText != '' && parseInt(firstButtonText) > rngValue) {
    return false;
  } else if (lastButtonText != '' && parseInt(lastButtonText) < rngValue) {
    return false;
  }
  return true;
}

// Check which buttons are eligible to be enabled
function enableSpotButtons(rngValue) {
  eligibleButtons = [];
  if (assignedNumbers.length == 0) {
    eligibleButtons = spotButtons;
  } else if (!canAssignRngValue(rngValue)) {
    eligibleButtons = [];
  } else {
    startIndex = -1;
    endIndex = -1;
    for (let i = 0; i < spotButtons.length; i++) {
      currentButton = spotButtons[i];
      currentText = buttonSpotText(currentButton);
      if (currentText != '') {
        currentCellNumber = parseInt(currentText);
        if (rngValue < currentCellNumber) {
          endIndex = i-1;
          break;
        }
      }
    }
    for (let i = (spotButtons.length - 1); i > 0; i--) {
      currentButton = spotButtons[i];
      currentText = buttonSpotText(currentButton);
      if (currentText != '') {
        currentCellNumber = parseInt(currentText);
        if (rngValue > currentCellNumber) {
          console.log(`Compared rngValue: ${rngValue} with cell value: ${currentCellNumber}`);
          startIndex = i+1;
          break;
        }
      }
    }
    if (endIndex == -1) {
      endIndex = spotButtons.length;
    }
    if (startIndex == -1) {
      startIndex = 0;
    }

    // console.log(`RngValue: ${rngValue}, startIndex: ${startIndex}, endIndex: ${endIndex}`);
    for (let y = startIndex; y <= endIndex; y++) {
      currentButton = spotButtons[y];
      if (currentButton != null && !Array.prototype.slice.call(currentButton.classList).includes('hidden')) {
        eligibleButtons.push(currentButton);
      }
    }
  }
  if (eligibleButtons.length == 0) {
    lost = true;
    toggleSpotButtons(false);
    return;
  }
  eligibleButtons.forEach((spotButton) => {
    enableSpotButton(spotButton);
  });
}

function buttonSpotText(spotButton) {
  if (spotButton == null) {
    return "";
  }
  targetTextId = spotButton.dataset["textTarget"];
  textTarget = document.getElementById(targetTextId);
  return textTarget.innerHTML;
}

function enableSpotButton(spotButton) {
  targetTextId = spotButton.dataset["textTarget"];
  textTarget = document.getElementById(targetTextId);
  if (textTarget.innerHTML == '') {
    spotButton.disabled = false;
  }
}

function disableSpotButton(spotButton) {
  spotButton.disabled = true;
}

// Generate the RNG whilst checking that the generate number was not already generated.
function generateRng() {
  newRng = Math.floor(Math.random() * maxNumber) + 1;
  while (assignedNumbers.includes(newRng)) {
    newRng = Math.floor(Math.random() * maxNumber) + 1;
  }
  return newRng;
}

// Assign the RNG to the Label & enable the appropriate buttons
function generateAndAssignRng() {
  rngValue = generateRng();
  rngText.innerHTML = rngValue;
  document.body.style.setProperty("--v", rngValue / maxNumber);
  animate(rngText, [{ transform: "scale(0.6) rotate(-6deg)" }, { transform: "none" }], { duration: 450, easing: SPRING });
  enableSpotButtons(rngValue);
}

function assignNumber(spotButton) {
  targetTextId = spotButton.target.dataset["textTarget"];
  textTarget = document.getElementById(targetTextId);
  textTarget.innerHTML = rngText.innerHTML;
  assignedNumbers.push(parseInt(rngText.innerHTML));
  toggleSpotButtons(false);
  spotButton.target.classList.add("hidden");
  textTarget.style.setProperty("--v", rngText.innerHTML / maxNumber);
  flyToSpot(textTarget);
  // A full board is a win, so there is no next number to draw
  if (assignedNumbers.length < spotButtons.length) {
    generateAndAssignRng();
  }
  updateScore(score + 1);
}

const SPRING = "cubic-bezier(0.3, 1.5, 0.5, 1)";

function animate(element, keyframes, options) {
  if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    element.animate(keyframes, options);
  }
}

// Move the placed number from the panel into its row
function flyToSpot(spotText) {
  const from = rngText.getBoundingClientRect();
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
  spotButtons.forEach((spotButton, i) => {
    animate(document.getElementById(spotButton.dataset["textTarget"]), [
      { transform: "none" },
      { transform: "translateX(3%) scale(1.02)", filter: "brightness(1.12)" },
      { transform: "none" },
    ], { duration: 600, delay: 450 + i * 45, iterations: 2, easing: "ease-in-out" });
  });
}

function updateScoreLabel() {
  document.getElementById("scoreLabel").innerHTML = "Score <strong>" + score + "</strong>/" + listSize;
}

function updateScore(newScore) {
  score = newScore;
  updateScoreLabel();
  document.body.classList.toggle("lost", lost);
  if (lost) {
    rngLabel.innerHTML = "<strong>No available moves.<br>You lost :(</strong>";
    animate(rngText, [0, -10, 10, -7, 7, 0].map((x) => ({ transform: `translateX(${x}px)` })), { duration: 450 });
  } else if (score == Math.round(listSize / 4)) {
    rngLabel.innerHTML = "<strong>Keep at it!</strong>";
  } else if (score == Math.round(listSize / 2)) {
    rngLabel.innerHTML = "<strong>Halfway point!</strong>";
  } else if (score == Math.round(listSize * 3 / 4)) {
    rngLabel.innerHTML = "<strong>You're almost there!</strong>";
  } else if (score == listSize) {
    rngLabel.innerHTML = "<strong>You won! Here's a star.</strong>";
    rngText.innerHTML = "⭐";
    celebrate();
  } else {
    rngLabel.innerHTML = "";
  }
}

function darkModeToggle() {
  var element = document.body;
  element.classList.toggle("dark-mode");
  if (Array.prototype.slice.call(element.classList).includes('dark-mode')) {
    darkModeButton.innerHTML = 'Light Mode';
    setCookie('darkMode', 'on');
  } else {
    darkModeButton.innerHTML = 'Dark Mode';
    setCookie('darkMode', 'off');
  }
}

function newGame() {
  applySettings();
  titleParagraph.innerHTML = "Numbers Game";
  assignedNumbers = [];
  lost = false;
  generateAndAssignRng();
  updateScore(0);
}

function getCookie(cookieName) {
  let cookie = cookieName + '=';
  let cookies =  decodeURIComponent(document.cookie).split(';');
  for (let i = 0; i < cookies.length; i++) {
    let c = cookies[i];
    while (c.charAt(0) == ' ') {
      c = c.substring(1);
    }
    if (c.indexOf(cookie) == 0) {
      return c.substring(cookie.length, c.length);
    }
  }
  return '';
}

function setCookie(cookieName, cookieValue) {
  const d = new Date();
  d.setTime(d.getTime() + (180*24*60*60*1000));
  let expires = "expires="+ d.toUTCString();
  document.cookie = cookieName + "=" + cookieValue + ";" + expires + ";path=/";
}