# Numero

- Every feature adds a release to `javascripts/changelog.js` in its pull request, written for players. Fixes and docs don't need one.
- Once merged, tag the merge commit and push the tag: `git tag -a v<version> -m "<the release's title>"`. Never move a published tag.
- `npm run lint` and `npm test` must pass.
- Every pull request includes screenshots in its description, so it can be judged before merging: phone and desktop width, and dark mode where it matters. For a change with nothing to see, show it working in the game, or say there is nothing to show. Upload them with `gh pr create --attach` or `gh pr edit --attach`, not through a branch or raw links.
