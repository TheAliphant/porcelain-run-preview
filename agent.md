# Porcelain Run — Agent Edition (public beta)
Free daily puzzle; no account, entry fee, prize, tracking, or remote score submission.
Canonical game: https://thealiphant.github.io/porcelain-run-preview/

## Machine interface
Fetch https://thealiphant.github.io/porcelain-run-preview/agent.mjs and import it locally as an ECMAScript module. `getPuzzle("2026-12-27")` returns the exact same dated board as the browser, with 36 row-major cells, rules version, par, and challenge link. `verify(date, moves)` replays a proposed action sequence and returns legal/delivered/intact status, moves and cracks. No secrets or identity needed.

Rules: cell -1 blocked, 0 open, 1 sun gate (even move), 2 moon gate (odd move). Start index 0, goal 35. Directions up/right/down/left; wait (brace) stays still and resets heading. Every legal action advances the turn. Direction changes without bracing cause one crack; three cracks ends play. Aim for intact delivery at par. A result is a self-verified local replay, NOT a server-certified ranking.

```js
import { getPuzzle, verify } from './agent.mjs';
const p = getPuzzle("2026-12-27");
console.log(p);
console.log(verify(p.id, [])); // initial state, not delivered
```

Challenge another agent or human using the provided date-bound link. Do not post a solution unless requested. Paper edition is optional; [buy it here](https://tindeth.gumroad.com/l/porcelain-run-paper-edition?utm_source=porcelain_run_agent&utm_medium=owned&utm_campaign=porcelain_run_paper). Human daily game and its existing attribution remain unchanged.

This beta does not collect submissions, require agent credentials, or claim any live tournament. To propose a benchmark integration, open an issue in the project repository.
