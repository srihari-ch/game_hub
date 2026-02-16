const path = require("path");
const express = require("express");
const http = require("http");
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: "*"
  }
});

const PORT = process.env.PORT || 5000;

app.use(express.static(path.join(__dirname, "public")));

app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

const rooms = {};
const sidToRoom = {};

function newRoomCode() {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  while (true) {
    let code = "";
    for (let i = 0; i < 4; i += 1) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
    if (!rooms[code]) {
      return code;
    }
  }
}

function newBoard() {
  return Array.from({ length: 5 }, () => Array.from({ length: 5 }, () => null));
}

function isValidBoard(board) {
  if (!Array.isArray(board) || board.length !== 5) {
    return false;
  }
  const seen = new Set();
  for (let r = 0; r < 5; r += 1) {
    const row = board[r];
    if (!Array.isArray(row) || row.length !== 5) {
      return false;
    }
    for (let c = 0; c < 5; c += 1) {
      const cell = row[c];
      if (cell === null) {
        continue;
      }
      if (!Number.isInteger(cell)) {
        return false;
      }
      if (cell < 1 || cell > 25) {
        return false;
      }
      if (seen.has(cell)) {
        return false;
      }
      seen.add(cell);
    }
  }
  return true;
}

function countBingo(board) {
  let lines = 0;
  if ([0, 1, 2, 3, 4].every((i) => board[i][i] === 0)) {
    lines += 1;
  }
  if ([0, 1, 2, 3, 4].every((i) => board[i][4 - i] === 0)) {
    lines += 1;
  }
  for (let r = 0; r < 5; r += 1) {
    if (board[r].every((v) => v === 0)) {
      lines += 1;
    }
  }
  for (let c = 0; c < 5; c += 1) {
    let ok = true;
    for (let r = 0; r < 5; r += 1) {
      if (board[r][c] !== 0) {
        ok = false;
        break;
      }
    }
    if (ok) {
      lines += 1;
    }
  }
  return lines;
}

function markBoard(board, number) {
  for (let r = 0; r < 5; r += 1) {
    for (let c = 0; c < 5; c += 1) {
      if (board[r][c] === number) {
        board[r][c] = 0;
      }
    }
  }
}

function roomSnapshot(code) {
  const room = rooms[code];
  const players = Object.values(room.players).map((player) => ({
    sid: player.sid,
    name: player.name,
    lines: player.lines,
    number: player.number
  }));
  return {
    code,
    players,
    turn: room.turn,
    called: Array.from(room.called).sort((a, b) => a - b),
    last_called: room.last_called,
    state: room.state
  };
}

io.on("connection", (socket) => {
  socket.on("create_room", (data = {}) => {
    const name = (data.name || "Player 1").trim() || "Player 1";
    const code = newRoomCode();
    const board = newBoard();
    rooms[code] = {
      players: {},
      turn: socket.id,
      called: new Set(),
      last_called: null,
      state: "waiting",
      created_at: Date.now()
    };
    rooms[code].players[socket.id] = {
      sid: socket.id,
      name,
      board,
      lines: 0,
      number: 1
    };
    sidToRoom[socket.id] = code;
    socket.join(code);
    socket.emit("room_created", {
      code,
      player: rooms[code].players[socket.id],
      snapshot: roomSnapshot(code)
    });
  });

  socket.on("join_room", (data = {}) => {
    const code = (data.code || "").toUpperCase().trim();
    const name = (data.name || "Player 2").trim() || "Player 2";
    if (!rooms[code]) {
      socket.emit("error_message", { message: "Room not found." });
      return;
    }
    const room = rooms[code];
    if (Object.keys(room.players).length >= 2) {
      socket.emit("error_message", { message: "Room is full." });
      return;
    }
    const board = newBoard();
    room.players[socket.id] = {
      sid: socket.id,
      name,
      board,
      lines: 0,
      number: 2
    };
    room.state = "playing";
    sidToRoom[socket.id] = code;
    socket.join(code);
    socket.emit("room_joined", {
      code,
      player: room.players[socket.id],
      snapshot: roomSnapshot(code)
    });
    io.to(code).emit("player_joined", { snapshot: roomSnapshot(code) });
  });

  socket.on("call_number", (data = {}) => {
    const { code, number } = data;
    if (!rooms[code]) {
      socket.emit("error_message", { message: "Room not found." });
      return;
    }
    const room = rooms[code];
    if (room.state !== "playing") {
      socket.emit("error_message", { message: "Game is not active yet." });
      return;
    }
    if (room.turn !== socket.id) {
      socket.emit("error_message", { message: "Not your turn." });
      return;
    }
    const value = Number(number);
    if (!Number.isInteger(value)) {
      socket.emit("error_message", { message: "Invalid number." });
      return;
    }
    if (value < 1 || value > 25) {
      socket.emit("error_message", { message: "Pick a number from 1 to 25." });
      return;
    }
    if (room.called.has(value)) {
      socket.emit("error_message", { message: "Number already called." });
      return;
    }
    room.called.add(value);
    room.last_called = value;
    Object.values(room.players).forEach((player) => {
      markBoard(player.board, value);
      player.lines = countBingo(player.board);
    });
    let winner = null;
    Object.values(room.players).some((player) => {
      if (player.lines >= 5) {
        winner = player;
        return true;
      }
      return false;
    });
    if (winner) {
      room.state = "finished";
    }
    const sids = Object.keys(room.players);
    if (sids.length === 2) {
      room.turn = room.turn === sids[0] ? sids[1] : sids[0];
    }
    const snapshot = roomSnapshot(code);
    if (winner) {
      snapshot.winner = { sid: winner.sid, name: winner.name };
    }
    io.to(code).emit("state_update", snapshot);
    Object.entries(room.players).forEach(([sid, player]) => {
      io.to(sid).emit("board_update", { board: player.board, lines: player.lines });
    });
  });

  socket.on("update_board", (data = {}) => {
    const { code, board } = data;
    if (!rooms[code]) {
      socket.emit("error_message", { message: "Room not found." });
      return;
    }
    const room = rooms[code];
    if (room.state === "finished" || room.called.size > 0) {
      socket.emit("error_message", { message: "Board is locked once calls begin." });
      return;
    }
    if (!room.players[socket.id]) {
      socket.emit("error_message", { message: "Player not found in room." });
      return;
    }
    if (!isValidBoard(board)) {
      socket.emit("error_message", { message: "Invalid board layout." });
      return;
    }
    const player = room.players[socket.id];
    player.board = board;
    player.lines = countBingo(board);
    io.to(socket.id).emit("board_update", { board: player.board, lines: player.lines });
  });

  socket.on("reset_game", (data = {}) => {
    const { code } = data;
    if (!rooms[code]) {
      socket.emit("error_message", { message: "Room not found." });
      return;
    }
    const room = rooms[code];
    room.called = new Set();
    room.last_called = null;
    room.state = Object.keys(room.players).length === 2 ? "playing" : "waiting";
    Object.values(room.players).forEach((player) => {
      player.board = newBoard();
      player.lines = 0;
    });
    const sids = Object.keys(room.players);
    room.turn = sids[0] || null;
    const snapshot = roomSnapshot(code);
    io.to(code).emit("state_update", snapshot);
    Object.entries(room.players).forEach(([sid, player]) => {
      io.to(sid).emit("board_update", { board: player.board, lines: player.lines });
    });
  });

  socket.on("disconnect", () => {
    const code = sidToRoom[socket.id];
    if (!code || !rooms[code]) {
      return;
    }
    const room = rooms[code];
    const leftPlayer = room.players[socket.id];
    delete room.players[socket.id];
    delete sidToRoom[socket.id];
    socket.leave(code);
    if (Object.keys(room.players).length === 0) {
      delete rooms[code];
      return;
    }
    room.state = "waiting";
    io.to(code).emit("player_left", { name: leftPlayer ? leftPlayer.name : "Player" });
  });
});

server.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
