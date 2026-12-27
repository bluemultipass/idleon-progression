# Idleon Progression
A local, account-specific progression planner. Damage is the first module; the shared save, inventory, resource overrides, simulations and ranking are intended for future domains (AFK, skilling, production). No cloud account access or credentials.

## Static web deployment
GitHub Pages serves the built static HTML, JavaScript and catalog. No server or login is required to use it. Repository Settings → Pages → Build and deployment → Source: GitHub Actions. The workflow builds and deploys `dist` on each main push. Once deployed, open https://bluemultipass.github.io/idleon-progression/.

## Run locally (optional)
Prerequisites: Node.js 20+ and Git. In the cloned project:
```sh
npm install
npm run build
npm start
```
Open http://127.0.0.1:8787. The build fetches pinned upstream code/data over GitHub, then bundles the calculator for a local browser. The running app makes no external network requests. Import Idleon Toolbox **Copy for Support** JSON. Choose a character and named supported map (saved location by default), then click Find upgrades. Optional resource overrides use raw IDs, e.g. `{"Copper":{"held":10000,"perHour":5000}}`. Data is memory-only, not committed or uploaded.

## First module: damage
- Recompute baseline and every candidate by mutating one unlocked alchemy bubble or raising a damage-related stamp within its existing cap, with a fresh Arkh state for each simulation. Includes indirect effects that its engine implements. No generic tooltip multipliers substituted for the save.
- Automatically compare +1 / +2 / +5 / +10 / +25 / +50 / +100 levels, the exact largest affordable quantity within that window and existing stamp caps. Show one recommendation per upgrade based on the selected ranking, with alternative quantities expandable. Compare independent gains, nominal costs, observed stocks and production estimates. Sort by damage, low effort, time or resource burden. Unknown costs/ETA remain unknown.
- Scope does not yet include gear, talents, cards, stamp cap raises, cooking or cross-upgrade competition. There is no global optimal plan. Actual discounts, atoms, carry limits and production bottlenecks are not automatically calculated. The price factor is a user assumption; liquids and bits are handled separately. Active time is estimated as 2 min per menu visit plus 3 seconds per additional level. Resource gathering waits are added serially, so ETA is a conservative model given supplied rates, not an actual completion forecast. Use in-game prices before buying. Dungeon and runtime forms/buffs are excluded. Some saves may be rejected by strict Arkh migrations; errors are shown instead of fabricated results.
- A privately provided test account was imported successfully, and actual candidate simulations returned positive gains. No account data is stored in this repository. Unit tests verify helper arithmetic and input isolation; comparison against in-game displayed damage and Toolbox damage-engine cross-check remain planned.
- Special raw IDs are retained because some game item names are placeholders. Sailing, farming, spelunking and other special balances need overrides. The build's cost tables and catalogs are from Toolbox; its full damage engine is not yet integrated.

## Architecture
`src/core.mjs`: candidate generation, save edits, resource evaluation and generic ranking. `src/worker.ts`: damage module and worker; isolates expensive simulation. `index.html`: local frontend, account controls, resource assumptions and results. `build.mjs`: pinned upstream build and catalog assembly. `npm test`: helper tests.

## Upstream and licenses
Arkh (MIT): https://github.com/Arkh-BR/idleon-leaderboards-tracker/tree/24221ef8953df37f0f4fa0c874fb1af9b4939b53
Toolbox (GPL-3.0): https://github.com/Morta1/IdleonToolbox/tree/98715aef864cde95d06f69af1b9b5accd0cedfe6

The generated combined distribution includes upstream license notices and is GPL-3.0-compatible. Keep both upstream notices intact. The original project source retains the repository’s MIT license; the generated distribution includes GPL-3.0 Toolbox data, so redistribute the combined distribution only in compliance with GPL-3.0 and include its corresponding source and MIT notices. No game assets are bundled deliberately; upstream data is used for calculations.
