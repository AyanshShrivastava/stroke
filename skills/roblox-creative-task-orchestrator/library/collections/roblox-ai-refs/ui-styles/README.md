# UI captures

Roblox interfaces: shops, inventories, reward screens and HUDs.

## Folders

| Folder | What it shows |
| :--- | :--- |
| `120-community-shops/` | Shop grids and product cards |
| `121-community-inventories-trading/` | Inventory grids, item slots, trading |
| `122-community-menus-rewards/` | Reward, daily and menu panels |
| `123-community-huds/` | In-game HUD layouts |
| `124-community-fantasy-scifi/` | Themed full-screen sets |
| `130-real-game-guis/` | Captures from shipped games |

Creator posts about interfaces and UI tooling are linked in
[x-refs/ui.md](../x-refs/ui.md).

## How to read a capture

1. **Decide the screen type first.** A HUD, a modal and a shop grid have
   different density budgets.
2. **Find the spacing grid** and stay on it.
3. **Count the text sizes.** Three or four is normal.
4. **Name the colour roles**: background, surface, stroke, text, accent, danger.
5. **Look for states**: pressed, disabled, locked, cooldown.

## Turning it into Roblox UI

Lay out with `UIListLayout`, `UIGridLayout`, `UIPadding` and
`UIAspectRatioConstraint`. Test at 1920x1080, 1280x720, a phone aspect and with
gamepad selection visible.

## Rights

Interfaces belong to their games and authors. Inspiration only: do not copy
icons, fonts or logos.
