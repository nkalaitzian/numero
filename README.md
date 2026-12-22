# Numero

A small number-sorting game for your browser. Fill the whole list with random numbers, in order, without getting stuck.

**[Play Numero](https://nkalaitzian.github.io/numero/)**

## How to play

1. Click **New Game** to draw a random number.
2. Pick a row for it. The list must run from lowest at the top to highest at the bottom, and the rows you can use light up.
3. A new number is drawn each time you place one. Placed numbers can't be moved, so leave room for what might come next.

Fill every row and you win. If a number has no row to go in, the game is over.

## Help along the way

- **Hints:** each empty row shows roughly which numbers belong there, based on the ones already placed. Untick **Hints** for a harder game.
- **Skip:** once per game, throw a number away. If a number has no row and you still have your skip, the game waits for you to use it.
- **Keyboard:** the arrow keys move between open rows, and Enter places the number.
- **Sound:** short tones and, on phones that support it, vibration. Hover the speaker button at the top to set the volume, or press it to mute both.
- **Music:** a calm loop that starts with your first click or key press. The note button in the volume bar turns off just the music, and the bell button just the sound effects and vibration.
- **Stats:** games played, average score and win streak show when a game ends and under **?**, along with how to play. The daily challenge also counts your day streak: days in a row with a finished challenge.

**What's new**, at the bottom of the page, lists what changed since your last visit.

## Challenge a friend

Press **Challenge a friend** to start a game and get a link to it. Whoever opens the link plays the same numbers in the same order, with the same rows and number range. Press it again during the game to send the link once more.

## Daily challenge

Press **Daily** to play the day's challenge: 20 rows, numbers 1 to 1000, and everyone gets the same numbers in the same order. You get one attempt a day, and **Free play** or **New Game** takes you back to the game you left. When it ends, see how many rows a simple computer player filled with the same numbers (challenge games show this too), and **Share** a picture of your score and which rows you filled.

## Make it easier or harder

The standard game has 20 rows and numbers from 1 to 1000. You can choose 10 to 30 rows, and a highest number from 100 to 5000. Fewer rows make an easier game. Changes apply when you start a new game.

## Play offline

After one visit the game opens without a connection, and you can install it from your browser like an app.

## Your progress

Your best score for each combination of settings is saved in your browser. So is a game in progress: close the page, and you can carry on when you come back. **New Game** asks before throwing it away.

## What's next

Planned features are tracked in the [Numero roadmap](https://claude.ai/artifact/FrSqZ47uMxWfqA27CrpNKZ).

## Development

The game is plain HTML, CSS and JavaScript with no build step: open `index.html` to run it. The checks need [Node.js](https://nodejs.org/) 24 or newer.

```sh
npm ci
npx playwright install chromium   # first time only
npm run lint
npm test
```
