from random import randint


def bat_bowl_select(won_t1, loss_t1):
    print("select want u want to do first:")
    d = input("bat(b) or bowl(o):")
    bat1, bowl1 = '', ''
    if d == 'b':
        bat1 = won_t1
        bowl1 = loss_t1

    elif d == 'o':
        bowl1 = won_t1
        bat1 = loss_t1
    else:
        print("choose b or o")
        bat_bowl_select(won_t1, loss_t1)
    return bat1, bowl1


def play(bat2, bowl2):
    print("PLAY  (1,2,3,4,5,6) u have 120 balls max")
    score = 0
    for i in range(0, 120):
        print(bat2, ":")
        s1 = int(input())
        print(bowl2, ":")
        s2 = int(input())

        if (0 < s1 < 7) and (0 < s2 < 7):
            if s1 == s2:
                print("OUT")
                return score
            else:
                score = score + s1
        else:
            print("no Ball")
            score = play2(i-1, 120, bat2, bowl2, score)
            break
    return score


def play2(a, b, bat3, bowl3, s):
    for i in range(a, b):
        print(bat3, ":")
        s1 = int(input(" "))
        print(bowl3, ":")
        s2 = int(input(" "))

        if (0 < s1 < 7) and (0 < s2 < 7):
            if s1 == s2:
                print("OUT")
                return s
            else:
                s = s + s1
        else:
            print("no Ball")
            s = play2(i - 1, 120, bat3, bowl3, s)
            break
    return s


print("player 1:")
ore = input("enter odd or even(o or e):")
print("player 1 selects ", ore)
t = randint(1, 6)
won_t = ''
loss_t = ''

if t % 2 == 0:
    if ore == 'e':
        print("player1 won the toss")
        won_t = 'p1'
        loss_t = 'p2'
    if ore == 'o':
        print("player2 won the toss")
        won_t = 'p2'
        loss_t = 'p1'
if t % 2 == 1:
    if ore == 'e':
        print("player2 won the toss")
        won_t = 'p2'
        loss_t = 'p1'
    if ore == 'o':
        print("player1 won the toss")
        won_t = 'p1'
        loss_t = 'p2'
print("toss value:", t)
bat, bowl = bat_bowl_select(won_t, loss_t)
p1_total, p2_total = 0, 0
if bat == 'p1':
    p1_total = play(bat, bowl)
    print("player 1 score:", p1_total)
    p2_total = play(bowl, bat)
    print("player 2 score:", p2_total)
if bowl == 'p1':
    p2_total = play(bat, bowl)
    print("player 2 score:", p2_total)
    p1_total = play(bowl, bat)
    print("player 1 score:", p1_total)
if p1_total > p2_total:
    print("player 1 WON the game")

if p1_total < p2_total:
    print("player 2 WON the game")

if p1_total == p2_total:
    print("the game is a TIE")
