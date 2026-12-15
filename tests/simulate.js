#!/usr/bin/env node
// Balance check for Lemon Ledger.
//
// Loads the <script id="sim-core"> block straight out of index.html (so it tests exactly what
// ships), plays thousands of 30-day games with a few simple strategies, and prints the average
// final cash and bankruptcy rate for each. No dependencies: run with `node tests/simulate.js`.
//
// Options: --games=N  --seed=N
"use strict";

const fs = require("fs");
const path = require("path");
const vm = require("vm");

// ===== Simulation config =====
// Game balance itself lives in CONFIG inside index.html; these settings only control the test.
const SIM = {
  games: 2000,          // games per strategy
  seed: 12345,          // base seed; game i uses seed + i, so runs are reproducible
  cashReserve: 4,       // sensible strategies keep this much back for rent
  // Packs the UI sells (mirrors SUPPLY_INFO in index.html): strategies can only buy these.
  packs: { lemons: [5, 20], sugar: [10, 40], ice: [10, 50], cups: [20, 50] },
  // Balance targets. The report flags any strategy outside its range.
  targets: {
    sensibleProfitRate: 0.75,  // ideal-recipe and greedy should finish above starting cash this often
    randomBankruptRate: 0.4,   // random play should go bankrupt at least this often
    maxAverageCash: 750,       // no strategy should average more than this (~37x the starting $20)
    maxSingleGameCash: 1500    // and no single game should end above this
  }
};

// ----- Load the simulation core from index.html -----
function loadSim() {
  const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
  const match = html.match(/<script id="sim-core">([\s\S]*?)<\/script>/);
  if (!match) throw new Error('index.html has no <script id="sim-core"> block');
  return vm.runInNewContext(`${match[1]}\n;({ CONFIG, Sim, RECIPE_KEYS });`, {}, { filename: "index.html#sim-core" });
}

const { CONFIG, Sim, RECIPE_KEYS } = loadSim();

// ----- Strategy helpers -----
const pick = (rng, list) => list[Math.floor(rng() * list.length)];
const randInt = (rng, min, max) => min + Math.floor(rng() * (max - min + 1));

// Units to buy to close a gap of `short`, in whole packs (big packs while the gap is large).
function packUnits(key, short) {
  const [small, big] = SIM.packs[key];
  let units = 0;
  while (units < short) units += short - units >= big * 0.75 ? big : small;
  return units;
}

// Buy the largest balanced order (whole pitchers, up to `cups` cups) that leaves `reserve` cash.
function stockFor(state, cups, reserve = SIM.cashReserve) {
  const keys = ["cups", ...RECIPE_KEYS];
  const prices = state.current.prices;
  let order = null;
  for (let pitchers = 1; pitchers <= Math.ceil(cups / CONFIG.cupsPerPitcher); pitchers++) {
    const want = { cups: pitchers * CONFIG.cupsPerPitcher };
    for (const key of RECIPE_KEYS) want[key] = pitchers * state.recipe[key];
    const units = Object.fromEntries(keys.map(key => [key, packUnits(key, want[key] - state.supplies[key])]));
    const cost = keys.reduce((sum, key) => sum + units[key] * prices[key], 0);
    if (state.cash - cost < reserve) break;
    order = units;
  }
  let s = state;
  if (order) for (const key of keys) if (order[key]) s = Sim.buySupply(s, key, order[key]) || s;
  return s;
}

const idealRecipe = temp => ({ ...CONFIG.idealRecipe, ice: Math.round(Sim.idealIce(temp)) });

function forecastDemand(state, price, ad = state.current.ad) {
  const d = state.current;
  return Sim.expectedDemand({
    temp: d.forecastTemp, sky: d.forecastSky, event: d.event, reputation: state.reputation, sign: state.sign,
    ad, price, taste: Sim.tasteFor(d.forecastTemp, state.recipe)
  });
}

function costPerCup(state) {
  const p = state.current.prices;
  return p.cups + RECIPE_KEYS.reduce((sum, key) => sum + state.recipe[key] * p[key], 0) / CONFIG.cupsPerPitcher;
}

// ----- Strategies: each takes (state, rng) and returns the state to serve -----
const STRATEGIES = {
  // Random knobs every day: what a player mashing buttons might do.
  random(state, rng) {
    let s = Sim.setRecipe(state, { lemons: randInt(rng, 0, 8), sugar: randInt(rng, 0, 8), ice: randInt(rng, 0, 8) });
    s = Sim.setPrice(s, randInt(rng, 5, 80) * CONFIG.priceStep);
    for (let i = randInt(rng, 0, 4); i > 0; i--) {
      const key = pick(rng, Object.keys(SIM.packs));
      s = Sim.buySupply(s, key, pick(rng, SIM.packs[key])) || s;
    }
    if (rng() < 0.05) s = Sim.buyUpgrade(s, pick(rng, ["cooler", "sign"])) || s;
    return Sim.setAdvertising(s, randInt(rng, 0, Sim.maxAdvertising(s)));
  },

  // Rock-bottom price, starting recipe, stock for the expected crowd.
  alwaysCheap(state) {
    let s = Sim.setPrice(state, CONFIG.priceRange[0]);
    return stockFor(s, Math.ceil(forecastDemand(s, s.price) * 1.1));
  },

  // Ideal recipe for the forecast at the starting price, stock for the expected crowd.
  alwaysIdealRecipe(state) {
    let s = Sim.setRecipe(state, idealRecipe(state.current.forecastTemp));
    s = Sim.setPrice(s, CONFIG.startingPrice);
    return stockFor(s, Math.ceil(forecastDemand(s, s.price) * 1.1));
  },

  // Ideal recipe, profit-maximising price and ad spend on the forecast, buys upgrades when flush.
  greedy(state) {
    let s = Sim.setRecipe(state, idealRecipe(state.current.forecastTemp));
    if (!s.sign && s.cash > CONFIG.signCost + 25 && s.day <= CONFIG.days - 8) s = Sim.buyUpgrade(s, "sign") || s;
    if (!s.cooler && s.cash > CONFIG.coolerCost + 25 && s.day <= CONFIG.days - 10) s = Sim.buyUpgrade(s, "cooler") || s;
    const unitCost = costPerCup(s);
    const inStock = Sim.possibleCups(s.supplies, s.recipe);
    let best = { profit: -Infinity, price: s.price, ad: 0 };
    for (let price = CONFIG.priceRange[0]; price <= CONFIG.priceRange[1] + 1e-9; price += CONFIG.priceStep) {
      const noAdDemand = forecastDemand(s, price, 0); // advertising scales demand linearly
      for (let ad = 0; ad <= Math.min(CONFIG.maxAdvertising, Math.max(0, Math.floor(s.cash - SIM.cashReserve))); ad += 2) {
        // Customers beyond what the remaining cash can stock for are worth nothing.
        const affordable = inStock + Math.max(0, s.cash - SIM.cashReserve - ad) / unitCost;
        const cups = Math.min(noAdDemand * (1 + ad * CONFIG.advertisingPerDollar), affordable);
        const profit = cups * (price - unitCost) - ad;
        if (profit > best.profit) best = { profit, price, ad };
      }
    }
    s = Sim.setPrice(s, best.price);
    s = stockFor(s, Math.ceil(forecastDemand(s, s.price, best.ad) * 1.1), SIM.cashReserve + best.ad);
    return Sim.setAdvertising(s, Math.min(best.ad, Math.floor(s.cash - SIM.cashReserve)));
  }
};

// ----- Run -----
function playGame(strategy, seed) {
  const rng = Sim.makeRng(seed);
  const choiceRng = Sim.makeRng(seed ^ 0x5bd1e995); // separate stream for strategy decisions
  let state = Sim.newGame(rng);
  for (;;) {
    state = strategy(state, choiceRng);
    const { state: next, result } = Sim.serveDay(state, rng);
    state = next;
    if (result.ends) break;
    state = Sim.nextDay(state, rng);
  }
  return state;
}

function parseArgs() {
  for (const arg of process.argv.slice(2)) {
    const [, key, value] = arg.match(/^--(\w+)=(\d+)$/) || [];
    if (key in SIM) SIM[key] = Number(value);
    else { console.error(`Unknown option ${arg}. Use --games=N or --seed=N.`); process.exit(2); }
  }
}

function percentile(sorted, p) { return sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))]; }

function main() {
  parseArgs();
  console.log(`Lemon Ledger balance report: ${SIM.games} games per strategy, seed ${SIM.seed}, ${CONFIG.days} days, start ${fmt(CONFIG.startingCash)}\n`);
  const header = ["strategy", "avg cash", "median", "p90", "max", "profit %", "bankrupt %", "avg score"];
  const rows = [];
  const stats = {};
  const timings = [];
  for (const [name, strategy] of Object.entries(STRATEGIES)) {
    const started = Date.now();
    const cash = [], scores = [];
    let bankrupt = 0, profit = 0;
    for (let i = 0; i < SIM.games; i++) {
      const end = playGame(strategy, SIM.seed + i);
      cash.push(end.cash);
      scores.push(Sim.score(end));
      if (end.endReason === "bankruptcy") bankrupt++;
      else if (end.cash > CONFIG.startingCash) profit++;
    }
    timings.push(`${name} ${((Date.now() - started) / 1000).toFixed(1)}s`);
    cash.sort((a, b) => a - b);
    const avg = cash.reduce((a, b) => a + b, 0) / cash.length;
    stats[name] = { avg, max: cash[cash.length - 1], profitRate: profit / SIM.games, bankruptRate: bankrupt / SIM.games };
    rows.push([name, fmt(avg), fmt(percentile(cash, 0.5)), fmt(percentile(cash, 0.9)), fmt(cash[cash.length - 1]),
      pct(profit / SIM.games), pct(bankrupt / SIM.games), Math.round(scores.reduce((a, b) => a + b, 0) / scores.length).toString()]);
  }
  printTable(header, rows);
  console.log(`\n(time: ${timings.join(", ")})`);

  const t = SIM.targets;
  const checks = [
    ...["alwaysIdealRecipe", "greedy"].map(name => [`${name} profits in at least ${pct(t.sensibleProfitRate)} of games`, stats[name].profitRate >= t.sensibleProfitRate]),
    [`random goes bankrupt in at least ${pct(t.randomBankruptRate)} of games`, stats.random.bankruptRate >= t.randomBankruptRate],
    [`no strategy averages more than ${fmt(t.maxAverageCash)}`, Object.values(stats).every(s => s.avg <= t.maxAverageCash)],
    [`no single game ends above ${fmt(t.maxSingleGameCash)}`, Object.values(stats).every(s => s.max <= t.maxSingleGameCash)]
  ];
  console.log("\nBalance checks:");
  for (const [label, ok] of checks) console.log(`  ${ok ? "PASS" : "FAIL"}  ${label}`);
  if (checks.some(([, ok]) => !ok)) process.exitCode = 1;
}

function fmt(value) { return `${value < 0 ? "-" : ""}$${Math.abs(value).toFixed(2)}`; }
function pct(value) { return `${Math.round(value * 100)}%`; }
function printTable(header, rows) {
  const widths = header.map((h, i) => Math.max(h.length, ...rows.map(r => r[i].length)));
  const line = cells => cells.map((c, i) => (i === 0 ? c.padEnd(widths[i]) : c.padStart(widths[i]))).join("  ");
  console.log(line(header));
  console.log(widths.map(w => "-".repeat(w)).join("  "));
  rows.forEach(r => console.log(line(r)));
}

main();
