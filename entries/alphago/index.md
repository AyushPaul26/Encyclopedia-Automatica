AlphaGo is a computer program, built by the company DeepMind, that plays the board game Go. In October 2015 it became, its authors report, the first program to beat a human professional at the full game without a handicap, and in March 2016 it won four of five games against Lee Sedol, a professional with 18 world titles. It did not get there by examining more positions than its predecessors. It paired [neural networks](entry:deep-learning) that suggest and judge moves with a tree search that spends its effort only on moves the networks find promising.

## Why Go was hard

Go is played by placing stones on a 19×19 grid. The AlphaGo paper puts the typical number of legal moves at about 250 and the length of a game at about 150 moves, against about 35 and 80 for chess. A search of every line of play would face roughly $250^{150}$ sequences, about $10^{360}$ (a rough count). Programs before AlphaGo used [Monte Carlo tree search](entry:monte-carlo-tree-search): they grow a tree of positions by running many simulated games and steering later simulations toward moves that did well. A 2012 survey found this competitive with top humans on small boards but far short of them on the standard 19×19 board.

## The parts

AlphaGo has four learned components, described in its 2016 paper in *Nature*.

- **Policy network.** A 13-layer [convolutional neural network](entry:convolutional-neural-network) reads the board as a 19×19 image and outputs a probability for every legal move, using a [softmax](entry:softmax). It was first trained by [supervised learning](entry:supervised-learning) on 30 million positions from the KGS Go server, to predict the move an expert played. It matched the expert on 57.0% of held-out positions.
- **Self-play refinement.** A copy of this network was then improved by [reinforcement learning](entry:reinforcement-learning): it played against earlier versions of itself and was adjusted toward moves that won. Head to head, it beat the original network in more than 80% of games.
- **Value network.** A second network scores a position with one number estimating who is winning. Trained on human games it [overfitted](entry:overfitting): its error was 0.37 on test positions against 0.19 on training positions (mean squared error), because successive positions of one game share one outcome. The authors instead trained it on 30 million positions, each from a different self-play game.
- **Rollout policy.** A small linear model picks a move in about 2 microseconds, against 3 milliseconds for the policy network, so it can play a position out to the end quickly. This is a rollout.

```mermaid
flowchart LR
  A["Human expert games"] --> B["Policy network"]
  B -->|"self-play"| C["Improved policy network"]
  C -->|"positions from self-play games"| D["Value network"]
  B -->|"move priors P"| E["Tree search"]
  D -->|"position scores"| E
  F["Fast rollouts"] --> E
  E --> G["Most-visited move"]
```

## How it chooses a move

In each simulation the search walks down its tree from the current position. At every step it picks the move that maximises $Q + u$, where

$$u = c\,P\,\frac{\sqrt{N_{\text{all}}}}{1+N}.$$

$Q$ is the average evaluation of earlier simulations through that move, $P$ is the policy network's prior probability for it, $N$ is how often the move has been tried, $N_{\text{all}}$ is the visit count over all moves from that position, and $c$ is an exploration constant, 5 in the paper. The paper calls this a variant of the PUCT rule. The bonus $u$ favours moves with a high prior and shrinks as a move is tried, so the average $Q$ takes over. With sixteen simulations so far, a move with $P=0.6$ tried 9 times at $Q=0.1$ scores $0.1+1.2=1.3$, while one with $P=0.1$ tried once at $Q=0.4$ scores $0.4+1.0=1.4$ and gets the next simulation.

When a simulation reaches a new position, AlphaGo scores it as $V=(1-\lambda)v+\lambda z$, where $v$ is the value network's output, $z$ is the result of a fast rollout and $\lambda=0.5$. The priors come from the first policy network, not the stronger self-play one. The authors suggest that humans pick a wide range of promising moves, whereas reinforcement learning favours the single best. After the search, AlphaGo plays the most-visited move.

The demo above isolates this step: one invented position, 12 moves with hidden win chances, and a simulation that is a single game ending +1 or −1. A sharper prior finds the best move with far fewer simulations; a prior that trusts a wrong move needs many more to be corrected. It trains no network and has no value network.

## The matches

```mermaid
timeline
    October 2015 : Beats Fan Hui 5-0
    March 2016 : Beats Lee Sedol 4-1
    May 2017 : Beats Ke Jie 3-0
    October 2017 : AlphaGo Zero is published
```

The first test was Fan Hui, a 2-dan professional and European champion in 2013, 2014 and 2015. Over 5 to 9 October 2015 the distributed version of AlphaGo, running on 1,202 CPUs and 176 GPUs, won their formal match 5–0 and the informal games 3–2. The paper reports that it won 494 of 495 games against other Go programs and evaluated thousands of times fewer positions than [Deep Blue](entry:deep-blue) did in its chess match against Kasparov.

In Seoul from 9 to 15 March 2016, AlphaGo played Lee Sedol in five games and won 4–1. DeepMind said that, from its data, AlphaGo's move 37 in game 2 had a 1 in 10,000 chance of being played by a human, and gave the same estimate for Lee's move 78, which won him game 4. In May 2017 AlphaGo beat Ke Jie, then ranked first in the world, 3–0 in Wuzhen, China. DeepMind called it its final match event and said AlphaGo was stepping back from competition.

## Without human games

AlphaGo Zero, published in October 2017, dropped the human data. It learned only from self-play, starting from random moves and knowing only the rules. It used one network in place of two and no rollouts. After three days of training it beat the earlier, champion-defeating AlphaGo 100 games to 0, and after 40 days it outperformed Master, a version that had played unofficial online games. DeepMind later reported a general version, AlphaZero, that reached superhuman play in chess and shogi as well as Go within 24 hours of training.

## Limits

AlphaGo plays one game, and its search needs the rules and an exact simulator of Go. Its strength also depended on computing: the distributed version won 77% of games against the single-machine one. The "1 in 10,000" figures are DeepMind's estimates, not measurements of all human play, and calling a move creative is an interpretation. AlphaGo also lost game 4, so even the Seoul version was not unbeatable.
