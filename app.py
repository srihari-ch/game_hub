from flask import Flask, render_template, request
from flask_socketio import SocketIO, emit, join_room, leave_room
import random
import string
import time

app = Flask(__name__)
app.config["SECRET_KEY"] = "change-me"
socketio = SocketIO(app, cors_allowed_origins="*")

rooms = {}
sid_to_room = {}


def new_room_code():
    while True:
        code = "".join(random.choices(string.ascii_uppercase + string.digits, k=4))
        if code not in rooms:
            return code


def new_board():
    nums = list(range(1, 26))
    random.shuffle(nums)
    return [nums[i * 5:(i + 1) * 5] for i in range(5)]


def count_bingo(board):
    lines = 0
    if all(board[i][i] == 0 for i in range(5)):
        lines += 1
    if all(board[i][4 - i] == 0 for i in range(5)):
        lines += 1
    for row in board:
        if all(v == 0 for v in row):
            lines += 1
    for col in range(5):
        if all(board[row][col] == 0 for row in range(5)):
            lines += 1
    return lines


def mark_board(board, number):
    for r in range(5):
        for c in range(5):
            if board[r][c] == number:
                board[r][c] = 0


def room_snapshot(code):
    room = rooms[code]
    players = []
    for player in room["players"].values():
        players.append({
            "sid": player["sid"],
            "name": player["name"],
            "lines": player["lines"],
            "number": player["number"]
        })
    return {
        "code": code,
        "players": players,
        "turn": room["turn"],
        "called": sorted(list(room["called"])),
        "last_called": room["last_called"],
        "state": room["state"]
    }


@app.route("/")
def index():
    return render_template("index.html")


@socketio.on("create_room")
def on_create_room(data):
    name = (data or {}).get("name", "Player 1").strip() or "Player 1"
    code = new_room_code()
    board = new_board()
    rooms[code] = {
        "players": {},
        "turn": request.sid,
        "called": set(),
        "last_called": None,
        "state": "waiting",
        "created_at": time.time()
    }
    rooms[code]["players"][request.sid] = {
        "sid": request.sid,
        "name": name,
        "board": board,
        "lines": 0,
        "number": 1
    }
    sid_to_room[request.sid] = code
    join_room(code)
    emit("room_created", {
        "code": code,
        "player": rooms[code]["players"][request.sid],
        "snapshot": room_snapshot(code)
    })


@socketio.on("join_room")
def on_join_room(data):
    payload = data or {}
    code = (payload.get("code") or "").upper().strip()
    name = (payload.get("name") or "Player 2").strip() or "Player 2"
    if code not in rooms:
        emit("error_message", {"message": "Room not found."})
        return
    room = rooms[code]
    if len(room["players"]) >= 2:
        emit("error_message", {"message": "Room is full."})
        return
    board = new_board()
    room["players"][request.sid] = {
        "sid": request.sid,
        "name": name,
        "board": board,
        "lines": 0,
        "number": 2
    }
    room["state"] = "playing"
    sid_to_room[request.sid] = code
    join_room(code)
    emit("room_joined", {
        "code": code,
        "player": room["players"][request.sid],
        "snapshot": room_snapshot(code)
    })
    emit("player_joined", {"snapshot": room_snapshot(code)}, to=code)


@socketio.on("call_number")
def on_call_number(data):
    payload = data or {}
    code = payload.get("code")
    number = payload.get("number")
    if code not in rooms:
        emit("error_message", {"message": "Room not found."})
        return
    room = rooms[code]
    if room["state"] != "playing":
        emit("error_message", {"message": "Game is not active yet."})
        return
    if room["turn"] != request.sid:
        emit("error_message", {"message": "Not your turn."})
        return
    try:
        number = int(number)
    except (TypeError, ValueError):
        emit("error_message", {"message": "Invalid number."})
        return
    if number < 1 or number > 25:
        emit("error_message", {"message": "Pick a number from 1 to 25."})
        return
    if number in room["called"]:
        emit("error_message", {"message": "Number already called."})
        return
    room["called"].add(number)
    room["last_called"] = number
    for player in room["players"].values():
        mark_board(player["board"], number)
        player["lines"] = count_bingo(player["board"])
    winner = None
    for player in room["players"].values():
        if player["lines"] >= 5:
            winner = player
            break
    if winner:
        room["state"] = "finished"
    sids = list(room["players"].keys())
    if len(sids) == 2:
        room["turn"] = sids[1] if room["turn"] == sids[0] else sids[0]
    snapshot = room_snapshot(code)
    if winner:
        snapshot["winner"] = {"sid": winner["sid"], "name": winner["name"]}
    emit("state_update", snapshot, to=code)
    for sid, player in room["players"].items():
        emit("board_update", {"board": player["board"], "lines": player["lines"]}, to=sid)


@socketio.on("reset_game")
def on_reset_game(data):
    payload = data or {}
    code = payload.get("code")
    if code not in rooms:
        emit("error_message", {"message": "Room not found."})
        return
    room = rooms[code]
    room["called"] = set()
    room["last_called"] = None
    room["state"] = "playing" if len(room["players"]) == 2 else "waiting"
    for player in room["players"].values():
        player["board"] = new_board()
        player["lines"] = 0
    sids = list(room["players"].keys())
    room["turn"] = sids[0] if sids else None
    snapshot = room_snapshot(code)
    emit("state_update", snapshot, to=code)
    for sid, player in room["players"].items():
        emit("board_update", {"board": player["board"], "lines": player["lines"]}, to=sid)


@socketio.on("disconnect")
def on_disconnect():
    code = sid_to_room.get(request.sid)
    if not code or code not in rooms:
        return
    room = rooms[code]
    left_player = None
    if request.sid in room["players"]:
        left_player = room["players"].pop(request.sid)
    sid_to_room.pop(request.sid, None)
    leave_room(code)
    if not room["players"]:
        rooms.pop(code, None)
        return
    room["state"] = "waiting"
    emit("player_left", {"name": left_player["name"] if left_player else "Player"}, to=code)


if __name__ == "__main__":
    socketio.run(app, host="0.0.0.0", port=5000, debug=True)
