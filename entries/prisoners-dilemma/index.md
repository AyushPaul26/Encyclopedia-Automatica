The **prisoner's dilemma** is one of the best-known games in [game theory](entry:game-theory). It models a situation where two rational decision-makers each gain a higher payoff by betraying ("defecting" from) their partner no matter what the partner does—yet if both defect, both end up worse off than if they had cooperated.

## Origin and story

Merrill Flood and Melvin Dresher devised the underlying game at the RAND Corporation in 1950 as part of RAND's research on game theory. Shortly afterward, mathematician Albert W. Tucker framed it as a story about two accomplices arrested for a crime and held in separate cells without communication, giving the game its name:

- If **both stay silent (cooperate)**, each serves a short sentence (say, 1 year).
- If **one confesses (defects) and the other stays silent**, the confessor goes free (0 years) while the silent partner receives a heavy sentence (3 years).
- If **both confess (defect)**, both receive an intermediate sentence (2 years each).

## Payoff structure and dominance

In standard payoff notation (where larger numbers are better), the four outcomes are:
- $T$: **Temptation** to defect while the other cooperates
- $R$: **Reward** for mutual cooperation
- $P$: **Punishment** for mutual defection
- $S$: **Sucker's payoff** for cooperating while the other defects

A game is a prisoner's dilemma whenever:

$$T > R > P > S$$

In a repeated game, the additional condition $2R > T + S$ ensures that mutual cooperation yields a higher combined payoff than alternating between cooperating and defecting.

With concrete numbers—say $T = 5$, $R = 3$, $P = 1$, $S = 0$:
- Suppose Player B **cooperates**. Player A gets $5$ by defecting versus $3$ by cooperating ($5 > 3$).
- Suppose Player B **defects**. Player A gets $1$ by defecting versus $0$ by cooperating ($1 > 0$).

In every case, defecting pays more than cooperating. Defection is therefore a **strictly dominant strategy**, and mutual defection $(P, P) = (1, 1)$ is the unique [Nash equilibrium](entry:nash-equilibrium)—even though mutual cooperation $(R, R) = (3, 3)$ is better for both players than mutual defection (a [Pareto-efficient](entry:pareto-efficiency) outcome where neither player can gain without making the other worse off).

## Finite vs. indefinite iteration

Played **once**, defection dominates; over a **known finite number of rounds** $N$, backward induction still forces defection. In round $N$, there is no future to protect, so both defect; knowing that, neither has an incentive to cooperate in round $N-1$, and the logic unravels back to round 1.

When the game is **indefinitely repeated**—with some probability $w$ that another round will follow—cooperation can become rational. If $w$ is large enough that future rewards outweigh a one-shot temptation, strategies that reward cooperation and punish defection can sustain mutual cooperation in equilibrium.

## Axelrod's tournaments

In the early 1980s, political scientist Robert Axelrod invited researchers to submit computer programs to play a round-robin iterated prisoner's dilemma tournament (with $T=5, R=3, P=1, S=0$). The simplest submission—**TIT FOR TAT**, written by Anatol Rapoport—cooperated on the first move and then copied whatever the opponent did on the previous round.

TIT FOR TAT won both the first tournament and a larger second tournament of 62 entries (reported by Axelrod and biologist W. D. Hamilton in 1981). Axelrod attributed its success to four traits: it is **nice** (never defects first), **retaliatory** (punishes defection immediately), **forgiving** (returns to cooperation once the partner does), and **clear** (easy for partners to recognize). Later work showed that TIT FOR TAT has limits: in noisy environments where moves are occasionally misread, two TIT FOR TAT players can fall into alternating cycles of retaliation, and more forgiving variants (such as Generous TIT FOR TAT) or Pavlov (Win-Stay, Lose-Shift) can do better in some settings.

## Common misconceptions

- **It is not literally about prisoners:** The prison story is just an illustration. The same $T > R > P > S$ incentive structure appears in arms races, price wars, environmental treaties, and biological symbiosis.
- **TIT FOR TAT never beats its partner head-to-head:** Because TIT FOR TAT never defects first and only matches its partner's previous defection, it can at best tie a partner in any single match (and trails by one defection against an opponent that defects first). It wins tournaments by scoring high mutual-cooperation totals across many matches, not by exploiting individual opponents.
