# Numero

- Every feature adds a release to `javascripts/changelog.js` in its pull request, written for players. Fixes and docs don't need one.
- Once merged, tag the merge commit and push the tag: `git tag -a v<version> -m "<the release's title>"`. Never move a published tag.
- `npm run lint` and `npm test` must pass.
