A perceptron is the simplest kind of [artificial neuron](entry:artificial-neuron) that can learn. It takes a list of numbers, multiplies each by a weight, adds them up, and answers yes or no depending on whether the total is above a threshold.

Frank Rosenblatt introduced it in 1958 and built it in hardware: the Mark I Perceptron, a room-sized machine with a 20×20 grid of light sensors wired to motor-driven potentiometers that stored the weights. The press at the time predicted machines that would soon walk, talk and be conscious.

## How it works

For an input `x` with features `x₁ … xₙ`, the perceptron computes

```
output = 1 if w₁x₁ + … + wₙxₙ + b > 0 else 0
```

Geometrically, the weights `w` and the bias `b` define a straight line (in two dimensions) or a flat plane (in more) that splits the space in two. Everything on one side is "yes", everything on the other is "no".

## The learning rule

Training goes through the examples one at a time:

1. If the perceptron classifies the example correctly, do nothing.
2. If it says "no" when the answer is "yes", add the example to the weights: `w = w + x`, `b = b + 1`.
3. If it says "yes" when the answer is "no", subtract it: `w = w − x`, `b = b − 1`.

Each correction tilts and shifts the line towards the misclassified point. The **perceptron convergence theorem** guarantees that if some straight line can separate the two classes perfectly, this rule finds one in a finite number of mistakes.

## The catch

If no straight line can separate the classes, the rule never settles. The classic example is the [XOR problem](entry:xor-problem): the points (0,0) and (1,1) in one class, (0,1) and (1,0) in the other. Try placing those four points in the demo.

In their 1969 book *Perceptrons*, Marvin Minsky and Seymour Papert analysed limits like this one in detail. Their critique is often blamed for a long drop in funding for neural network research.

The fix was already known in principle: stack perceptrons into layers. A [multilayer perceptron](entry:multilayer-perceptron) can carve out curved and disconnected regions, but training one needed a smoother activation and a way to assign blame to hidden layers. That came with [backpropagation](entry:backpropagation), popularised in 1986.
