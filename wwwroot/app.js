"use strict";

(function () {
  var core = window.LuduranPlayFloorCore;
  var gameCanvas = document.getElementById("gameCanvas");
  var floorCanvas = document.getElementById("floorCanvas");
  var gameCtx = gameCanvas.getContext("2d");
  var floorCtx = floorCanvas.getContext("2d");
  var playerName = document.getElementById("playerName");
  var seedInput = document.getElementById("seedInput");
  var startPauseButton = document.getElementById("startPauseButton");
  var restartButton = document.getElementById("restartButton");
  var clearRankingButton = document.getElementById("clearRankingButton");
  var statusMessage = document.getElementById("statusMessage");
  var rankingList = document.getElementById("rankingList");
  var rankingEmpty = document.getElementById("rankingEmpty");
  var modeButtons = Array.prototype.slice.call(document.querySelectorAll("[data-mode]"));
  var touchButtons = Array.prototype.slice.call(document.querySelectorAll("[data-action]"));
  var hud = {
    score: document.getElementById("hudScore"),
    distance: document.getElementById("hudDistance"),
    time: document.getElementById("hudTime"),
    coins: document.getElementById("hudCoins"),
    lives: document.getElementById("hudLives"),
    multiplier: document.getElementById("hudMultiplier"),
    theme: document.getElementById("hudTheme")
  };

  var STORAGE_KEY = "luduranPlayFloorRankingV1";
  var state = null;
  var ranking = loadRanking();
  var finishSaved = false;
  var lastThemeId = null;
  var themeBannerUntil = 0;
  var noticeText = "";
  var noticeUntil = 0;
  var flashPanel = null;
  var previousFrame = performance.now();
  var numberFormat = new Intl.NumberFormat("pt-BR");

  function loadRanking() {
    try {
      return core.validateRanking(JSON.parse(window.localStorage.getItem(STORAGE_KEY) || "[]"));
    } catch (error) {
      return [];
    }
  }

  function saveRanking() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(ranking));
    } catch (error) {
      showNotice("O navegador não permitiu guardar o ranking local.");
    }
  }

  function renderRanking() {
    rankingList.textContent = "";
    rankingEmpty.hidden = ranking.length > 0;
    ranking.forEach(function (entry) {
      var item = document.createElement("li");
      var identity = document.createElement("span");
      var name = document.createElement("span");
      var meta = document.createElement("span");
      var score = document.createElement("span");
      name.className = "ranking-name";
      name.textContent = entry.name;
      meta.className = "ranking-meta";
      meta.textContent = (entry.mode === "evento" ? "Evento" : "Livre") + ", " +
        numberFormat.format(entry.distance) + " m, " + numberFormat.format(entry.coins) + " moedas";
      identity.appendChild(name);
      identity.appendChild(meta);
      score.className = "ranking-score";
      score.textContent = numberFormat.format(entry.score);
      item.appendChild(identity);
      item.appendChild(score);
      rankingList.appendChild(item);
    });
  }

  function showNotice(text) {
    noticeText = text;
    noticeUntil = performance.now() + 2600;
  }

  function newGame(mode) {
    state = core.createGame({
      mode: mode,
      seed: seedInput.value.trim() || "luduran-play-floor"
    });
    finishSaved = false;
    lastThemeId = state.themeId;
    themeBannerUntil = 0;
    flashPanel = null;
    modeButtons.forEach(function (button) {
      var active = button.dataset.mode === mode;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", active ? "true" : "false");
    });
    if (mode === "atracao") {
      core.startGame(state);
    } else {
      state.lastEvent = mode === "evento"
        ? "Modo Evento pronto. A sessão dura 75 segundos."
        : "Modo Livre pronto. A corrida segue até a terceira colisão.";
    }
    updateHud();
  }

  function ensureManualStart() {
    if (state.mode === "atracao") {
      showNotice("Escolha Evento ou Livre para controlar o personagem.");
      return false;
    }
    if (state.status === "pronto") {
      core.startGame(state);
    }
    return state.status === "correndo";
  }

  function manualAction(action) {
    if (ensureManualStart()) {
      core.applyAction(state, action);
    }
  }

  function finishIfNeeded() {
    if (state.status !== "fim" || finishSaved) {
      return;
    }
    finishSaved = true;
    if (state.mode !== "atracao" && state.score > 0) {
      ranking = core.addRankingEntry(ranking, {
        name: playerName.value,
        score: state.score,
        distance: state.distance,
        coins: state.coins,
        mode: state.mode,
        date: new Date().toISOString().slice(0, 10)
      });
      saveRanking();
      renderRanking();
    }
  }

  function updateHud() {
    var theme = core.themeForDistance(state.distance);
    hud.score.textContent = numberFormat.format(state.score);
    hud.distance.textContent = numberFormat.format(Math.floor(state.distance)) + " m";
    if (state.durationSeconds !== null) {
      hud.time.textContent = Math.max(0, Math.ceil(state.durationSeconds - state.time)) + " s";
    } else {
      hud.time.textContent = Math.floor(state.time) + " s";
    }
    hud.coins.textContent = numberFormat.format(state.coins);
    hud.lives.textContent = String(state.lives);
    hud.multiplier.textContent = "x" + state.multiplier;
    hud.theme.textContent = theme.name;
    statusMessage.textContent = performance.now() < noticeUntil ? noticeText : state.lastEvent;

    if (state.status === "correndo") {
      startPauseButton.textContent = "Pausar";
    } else if (state.status === "pausado") {
      startPauseButton.textContent = "Continuar";
    } else if (state.status === "fim") {
      startPauseButton.textContent = "Jogar de novo";
    } else {
      startPauseButton.textContent = "Iniciar corrida";
    }
  }

  function roundedRect(ctx, x, y, width, height, radius) {
    var r = Math.min(radius, width / 2, height / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + width, y, x + width, y + height, r);
    ctx.arcTo(x + width, y + height, x, y + height, r);
    ctx.arcTo(x, y + height, x, y, r);
    ctx.arcTo(x, y, x + width, y, r);
    ctx.closePath();
  }

  function polygon(ctx, points, fill) {
    ctx.beginPath();
    points.forEach(function (point, index) {
      if (index === 0) {
        ctx.moveTo(point.x, point.y);
      } else {
        ctx.lineTo(point.x, point.y);
      }
    });
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  }

  function pseudoRandom(index, salt) {
    var value = Math.imul(index + 1013904223, 1664525) ^ Math.imul(salt + 97, 1013904223);
    value ^= value >>> 15;
    return (value >>> 0) / 4294967296;
  }

  function project(lane, relativeDistance, height) {
    var width = gameCanvas.width;
    var canvasHeight = gameCanvas.height;
    var horizon = canvasHeight * 0.36;
    var viewDistance = Math.max(0, relativeDistance + 6);
    var scale = 7 / (7 + viewDistance);
    var roadHalf = width * 0.58 * scale;
    var laneWidth = roadHalf * 2 / 3;
    return {
      x: width / 2 + (lane - 1) * laneWidth,
      y: horizon + (canvasHeight * 1.08 - horizon) * scale - (height || 0) * canvasHeight * 0.2 * scale,
      scale: scale,
      roadHalf: roadHalf,
      laneWidth: laneWidth,
      horizon: horizon
    };
  }

  function drawSky(theme) {
    var ctx = gameCtx;
    var width = gameCanvas.width;
    var height = gameCanvas.height;
    var horizon = height * 0.36;
    var gradient = ctx.createLinearGradient(0, 0, 0, horizon + 30);
    gradient.addColorStop(0, theme.skyTop);
    gradient.addColorStop(1, theme.skyBottom);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, horizon + 2);

    ctx.save();
    if (theme.id === "centro" || theme.id === "comercial") {
      ctx.fillStyle = theme.id === "centro" ? "#fff2a8" : "#ffd166";
      ctx.beginPath();
      ctx.arc(width * 0.82, height * 0.13, theme.id === "centro" ? 34 : 44, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = "#e0f2fe";
      ctx.beginPath();
      ctx.arc(width * 0.84, height * 0.12, 25, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = theme.skyTop;
      ctx.beginPath();
      ctx.arc(width * 0.865, height * 0.105, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.82)";
      for (var i = 0; i < 54; i += 1) {
        var x = pseudoRandom(i, 7) * width;
        var y = pseudoRandom(i, 13) * horizon * 0.82;
        ctx.fillRect(x, y, i % 7 === 0 ? 2.4 : 1.3, i % 7 === 0 ? 2.4 : 1.3);
      }
    }
    ctx.restore();

    ctx.fillStyle = theme.ground;
    ctx.fillRect(0, horizon, width, height - horizon);
  }

  function drawBuildings(theme) {
    var ctx = gameCtx;
    var width = gameCanvas.width;
    var height = gameCanvas.height;
    var segmentSize = 12;
    var first = Math.floor((state.distance - 12) / segmentSize);
    var segments = [];
    for (var i = first; i < first + 12; i += 1) {
      segments.push(i);
    }
    segments.reverse().forEach(function (segment) {
      [-1, 1].forEach(function (side) {
        var relative = segment * segmentSize - state.distance + 6;
        if (relative < -10 || relative > 112) {
          return;
        }
        var random = pseudoRandom(segment, side > 0 ? 31 : 47);
        var lane = side < 0 ? -1.35 - random * 0.35 : 3.35 + random * 0.35;
        var base = project(lane, relative, 0);
        var buildingWidth = width * (0.13 + random * 0.07) * base.scale;
        var buildingHeight = height * (0.34 + pseudoRandom(segment, side + 71) * 0.42) * base.scale;
        var x = base.x - buildingWidth / 2;
        var y = base.y - buildingHeight;
        ctx.fillStyle = segment % 2 === 0 ? theme.building : theme.buildingDark;
        ctx.fillRect(x, y, buildingWidth, buildingHeight);
        ctx.fillStyle = "rgba(0,0,0,0.2)";
        ctx.fillRect(x + buildingWidth * 0.78, y, buildingWidth * 0.22, buildingHeight);
        ctx.fillStyle = theme.accent;
        ctx.globalAlpha = theme.id === "centro" ? 0.34 : 0.82;
        var columns = 3;
        var rows = 6;
        for (var c = 0; c < columns; c += 1) {
          for (var r = 0; r < rows; r += 1) {
            if (pseudoRandom(segment * 37 + c * 11 + r, side + 90) > 0.38) {
              ctx.fillRect(
                x + buildingWidth * (0.14 + c * 0.27),
                y + buildingHeight * (0.1 + r * 0.14),
                Math.max(1, buildingWidth * 0.11),
                Math.max(1, buildingHeight * 0.055)
              );
            }
          }
        }
        ctx.globalAlpha = 1;
      });
    });
  }

  function drawRoad(theme) {
    var ctx = gameCtx;
    var nearLeft = project(-0.5, -6, 0);
    var nearRight = project(2.5, -6, 0);
    var farRight = project(2.5, 112, 0);
    var farLeft = project(-0.5, 112, 0);
    polygon(ctx, [nearLeft, nearRight, farRight, farLeft], theme.road);

    [-0.5, 2.5].forEach(function (lane) {
      var near = project(lane, -6, 0);
      var far = project(lane, 112, 0);
      ctx.strokeStyle = theme.accent;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(near.x, near.y);
      ctx.lineTo(far.x, far.y);
      ctx.stroke();
    });

    var start = Math.floor((state.distance - 8) / 6) * 6;
    for (var distance = start + 108; distance >= start; distance -= 6) {
      var z = distance - state.distance;
      var left = project(-0.5, z, 0);
      var right = project(2.5, z, 0);
      ctx.strokeStyle = "rgba(34,211,238,0.28)";
      ctx.lineWidth = Math.max(1, 5 * left.scale);
      ctx.beginPath();
      ctx.moveTo(left.x, left.y);
      ctx.lineTo(right.x, right.y);
      ctx.stroke();

      [0.5, 1.5].forEach(function (lane) {
        var a = project(lane, z, 0);
        var b = project(lane, z + 3.2, 0);
        ctx.strokeStyle = theme.laneLine;
        ctx.lineWidth = Math.max(1, 7 * a.scale);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      });
    }
  }

  function drawArrow(arrow, theme) {
    var z = arrow.distance - state.distance;
    var tip = project(arrow.lane, z + 2.4, 0);
    var left = project(arrow.lane - 0.3, z - 0.6, 0);
    var middle = project(arrow.lane, z + 0.25, 0);
    var right = project(arrow.lane + 0.3, z - 0.6, 0);
    gameCtx.save();
    gameCtx.globalAlpha = 0.92;
    polygon(gameCtx, [tip, right, middle, left], theme.accent);
    gameCtx.restore();
  }

  function drawCoin(coin) {
    var ctx = gameCtx;
    var z = coin.distance - state.distance;
    var point = project(coin.lane, z, 0.38 + coin.height * 0.95);
    var radius = Math.max(2.5, gameCanvas.width * 0.028 * point.scale);
    var spin = 0.38 + Math.abs(Math.sin(state.time * 5 + coin.distance)) * 0.62;
    ctx.save();
    ctx.translate(point.x, point.y);
    ctx.scale(spin, 1);
    ctx.fillStyle = "#f59e0b";
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fde68a";
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.72, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#b45309";
    ctx.lineWidth = Math.max(1, radius * 0.1);
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.48, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  function drawObstacle(obstacle, theme) {
    var ctx = gameCtx;
    var height = gameCanvas.height;
    var z = obstacle.distance - state.distance;
    var base = project(obstacle.lane, z, 0);
    var width = base.laneWidth * 0.82;
    var x = base.x - width / 2;
    var unit = height * base.scale;

    ctx.save();
    ctx.fillStyle = "rgba(0,0,0,0.28)";
    ctx.beginPath();
    ctx.ellipse(base.x, base.y + unit * 0.018, width * 0.55, Math.max(2, unit * 0.035), 0, 0, Math.PI * 2);
    ctx.fill();

    if (obstacle.type === "low") {
      var boardHeight = unit * 0.15;
      var boardY = base.y - unit * 0.2;
      ctx.fillStyle = "#334155";
      ctx.fillRect(x + width * 0.08, boardY + boardHeight * 0.55, Math.max(2, width * 0.07), unit * 0.12);
      ctx.fillRect(x + width * 0.85, boardY + boardHeight * 0.55, Math.max(2, width * 0.07), unit * 0.12);
      ctx.fillStyle = "#f97316";
      roundedRect(ctx, x, boardY, width, boardHeight, Math.max(2, unit * 0.025));
      ctx.fill();
      ctx.save();
      roundedRect(ctx, x, boardY, width, boardHeight, Math.max(2, unit * 0.025));
      ctx.clip();
      ctx.fillStyle = "#fff7ed";
      for (var i = -1; i < 6; i += 1) {
        polygon(ctx, [
          { x: x + i * width * 0.22, y: boardY + boardHeight },
          { x: x + i * width * 0.22 + width * 0.1, y: boardY },
          { x: x + i * width * 0.22 + width * 0.2, y: boardY },
          { x: x + i * width * 0.22 + width * 0.1, y: boardY + boardHeight }
        ], "#fff7ed");
      }
      ctx.restore();
      ctx.fillStyle = "#ffffff";
      ctx.font = "900 " + Math.max(9, unit * 0.1) + "px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("↑", base.x, boardY - unit * 0.025);
    } else if (obstacle.type === "high") {
      var topY = base.y - unit * 0.48;
      var panelHeight = unit * 0.2;
      ctx.fillStyle = "#312e81";
      ctx.fillRect(x + width * 0.02, topY, Math.max(2, width * 0.055), unit * 0.48);
      ctx.fillRect(x + width * 0.925, topY, Math.max(2, width * 0.055), unit * 0.48);
      ctx.fillStyle = "#7c3aed";
      roundedRect(ctx, x, topY, width, panelHeight, Math.max(2, unit * 0.03));
      ctx.fill();
      ctx.strokeStyle = theme.accent;
      ctx.lineWidth = Math.max(1, unit * 0.012);
      ctx.stroke();
      ctx.fillStyle = "#ffffff";
      ctx.font = "900 " + Math.max(10, unit * 0.14) + "px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("↓  ↓  ↓", base.x, topY + panelHeight / 2);
    } else {
      var blockHeight = unit * 0.46;
      var y = base.y - blockHeight;
      var depthX = width * 0.12;
      var depthY = unit * 0.07;
      polygon(ctx, [
        { x: x, y: y },
        { x: x + depthX, y: y - depthY },
        { x: x + width + depthX, y: y - depthY },
        { x: x + width, y: y }
      ], "#fda4af");
      polygon(ctx, [
        { x: x + width, y: y },
        { x: x + width + depthX, y: y - depthY },
        { x: x + width + depthX, y: base.y - depthY },
        { x: x + width, y: base.y }
      ], "#881337");
      ctx.fillStyle = "#e11d48";
      ctx.fillRect(x, y, width, blockHeight);
      ctx.strokeStyle = "rgba(255,255,255,0.9)";
      ctx.lineWidth = Math.max(2, unit * 0.025);
      ctx.beginPath();
      ctx.moveTo(x + width * 0.18, y + blockHeight * 0.18);
      ctx.lineTo(x + width * 0.82, y + blockHeight * 0.82);
      ctx.moveTo(x + width * 0.82, y + blockHeight * 0.18);
      ctx.lineTo(x + width * 0.18, y + blockHeight * 0.82);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawEntities(theme) {
    var entities = [];
    core.visibleRows(state, 8, 104).forEach(function (row) {
      if (row.arrow && !state.processed[row.arrow.id]) {
        entities.push({ kind: "seta", distance: row.arrow.distance, item: row.arrow });
      }
      row.coins.forEach(function (coin) {
        if (!state.processed[coin.id]) {
          entities.push({ kind: "moeda", distance: coin.distance, item: coin });
        }
      });
      row.obstacles.forEach(function (obstacle) {
        entities.push({ kind: "obstaculo", distance: obstacle.distance, item: obstacle });
      });
    });
    entities
      .filter(function (entity) {
        var z = entity.distance - state.distance;
        return z > -6 && z < 108;
      })
      .sort(function (a, b) { return b.distance - a.distance; })
      .forEach(function (entity) {
        if (entity.kind === "seta") {
          drawArrow(entity.item, theme);
        } else if (entity.kind === "moeda") {
          drawCoin(entity.item);
        } else {
          drawObstacle(entity.item, theme);
        }
      });
  }

  function drawPlayer(theme) {
    var ctx = gameCtx;
    var ground = project(state.laneX, 0, 0);
    var jumpHeight = core.playerHeight(state);
    var point = project(state.laneX, 0, jumpHeight * 1.05);
    var unit = gameCanvas.height * ground.scale;
    var sliding = core.isSliding(state);
    var cycle = Math.sin(state.distance * 2.4);

    ctx.save();
    ctx.fillStyle = "rgba(0,0,0,0.34)";
    ctx.beginPath();
    ctx.ellipse(ground.x, ground.y + unit * 0.02, unit * (sliding ? 0.24 : 0.16), unit * 0.035, 0, 0, Math.PI * 2);
    ctx.fill();

    if (state.invincibleRemaining > 0 && Math.floor(state.time * 12) % 2 === 0) {
      ctx.globalAlpha = 0.38;
    }
    ctx.translate(point.x, point.y);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    if (sliding) {
      ctx.strokeStyle = "#172033";
      ctx.lineWidth = unit * 0.07;
      ctx.beginPath();
      ctx.moveTo(-unit * 0.02, -unit * 0.1);
      ctx.lineTo(unit * 0.2, -unit * 0.025);
      ctx.moveTo(-unit * 0.02, -unit * 0.1);
      ctx.lineTo(unit * 0.13, -unit * 0.13);
      ctx.stroke();
      ctx.strokeStyle = "#0891b2";
      ctx.lineWidth = unit * 0.13;
      ctx.beginPath();
      ctx.moveTo(-unit * 0.18, -unit * 0.18);
      ctx.lineTo(-unit * 0.01, -unit * 0.1);
      ctx.stroke();
      ctx.fillStyle = "#f2c29b";
      ctx.beginPath();
      ctx.arc(-unit * 0.22, -unit * 0.2, unit * 0.075, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#111827";
      ctx.beginPath();
      ctx.arc(-unit * 0.235, -unit * 0.235, unit * 0.073, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#f2c29b";
      ctx.lineWidth = unit * 0.045;
      ctx.beginPath();
      ctx.moveTo(-unit * 0.14, -unit * 0.16);
      ctx.lineTo(-unit * 0.25, -unit * 0.045);
      ctx.stroke();
    } else {
      var legSwing = jumpHeight > 0 ? 0.55 : cycle;
      ctx.strokeStyle = "#172033";
      ctx.lineWidth = unit * 0.068;
      ctx.beginPath();
      ctx.moveTo(-unit * 0.045, -unit * 0.22);
      ctx.lineTo(-unit * 0.1 + legSwing * unit * 0.07, -unit * 0.11);
      ctx.lineTo(-unit * 0.13 + legSwing * unit * 0.13, -unit * 0.01);
      ctx.moveTo(unit * 0.045, -unit * 0.22);
      ctx.lineTo(unit * 0.1 - legSwing * unit * 0.07, -unit * 0.11);
      ctx.lineTo(unit * 0.13 - legSwing * unit * 0.13, -unit * 0.01);
      ctx.stroke();

      ctx.fillStyle = "#f8fafc";
      [-1, 1].forEach(function (side) {
        var swing = side < 0 ? legSwing : -legSwing;
        ctx.beginPath();
        ctx.ellipse(side * unit * 0.13 + swing * unit * 0.13, -unit * 0.005, unit * 0.065, unit * 0.028, 0, 0, Math.PI * 2);
        ctx.fill();
      });

      ctx.strokeStyle = "#f2c29b";
      ctx.lineWidth = unit * 0.048;
      ctx.beginPath();
      ctx.moveTo(-unit * 0.1, -unit * 0.39);
      ctx.lineTo(-unit * 0.18, -unit * 0.29 + cycle * unit * 0.035);
      ctx.lineTo(-unit * 0.12, -unit * 0.22 + cycle * unit * 0.05);
      ctx.moveTo(unit * 0.1, -unit * 0.39);
      ctx.lineTo(unit * 0.18, -unit * 0.29 - cycle * unit * 0.035);
      ctx.lineTo(unit * 0.12, -unit * 0.22 - cycle * unit * 0.05);
      ctx.stroke();

      var torso = ctx.createLinearGradient(0, -unit * 0.45, 0, -unit * 0.2);
      torso.addColorStop(0, "#22d3ee");
      torso.addColorStop(1, "#0369a1");
      ctx.fillStyle = torso;
      roundedRect(ctx, -unit * 0.115, -unit * 0.45, unit * 0.23, unit * 0.26, unit * 0.07);
      ctx.fill();
      ctx.fillStyle = theme.accent;
      ctx.fillRect(-unit * 0.115, -unit * 0.31, unit * 0.23, unit * 0.045);
      ctx.fillStyle = "#ffffff";
      ctx.font = "900 " + unit * 0.085 + "px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("L", 0, -unit * 0.39);

      ctx.fillStyle = "#f2c29b";
      ctx.beginPath();
      ctx.arc(0, -unit * 0.525, unit * 0.082, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#111827";
      ctx.beginPath();
      ctx.arc(0, -unit * 0.555, unit * 0.082, Math.PI * 0.95, Math.PI * 2.05);
      ctx.fill();
      ctx.fillRect(-unit * 0.082, -unit * 0.565, unit * 0.164, unit * 0.045);
    }
    ctx.restore();
  }

  function drawPill(ctx, text, y, fill) {
    ctx.save();
    ctx.font = "800 21px system-ui, sans-serif";
    var width = Math.min(gameCanvas.width - 40, ctx.measureText(text).width + 42);
    ctx.fillStyle = fill || "rgba(5,10,20,0.78)";
    roundedRect(ctx, (gameCanvas.width - width) / 2, y, width, 46, 23);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, gameCanvas.width / 2, y + 24);
    ctx.restore();
  }

  function drawOverlay(theme) {
    var ctx = gameCtx;
    var width = gameCanvas.width;
    var height = gameCanvas.height;
    if (performance.now() < themeBannerUntil && state.status === "correndo") {
      drawPill(ctx, theme.name, 24, "rgba(5,10,20,0.82)");
    } else if (state.mode === "atracao" && state.status === "correndo") {
      drawPill(ctx, "Atração automática. Escolha Evento ou Livre para jogar.", 24);
    }

    if (state.status === "correndo") {
      return;
    }
    ctx.save();
    ctx.fillStyle = "rgba(3,7,15,0.62)";
    ctx.fillRect(0, 0, width, height);
    var cardWidth = Math.min(560, width - 48);
    var cardHeight = state.status === "fim" ? 252 : 206;
    var x = (width - cardWidth) / 2;
    var y = (height - cardHeight) / 2;
    ctx.fillStyle = "rgba(10,17,31,0.96)";
    roundedRect(ctx, x, y, cardWidth, cardHeight, 28);
    ctx.fill();
    ctx.strokeStyle = theme.accent;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.textAlign = "center";
    ctx.fillStyle = "#ffffff";

    if (state.status === "fim") {
      ctx.font = "900 38px system-ui, sans-serif";
      ctx.fillText(state.finishReason === "tempo" ? "Sessão encerrada" : "Fim da corrida", width / 2, y + 62);
      ctx.fillStyle = "#ffd166";
      ctx.font = "900 54px system-ui, sans-serif";
      ctx.fillText(numberFormat.format(state.score) + " pontos", width / 2, y + 126);
      ctx.fillStyle = "#cbd5e1";
      ctx.font = "700 21px system-ui, sans-serif";
      ctx.fillText(
        numberFormat.format(Math.floor(state.distance)) + " metros, " + state.coins + " moedas, multiplicador x" + state.multiplier,
        width / 2,
        y + 174
      );
      ctx.font = "600 18px system-ui, sans-serif";
      ctx.fillText("Use Jogar de novo para uma nova sessão.", width / 2, y + 216);
    } else if (state.status === "pausado") {
      ctx.font = "900 42px system-ui, sans-serif";
      ctx.fillText("Pausado", width / 2, y + 88);
      ctx.fillStyle = "#cbd5e1";
      ctx.font = "600 20px system-ui, sans-serif";
      ctx.fillText("Use Continuar para voltar à pista.", width / 2, y + 142);
    } else {
      ctx.font = "900 42px system-ui, sans-serif";
      ctx.fillText(state.mode === "evento" ? "Modo Evento" : "Modo Livre", width / 2, y + 76);
      ctx.fillStyle = "#cbd5e1";
      ctx.font = "600 20px system-ui, sans-serif";
      ctx.fillText(state.mode === "evento" ? "Você tem 75 segundos e três vidas." : "Corra até a terceira colisão.", width / 2, y + 126);
      ctx.fillText("Setas, WASD, botões de toque ou painéis da grade.", width / 2, y + 162);
    }
    ctx.restore();
  }

  function drawGame() {
    var theme = core.themeForDistance(state.distance);
    gameCtx.clearRect(0, 0, gameCanvas.width, gameCanvas.height);
    drawSky(theme);
    drawBuildings(theme);
    drawRoad(theme);
    drawEntities(theme);
    drawPlayer(theme);
    drawOverlay(theme);
  }

  var FLOOR = {
    margin: 18,
    columns: 6,
    rows: 12,
    playerRow: 10,
    metresPerRow: 7
  };

  function floorGeometry() {
    var width = floorCanvas.width - FLOOR.margin * 2;
    var height = floorCanvas.height - FLOOR.margin * 2;
    return {
      x: FLOOR.margin,
      y: FLOOR.margin,
      width: width,
      height: height,
      panelWidth: width / FLOOR.columns,
      panelHeight: height / FLOOR.rows
    };
  }

  function floorPoint(lane, relativeDistance) {
    var geo = floorGeometry();
    var playerY = geo.y + (FLOOR.playerRow + 0.5) * geo.panelHeight;
    return {
      x: geo.x + (lane + 0.5) * geo.panelWidth * 2,
      y: playerY - relativeDistance / FLOOR.metresPerRow * geo.panelHeight,
      laneWidth: geo.panelWidth * 2,
      panelHeight: geo.panelHeight
    };
  }

  function drawFloor() {
    var ctx = floorCtx;
    var theme = core.themeForDistance(state.distance);
    var geo = floorGeometry();
    ctx.clearRect(0, 0, floorCanvas.width, floorCanvas.height);
    ctx.fillStyle = "#04070d";
    ctx.fillRect(0, 0, floorCanvas.width, floorCanvas.height);

    for (var row = 0; row < FLOOR.rows; row += 1) {
      for (var column = 0; column < FLOOR.columns; column += 1) {
        var x = geo.x + column * geo.panelWidth;
        var y = geo.y + row * geo.panelHeight;
        var lane = Math.floor(column / 2);
        ctx.fillStyle = lane === 1 ? theme.floorLane : theme.floor;
        if (row === 11) {
          ctx.fillStyle = "#13243a";
        }
        ctx.fillRect(x + 2, y + 2, geo.panelWidth - 4, geo.panelHeight - 4);

        ctx.fillStyle = "rgba(255,255,255,0.13)";
        for (var dotX = 0; dotX < 4; dotX += 1) {
          for (var dotY = 0; dotY < 3; dotY += 1) {
            ctx.beginPath();
            ctx.arc(
              x + geo.panelWidth * (0.18 + dotX * 0.215),
              y + geo.panelHeight * (0.22 + dotY * 0.28),
              1.5,
              0,
              Math.PI * 2
            );
            ctx.fill();
          }
        }
      }
    }

    var movingOffset = (state.distance % FLOOR.metresPerRow) / FLOOR.metresPerRow * geo.panelHeight;
    ctx.save();
    ctx.beginPath();
    ctx.rect(geo.x, geo.y, geo.width, geo.height);
    ctx.clip();
    ctx.strokeStyle = "rgba(34,211,238,0.34)";
    ctx.lineWidth = 3;
    for (var strip = -1; strip < FLOOR.rows + 1; strip += 1) {
      var stripY = geo.y + strip * geo.panelHeight + movingOffset;
      ctx.beginPath();
      ctx.moveTo(geo.x, stripY);
      ctx.lineTo(geo.x + geo.width, stripY);
      ctx.stroke();
    }

    [1, 2].forEach(function (boundary) {
      var boundaryX = geo.x + boundary * geo.panelWidth * 2;
      ctx.strokeStyle = theme.laneLine;
      ctx.globalAlpha = 0.72;
      ctx.lineWidth = 4;
      ctx.setLineDash([18, 14]);
      ctx.lineDashOffset = state.distance * 8;
      ctx.beginPath();
      ctx.moveTo(boundaryX, geo.y);
      ctx.lineTo(boundaryX, geo.y + geo.height);
      ctx.stroke();
    });
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;

    core.visibleRows(state, 10, 82).forEach(function (trackRow) {
      if (trackRow.arrow && !state.processed[trackRow.arrow.id]) {
        var arrowPoint = floorPoint(trackRow.arrow.lane, trackRow.arrow.distance - state.distance);
        polygon(ctx, [
          { x: arrowPoint.x, y: arrowPoint.y - 24 },
          { x: arrowPoint.x + 30, y: arrowPoint.y + 14 },
          { x: arrowPoint.x, y: arrowPoint.y + 2 },
          { x: arrowPoint.x - 30, y: arrowPoint.y + 14 }
        ], theme.accent);
      }

      trackRow.coins.forEach(function (coin) {
        if (state.processed[coin.id]) {
          return;
        }
        var point = floorPoint(coin.lane, coin.distance - state.distance);
        ctx.fillStyle = coin.arcId ? "#fde68a" : "#f59e0b";
        ctx.beginPath();
        ctx.arc(point.x, point.y, coin.arcId ? 12 : 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#92400e";
        ctx.lineWidth = 3;
        ctx.stroke();
      });

      trackRow.obstacles.forEach(function (obstacle) {
        var point = floorPoint(obstacle.lane, obstacle.distance - state.distance);
        var width = point.laneWidth * 0.84;
        var obstacleHeight = obstacle.type === "full" ? 48 : 34;
        var x = point.x - width / 2;
        var y = point.y - obstacleHeight / 2;
        ctx.fillStyle = obstacle.type === "low" ? "#f97316" : obstacle.type === "high" ? "#7c3aed" : "#e11d48";
        roundedRect(ctx, x, y, width, obstacleHeight, 9);
        ctx.fill();
        ctx.strokeStyle = "rgba(255,255,255,0.88)";
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = "#ffffff";
        ctx.font = "900 25px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(obstacle.type === "low" ? "↑" : obstacle.type === "high" ? "↓" : "×", point.x, point.y + 1);
      });
    });
    ctx.restore();

    var jumpX = geo.x + 2 * geo.panelWidth;
    var jumpY = geo.y + FLOOR.playerRow * geo.panelHeight;
    ctx.strokeStyle = "#ffd166";
    ctx.lineWidth = 4;
    roundedRect(ctx, jumpX + 5, jumpY + 5, geo.panelWidth * 2 - 10, geo.panelHeight - 10, 12);
    ctx.stroke();
    ctx.fillStyle = "rgba(255,209,102,0.92)";
    ctx.font = "900 20px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("PULO", jumpX + geo.panelWidth, jumpY + 15);

    var slideY = geo.y + 11 * geo.panelHeight;
    ctx.strokeStyle = "#22d3ee";
    roundedRect(ctx, geo.x + 5, slideY + 5, geo.width - 10, geo.panelHeight - 10, 12);
    ctx.stroke();
    ctx.fillStyle = "#a5f3fc";
    ctx.fillText("DESLIZE", floorCanvas.width / 2, slideY + geo.panelHeight / 2);

    if (flashPanel && performance.now() < flashPanel.until) {
      ctx.fillStyle = "rgba(255,255,255,0.58)";
      ctx.fillRect(
        geo.x + flashPanel.column * geo.panelWidth + 3,
        geo.y + flashPanel.row * geo.panelHeight + 3,
        geo.panelWidth - 6,
        geo.panelHeight - 6
      );
    }

    var player = floorPoint(state.laneX, 0);
    var lift = core.playerHeight(state) * 18;
    ctx.save();
    if (state.invincibleRemaining > 0 && Math.floor(state.time * 12) % 2 === 0) {
      ctx.globalAlpha = 0.42;
    }
    ctx.fillStyle = "rgba(0,0,0,0.42)";
    ctx.beginPath();
    ctx.ellipse(player.x, player.y + 18, 30, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(player.x, player.y + 4 - lift, core.isSliding(state) ? 19 : 25, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#0891b2";
    ctx.beginPath();
    ctx.arc(player.x, player.y + 4 - lift, core.isSliding(state) ? 14 : 19, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.font = "900 20px system-ui, sans-serif";
    ctx.fillText("L", player.x, player.y + 5 - lift);
    ctx.restore();

    ctx.strokeStyle = "rgba(148,163,184,0.5)";
    ctx.lineWidth = 1;
    for (var gridColumn = 0; gridColumn <= FLOOR.columns; gridColumn += 1) {
      ctx.beginPath();
      ctx.moveTo(geo.x + gridColumn * geo.panelWidth, geo.y);
      ctx.lineTo(geo.x + gridColumn * geo.panelWidth, geo.y + geo.height);
      ctx.stroke();
    }
    for (var gridRow = 0; gridRow <= FLOOR.rows; gridRow += 1) {
      ctx.beginPath();
      ctx.moveTo(geo.x, geo.y + gridRow * geo.panelHeight);
      ctx.lineTo(geo.x + geo.width, geo.y + gridRow * geo.panelHeight);
      ctx.stroke();
    }
  }

  function frame(now) {
    var dt = Math.min(0.05, Math.max(0, (now - previousFrame) / 1000));
    previousFrame = now;
    core.step(state, dt);
    if (state.themeId !== lastThemeId) {
      lastThemeId = state.themeId;
      themeBannerUntil = now + 2200;
    }
    finishIfNeeded();
    drawGame();
    drawFloor();
    updateHud();
    window.requestAnimationFrame(frame);
  }

  modeButtons.forEach(function (button) {
    button.addEventListener("click", function () {
      newGame(button.dataset.mode);
    });
  });

  startPauseButton.addEventListener("click", function () {
    if (state.status === "fim") {
      var mode = state.mode;
      newGame(mode);
      if (mode !== "atracao") {
        core.startGame(state);
      }
    } else if (state.status === "correndo") {
      core.pauseGame(state);
    } else {
      core.startGame(state);
    }
    updateHud();
  });

  restartButton.addEventListener("click", function () {
    newGame(state.mode);
  });

  seedInput.addEventListener("change", function () {
    newGame(state.mode);
    showNotice("Pista recriada com a semente informada.");
  });

  clearRankingButton.addEventListener("click", function () {
    ranking = [];
    saveRanking();
    renderRanking();
    showNotice("Ranking local limpo neste aparelho.");
  });

  touchButtons.forEach(function (button) {
    button.addEventListener("pointerdown", function (event) {
      event.preventDefault();
      manualAction(button.dataset.action);
    });
  });

  floorCanvas.addEventListener("pointerdown", function (event) {
    var rect = floorCanvas.getBoundingClientRect();
    var x = (event.clientX - rect.left) * floorCanvas.width / rect.width;
    var y = (event.clientY - rect.top) * floorCanvas.height / rect.height;
    var geo = floorGeometry();
    var column = Math.floor((x - geo.x) / geo.panelWidth);
    var row = Math.floor((y - geo.y) / geo.panelHeight);
    if (column < 0 || column >= FLOOR.columns || row < 0 || row >= FLOOR.rows) {
      return;
    }
    flashPanel = { column: column, row: row, until: performance.now() + 240 };
    if (!ensureManualStart()) {
      return;
    }
    var lane = Math.floor(column / 2);
    core.setLane(state, lane);
    if (row === 11) {
      core.slide(state);
    } else if (row === FLOOR.playerRow && lane === 1) {
      core.jump(state);
    }
  });

  window.addEventListener("keydown", function (event) {
    var target = event.target;
    if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) {
      return;
    }
    var key = event.key.toLowerCase();
    var action = null;
    if (event.key === "ArrowLeft" || key === "a") {
      action = "esquerda";
    } else if (event.key === "ArrowRight" || key === "d") {
      action = "direita";
    } else if (event.key === "ArrowUp" || key === "w" || event.key === " ") {
      action = "pulo";
    } else if (event.key === "ArrowDown" || key === "s") {
      action = "deslize";
    } else if (key === "p") {
      if (state.status === "correndo") {
        core.pauseGame(state);
      } else if (state.status === "pausado") {
        core.startGame(state);
      }
      return;
    }
    if (action) {
      event.preventDefault();
      manualAction(action);
    }
  });

  renderRanking();
  newGame("atracao");
  window.requestAnimationFrame(frame);
})();
