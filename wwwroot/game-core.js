/*
  Luduran Play Floor, núcleo puro do jogo.
  Este arquivo não conhece DOM, canvas, teclado nem armazenamento.
  A mesma lógica roda no navegador e nos testes do Node.
*/
(function (root, factory) {
  "use strict";
  var api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.LuduranPlayFloorCore = api;
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var LANE_COUNT = 3;
  var FIRST_ROW_DISTANCE = 40;
  var ROW_SPACING = 18;
  var EVENT_DURATION_SECONDS = 75;
  var START_LIVES = 3;
  var JUMP_SECONDS = 0.85;
  var SLIDE_SECONDS = 0.75;
  var INVINCIBLE_SECONDS = 1.5;
  var MAX_MULTIPLIER = 4;
  var RANKING_LIMIT = 10;

  var THEMES = [
    {
      id: "centro",
      name: "Centro da Cidade",
      from: 0,
      skyTop: "#55b7e8",
      skyBottom: "#dff4ff",
      ground: "#7f9c86",
      road: "#39424f",
      laneLine: "#f6d365",
      building: "#d7e3ee",
      buildingDark: "#8fa9bd",
      accent: "#ffcf3f",
      floor: "#16243a",
      floorLane: "#214a6b"
    },
    {
      id: "comercial",
      name: "Distrito Comercial",
      from: 400,
      skyTop: "#4d3d78",
      skyBottom: "#ff9d5c",
      ground: "#5f514f",
      road: "#302d3a",
      laneLine: "#ffd166",
      building: "#7b5a78",
      buildingDark: "#463550",
      accent: "#ffb703",
      floor: "#241733",
      floorLane: "#4a2b55"
    },
    {
      id: "industrial",
      name: "Zona Industrial",
      from: 900,
      skyTop: "#071426",
      skyBottom: "#12395c",
      ground: "#17212c",
      road: "#111927",
      laneLine: "#22d3ee",
      building: "#1d3448",
      buildingDark: "#0d1d2c",
      accent: "#22d3ee",
      floor: "#07131f",
      floorLane: "#10344a"
    },
    {
      id: "neon",
      name: "Distrito Neon",
      from: 1500,
      skyTop: "#12051f",
      skyBottom: "#3b0f54",
      ground: "#170b26",
      road: "#160a29",
      laneLine: "#f0abfc",
      building: "#2d1450",
      buildingDark: "#180832",
      accent: "#e879f9",
      floor: "#12051f",
      floorLane: "#31104f"
    }
  ];

  var MODES = {
    evento: { id: "evento", name: "Evento", durationSeconds: EVENT_DURATION_SECONDS },
    livre: { id: "livre", name: "Livre", durationSeconds: null },
    atracao: { id: "atracao", name: "Atração automática", durationSeconds: null }
  };

  var POINTS = {
    metre: 1,
    coin: 10,
    coinArc: 50,
    arrow: 25,
    obstacle: 5
  };

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function isFiniteNumber(value) {
    return typeof value === "number" && Number.isFinite(value);
  }

  function normalizeSeed(seed) {
    if (isFiniteNumber(seed)) {
      return (Math.floor(seed) >>> 0) || 1;
    }
    var text = String(seed === undefined || seed === null ? "luduran-play-floor" : seed);
    var hash = 2166136261;
    for (var i = 0; i < text.length; i += 1) {
      hash ^= text.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return (hash >>> 0) || 1;
  }

  function createRng(seed) {
    var state = normalizeSeed(seed);
    return function () {
      state = (state + 0x6d2b79f5) >>> 0;
      var value = state;
      value = Math.imul(value ^ (value >>> 15), value | 1);
      value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
      return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
  }

  function rngFor(seed, index, salt) {
    var mixed = normalizeSeed(seed);
    mixed ^= Math.imul((index + 1) >>> 0, 0x9e3779b1);
    mixed ^= Math.imul((salt + 17) >>> 0, 0x85ebca6b);
    return createRng(mixed >>> 0);
  }

  function themeForDistance(distance) {
    var value = isFiniteNumber(distance) ? Math.max(0, distance) : 0;
    var selected = THEMES[0];
    for (var i = 0; i < THEMES.length; i += 1) {
      if (value >= THEMES[i].from) {
        selected = THEMES[i];
      }
    }
    return selected;
  }

  function themeIndexForDistance(distance) {
    return THEMES.indexOf(themeForDistance(distance));
  }

  function speedForDistance(distance) {
    var value = isFiniteNumber(distance) ? Math.max(0, distance) : 0;
    return 12 + Math.min(14, value * 0.007);
  }

  function rowDistance(index) {
    return FIRST_ROW_DISTANCE + Math.max(0, Math.floor(index)) * ROW_SPACING;
  }

  /*
    A faixa livre muda no máximo uma posição por fileira. Assim existe
    caminho viável sem exigir duas trocas instantâneas entre fileiras.
    O cache guarda apenas uma sequência determinística já calculada.
  */
  var safeLaneCache = Object.create(null);

  function safeLaneFor(seed, index) {
    var key = String(normalizeSeed(seed));
    var lanes = safeLaneCache[key];
    if (!lanes) {
      lanes = [];
      safeLaneCache[key] = lanes;
    }
    while (lanes.length <= index) {
      var currentIndex = lanes.length;
      var previous = currentIndex === 0 ? 1 : lanes[currentIndex - 1];
      var roll = rngFor(seed, currentIndex, 101)();
      var shift = roll < 0.3 ? -1 : roll < 0.7 ? 0 : 1;
      var lane = previous + shift;
      if (lane < 0) {
        lane = 1;
      }
      if (lane > LANE_COUNT - 1) {
        lane = 1;
      }
      lanes.push(lane);
    }
    return lanes[index];
  }

  function obstacleType(rng, themeIndex) {
    var roll = rng();
    if (themeIndex === 0) {
      return roll < 0.55 ? "low" : "high";
    }
    if (themeIndex === 1) {
      return roll < 0.4 ? "low" : roll < 0.72 ? "high" : "full";
    }
    if (themeIndex === 2) {
      return roll < 0.36 ? "low" : roll < 0.7 ? "high" : "full";
    }
    return roll < 0.33 ? "low" : roll < 0.66 ? "high" : "full";
  }

  function getRow(seed, index) {
    var rowIndex = Math.max(0, Math.floor(isFiniteNumber(index) ? index : 0));
    var distance = rowDistance(rowIndex);
    var theme = themeForDistance(distance);
    var themeIndex = THEMES.indexOf(theme);
    var safeLane = safeLaneFor(seed, rowIndex);
    var rng = rngFor(seed, rowIndex, 211);
    var otherLanes = [0, 1, 2].filter(function (lane) { return lane !== safeLane; });
    if (rng() < 0.5) {
      otherLanes.reverse();
    }

    var twoObstacleChance = [0.25, 0.5, 0.68, 0.86][themeIndex];
    var obstacleCount = rng() < twoObstacleChance ? 2 : 1;
    var obstacles = [];
    for (var i = 0; i < obstacleCount; i += 1) {
      obstacles.push({
        id: "obstaculo-" + rowIndex + "-" + otherLanes[i],
        lane: otherLanes[i],
        type: obstacleType(rng, themeIndex),
        distance: distance
      });
    }
    obstacles.sort(function (a, b) { return a.lane - b.lane; });

    var coins = [];
    var coinRoll = rng();
    var lowObstacle = null;
    for (var j = 0; j < obstacles.length; j += 1) {
      if (obstacles[j].type === "low") {
        lowObstacle = obstacles[j];
        break;
      }
    }
    if (lowObstacle && coinRoll < 0.34) {
      var arcOffsets = [-3, -1.5, 0, 1.5, 3];
      var arcHeights = [0.55, 0.9, 1.05, 0.9, 0.55];
      for (var a = 0; a < arcOffsets.length; a += 1) {
        coins.push({
          id: "moeda-" + rowIndex + "-" + a,
          lane: lowObstacle.lane,
          distance: distance + arcOffsets[a],
          height: arcHeights[a],
          arcId: "arco-" + rowIndex,
          arcSize: arcOffsets.length
        });
      }
    } else if (coinRoll < 0.82) {
      var lineOffsets = [-6, -3.5, -1, 1.5, 4];
      for (var c = 0; c < lineOffsets.length; c += 1) {
        coins.push({
          id: "moeda-" + rowIndex + "-" + c,
          lane: safeLane,
          distance: distance + lineOffsets[c],
          height: 0,
          arcId: null,
          arcSize: 0
        });
      }
    }

    var arrow = null;
    if (rng() < 0.48) {
      arrow = {
        id: "seta-" + rowIndex,
        lane: safeLane,
        distance: distance - 9
      };
    }

    return {
      index: rowIndex,
      distance: distance,
      safeLane: safeLane,
      themeId: theme.id,
      obstacles: obstacles,
      coins: coins,
      arrow: arrow
    };
  }

  function generateRows(seed, count) {
    var total = clamp(Math.floor(isFiniteNumber(count) ? count : 0), 0, 100000);
    var rows = [];
    for (var i = 0; i < total; i += 1) {
      rows.push(getRow(seed, i));
    }
    return rows;
  }

  function multiplierForStreak(streak) {
    var value = isFiniteNumber(streak) ? Math.max(0, Math.floor(streak)) : 0;
    return Math.min(MAX_MULTIPLIER, 1 + Math.floor(value / 10));
  }

  function createGame(options) {
    var settings = options || {};
    var mode = MODES[settings.mode] ? settings.mode : "livre";
    var state = {
      seed: normalizeSeed(settings.seed === undefined ? "luduran-play-floor" : settings.seed),
      mode: mode,
      status: "pronto",
      finishReason: null,
      time: 0,
      durationSeconds: MODES[mode].durationSeconds,
      distance: 0,
      speed: speedForDistance(0),
      lane: 1,
      laneX: 1,
      jumpElapsed: null,
      slideElapsed: null,
      invincibleRemaining: 0,
      lives: START_LIVES,
      coins: 0,
      arrows: 0,
      cleanRows: 0,
      collisions: 0,
      streak: 0,
      multiplier: 1,
      bonusPoints: 0,
      score: 0,
      processed: Object.create(null),
      collectedCoins: Object.create(null),
      arcProgress: Object.create(null),
      lastEvent: "Pronto para correr.",
      themeId: THEMES[0].id
    };
    return state;
  }

  function getScore(state) {
    return Math.floor(Math.max(0, state.distance)) * POINTS.metre + state.bonusPoints;
  }

  function syncState(state) {
    state.multiplier = multiplierForStreak(state.streak);
    state.score = getScore(state);
    state.speed = speedForDistance(state.distance);
    state.themeId = themeForDistance(state.distance).id;
    return state;
  }

  function startGame(state) {
    if (state.status === "pronto" || state.status === "pausado") {
      state.status = "correndo";
      state.lastEvent = state.mode === "atracao" ? "Demonstração automática em andamento." : "Corrida em andamento.";
    }
    return state;
  }

  function pauseGame(state) {
    if (state.status === "correndo") {
      state.status = "pausado";
      state.lastEvent = "Corrida pausada.";
    }
    return state;
  }

  function finishGame(state, reason) {
    state.status = "fim";
    state.finishReason = reason;
    state.lastEvent = reason === "tempo" ? "Tempo da sessão encerrado." : "Corrida encerrada após a terceira colisão.";
    return syncState(state);
  }

  function isJumping(state) {
    return state.jumpElapsed !== null && state.jumpElapsed < JUMP_SECONDS;
  }

  function isSliding(state) {
    return state.slideElapsed !== null && state.slideElapsed < SLIDE_SECONDS;
  }

  function playerHeight(state) {
    if (!isJumping(state)) {
      return 0;
    }
    return Math.sin(Math.PI * clamp(state.jumpElapsed / JUMP_SECONDS, 0, 1));
  }

  function collides(type, state) {
    if (type === "low") {
      return !isJumping(state);
    }
    if (type === "high") {
      return !isSliding(state);
    }
    if (type === "full") {
      return true;
    }
    return false;
  }

  function canControl(state) {
    return state.status === "correndo" && state.mode !== "atracao";
  }

  function setLane(state, lane) {
    if (!canControl(state) || !isFiniteNumber(lane)) {
      return false;
    }
    var next = clamp(Math.round(lane), 0, LANE_COUNT - 1);
    if (next === state.lane) {
      return false;
    }
    state.lane = next;
    return true;
  }

  function moveLeft(state) {
    return setLane(state, state.lane - 1);
  }

  function moveRight(state) {
    return setLane(state, state.lane + 1);
  }

  function jump(state) {
    if (!canControl(state) || isJumping(state)) {
      return false;
    }
    state.slideElapsed = null;
    state.jumpElapsed = 0;
    return true;
  }

  function slide(state) {
    if (!canControl(state) || isSliding(state)) {
      return false;
    }
    state.jumpElapsed = null;
    state.slideElapsed = 0;
    return true;
  }

  function applyAction(state, action) {
    if (action === "esquerda") { return moveLeft(state); }
    if (action === "direita") { return moveRight(state); }
    if (action === "pulo") { return jump(state); }
    if (action === "deslize") { return slide(state); }
    if (action === "faixa0") { return setLane(state, 0); }
    if (action === "faixa1") { return setLane(state, 1); }
    if (action === "faixa2") { return setLane(state, 2); }
    return false;
  }

  /*
    O multiplicador vigente vale para a ação que acabou de acontecer.
    Depois da ação, a sequência cresce e pode elevar o próximo bônus.
    A distância continua valendo um ponto por metro, sem multiplicação.
  */
  function registerCleanAction(state, basePoints) {
    var points = isFiniteNumber(basePoints) ? Math.max(0, Math.round(basePoints)) : 0;
    state.bonusPoints += points * multiplierForStreak(state.streak);
    state.streak += 1;
    syncState(state);
    return state;
  }

  function crossed(previous, current, target) {
    return previous < target && current >= target;
  }

  function processCoin(state, coin) {
    if (state.processed[coin.id]) {
      return;
    }
    state.processed[coin.id] = true;
    var needsJump = coin.height > 0.4;
    if (state.lane !== coin.lane || (needsJump && !isJumping(state))) {
      return;
    }
    state.collectedCoins[coin.id] = true;
    state.coins += 1;
    registerCleanAction(state, POINTS.coin);
    state.lastEvent = "Moeda coletada.";
    if (coin.arcId) {
      state.arcProgress[coin.arcId] = (state.arcProgress[coin.arcId] || 0) + 1;
      if (state.arcProgress[coin.arcId] === coin.arcSize) {
        state.bonusPoints += POINTS.coinArc * multiplierForStreak(state.streak);
        state.lastEvent = "Arco completo de moedas. Bônus aplicado.";
        syncState(state);
      }
    }
  }

  function processArrow(state, arrow) {
    if (!arrow || state.processed[arrow.id]) {
      return;
    }
    state.processed[arrow.id] = true;
    if (state.lane === arrow.lane) {
      state.arrows += 1;
      registerCleanAction(state, POINTS.arrow);
      state.lastEvent = "Seta seguida na faixa segura.";
    }
  }

  function processRow(state, row) {
    var rowId = "fileira-" + row.index;
    if (state.processed[rowId]) {
      return;
    }
    state.processed[rowId] = true;
    var hit = null;
    for (var i = 0; i < row.obstacles.length; i += 1) {
      var obstacle = row.obstacles[i];
      if (obstacle.lane === state.lane && collides(obstacle.type, state)) {
        hit = obstacle;
        break;
      }
    }

    if (!hit) {
      state.cleanRows += 1;
      registerCleanAction(state, row.obstacles.length * POINTS.obstacle);
      state.lastEvent = "Fileira superada sem toque.";
      return;
    }

    if (state.invincibleRemaining > 0) {
      state.lastEvent = "Invencibilidade breve evitou uma nova perda de vida.";
      return;
    }

    state.collisions += 1;
    state.streak = 0;
    state.invincibleRemaining = INVINCIBLE_SECONDS;
    if (state.mode !== "atracao") {
      state.lives = Math.max(0, state.lives - 1);
    }
    state.lastEvent = hit.type === "full"
      ? "Colisão com bloqueio de faixa inteira."
      : hit.type === "low"
        ? "Colisão com barreira baixa."
        : "Colisão com bloqueio alto.";
    syncState(state);
    if (state.mode !== "atracao" && state.lives <= 0) {
      finishGame(state, "vidas");
    }
  }

  function rowsTouching(previous, current) {
    var first = Math.max(0, Math.floor((previous - 10 - FIRST_ROW_DISTANCE) / ROW_SPACING));
    var last = Math.max(first, Math.ceil((current + 10 - FIRST_ROW_DISTANCE) / ROW_SPACING));
    var indexes = [];
    for (var i = first; i <= last; i += 1) {
      indexes.push(i);
    }
    return indexes;
  }

  function updateAttraction(state) {
    var index = Math.max(0, Math.ceil((state.distance + 0.001 - FIRST_ROW_DISTANCE) / ROW_SPACING));
    var row = getRow(state.seed, index);
    if (row.distance - state.distance <= 30) {
      state.lane = row.safeLane;
    }
  }

  function stepOnce(state, dt) {
    if (state.mode === "atracao") {
      updateAttraction(state);
    }

    var previous = state.distance;
    state.speed = speedForDistance(state.distance);
    state.distance += state.speed * dt;
    state.time += dt;

    if (state.jumpElapsed !== null) {
      state.jumpElapsed += dt;
      if (state.jumpElapsed >= JUMP_SECONDS) {
        state.jumpElapsed = null;
      }
    }
    if (state.slideElapsed !== null) {
      state.slideElapsed += dt;
      if (state.slideElapsed >= SLIDE_SECONDS) {
        state.slideElapsed = null;
      }
    }
    state.invincibleRemaining = Math.max(0, state.invincibleRemaining - dt);

    var laneDifference = state.lane - state.laneX;
    var laneStep = clamp(laneDifference, -7 * dt, 7 * dt);
    state.laneX += laneStep;

    var events = [];
    var indexes = rowsTouching(previous, state.distance);
    for (var i = 0; i < indexes.length; i += 1) {
      var row = getRow(state.seed, indexes[i]);
      if (row.arrow && crossed(previous, state.distance, row.arrow.distance)) {
        events.push({ distance: row.arrow.distance, order: 0, kind: "seta", row: row });
      }
      for (var c = 0; c < row.coins.length; c += 1) {
        if (crossed(previous, state.distance, row.coins[c].distance)) {
          events.push({ distance: row.coins[c].distance, order: 1, kind: "moeda", coin: row.coins[c] });
        }
      }
      if (crossed(previous, state.distance, row.distance)) {
        events.push({ distance: row.distance, order: 2, kind: "fileira", row: row });
      }
    }
    events.sort(function (a, b) {
      return a.distance - b.distance || a.order - b.order;
    });

    for (var e = 0; e < events.length; e += 1) {
      if (state.status !== "correndo") {
        break;
      }
      if (events[e].kind === "seta") {
        processArrow(state, events[e].row.arrow);
      } else if (events[e].kind === "moeda") {
        processCoin(state, events[e].coin);
      } else {
        processRow(state, events[e].row);
      }
    }

    if (state.status === "correndo" && state.durationSeconds !== null && state.time >= state.durationSeconds) {
      state.time = state.durationSeconds;
      finishGame(state, "tempo");
    }
    return syncState(state);
  }

  function step(state, dt) {
    if (!state || state.status !== "correndo" || !isFiniteNumber(dt) || dt <= 0) {
      return state;
    }
    var remaining = Math.min(dt, 3600);
    while (remaining > 0 && state.status === "correndo") {
      var slice = Math.min(remaining, 1 / 60);
      if (state.durationSeconds !== null) {
        slice = Math.min(slice, Math.max(0, state.durationSeconds - state.time));
        if (slice <= 0) {
          finishGame(state, "tempo");
          break;
        }
      }
      stepOnce(state, slice);
      remaining -= slice;
    }
    return syncState(state);
  }

  function visibleRows(state, behind, ahead) {
    var startDistance = state.distance - (isFiniteNumber(behind) ? behind : 8);
    var endDistance = state.distance + (isFiniteNumber(ahead) ? ahead : 96);
    var first = Math.max(0, Math.floor((startDistance - 10 - FIRST_ROW_DISTANCE) / ROW_SPACING));
    var last = Math.max(first, Math.ceil((endDistance + 10 - FIRST_ROW_DISTANCE) / ROW_SPACING));
    var rows = [];
    for (var i = first; i <= last; i += 1) {
      var row = getRow(state.seed, i);
      if (row.distance + 10 >= startDistance && row.distance - 10 <= endDistance) {
        rows.push(row);
      }
    }
    return rows;
  }

  function sanitizeName(name) {
    var text = String(name === undefined || name === null ? "" : name)
      .replace(/[<>&"'`\\]/g, "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 24)
      .trim();
    return text || "Jogador";
  }

  function validCount(value, max) {
    return isFiniteNumber(value) && value >= 0 && value <= max;
  }

  function validateRanking(input) {
    if (!Array.isArray(input)) {
      return [];
    }
    var entries = [];
    for (var i = 0; i < input.length && entries.length < 100; i += 1) {
      var item = input[i];
      if (!item || typeof item !== "object") {
        continue;
      }
      if (!validCount(item.score, 10000000) || !validCount(item.distance, 1000000) || !validCount(item.coins, 100000)) {
        continue;
      }
      var mode = item.mode === "evento" || item.mode === "livre" ? item.mode : "livre";
      var date = typeof item.date === "string" && item.date.length <= 40 ? item.date : "";
      entries.push({
        name: sanitizeName(item.name),
        score: Math.floor(item.score),
        distance: Math.floor(item.distance),
        coins: Math.floor(item.coins),
        mode: mode,
        date: date
      });
    }
    entries.sort(function (a, b) {
      return b.score - a.score || b.distance - a.distance || b.coins - a.coins;
    });
    return entries.slice(0, RANKING_LIMIT);
  }

  function addRankingEntry(ranking, entry) {
    return validateRanking(validateRanking(ranking).concat([entry]));
  }

  return {
    LANE_COUNT: LANE_COUNT,
    FIRST_ROW_DISTANCE: FIRST_ROW_DISTANCE,
    ROW_SPACING: ROW_SPACING,
    EVENT_DURATION_SECONDS: EVENT_DURATION_SECONDS,
    START_LIVES: START_LIVES,
    JUMP_SECONDS: JUMP_SECONDS,
    SLIDE_SECONDS: SLIDE_SECONDS,
    INVINCIBLE_SECONDS: INVINCIBLE_SECONDS,
    MAX_MULTIPLIER: MAX_MULTIPLIER,
    RANKING_LIMIT: RANKING_LIMIT,
    THEMES: THEMES,
    MODES: MODES,
    POINTS: POINTS,
    clamp: clamp,
    normalizeSeed: normalizeSeed,
    createRng: createRng,
    themeForDistance: themeForDistance,
    themeIndexForDistance: themeIndexForDistance,
    speedForDistance: speedForDistance,
    rowDistance: rowDistance,
    getRow: getRow,
    generateRows: generateRows,
    multiplierForStreak: multiplierForStreak,
    createGame: createGame,
    startGame: startGame,
    pauseGame: pauseGame,
    finishGame: finishGame,
    isJumping: isJumping,
    isSliding: isSliding,
    playerHeight: playerHeight,
    collides: collides,
    setLane: setLane,
    moveLeft: moveLeft,
    moveRight: moveRight,
    jump: jump,
    slide: slide,
    applyAction: applyAction,
    registerCleanAction: registerCleanAction,
    step: step,
    getScore: getScore,
    visibleRows: visibleRows,
    sanitizeName: sanitizeName,
    validateRanking: validateRanking,
    addRankingEntry: addRankingEntry
  };
});
