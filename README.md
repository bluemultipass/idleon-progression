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
Open http://127.0.0.1:8787. The build fetches pinned upstream code/data over GitHub, then bundles the calculator for a local browser. The running app makes no external network requests. Import Idleon Toolbox **Copy for Support** JSON. Choose a character and named supported map (saved location by default), then click Find upgrades. Optional resource balance overrides use raw IDs, e.g. `{"Copper":{"held":10000}}`. Data is memory-only, not committed or uploaded.

## First module: damage
- Baseline and every candidate use a fresh Arkh state and the same pinned maximum-damage formula. Independent candidates can edit multiple fields (e.g. food item and quantity), without modifying the imported account.
- Adaptive quantity search: exponentially probe quantities, accumulate exact costs under the selected nominal cost formula, and binary-search the largest modeled affordable quantity. Probe modest stretch targets and finite caps to detect breakpoints. Unknown resources and conditional eligibility limit exploration; a 50,000-level computational work budget is not a game cap. The highest-gain sampled quantity is not a mathematical global optimum.
- **Maximum affordable gain:** rank the largest modeled gain among tested in-stock or estimated-in-stock quantities. Excludes conditional eligibility. **Next upgrade gain:** first level or discrete actionable threshold. **Resource efficiency:** gain divided by the sum of the fractions of each reported resource spent (not a universal exchange rate). **All tested damage gains:** includes unaffordable or conditional actions. **Affordable efficiency:** prefers known/estimated stock before efficiency.
- Prices are nominal unless explicitly known; actual discounts, atom alternatives, purchase caps, resource carry limits, and trade-offs can differ. Missing non-chest balances remain unknown; chest inventory is read from the export, not inferred from production. No estimated time/effort or credential use. Independent recommendations compete for shared resources and cannot be summed.
- Dedicated worker coordinates up to four child workers (hardware-dependent); each recomputes full damage independently. Sequential fallback if nested workers are unavailable. No dependency-aware cache has been added: benchmark full recomputation first. All processing occurs locally in the browser.
- Modeled gains are from the reference engine, not verified against live in-game damage. Dungeon and runtime forms/buffs are excluded.

## Architecture
`src/core.mjs`: save edits, adaptive cumulative cost search, affordability, resource-normalized ranking. `src/mechanics.mjs`: action adapters, balances and coverage audit. `src/worker.ts`: reference-engine evaluation and worker pool. `index.html`: static frontend. `build.mjs`: pinned upstream build, catalog, content-addressed assets. Run `npm test`, `npm run build`, and `node test/build-smoke.mjs`. Optional private benchmark: `node test/benchmark.mjs /absolute/path/to/export.json 0`; it compares full sequential and three-worker outputs with exact parity assertions. Never add account exports to the repository.

## Upstream and licenses
Arkh (MIT): https://github.com/Arkh-BR/idleon-leaderboards-tracker/tree/24221ef8953df37f0f4fa0c874fb1af9b4939b53
Toolbox (GPL-3.0): https://github.com/Morta1/IdleonToolbox/tree/98715aef864cde95d06f69af1b9b5accd0cedfe6

The generated combined distribution includes upstream license notices and is GPL-3.0-compatible. Keep both upstream notices intact. The original project source retains the repository’s MIT license; the generated distribution includes GPL-3.0 Toolbox data, so redistribute the combined distribution only in compliance with GPL-3.0 and include its corresponding source and MIT notices. No game assets are bundled deliberately; upstream data is used for calculations.

## Extensible mechanics and coverage
The worker uses an upgrade-adapter registry in `src/mechanics.mjs`. Each adapter provides explicit save paths, eligible targets, cumulative costs, and confidence notes; a common quantity sampler and Arkh damage engine evaluate every action. Adapters can also emit discrete targets (e.g. card-copy thresholds) rather than arbitrary level increments. The registry catches adapter failures independently.

The coverage report is regenerated from the pinned damage function's direct references at build time and the selected character's actual transitive engine calls at run time. It groups these function dependencies by mechanic family and shows which have upgrade adapters. Unmapped function names appear as unclassified rather than disappearing. It is an audit of engine dependencies—not a proof of every game mechanic or all possible actions. Some observed calls are derived or originate in other systems called by the damage engine.

### Coverage and known gaps
| Family | Actionable subset | Important missing pieces |
|---|---|---|
| Alchemy / stamps | Unlocked bubbles, discovered vials, levels within saved stamp caps | Unlocking, active bubble switches, atom purchases, exact discounts, cap extensions |
| Equipment / food | Stored same-type gear (base stats, conditional), boost food and golden-food equip/top-up actions | Crafting chains, gear upgrade rolls, obols, equipment swaps across characters, food carry caps and storage side effects |
| Cooking | Discovered meals, nominal cost and conservative cap | Complete dynamic cap/discount formula, ladles, ribbons, unlocks |
| Hole | Majiks, schematics, fountain, Cove | Villager and monument progression, other caverns, point eligibility and costs |
| Talents / cards / PO | Existing talent caps, natural card thresholds, box levels | Respec opportunity cost, card loadouts, unused talent/box points and full unlock prerequisites |
| Construction / atoms / arcade | Salt Lick, basic Atom Collider, arcade shop | Higher caps, discounts, rotations, shrine upgrades |
| Vault / summoning / grimoire | Existing levels and selected unlock thresholds | Additional vault cap sources and exact reductions; battle progression and masterclass forms |
| Sailing / statues / prayers | Next artifact tier, statue grade, unlocked prayer levels | Artifact probability and later tiers, statue level costs, prayer loadout changes |
| Research / spelunking | Existing grid squares and purchased shop levels | Grid adjacency/unspent points, unlocks and full discounts |
| Other dependencies | Damage effects may already be modeled by Arkh | Divinity, Lab/chips, gaming, farming, sneaking, Rift, equinox, breeding, sushi, Royal Guardian, Jelly, coral reef, companion, achievement, star sign, gallery, shrine, compass/arcane, Minehead, Bubba, guild/bribe and other action adapters remain incomplete or absent |

The runtime coverage list reports observed engine calls even where no adapter exists. Candidate families with zero positives on a given account are not necessarily bugs; unlock, cap and class conditions matter. See `test/benchmark.mjs` for repeatable comparison on your own local exports.

For new game updates, review and update pinned upstream revisions in `build.mjs`, run `npm test`, build, and run `node test/build-smoke.mjs`. Inspect newly reported/unclassified dependencies and add adapters (and tests) for new systems. Upstream formulas can be refreshed independently of action adapters; the application does **not** silently auto-adopt unvalidated game changes. Assets use content hashes to prevent an old cached worker from communicating with a new page.
