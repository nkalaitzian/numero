// This is where it all goes :)

window.onload = function () {
  init();
};

let titleParagraph = null;
let rngText = null;
let rngLabel = null;
let spotButtons = [];
let maxValueFilled = "-1";
let minValueFilled = "1001";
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
  spotButtons = Array.prototype.slice.call(
    document.getElementsByClassName("spotButton"),
  );
  spotButtons.forEach((spotButton) => {
    spotButton.addEventListener("click", (sB) => assignNumber(sB));
  });
  toggleSpotButtons(false);
  document.getElementById("newGameButton").addEventListener("click", newGame);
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
  lastButtonText = buttonSpotText(spotButtons[19]);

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
  if (minValueFilled == '1001' && maxValueFilled == '-1') {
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
      endIndex = 20;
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
  newRng = Math.floor(Math.random() * 1000) + 1;
  while (assignedNumbers.includes(newRng)) {
    newRng = Math.floor(Math.random() * 1000) + 1;
  }
  return newRng;
}

// Assign the RNG to the Label & enable the appropriate buttons
function generateAndAssignRng() {
  rngValue = generateRng();
  rngText.innerHTML = rngValue;
  document.body.style.setProperty("--v", rngValue / 1000);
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
  textTarget.style.setProperty("--v", rngText.innerHTML / 1000);
  flyToSpot(textTarget);
  if (rngText.innerHTML > maxValueFilled) {
    maxValueFilled = rngText.innerHTML;
  }
  if (rngText.innerHTML < minValueFilled) {
    minValueFilled = rngText.innerHTML;
  }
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

function updateScore(newScore) {
  score = newScore;
  scoreLabel = document.getElementById("scoreLabel");
  scoreLabel.innerHTML = "Score <strong>" + score + "</strong>/20";
  document.body.classList.toggle("lost", lost);
  if (lost) {
    rngLabel.innerHTML = "<strong>No available moves.<br>You lost :(</strong>";
    animate(rngText, [0, -10, 10, -7, 7, 0].map((x) => ({ transform: `translateX(${x}px)` })), { duration: 450 });
  } else if (score == 5) {
    rngLabel.innerHTML = "<strong>Keep at it!</strong>";
  } else if (score == 10) {
    rngLabel.innerHTML = "<strong>Halfway point!</strong>";
  } else if (score == 15) {
    rngLabel.innerHTML = "<strong>You're almost there!</strong>";
  } else if (score == 20) {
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
  toggleSpotButtons(false);
  spotButtons.forEach((spotButton) => {
    spotButton.classList.remove("hidden");
    targetTextId = spotButton.dataset["textTarget"];
    textTarget = document.getElementById(targetTextId);
    textTarget.innerHTML = "";
  });
  rngText.innerHTML = "";
  maxValueFilled = "-1";
  minValueFilled = "1001";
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