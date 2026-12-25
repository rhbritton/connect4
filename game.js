const ROWS = 6;
const COLS = 7;
const BLAST_TARGET = 24;
const THEME_KEY = "connect4-theme";
const MODE_KEY = "connect4-mode";
const PLAYER_NAMES = { 1: "Red", 2: "Yellow" };

const boardEl = document.getElementById("board");
const boardShellEl = document.getElementById("board-shell");
const hintsEl = document.getElementById("column-hints");
const fxLayerEl = document.getElementById("fx-layer");
const chainBannerEl = document.getElementById("chain-banner");
const turnDiscEl = document.getElementById("turn-disc");
const turnNameEl = document.getElementById("turn-name");
const statusTextEl = document.getElementById("status-text");
const modeEyebrowEl = document.getElementById("mode-eyebrow");
const modeHintEl = document.getElementById("mode-hint");
const chainMeterEl = document.getElementById("chain-meter");
const scoreEls = {
  1: document.getElementById("score-1"),
  2: document.getElementById("score-2"),
  draw: document.getElementById("score-draw"),
};
const blastEls = {
  1: document.getElementById("blast-1"),
  2: document.getElementById("blast-2"),
};
const blastBars = {
  1: document.getElementById("blast-bar-1"),
  2: document.getElementById("blast-bar-2"),
};

const state = {
  grid: createEmptyGrid(),
  currentPlayer: 1,
  locked: false,
  winner: null,
  winningCells: [],
  scores: { 1: 0, 2: 0, draw: 0 },
  blastScores: { 1: 0, 2: 0 },
  hoverCol: null,
  moveId: 0,
  mode: "classic",
};

function createEmptyGrid() {
  return Array.from({ length: ROWS }, () => Array(COLS).fill(0));
}

function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function wait(ms) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function cellKey(row, col) {
  return `${row},${col}`;
}

function applyTheme(theme) {
  const nextTheme = ["classic", "modern", "light"].includes(theme) ? theme : "classic";
  document.documentElement.dataset.theme = nextTheme;
  localStorage.setItem(THEME_KEY, nextTheme);

  document.querySelectorAll(".theme-option").forEach((button) => {
    const active = button.dataset.theme === nextTheme;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-checked", String(active));
  });
}

function applyMode(mode, { reset = false } = {}) {
  const nextMode = mode === "chain" ? "chain" : "classic";
  state.mode = nextMode;
  document.documentElement.dataset.mode = nextMode;
  localStorage.setItem(MODE_KEY, nextMode);

  document.querySelectorAll(".mode-option").forEach((button) => {
    const active = button.dataset.mode === nextMode;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-checked", String(active));
  });

  modeEyebrowEl.textContent = nextMode === "chain" ? "Chain Reaction" : "Local match";
  modeHintEl.textContent =
    nextMode === "chain"
      ? "Connect four to blast the board. Chains score more. First to 24 wins."
      : "Click a column, or press 1–7. Press N for a new game.";
  chainMeterEl.hidden = nextMode !== "chain";

  if (reset) resetBoard({ animate: false });
  else updateHud();
}

function lowestOpenRow(col) {
  for (let row = ROWS - 1; row >= 0; row -= 1) {
    if (state.grid[row][col] === 0) return row;
  }
  return -1;
}

function cellAt(row, col) {
  return boardEl.querySelector(`[data-row="${row}"][data-col="${col}"]`);
}

function buildBoard() {
  boardEl.innerHTML = "";
  hintsEl.innerHTML = "";
  fxLayerEl.innerHTML = "";
  hideBanner();

  for (let col = 0; col < COLS; col += 1) {
    const hint = document.createElement("div");
    hint.className = "column-hint";
    hint.dataset.col = String(col);
    hint.innerHTML = "<span></span>";
    hintsEl.appendChild(hint);
  }

  for (let row = 0; row < ROWS; row += 1) {
    for (let col = 0; col < COLS; col += 1) {
      const cell = document.createElement("button");
      cell.type = "button";
      cell.className = "cell";
      cell.dataset.row = String(row);
      cell.dataset.col = String(col);
      cell.setAttribute("role", "gridcell");
      cell.setAttribute("aria-label", `Column ${col + 1}, row ${row + 1}`);
      boardEl.appendChild(cell);
    }
  }
}

function updateHud() {
  const player = state.currentPlayer;
  turnDiscEl.className = `turn-disc player-${player}`;
  turnNameEl.textContent = PLAYER_NAMES[player];
  scoreEls[1].textContent = String(state.scores[1]);
  scoreEls[2].textContent = String(state.scores[2]);
  scoreEls.draw.textContent = String(state.scores.draw);
  blastEls[1].textContent = String(state.blastScores[1]);
  blastEls[2].textContent = String(state.blastScores[2]);
  blastBars[1].style.width = `${Math.min(100, (state.blastScores[1] / BLAST_TARGET) * 100)}%`;
  blastBars[2].style.width = `${Math.min(100, (state.blastScores[2] / BLAST_TARGET) * 100)}%`;

  if (state.winner === "draw") {
    statusTextEl.textContent =
      state.mode === "chain"
        ? "The board is full. Blast points are tied."
        : "The board is full. This round is a draw.";
    turnNameEl.textContent = "Draw";
  } else if (state.winner) {
    statusTextEl.textContent =
      state.mode === "chain"
        ? `${PLAYER_NAMES[state.winner]} wins the blast race.`
        : `${PLAYER_NAMES[state.winner]} wins this round.`;
    turnNameEl.textContent = `${PLAYER_NAMES[state.winner]} wins`;
    turnDiscEl.className = `turn-disc player-${state.winner}`;
  } else if (state.mode === "chain") {
    statusTextEl.textContent = "Connect four to set off a blast. Nearby discs can go with it.";
  } else {
    statusTextEl.textContent = "Drop a disc in any open column.";
  }

  boardEl.classList.toggle("is-locked", state.locked);
}

function setHover(col) {
  state.hoverCol = col;
  const previewColor = state.currentPlayer === 1 ? "var(--player-1)" : "var(--player-2)";

  document.querySelectorAll(".column-hint").forEach((hint) => {
    const hintCol = Number(hint.dataset.col);
    const visible = col === hintCol && !state.locked && lowestOpenRow(hintCol) !== -1;
    hint.classList.toggle("is-visible", visible);
    hint.classList.toggle("player-2", state.currentPlayer === 2);
  });

  document.querySelectorAll(".cell").forEach((cell) => {
    const cellCol = Number(cell.dataset.col);
    const showPreview =
      col === cellCol &&
      !state.locked &&
      Number(cell.dataset.row) === 0 &&
      lowestOpenRow(cellCol) !== -1 &&
      state.grid[0][cellCol] === 0;
    cell.classList.toggle("is-preview", showPreview);
    if (showPreview) cell.style.setProperty("--preview-color", previewColor);
  });
}

function findWin(row, col, player) {
  const directions = [
    [0, 1],
    [1, 0],
    [1, 1],
    [1, -1],
  ];

  for (const [dRow, dCol] of directions) {
    const cells = [[row, col]];

    for (const sign of [1, -1]) {
      let nextRow = row + dRow * sign;
      let nextCol = col + dCol * sign;
      while (
        nextRow >= 0 &&
        nextRow < ROWS &&
        nextCol >= 0 &&
        nextCol < COLS &&
        state.grid[nextRow][nextCol] === player
      ) {
        cells.push([nextRow, nextCol]);
        nextRow += dRow * sign;
        nextCol += dCol * sign;
      }
    }

    if (cells.length >= 4) return cells;
  }

  return null;
}

function findAllMatches() {
  const matched = new Set();
  const directions = [
    [0, 1],
    [1, 0],
    [1, 1],
    [1, -1],
  ];

  for (let row = 0; row < ROWS; row += 1) {
    for (let col = 0; col < COLS; col += 1) {
      const player = state.grid[row][col];
      if (!player) continue;

      for (const [dRow, dCol] of directions) {
        const run = [[row, col]];
        let nextRow = row + dRow;
        let nextCol = col + dCol;
        while (
          nextRow >= 0 &&
          nextRow < ROWS &&
          nextCol >= 0 &&
          nextCol < COLS &&
          state.grid[nextRow][nextCol] === player
        ) {
          run.push([nextRow, nextCol]);
          nextRow += dRow;
          nextCol += dCol;
        }
        if (run.length >= 4) {
          run.forEach(([runRow, runCol]) => matched.add(cellKey(runRow, runCol)));
        }
      }
    }
  }

  return matched;
}

function withSplash(matched) {
  const blast = new Set(matched);
  const offsets = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ];

  matched.forEach((key) => {
    const [row, col] = key.split(",").map(Number);
    offsets.forEach(([dRow, dCol]) => {
      const nextRow = row + dRow;
      const nextCol = col + dCol;
      if (
        nextRow >= 0 &&
        nextRow < ROWS &&
        nextCol >= 0 &&
        nextCol < COLS &&
        state.grid[nextRow][nextCol]
      ) {
        blast.add(cellKey(nextRow, nextCol));
      }
    });
  });

  return blast;
}

function isBoardFull() {
  return state.grid[0].every((cell) => cell !== 0);
}

function dropDuration(row) {
  return 280 + row * 55;
}

function placeDisc(row, col, player) {
  const cell = cellAt(row, col);
  const disc = document.createElement("span");
  disc.className = `disc player-${player}`;
  const duration = prefersReducedMotion() ? 0 : dropDuration(row);
  disc.style.setProperty("--drop-from", `${-(row + 1) * 115}%`);
  disc.style.setProperty("--drop-duration", `${duration}ms`);
  if (duration > 0) {
    disc.classList.add("is-dropping");
    cell.classList.add("is-dropping-cell");
  }
  cell.appendChild(disc);
  return duration;
}

function playerColor(player) {
  return player === 1 ? "var(--player-1)" : "var(--player-2)";
}

function showBanner(text) {
  chainBannerEl.hidden = false;
  chainBannerEl.textContent = text;
}

function hideBanner() {
  chainBannerEl.hidden = true;
  chainBannerEl.textContent = "";
}

function spawnBurst(row, col, player) {
  if (prefersReducedMotion()) return;

  const cell = cellAt(row, col);
  const shellRect = boardShellEl.getBoundingClientRect();
  const cellRect = cell.getBoundingClientRect();
  const x = cellRect.left - shellRect.left + cellRect.width / 2 + 48;
  const y = cellRect.top - shellRect.top + cellRect.height / 2 + 48;
  const color = playerColor(player);

  const core = document.createElement("span");
  core.className = "burst-core";
  core.style.left = `${x}px`;
  core.style.top = `${y}px`;
  fxLayerEl.appendChild(core);

  const wave = document.createElement("span");
  wave.className = "shockwave";
  wave.style.left = `${x}px`;
  wave.style.top = `${y}px`;
  fxLayerEl.appendChild(wave);

  for (let i = 0; i < 16; i += 1) {
    const particle = document.createElement("span");
    const angle = (Math.PI * 2 * i) / 16 + Math.random() * 0.25;
    const distance = 36 + Math.random() * 42;
    particle.className = "particle";
    particle.style.left = `${x}px`;
    particle.style.top = `${y}px`;
    particle.style.setProperty("--burst-color", i % 3 === 0 ? "#ffb703" : color);
    particle.style.setProperty("--dx", `${Math.cos(angle) * distance}px`);
    particle.style.setProperty("--dy", `${Math.sin(angle) * distance}px`);
    particle.style.setProperty("--burst-duration", `${520 + Math.random() * 180}ms`);
    fxLayerEl.appendChild(particle);
  }

  for (let i = 0; i < 8; i += 1) {
    const spark = document.createElement("span");
    const angle = Math.random() * Math.PI * 2;
    const distance = 28 + Math.random() * 38;
    spark.className = "spark";
    spark.style.left = `${x}px`;
    spark.style.top = `${y}px`;
    spark.style.setProperty("--dx", `${Math.cos(angle) * distance}px`);
    spark.style.setProperty("--dy", `${Math.sin(angle) * distance}px`);
    spark.style.setProperty("--rot", `${(angle * 180) / Math.PI}deg`);
    fxLayerEl.appendChild(spark);
  }
}

function clearFx() {
  fxLayerEl.innerHTML = "";
  boardShellEl.classList.remove("is-shaking", "is-flashing");
}

function applyGravity() {
  const falls = [];

  for (let col = 0; col < COLS; col += 1) {
    const stack = [];
    for (let row = ROWS - 1; row >= 0; row -= 1) {
      if (state.grid[row][col]) stack.push({ row, player: state.grid[row][col] });
    }

    for (let row = 0; row < ROWS; row += 1) state.grid[row][col] = 0;

    let writeRow = ROWS - 1;
    stack.forEach((disc) => {
      state.grid[writeRow][col] = disc.player;
      if (disc.row !== writeRow) {
        falls.push({
          fromRow: disc.row,
          toRow: writeRow,
          col,
          player: disc.player,
        });
      }
      writeRow -= 1;
    });
  }

  return falls;
}

function renderGridDiscs({ falling = [] } = {}) {
  boardEl.querySelectorAll(".disc").forEach((disc) => disc.remove());

  const fallingKeys = new Set(falling.map((fall) => cellKey(fall.toRow, fall.col)));

  for (let row = 0; row < ROWS; row += 1) {
    for (let col = 0; col < COLS; col += 1) {
      const player = state.grid[row][col];
      if (!player) continue;

      const disc = document.createElement("span");
      disc.className = `disc player-${player}`;
      const fall = falling.find((item) => item.toRow === row && item.col === col);
      if (fall && !prefersReducedMotion()) {
        const distance = fall.toRow - fall.fromRow;
        disc.style.setProperty("--drop-from", `${-distance * 115}%`);
        disc.style.setProperty("--drop-duration", `${220 + distance * 50}ms`);
        disc.classList.add("is-falling");
      } else if (fallingKeys.has(cellKey(row, col))) {
        disc.classList.add("is-falling");
      }
      cellAt(row, col).appendChild(disc);
    }
  }
}

async function explodeCells(blast, chainStep, moveId) {
  const cells = [...blast].map((key) => key.split(",").map(Number));

  cells.forEach(([row, col]) => {
    cellAt(row, col).querySelector(".disc")?.classList.add("is-charging");
  });
  showBanner(chainStep === 1 ? "Blast" : `Chain x${chainStep}`);
  statusTextEl.textContent =
    chainStep === 1 ? "The four just went critical." : `Chain reaction x${chainStep}.`;

  if (!prefersReducedMotion()) await wait(280);
  if (moveId !== state.moveId) return false;

  boardShellEl.classList.add("is-shaking", "is-flashing");
  cells.forEach(([row, col]) => {
    const player = state.grid[row][col];
    const disc = cellAt(row, col).querySelector(".disc");
    disc?.classList.remove("is-charging");
    disc?.classList.add("is-exploding");
    spawnBurst(row, col, player);
  });

  if (!prefersReducedMotion()) await wait(460);
  if (moveId !== state.moveId) return false;

  cells.forEach(([row, col]) => {
    state.grid[row][col] = 0;
    cellAt(row, col).querySelector(".disc")?.remove();
  });

  window.setTimeout(clearFx, prefersReducedMotion() ? 0 : 560);
  return true;
}

function settleRound(player) {
  if (state.blastScores[1] >= BLAST_TARGET || state.blastScores[2] >= BLAST_TARGET) {
    const winner = state.blastScores[1] === state.blastScores[2]
      ? null
      : state.blastScores[1] > state.blastScores[2]
        ? 1
        : 2;
    if (winner) {
      state.winner = winner;
      state.scores[winner] += 1;
      state.locked = true;
      return;
    }
  }

  if (isBoardFull() && findAllMatches().size === 0) {
    if (state.blastScores[1] === state.blastScores[2]) {
      state.winner = "draw";
      state.scores.draw += 1;
    } else {
      state.winner = state.blastScores[1] > state.blastScores[2] ? 1 : 2;
      state.scores[state.winner] += 1;
    }
    state.locked = true;
    return;
  }

  state.currentPlayer = player === 1 ? 2 : 1;
  state.locked = false;
}

async function resolveChains(player, moveId) {
  let chainStep = 0;

  while (moveId === state.moveId) {
    const matches = findAllMatches();
    if (matches.size === 0) break;

    chainStep += 1;
    const blast = withSplash(matches);
    const exploded = await explodeCells(blast, chainStep, moveId);
    if (!exploded) return;

    const gained = blast.size * chainStep;
    state.blastScores[player] += gained;
    updateHud();

    const falls = applyGravity();
    renderGridDiscs({ falling: falls });
    if (!prefersReducedMotion() && falls.length) await wait(280 + Math.max(...falls.map((fall) => fall.toRow - fall.fromRow)) * 50);
    else if (!prefersReducedMotion()) await wait(120);
    if (moveId !== state.moveId) return;
  }

  hideBanner();
  settleRound(player);
  updateHud();
  setHover(state.hoverCol);
}

function finishClassicMove(row, col, player, moveId) {
  if (moveId !== state.moveId) return;

  cellAt(row, col)?.classList.remove("is-dropping-cell");
  const winCells = findWin(row, col, player);

  if (winCells) {
    state.winner = player;
    state.winningCells = winCells;
    state.scores[player] += 1;
    state.locked = true;
    winCells.forEach(([winRow, winCol]) => {
      cellAt(winRow, winCol).querySelector(".disc")?.classList.add("is-winner");
    });
  } else if (isBoardFull()) {
    state.winner = "draw";
    state.scores.draw += 1;
    state.locked = true;
  } else {
    state.currentPlayer = player === 1 ? 2 : 1;
    state.locked = false;
  }

  updateHud();
  setHover(state.hoverCol);
}

async function finishMove(row, col, player, moveId) {
  if (moveId !== state.moveId) return;
  cellAt(row, col)?.classList.remove("is-dropping-cell");

  if (state.mode === "chain") {
    await resolveChains(player, moveId);
    return;
  }

  finishClassicMove(row, col, player, moveId);
}

function playColumn(col) {
  if (state.locked) return;

  const row = lowestOpenRow(col);
  if (row === -1) {
    statusTextEl.textContent = "That column is full. Choose another.";
    return;
  }

  const player = state.currentPlayer;
  const moveId = state.moveId + 1;
  state.moveId = moveId;
  state.locked = true;
  state.grid[row][col] = player;
  setHover(null);
  updateHud();

  const duration = placeDisc(row, col, player);
  window.setTimeout(() => {
    finishMove(row, col, player, moveId);
  }, duration);
}

function resetBoard({ animate } = { animate: true }) {
  const discs = [...boardEl.querySelectorAll(".disc")];
  const waitMs = animate && discs.length && !prefersReducedMotion() ? 280 : 0;

  if (waitMs) boardEl.classList.add("is-resetting");
  state.locked = true;
  state.moveId += 1;
  clearFx();
  hideBanner();

  window.setTimeout(() => {
    state.grid = createEmptyGrid();
    state.currentPlayer = 1;
    state.locked = false;
    state.winner = null;
    state.winningCells = [];
    state.blastScores = { 1: 0, 2: 0 };
    boardEl.classList.remove("is-resetting");
    buildBoard();
    updateHud();
    setHover(null);
  }, waitMs);
}

function bindEvents() {
  boardEl.addEventListener("click", (event) => {
    const cell = event.target.closest(".cell");
    if (!cell) return;
    playColumn(Number(cell.dataset.col));
  });

  boardEl.addEventListener("pointermove", (event) => {
    const cell = event.target.closest(".cell");
    setHover(cell ? Number(cell.dataset.col) : null);
  });

  boardEl.addEventListener("pointerleave", () => setHover(null));

  document.getElementById("new-game").addEventListener("click", () => resetBoard());
  document.getElementById("reset-score").addEventListener("click", () => {
    state.scores = { 1: 0, 2: 0, draw: 0 };
    updateHud();
  });

  document.querySelectorAll(".theme-option").forEach((button) => {
    button.addEventListener("click", () => applyTheme(button.dataset.theme));
  });

  document.querySelectorAll(".mode-option").forEach((button) => {
    button.addEventListener("click", () => {
      if (button.dataset.mode === state.mode) return;
      applyMode(button.dataset.mode, { reset: true });
    });
  });

  window.addEventListener("keydown", (event) => {
    if (event.key >= "1" && event.key <= "7") {
      playColumn(Number(event.key) - 1);
    }
    if (event.key === "n" || event.key === "N") {
      resetBoard();
    }
  });
}

applyTheme(localStorage.getItem(THEME_KEY) || "classic");
applyMode(localStorage.getItem(MODE_KEY) || "classic");
buildBoard();
bindEvents();
updateHud();
