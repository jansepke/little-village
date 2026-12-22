# Little Village

A peaceful, storybook-style village builder made with Phaser and TypeScript.

## Design goals

- Peaceful play without combat or villager deaths. Shortages slow progress while villagers remain safe.
- An angled view, mouse controls and picture buttons with minimal reading. All essential feedback is visual, so the game can be played with the sound off.
- Every building occupies one tile. Automatic paths follow the tile edges and stay connected as the village grows. Building placement matters because workers spend time walking between sites.
- Villagers share available jobs in the order they appear, fetch their own supplies and work in visible batches. Each building holds its own goods. Tasks waiting for materials leave workers free to do other jobs.
- The train brings new villagers when the current residents' needs are met. New arrivals can look for homes after they get here.

## Run locally

Requires Node.js 22.12 or newer (Node.js 24 is recommended).

```sh
npm install
npm run dev
```

Open the local address printed by Vite. Dependencies and artwork are bundled locally; the running game does not need an AI service, external images, web fonts or a CDN.

## Current playable slice

- A **19 × 19** meadow with regrowing forests. The railway follows both lower edges and rounds the bottom corner; trains make a long approach from the right, round the corner and stop halfway along the lower-left edge.

- Choose **Woodcutter**, then click an empty grid tile. Each hut occupies one tile and costs no wood.
- An opening train brings three residents to the fixed station. They share the automatic edge paths, construct buildings, gather wood and visibly carry goods.
- A picture badge below each hut shows its own stock. Each holds up to 12 logs; full huts stop requesting work.
- Place more huts to observe residents sharing queued tasks in order.
- Choose **House**, then place its one-tile construction site. It costs four logs and can be placed before the wood is available.
- Construction sites receive wood and stone as they become available, even if only one or two logs are ready. The oldest site gets priority for each resource until its required materials are delivered or reserved. A site waiting for stone does not block wood-only buildings such as the quarry. Different workers can deliver wood and stone to the same site in parallel. Reservations prevent conflicting claims.
- Residents carry up to two logs per trip. After a partial delivery they return to other tasks; construction only starts once all its wood and stone are delivered. Woodcutters keep replenishing their stores.
- House sites show a log picture and delivered-material count. Construction progress appears directly below the site.
- Build a **Farm** and **Bakery**, each costing four logs. These also occupy one tile and can be placed before wood is available.
- A worker sows the farm, then does other work while the field grows through green and golden stages. Harvests are kept in the farm's own wheat store (up to eight units).
- Bakery jobs reserve two units of wheat, fetch them from farms in visible sacks, then bake two loaves. The oven glows while the worker bakes. Bread is stored in the bakery (up to eight loaves).
- Residents collect bread from bakeries and carry baskets to completed houses. Each house holds two loaves. Wheat and bread reservations prevent competing workplaces or houses from claiming the same goods.
- The building menu starts with the woodcutter, house and playground. The second resident group introduces bread, revealing the bread counter, farm and bakery. The third group introduces juice, revealing its counter, quarry, orchard and press. The fourth group reveals the flower garden and the large house. A large house costs six logs and two stone, fits on one tile and holds four residents. The fifth unlocks the fishing hut and fish kitchen. Earlier needs and buildings stay active. Costs use resource pictures and numbers; the free woodcutter has no cost label.
- Build a **Quarry** for four logs. Workers walk to nearby rocky hills, mine two stone per job and carry it back to the quarry, which holds up to twelve stone. Stone is a construction material, not a consumable ingredient for juice.
- Build an **Apple orchard** for four logs and two stone, and a **Juice press** for four logs and four stone. Each still takes one tile.
- Orchard fruit grows unattended for eighteen seconds, then workers pick up to four apples into its eight-apple store. Workers fetch two apples for the press and make two servings of juice, with room for eight.
- Once nine residents have arrived, workers deliver juice to homes (two servings per house), and residents drink a serving roughly every ninety seconds. They can also drink at the press while waiting for a home. A fifty-second grace period allows time to fetch the next drink.
- Lakes have walkable banks. A fishing hut costs four logs and sends workers to fish from the bank. A fish kitchen costs four logs and two stone. It turns two fish and two wheat into two servings of fish fingers, which villagers eat at the kitchen.
- Sheep regrow fleece in the pasture. A worker from the shepherd’s house shears the sheep and brings back wool. The clothing workshop uses two wool to sew two outfits. Each villager visits once to pick up clothes.
- Picture badges show individual building stocks at workplaces and occupancy at houses. Crop-growth bars sit below farms and orchards. Full stores pause production automatically.
- There are no building text popups. Smaller tree canopies automatically fade when they obscure buildings or villagers; trunks remain visible.
- Trees regrow automatically. Tree tiles, including regrowing stumps, remain occupied.
- Drag the meadow to pan, scroll or use the buttons to zoom, and use the fit button to see the entire map. Zoom reaches 4.5× the overview scale for watching individual workers.
- Pause using the button or Space. Escape cancels placement. The restart button asks before clearing the meadow.

- Completed houses provide two places each. Residents move in before housing counts, and idle residents can rest inside.
- Residents eat real bread from their home or the bakery. They seek a new meal after 90 simulation seconds, with a further 50 seconds of grace before the bread need becomes unfulfilled.
- Build a **Playground** for four logs. Residents visit it between jobs, and one playground serves everyone. First use fulfils the play need; later visits add life to the village.
- The picture badges show how many residents still need each unlocked item or activity. A check mark means everyone is covered. Hover for the exact count. Personal errands happen between work tasks, reserving meals so two residents cannot eat the same loaf.
- Homes and playground visits for all three opening residents invite wave two after eight continuous seconds. All six residents then need homes, play and bread to invite wave three. The third wave adds juice for all nine residents. Earlier needs stay required. Housing, play, bread and juice for all nine invite wave four. That group adds flower garden visits. Meeting all current needs, including those visits, invites wave five and adds fish fingers. Meeting the fish-finger need alongside all earlier needs invites wave six. This unlocks clothes and brings the village to eighteen residents.
- Click a building or construction site, then click the trash button to remove it immediately. Cancelling a site recovers delivered supplies and cargo already on the way. Removing a finished building clears the tile and discards its materials and stored goods. Residents whose house is removed look for a new home.
- Shortages only hold back arrivals. Residents remain safe and continue working.

The game automatically saves to this browser's local storage every five seconds, after building placement or pause changes, and when the page is hidden or closed. Opening it again at the same address restores the village, ongoing work, inventories, needs, train, camera position and pause state. Time does not advance while the game is closed. Earlier 9 × 9 saves automatically expand in place, preserving residents, inventories, jobs and in-flight deliveries.

Meadows have three separate lakes. Older saves keep their original lake and gain the others on free terrain without blocking active paths. If there is too little space, the map grows at the far edges and shifts the village, water and routes together, keeping the station aligned with the railway.

**Start fresh** replaces the saved village after confirmation. Open **Save files** (💾) in the map controls to export a JSON backup. To transfer or restore it, choose the file and confirm **Replace village**. This also accepts compatible saves copied directly from browser storage. Clearing browser site data removes the save. If storage is unavailable, a notice appears and play can continue. Unreadable or incompatible saves are preserved until Start fresh is confirmed. Building relocation is not implemented yet.

## Checks

```sh
npm test
npm run build
```

The simulation uses plain serializable data in `src/simulation.ts`, independent of Phaser. Tests cover construction, FIFO tasks, edge movement, delivery, local inventories, capacities, regrowth, unattended crop growth, competing reservations for all resources, wood/food conservation, the chain from zero resources, multi-resident work, individual needs through actual use, recurring meals, arrival timing without a housing-vacancy gate, and resuming serialized state mid-delivery, mid-meal or mid-arrival. `src/save.ts` handles versioned local saves and checks saved data before restoring it. Save tests cover ongoing deliveries, unavailable/full storage, invalid data and replacement with a fresh meadow. `src/scene.ts` handles rendering and mouse controls; `src/art.ts` draws the initial illustrated assets in code.
