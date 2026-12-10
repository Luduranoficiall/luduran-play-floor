"use strict";

const assert = require("node:assert/strict");
const core = require("../wwwroot/game-core.js");

let testCount = 0;
let assertionCount = 0;

function check(value, message) {
  assertionCount += 1;
  assert.ok(value, message);
}

function equal(actual, expected, message) {
  assertionCount += 1;
  assert.equal(actual, expected, message);
}

function deepEqual(actual, expected, message) {
  assertionCount += 1;
  assert.deepEqual(actual, expected, message);
}

function test(name, fn) {
  testCount += 1;
  try {
    fn();
    console.log("ok " + testCount + ": " + name);
  } catch (error) {
    console.error("falhou " + testCount + ": " + name);
    throw error;
  }
}

function runningGame(options) {
  const state = core.createGame(Object.assign({ seed: "teste-luduran", mode: "livre" }, options || {}));
  core.startGame(state);
  return state;
}

function findObstacle(type, seed) {
  const chosenSeed = seed || "teste-luduran";
  for (let index = 0; index < 300; index += 1) {
    const row = core.getRow(chosenSeed, index);
    const obstacle = row.obstacles.find((item) => item.type === type);
    if (obstacle) {
      return { row, obstacle };
    }
  }
  throw new Error("Obstáculo não encontrado para o tipo " + type);
}

function placeBeforeRow(state, row, lane, metres) {
  state.distance = row.distance - (metres === undefined ? 1 : metres);
  state.lane = lane;
  state.laneX = lane;
  state.jumpElapsed = null;
  state.slideElapsed = null;
  return state;
}

function nextRow(state) {
  const index = Math.max(0, Math.ceil((state.distance + 0.001 - core.FIRST_ROW_DISTANCE) / core.ROW_SPACING));
  return core.getRow(state.seed, index);
}

function driveSafely(state, seconds) {
  let elapsed = 0;
  while (state.status === "correndo" && elapsed < seconds) {
    state.lane = nextRow(state).safeLane;
    core.step(state, 0.05);
    elapsed += 0.05;
  }
  return state;
}

test("determinismo com a mesma semente numérica", () => {
  deepEqual(core.generateRows(123456, 80), core.generateRows(123456, 80));
  deepEqual(core.getRow(123456, 77), core.getRow(123456, 77));
});

test("determinismo com semente em texto", () => {
  deepEqual(core.generateRows("evento de teste", 40), core.generateRows("evento de teste", 40));
  equal(core.normalizeSeed("evento de teste"), core.normalizeSeed("evento de teste"));
});

test("sementes diferentes geram pistas diferentes", () => {
  check(JSON.stringify(core.generateRows(1, 60)) !== JSON.stringify(core.generateRows(2, 60)));
});

test("toda fileira tem pelo menos uma faixa livre", () => {
  for (const seed of [1, 42, 98765, "luduran", "evento"]) {
    for (const row of core.generateRows(seed, 400)) {
      check(row.obstacles.length >= 1 && row.obstacles.length <= 2);
      check(row.obstacles.every((obstacle) => obstacle.lane !== row.safeLane));
      check(new Set(row.obstacles.map((obstacle) => obstacle.lane)).size === row.obstacles.length);
    }
  }
});

test("a faixa livre muda no máximo uma posição por fileira", () => {
  for (const seed of [3, 99, "caminho viável"]) {
    const rows = core.generateRows(seed, 300);
    for (let i = 1; i < rows.length; i += 1) {
      check(Math.abs(rows[i].safeLane - rows[i - 1].safeLane) <= 1);
    }
  }
});

test("tipos de obstáculo, moedas e setas seguem o contrato", () => {
  const rows = core.generateRows("contrato", 300);
  const types = new Set();
  let arrows = 0;
  let coins = 0;
  let arcs = 0;
  for (const row of rows) {
    row.obstacles.forEach((obstacle) => types.add(obstacle.type));
    coins += row.coins.length;
    if (row.coins.some((coin) => coin.arcId)) arcs += 1;
    if (row.arrow) {
      arrows += 1;
      equal(row.arrow.lane, row.safeLane);
      check(row.arrow.distance < row.distance);
    }
    for (const coin of row.coins) {
      check(coin.lane >= 0 && coin.lane <= 2);
      check(Number.isFinite(coin.distance));
    }
  }
  deepEqual([...types].sort(), ["full", "high", "low"]);
  check(arrows > 50);
  check(coins > 500);
  check(arcs > 5);
});

test("colisão pura por tipo de obstáculo", () => {
  const state = runningGame();
  equal(core.collides("low", state), true);
  equal(core.collides("high", state), true);
  equal(core.collides("full", state), true);
  state.jumpElapsed = 0.2;
  equal(core.collides("low", state), false);
  equal(core.collides("high", state), true);
  equal(core.collides("full", state), true);
  state.jumpElapsed = null;
  state.slideElapsed = 0.2;
  equal(core.collides("low", state), true);
  equal(core.collides("high", state), false);
  equal(core.collides("full", state), true);
});

test("barreira baixa tira uma vida sem pulo", () => {
  const found = findObstacle("low");
  const state = placeBeforeRow(runningGame(), found.row, found.obstacle.lane);
  core.step(state, 0.2);
  equal(state.lives, 2);
  equal(state.collisions, 1);
  check(state.invincibleRemaining > 0);
});

test("pulo salva da barreira baixa", () => {
  const found = findObstacle("low");
  const state = placeBeforeRow(runningGame(), found.row, found.obstacle.lane);
  equal(core.jump(state), true);
  core.step(state, 0.2);
  equal(state.lives, 3);
  equal(state.collisions, 0);
  equal(state.cleanRows, 1);
});

test("bloqueio alto tira uma vida sem deslize", () => {
  const found = findObstacle("high");
  const state = placeBeforeRow(runningGame(), found.row, found.obstacle.lane);
  core.step(state, 0.2);
  equal(state.lives, 2);
  equal(state.collisions, 1);
});

test("deslize salva do bloqueio alto", () => {
  const found = findObstacle("high");
  const state = placeBeforeRow(runningGame(), found.row, found.obstacle.lane);
  equal(core.slide(state), true);
  core.step(state, 0.2);
  equal(state.lives, 3);
  equal(state.collisions, 0);
  equal(state.cleanRows, 1);
});

test("bloqueio de faixa inteira exige troca de faixa", () => {
  const found = findObstacle("full");
  const jumping = placeBeforeRow(runningGame(), found.row, found.obstacle.lane);
  core.jump(jumping);
  core.step(jumping, 0.2);
  equal(jumping.lives, 2);

  const dodging = placeBeforeRow(runningGame(), found.row, found.row.safeLane);
  core.step(dodging, 0.2);
  equal(dodging.lives, 3);
  equal(dodging.cleanRows, 1);
});

test("três vidas, invencibilidade breve e fim na terceira colisão", () => {
  const state = runningGame();
  const rows = [];
  for (let index = 0; rows.length < 5; index += 1) {
    rows.push(core.getRow(state.seed, index));
  }

  placeBeforeRow(state, rows[0], rows[0].obstacles[0].lane);
  if (rows[0].obstacles[0].type === "low" || rows[0].obstacles[0].type === "high") {
    state.jumpElapsed = null;
    state.slideElapsed = null;
  }
  core.step(state, 0.2);
  equal(state.lives, 2);
  check(state.invincibleRemaining > 1);

  placeBeforeRow(state, rows[1], rows[1].obstacles[0].lane);
  core.step(state, 0.2);
  equal(state.lives, 2, "a invencibilidade deve impedir perda imediata");
  equal(state.collisions, 1);

  state.invincibleRemaining = 0;
  placeBeforeRow(state, rows[2], rows[2].obstacles[0].lane);
  core.step(state, 0.2);
  equal(state.lives, 1);

  state.invincibleRemaining = 0;
  placeBeforeRow(state, rows[3], rows[3].obstacles[0].lane);
  core.step(state, 0.2);
  equal(state.lives, 0);
  equal(state.status, "fim");
  equal(state.finishReason, "vidas");
});

test("colisão zera a sequência e o multiplicador volta para um", () => {
  const found = findObstacle("full");
  const state = placeBeforeRow(runningGame(), found.row, found.obstacle.lane);
  state.streak = 25;
  state.multiplier = core.multiplierForStreak(state.streak);
  core.step(state, 0.2);
  equal(state.streak, 0);
  equal(state.multiplier, 1);
});

test("pontuação de distância vale um ponto por metro inteiro", () => {
  const state = runningGame();
  state.distance = 100.9;
  equal(core.getScore(state), 100);
  state.bonusPoints = 35;
  equal(core.getScore(state), 135);
});

test("multiplicador sobe a cada dez ações limpas e para em quatro", () => {
  equal(core.multiplierForStreak(0), 1);
  equal(core.multiplierForStreak(9), 1);
  equal(core.multiplierForStreak(10), 2);
  equal(core.multiplierForStreak(20), 3);
  equal(core.multiplierForStreak(30), 4);
  equal(core.multiplierForStreak(999), 4);
});

test("bônus usa o multiplicador vigente", () => {
  const state = runningGame();
  for (let i = 0; i < 10; i += 1) {
    core.registerCleanAction(state, core.POINTS.coin);
  }
  equal(state.bonusPoints, 100);
  equal(state.multiplier, 2);
  core.registerCleanAction(state, core.POINTS.arrow);
  equal(state.bonusPoints, 150);
  equal(state.streak, 11);
});

test("valores oficiais da pontuação da especificação", () => {
  deepEqual(core.POINTS, { metre: 1, coin: 10, coinArc: 50, arrow: 25, obstacle: 5 });
});

test("moedas em linha e seta segura entram na corrida", () => {
  let selected = null;
  for (let index = 0; index < 100 && !selected; index += 1) {
    const row = core.getRow("teste-luduran", index);
    if (row.arrow && row.coins.length === 5 && row.coins.every((coin) => !coin.arcId)) {
      selected = row;
    }
  }
  check(selected);
  const state = runningGame();
  state.distance = selected.arrow.distance - 0.5;
  state.lane = selected.safeLane;
  state.laneX = selected.safeLane;
  core.step(state, 1.2);
  equal(state.arrows, 1);
  equal(state.coins, 5);
  equal(state.lives, 3);
  check(state.bonusPoints >= 25 + 50 + 5);
});

test("arco completo sobre barreira baixa aplica o bônus", () => {
  let selected = null;
  for (let index = 0; index < 200 && !selected; index += 1) {
    const row = core.getRow("teste-luduran", index);
    if (row.coins.length === 5 && row.coins.every((coin) => coin.arcId)) {
      selected = row;
    }
  }
  check(selected);
  const state = runningGame();
  state.distance = selected.distance - 3.2;
  state.lane = selected.coins[0].lane;
  state.laneX = state.lane;
  equal(core.jump(state), true);
  core.step(state, 0.7);
  equal(state.coins, 5);
  equal(state.lives, 3);
  check(state.bonusPoints >= 105, "cinquenta das moedas, cinquenta do arco e pelo menos cinco da fileira");
});

test("quatro temas mudam nas distâncias da especificação", () => {
  equal(core.themeForDistance(0).name, "Centro da Cidade");
  equal(core.themeForDistance(399.99).name, "Centro da Cidade");
  equal(core.themeForDistance(400).name, "Distrito Comercial");
  equal(core.themeForDistance(899.99).name, "Distrito Comercial");
  equal(core.themeForDistance(900).name, "Zona Industrial");
  equal(core.themeForDistance(1499.99).name, "Zona Industrial");
  equal(core.themeForDistance(1500).name, "Distrito Neon");
  equal(core.THEMES.length, 4);
});

test("velocidade cresce com a distância e tem teto", () => {
  check(core.speedForDistance(400) > core.speedForDistance(0));
  check(core.speedForDistance(1500) > core.speedForDistance(400));
  equal(core.speedForDistance(100000), core.speedForDistance(200000));
});

test("controles respeitam as três faixas e o estado da corrida", () => {
  const state = core.createGame({ seed: 5, mode: "livre" });
  equal(core.moveLeft(state), false, "sem iniciar, o controle fica bloqueado");
  core.startGame(state);
  equal(core.moveLeft(state), true);
  equal(state.lane, 0);
  equal(core.moveLeft(state), false);
  equal(core.applyAction(state, "faixa2"), true);
  equal(state.lane, 2);
  equal(core.moveRight(state), false);
  equal(core.jump(state), true);
  equal(core.jump(state), false);
  equal(core.slide(state), true);
  equal(core.isJumping(state), false);
  equal(core.isSliding(state), true);
});

test("pausa congela tempo e distância", () => {
  const state = runningGame();
  core.step(state, 1);
  const distance = state.distance;
  const time = state.time;
  core.pauseGame(state);
  core.step(state, 5);
  equal(state.distance, distance);
  equal(state.time, time);
  core.startGame(state);
  core.step(state, 0.1);
  check(state.distance > distance);
});

test("modo Evento termina em setenta e cinco segundos", () => {
  const state = runningGame({ mode: "evento", seed: "sessao-evento" });
  driveSafely(state, 90);
  equal(state.status, "fim");
  equal(state.finishReason, "tempo");
  equal(state.time, 75);
  equal(state.lives, 3);
  check(state.distance > 800);
  check(state.score > Math.floor(state.distance));
});

test("modo Livre não termina por tempo", () => {
  const state = runningGame({ mode: "livre", seed: "sessao-livre" });
  driveSafely(state, 82);
  equal(state.status, "correndo");
  check(state.time > 75);
  equal(state.lives, 3);
});

test("modo Atração corre sozinho, desvia e ignora controle manual", () => {
  const state = runningGame({ mode: "atracao", seed: "stand" });
  equal(core.moveLeft(state), false);
  equal(core.jump(state), false);
  core.step(state, 180);
  equal(state.status, "correndo");
  equal(state.lives, 3);
  equal(state.collisions, 0);
  check(state.distance > 1500);
  equal(core.themeForDistance(state.distance).id, "neon");
  check(state.coins > 0);
});

test("ranking validado limpa nome, descarta lixo, ordena e limita", () => {
  const input = [
    { name: "  <Ana>   Silva  ", score: 900, distance: 700, coins: 12, mode: "evento", date: "2026-12-10" },
    { name: "Beto", score: 1200, distance: 800, coins: 9, mode: "livre", date: "" },
    { name: "Inválido", score: -1, distance: 10, coins: 1 },
    { name: "Inválido", score: "9999", distance: 10, coins: 1 },
    null,
    "lixo"
  ];
  for (let i = 0; i < 15; i += 1) {
    input.push({ name: "Jogador " + i, score: 100 + i, distance: 90 + i, coins: i, mode: "livre", date: "" });
  }
  const ranking = core.validateRanking(input);
  equal(ranking.length, 10);
  equal(ranking[0].name, "Beto");
  equal(ranking[1].name, "Ana Silva");
  check(ranking.every((entry, index) => index === 0 || ranking[index - 1].score >= entry.score));
  deepEqual(core.validateRanking("não é lista"), []);
  equal(core.sanitizeName("  <>  "), "Jogador");
  check(core.sanitizeName("a".repeat(80)).length === 24);
});

test("nova entrada de ranking também passa pela validação", () => {
  const ranking = core.addRankingEntry([], {
    name: "<Lucas>",
    score: 1234.8,
    distance: 900.4,
    coins: 20.9,
    mode: "evento",
    date: "2026-12-10"
  });
  deepEqual(ranking, [{ name: "Lucas", score: 1234, distance: 900, coins: 20, mode: "evento", date: "2026-12-10" }]);
  deepEqual(core.addRankingEntry(ranking, { name: "x", score: NaN, distance: 1, coins: 1 }), ranking);
});

test("entradas inválidas de passo não quebram o estado", () => {
  const state = runningGame();
  core.step(state, NaN);
  core.step(state, -5);
  core.step(state, 0);
  equal(state.distance, 0);
  equal(state.time, 0);
  equal(state.status, "correndo");
});

console.log("");
console.log(testCount + " testes aprovados, " + assertionCount + " asserções aprovadas.");
