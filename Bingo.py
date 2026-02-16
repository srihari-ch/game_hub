def input_vals(player):
    for k in range(5):
        for j in range(5):
            p = input(f"\tEnter [{k}][{j}] value: ")
            player[k][j] = int(p)
    return player


def bingo(pl):
    c = 0
    # Check diagonals
    if all(pl[i][i] == 0 for i in range(5)):
        c += 1
    if all(pl[i][4 - i] == 0 for i in range(5)):
        c += 1
    # Check rows
    for row in pl:
        if all(val == 0 for val in row):
            c += 1
    # Check columns
    for col in range(5):
        if all(pl[row][col] == 0 for row in range(5)):
            c += 1
    return c


def result(co, pla):
    if co >= 5:
        print(pla, "BINGO!")
        return "bingo"
    return None


def play(play1, play2, st):
    while True:
        print("Player, enter your value (1 to 25):")
        v = int(input())
        if v not in st:
            print("Invalid or already used value. Try again.")
            continue

        idx = st.index(v)
        st[idx] = 0
        for i in range(5):
            for j in range(5):
                if play1[i][j] == v:
                    play1[i][j] = 0
                if play2[i][j] == v:
                    play2[i][j] = 0

        c1 = bingo(play1)
        c2 = bingo(play2)

        res1 = result(c1, "Player 1")
        res2 = result(c2, "Player 2")

        if res1 == "bingo" and res2 == "bingo":
            return "won", "won"
        elif res1 == "bingo":
            return "won", "loss"
        elif res2 == "bingo":
            return "loss", "won"


# Initialize player boards and strike list
p1 = [[0] * 5 for _ in range(5)]
p2 = [[0] * 5 for _ in range(5)]
strike = [x for x in range(1, 26)]

# Input values for both players
print("Player 1, enter your values in the table:")
p1 = input_vals(p1)
print("Player 2, enter your values in the table:")
p2 = input_vals(p2)

# Display boards
print("Player 1 board:")
for row in p1:
    print(row)
print("\nPlayer 2 board:")
for row in p2:
    print(row)

# Start the game
print("\n\t\tPLAY\nPlayers, enter your values\n")
r1, r2 = play(p1, p2, strike)

# Display results
print("Player 1:", r1, "\nPlayer 2:", r2)
