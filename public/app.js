const socket = io();

const createName = document.getElementById("create-name");
const joinName = document.getElementById("join-name");
const joinCode = document.getElementById("join-code");
const createBtn = document.getElementById("create-room");
const joinBtn = document.getElementById("join-room");
const lobby = document.getElementById("lobby");
const game = document.getElementById("game");
const roomCodeEl = document.getElementById("room-code");
const statusEl = document.getElementById("status");
const boardEl = document.getElementById("board");
const linesEl = document.getElementById("lines-count");
const numberGrid = document.getElementById("number-grid");
const calledList = document.getElementById("called-list");
const recycledList = document.getElementById("recycled-list");
const presetList = document.getElementById("preset-list");
const presetTooltip = document.getElementById("preset-tooltip");
const winnerModal = document.getElementById("winner-modal");
const winnerNameEl = document.getElementById("winner-name");
const winnerClose = document.getElementById("winner-close");
const messageEl = document.getElementById("message");
const turnHint = document.getElementById("turn-hint");
const resetBtn = document.getElementById("reset-game");

const state = {
  code: null,
  snapshot: null,
  board: null,
  lines: 0,
  custom: {
    nextNumber: 1,
    recycled: [],
    presets: [],
    selectedPreset: null
  }
};

function showMessage(text) {
  messageEl.textContent = text;
}

function showGame() {
  lobby.classList.add("hidden");
  game.classList.remove("hidden");
}

function buildNumberGrid() {
  numberGrid.innerHTML = "";
  for (let i = 1; i <= 25; i += 1) {
    const cell = document.createElement("div");
    cell.className = "number-btn";
    cell.textContent = i;
    cell.addEventListener("click", () => callNumber(i));
    numberGrid.appendChild(cell);
  }
}

function canCustomize() {
  if (!state.snapshot) {
    return false;
  }
  if (state.snapshot.state === "finished") {
    return false;
  }
  const called = state.snapshot.called || [];
  return called.length === 0;
}

function isBoardEmpty(board) {
  if (!board) {
    return true;
  }
  return board.every((row) => row.every((cell) => cell === null));
}

function resetCustomization(board) {
  const used = new Set();
  (board || []).forEach((row) => {
    row.forEach((cell) => {
      if (Number.isInteger(cell) && cell > 0) {
        used.add(cell);
      }
    });
  });
  let nextNumber = 1;
  while (used.has(nextNumber) && nextNumber <= 25) {
    nextNumber += 1;
  }
  state.custom = {
    nextNumber,
    recycled: [],
    presets: [],
    selectedPreset: null
  };
}

function takeNextNumber() {
  if (!state.custom) {
    return null;
  }
  if (state.custom.recycled.length > 0) {
    return state.custom.recycled.pop();
  }
  if (state.custom.nextNumber > 25) {
    return null;
  }
  const value = state.custom.nextNumber;
  state.custom.nextNumber += 1;
  return value;
}

function returnNumber(value) {
  if (!state.custom) {
    return;
  }
  state.custom.recycled.push(value);
}

function shuffleNumbers() {
  const nums = Array.from({ length: 25 }, (_, i) => i + 1);
  for (let i = nums.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [nums[i], nums[j]] = [nums[j], nums[i]];
  }
  return nums;
}

function buildBoardFromList(nums) {
  const board = [];
  for (let i = 0; i < 5; i += 1) {
    board.push(nums.slice(i * 5, (i + 1) * 5));
  }
  return board;
}

function generatePresets() {
  const presets = [];
  presets.push({
    id: "classic",
    label: "Classic 1-25",
    board: buildBoardFromList(Array.from({ length: 25 }, (_, i) => i + 1))
  });
  presets.push({
    id: "reverse",
    label: "Reverse 25-1",
    board: buildBoardFromList(Array.from({ length: 25 }, (_, i) => 25 - i))
  });
  presets.push({
    id: "spiral",
    label: "Spiral",
    board: (function () {
      const board = Array.from({ length: 5 }, () => Array(5).fill(null));
      let top = 0;
      let bottom = 4;
      let left = 0;
      let right = 4;
      let value = 1;
      while (top <= bottom && left <= right) {
        for (let c = left; c <= right; c += 1) {
          board[top][c] = value;
          value += 1;
        }
        top += 1;
        for (let r = top; r <= bottom; r += 1) {
          board[r][right] = value;
          value += 1;
        }
        right -= 1;
        if (top <= bottom) {
          for (let c = right; c >= left; c -= 1) {
            board[bottom][c] = value;
            value += 1;
          }
          bottom -= 1;
        }
        if (left <= right) {
          for (let r = bottom; r >= top; r -= 1) {
            board[r][left] = value;
            value += 1;
          }
          left += 1;
        }
      }
      return board;
    })()
  });
  for (let i = 0; i < 4; i += 1) {
    presets.push({
      id: "random-" + (i + 1),
      label: "Random " + (i + 1),
      board: buildBoardFromList(shuffleNumbers())
    });
  }
  state.custom.presets = presets;
}

function applyPreset(board) {
  if (!canCustomize()) {
    return;
  }
  state.board = board.map((row) => row.slice());
  resetCustomization(state.board);
  renderBoard();
  renderRecycled();
  sendBoardUpdate();
}

function showPresetTooltip(board, label, anchorRect) {
  if (!presetTooltip) {
    return;
  }
  presetTooltip.innerHTML = "";
  presetTooltip.classList.remove("hidden");
  const title = document.createElement("div");
  title.className = "tooltip-title";
  title.textContent = label || "Preset preview";
  presetTooltip.appendChild(title);
  const grid = document.createElement("div");
  grid.className = "preview-grid";
  (board || []).forEach((row) => {
    row.forEach((value) => {
      const cell = document.createElement("div");
      cell.className = "preview-cell";
      cell.textContent = value === null ? "" : value === 0 ? "X" : value;
      grid.appendChild(cell);
    });
  });
  presetTooltip.appendChild(grid);
  if (anchorRect) {
    const left = Math.min(anchorRect.right + 12, window.innerWidth - 240);
    const top = Math.min(anchorRect.top, window.innerHeight - 240);
    presetTooltip.style.left = left + "px";
    presetTooltip.style.top = top + "px";
  }
}

function hidePresetTooltip() {
  if (!presetTooltip) {
    return;
  }
  presetTooltip.classList.add("hidden");
}

function renderPresets() {
  if (!presetList) {
    return;
  }
  presetList.innerHTML = "";
  if (!state.code || !state.snapshot) {
    presetList.textContent = "Create or join a room to see presets.";
    return;
  }
  const presets = (state.custom && state.custom.presets) || [];
  if (presets.length === 0) {
    generatePresets();
  }
  const resolved = (state.custom && state.custom.presets) || [];
  if (resolved.length === 0) {
    presetList.textContent = "No presets available.";
    return;
  }
  resolved.forEach((preset) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "preset-btn";
    btn.textContent = preset.label;
    btn.disabled = !canCustomize();
    btn.addEventListener("mouseenter", () => {
      showPresetTooltip(preset.board, preset.label + " preview", btn.getBoundingClientRect());
    });
    btn.addEventListener("mouseleave", () => {
      hidePresetTooltip();
    });
    btn.addEventListener("click", () => {
      applyPreset(preset.board);
      state.custom.selectedPreset = preset.id;
      hidePresetTooltip();
    });
    presetList.appendChild(btn);
  });
}

function sendBoardUpdate() {
  if (!state.code) {
    return;
  }
  socket.emit("update_board", { code: state.code, board: state.board });
}

function handleCellClick(rowIndex, colIndex) {
  if (!canCustomize()) {
    return;
  }
  const value = state.board[rowIndex][colIndex];
  if (value === 0) {
    return;
  }
  if (value === null) {
    const nextValue = takeNextNumber();
    if (!nextValue) {
      showMessage("All numbers from 1 to 25 are already placed.");
      return;
    }
    state.board[rowIndex][colIndex] = nextValue;
  } else if (Number.isInteger(value)) {
    state.board[rowIndex][colIndex] = null;
    returnNumber(value);
  }
  renderBoard();
  renderRecycled();
  sendBoardUpdate();
}

function renderBoard() {
  boardEl.innerHTML = "";
  if (!state.board) {
    return;
  }
  const editable = canCustomize();
  state.board.forEach((row, rowIndex) => {
    row.forEach((value, colIndex) => {
      const cell = document.createElement("div");
      cell.className = "cell";
      if (value === 0) {
        cell.classList.add("marked");
        cell.textContent = "X";
      } else if (value === null) {
        cell.classList.add("empty");
        cell.textContent = "";
      } else {
        cell.textContent = value;
      }
      if (editable && value !== 0) {
        cell.classList.add("editable");
        cell.addEventListener("click", () => handleCellClick(rowIndex, colIndex));
      }
      boardEl.appendChild(cell);
    });
  });
  linesEl.textContent = state.lines;
}

function renderCalled() {
  calledList.innerHTML = "";
  const called = (state.snapshot && state.snapshot.called) || [];
  if (called.length === 0) {
    calledList.textContent = "No calls yet.";
    return;
  }
  called.forEach((num) => {
    const chip = document.createElement("span");
    chip.textContent = num;
    calledList.appendChild(chip);
  });
}

function renderRecycled() {
  if (!recycledList) {
    return;
  }
  recycledList.innerHTML = "";
  const recycled = (state.custom && state.custom.recycled) || [];
  if (recycled.length === 0) {
    recycledList.textContent = "None yet.";
    return;
  }
  recycled.forEach((num) => {
    const chip = document.createElement("span");
    chip.textContent = num;
    recycledList.appendChild(chip);
  });
}

function updateNumberGrid() {
  const called = new Set((state.snapshot && state.snapshot.called) || []);
  const isYourTurn = state.snapshot && state.snapshot.turn === socket.id;
  Array.from(numberGrid.children).forEach((cell) => {
    const value = parseInt(cell.textContent, 10);
    if (called.has(value)) {
      cell.classList.add("called");
    } else {
      cell.classList.remove("called");
    }
    if (isYourTurn && !called.has(value)) {
      cell.classList.add("active");
    } else {
      cell.classList.remove("active");
    }
  });
}

function renderStatus() {
  if (!state.snapshot) {
    return;
  }
  const players = state.snapshot.players || [];
  if (state.snapshot.state === "waiting") {
    statusEl.textContent = "Waiting for a second player...";
    turnHint.textContent = "Click your board to set numbers. Invite a friend to join with the room code.";
    hideWinnerModal();
    return;
  }
  if (state.snapshot.state === "finished") {
    const winner = state.snapshot.winner;
    const winnerName = winner ? winner.name : "";
    statusEl.textContent = "Game finished!";
    turnHint.textContent = winnerName + " wins. Start a new game to play again.";
    return;
  }
  hideWinnerModal();
  statusEl.textContent = "Players: " + players.map((p) => p.name).join(" vs ");
  if (canCustomize()) {
    turnHint.textContent = "Customize your board now. Click again to remove a number.";
    return;
  }
  const isYourTurn = state.snapshot.turn === socket.id;
  turnHint.textContent = isYourTurn ? "Your turn to call a number." : "Opponent is calling.";
}

function showWinnerModal(name) {
  if (!winnerModal || !winnerNameEl) {
    return;
  }
  winnerNameEl.textContent = name || "Winner";
  winnerModal.classList.remove("hidden");
}

function hideWinnerModal() {
  if (!winnerModal) {
    return;
  }
  winnerModal.classList.add("hidden");
}

if (winnerClose) {
  winnerClose.addEventListener("click", hideWinnerModal);
}

function renderAll() {
  roomCodeEl.textContent = state.code || "----";
  renderBoard();
  renderCalled();
  renderRecycled();
  renderPresets();
  updateNumberGrid();
  renderStatus();
}

function callNumber(value) {
  if (!state.snapshot || state.snapshot.state !== "playing") {
    return;
  }
  if (state.snapshot.turn !== socket.id) {
    showMessage("Not your turn yet.");
    return;
  }
  socket.emit("call_number", { code: state.code, number: value });
}

createBtn.addEventListener("click", () => {
  socket.emit("create_room", { name: createName.value });
});

joinBtn.addEventListener("click", () => {
  socket.emit("join_room", { name: joinName.value, code: joinCode.value });
});

resetBtn.addEventListener("click", () => {
  if (state.code) {
    socket.emit("reset_game", { code: state.code });
  }
});

socket.on("room_created", (data) => {
  state.code = data.code;
  state.snapshot = data.snapshot;
  state.board = data.player.board;
  state.lines = data.player.lines;
  resetCustomization(state.board);
  generatePresets();
  showGame();
  showMessage("Share the room code with your opponent.");
  buildNumberGrid();
  renderAll();
});

socket.on("room_joined", (data) => {
  state.code = data.code;
  state.snapshot = data.snapshot;
  state.board = data.player.board;
  state.lines = data.player.lines;
  resetCustomization(state.board);
  generatePresets();
  showGame();
  showMessage("You joined the room.");
  buildNumberGrid();
  renderAll();
});

socket.on("player_joined", (data) => {
  state.snapshot = data.snapshot;
  renderAll();
});

socket.on("state_update", (snapshot) => {
  state.snapshot = snapshot;
  if (snapshot.last_called) {
    showMessage("Last call: " + snapshot.last_called);
  }
  if (snapshot.state === "finished" && snapshot.winner) {
    showWinnerModal(snapshot.winner.name);
  }
  renderAll();
});

socket.on("board_update", (data) => {
  state.board = data.board;
  state.lines = data.lines;
  if (isBoardEmpty(state.board)) {
    resetCustomization(state.board);
    generatePresets();
  }
  renderBoard();
  renderRecycled();
  renderPresets();
});

socket.on("player_left", (data) => {
  showMessage(data.name + " left the room.");
});

socket.on("error_message", (data) => {
  showMessage(data.message);
});

buildNumberGrid();
