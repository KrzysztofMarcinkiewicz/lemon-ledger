# Lemon Ledger

A self-contained lemonade-stand economic simulator. Open `index.html` directly in a modern browser—there is no build step, server, or dependency, and the game works offline.

## How to play

1. Read the weather forecast and any street event. Forecasts are not guarantees.
2. Buy stock at the day's changing market prices. Keep an eye on cash: purchases are paid immediately, and rent is due every day.
3. Tune lemons, sugar, and ice for the forecast, set a cup price, choose an advertising budget, and consider a one-time stand upgrade.
4. Open the stand to see actual weather, demand, sales, daily costs, reputation, and your cash history.
5. Continue through the 30-day season. The game ends after Day 30 or as soon as cash falls below zero.

The recipe sliders measure ingredients used in each pitcher; one pitcher fills eight cups. The taste stars preview the forecast, not the actual day's weather. To make money, balance stock, price, recipe quality, and marketing against rent and supply costs.

## How the economy works

- Each day starts with a 14–35°C temperature forecast, a sunny/cloudy/rain sky, and a 35% chance of one demand-changing street event. Actual temperature can differ by up to 4°C, and the sky changes 15% of the time.
- Each ingredient's daily market price is its base price multiplied by a random factor from 0.75 to 1.35. Purchases reduce cash right away.
- Recipe taste is `clamp(1 - 0.09 × (|lemons - 4| + |sugar - 4|) - 0.04 × |ice - idealIce|, 0.05, 1)`, where `idealIce = clamp((temperature - 12) / 3, 0, 8)`.
- Baseline demand is `20 + max(0, temperature - 12) × 1.6`. Weather, event, reputation, sign, advertising, price, taste, and a small random variation then scale it. The price reference is `0.5 + 0.025 × temperature`.
- Customers buy whole cups up to the stock-supported supply. Ingredients are consumed in whole pitchers, including the final partially sold pitcher. Turning customers away can hurt reputation.
- Daily cash changes by sales minus rent and advertising; shopping and upgrades have already been paid. Lemons lose 25% overnight, and ice melts completely unless the cooler is installed, in which case half survives (rounded up).
- The painted sign permanently increases demand by 15%. Reputation stays between 0% and 100%.

## Tuning notes

All balancing constants live together in the `CONFIG` object at the top of the inline script in `index.html`: season length, starting cash and reputation, prices, rent, market range, events, event odds, advertising effect, upgrade costs/effects, and the turned-away penalty. The taste, weather, and demand formulas are in the nearby `tasteFor` and `serveDay` functions. Keep the document self-contained when changing the game; it intentionally has no external assets or runtime dependencies.
