# Numbers Game logo guide

**Idea:** the № sign, with its "o" as a number tile landing on its slot.

## Which file to use

| Where | File |
|---|---|
| Light background | `svg/horizontal-color.svg` |
| Dark background | `svg/horizontal-dark.svg` |
| Narrow or square space | `svg/stacked-*.svg` or `svg/symbol-*.svg` |
| One-colour use | `*-black`, `*-white` or `*-navy` |
| Browser tab, phone home screen | `icons/` (tags in `icons/head-snippet.html`) |

Use SVG where you can. `png/` has transparent copies for everything else.

## Space and size

- **Clear space:** keep one pink tile's width empty on every side of the artwork.
- **Minimum width on screen:** horizontal 120 px, stacked 80 px, symbol 24 px. Below that, use `icons/favicon.svg`.

## Colour

| Name | HEX | RGB | CMYK (approx.) | Use |
|---|---|---|---|---|
| Navy | `#1d2358` | 29, 35, 88 | 67, 60, 0, 65 | N, slot and name on light |
| Pink | `#e53975` | 229, 57, 117 | 0, 75, 49, 10 | Tile on light |
| Pale blue | `#eceffe` | 236, 239, 254 | 7, 6, 0, 0 | N, slot and name on dark |
| Light pink | `#ffa4ba` | 255, 164, 186 | 0, 36, 27, 0 | Tile on dark |

CMYK values are calculated, not proofed. Ask a printer for a proof first.

## Type

The name is Ubuntu Bold, already converted to outlines. Don't retype it.

## Don't

- Stretch, rotate, or add shadows or gradients.
- Move the tile or slot, or colour the N pink.
- Put the colour version on a dark or busy background.
