# Lemon Ledger

A self-contained lemonade-stand economic simulator. Open `index.html` directly in a modern browser—there is no build step, server, or dependency, and the game works offline.

**Play it online:** https://krzysztofmarcinkiewicz.github.io/lemon-ledger/

## How to play

1. Read the weather forecast and any street event. Forecasts are not guarantees.
2. Buy stock at the day's changing market prices. Keep an eye on cash: purchases are paid immediately, and rent is due every day.
3. Tune lemons, sugar, and ice for the forecast, set a cup price, choose an advertising budget, and consider a one-time stand upgrade.
4. Open the stand to see actual weather, demand, sales, daily costs, reputation, and your cash history.
5. Continue through the 30-day season. The game ends after Day 30 or as soon as cash falls below zero.

The recipe sliders measure ingredients used in each pitcher; one pitcher fills eight cups. The taste stars preview the forecast, not the actual day's weather. To make money, balance stock, price, recipe quality, and marketing against rent and supply costs. The **How to play** button in the header shows the same rules in the game.

Your best score is kept in the browser's local storage and shown on the final screen.

### Reproducible runs

Add `#seed=` and a number to the address, for example `index.html#seed=123`. The same seed gives the same weather, prices, events and demand noise, so the same choices produce the same season. **Play again** replays the seed; remove the hash for a random game.

## How the economy works

The numbers below are the defaults in `CONFIG`.

- Each day starts with a 14–35°C temperature forecast, a sunny/cloudy/rain sky, and a 35% chance of one demand-changing street event. Actual temperature can differ by up to 4°C, and the sky changes 15% of the time.
- Each ingredient's daily market price is its base price (lemons $0.70, sugar $0.15, ice $0.06, cups $0.05) multiplied by a random factor from 0.75 to 1.35. Purchases reduce cash right away. Rent is $5 a day.
- Recipe taste is `clamp(1 - 0.09 × (|lemons - 4| + |sugar - 4|) - 0.04 × |ice - idealIce|, 0.05, 1)`, where `idealIce = clamp((temperature - 12) / 3, 0, 8)`.
- Baseline demand is `16 + max(0, temperature - 12) × 1.2`. Weather, event, reputation, sign, advertising, price, taste, and a small random variation then scale it. The price reference is `0.5 + 0.025 × temperature`.
- Customers buy whole cups up to the stock-supported supply. Ingredients are consumed in whole pitchers, including the final partially sold pitcher. Turning customers away can hurt reputation.
- Daily cash changes by sales minus rent and advertising; shopping and upgrades have already been paid. Advertising can't exceed the cash on hand. Lemons lose 25% overnight, and ice melts completely unless the cooler is installed, in which case half survives (rounded up).
- The painted sign permanently increases demand by 15%. Reputation stays between 0% and 100%.

## Code layout

`index.html` holds everything, in two scripts:

- `<script id="sim-core">`: the `CONFIG` balance block (every tunable number), followed by `Sim`, a set of pure functions (no DOM access) for taste, demand, buying and serving a day. Randomness is passed in as an `rng()` argument.
- The UI script below it renders the screens and calls `Sim`.

## Windows desktop app

`desktop/build.ps1` builds `dist/LemonLedger.exe`, a ~50 KB launcher with `index.html` embedded. It needs nothing but Windows: it compiles with the C# compiler that ships with .NET Framework 4.

```powershell
powershell -ExecutionPolicy Bypass -File desktop\build.ps1
```

When run, the exe writes the game to `%LOCALAPPDATA%\LemonLedger\index.html` and opens it in an app window (no tabs or address bar) using Edge, Chrome or Brave, with its own profile folder there so the best score persists. Without one of those browsers it opens the file in the default browser. Rebuild after changing `index.html`; `dist/` is not committed.

## Balance simulation

`tests/simulate.js` loads the `sim-core` block straight from `index.html` and plays thousands of seeded 30-day games with four strategies: random, always-cheap, always-ideal-recipe and greedy. It needs only Node.js (no `npm install`):

```sh
node tests/simulate.js
node tests/simulate.js --games=5000 --seed=7
```

It prints average, median, 90th-percentile and best final cash, profit and bankruptcy rates per strategy, then PASS/FAIL checks: sensible strategies should usually profit, random play should often go bankrupt, and no strategy should reach absurd totals. It exits with code 1 if a check fails. Run it after changing anything in `CONFIG`.

## Tuning notes

All balancing constants live together in the `CONFIG` object at the top of the `sim-core` script in `index.html`. Change numbers there rather than in the formulas, then run `node tests/simulate.js`. Keep the document self-contained when changing the game; it intentionally has no external assets or runtime dependencies.

## License

MIT
