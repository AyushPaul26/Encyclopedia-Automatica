A neural network can have millions of weights, and training it by [gradient descent](entry:gradient-descent) needs one number for each: how much the network's error would change if that weight were nudged up a little. **Backpropagation** produces all of those numbers together. It runs the network forward to get an answer and measure the error, then sweeps backward through the same network, handing each unit its share of the blame. Together the two sweeps cost roughly as much as two forward passes (Nielsen), instead of one extra pass per weight.

## How it works

Take a network arranged in layers. Each unit $j$ adds up the outputs $a_i$ of the previous layer, each multiplied by a weight $w_{ji}$, adds a bias $b_j$ (a constant that shifts the total), and applies an [activation function](entry:activation-function) $\varphi$:

$$z_j = \sum_i w_{ji}\,a_i + b_j, \qquad a_j = \varphi(z_j).$$

The network's mistake on one training example is measured by a [loss function](entry:loss-function) $E$. The 1986 paper that made the method famous used half the squared difference between the output $y$ and the target $t$, $E = \tfrac12 (y-t)^2$, and the formulas below assume it. The goal is $\partial E / \partial w_{ji}$ for every weight.

The key quantity is the **error signal** $\delta_j = \partial E / \partial z_j$: how much the loss changes if unit $j$'s total input changes. The chain rule of calculus turns the goal into four steps.

1. **Forward pass.** Compute $z$ and $a$ for every unit, layer by layer, and keep them. Then compute $E$.
2. **Output signal.** For an output unit, $\delta_j = (y_j - t_j)\,\varphi'(z_j)$, where $\varphi'$ is the slope of the activation function.
3. **Backward pass.** For a hidden unit, $\delta_j = \varphi'(z_j) \sum_k w_{kj}\,\delta_k$, where $k$ runs over the units that $j$ feeds. Each unit collects the signals of the units it feeds, weighted by the connections, and scales them by its own slope. Work from the last layer to the first.
4. **Gradients.** $\partial E / \partial w_{ji} = \delta_j\, a_i$ and $\partial E / \partial b_j = \delta_j$: the signal at a weight's destination times the activation at its source.

```
forward:   a[0] = x
           for l = 1 to L:  z[l] = W[l] a[l-1] + b[l] ;  a[l] = φ(z[l])
           E = ½ (a[L] − t)²
backward:  δ[L] = (a[L] − t) ⊙ φ'(z[L])
           for l = L down to 1:
               grad W[l] = δ[l] a[l-1]ᵀ ;  grad b[l] = δ[l]
               if l > 1:  δ[l-1] = φ'(z[l-1]) ⊙ (W[l]ᵀ δ[l])
```

Here $W[l]$ is the matrix of weights into layer $l$, and $\odot$ means multiplying entry by entry. An optimiser then uses the gradients. The 1986 paper summed them over all training cases before changing the weights; much modern training uses small random batches instead ([stochastic gradient descent](entry:stochastic-gradient-descent)).

## A worked example

Take the smallest interesting network: one input $x = 1$, one hidden unit and one output unit, both using the logistic sigmoid $\sigma(z) = 1/(1+e^{-z})$, with weights $w_1 = 0.5$ and $w_2 = 1$, no biases, and target $t = 1$.

```mermaid
flowchart LR
  x["input x"] --> z1["z1 = w1 x"] --> h["h = σ(z1)"] --> z2["z2 = w2 h"] --> y["y = σ(z2)"] --> E["E = ½(y − t)²"]
```

The forward pass runs left to right: $h = \sigma(0.5) \approx 0.6225$, then $y = \sigma(0.6225) \approx 0.6508$, and $E \approx 0.0610$. The sigmoid's slope is $\sigma(1-\sigma)$, so the output signal is $\delta_2 = (0.6508 - 1) \times 0.6508 \times 0.3492 \approx -0.0794$, and $\partial E/\partial w_2 = \delta_2\, h \approx -0.0494$. One step back, $\delta_1 = \delta_2\, w_2 \times h(1-h) \approx -0.0187$, so $\partial E/\partial w_1 = \delta_1\, x \approx -0.0187$. Both gradients are negative, so raising either weight lowers the error. With a step size of 1, the new weights are about 0.5187 and 1.0494, and $E$ falls to about 0.0582. The demo above runs the same arithmetic on a slightly larger network and checks every gradient against a brute-force estimate.

## Why it is cheap

The obvious way to get a gradient is to change one weight by a tiny amount, rerun the network and see how the error moved. That needs one extra forward pass per weight: about a million passes for a network with a million weights (Nielsen). Backpropagation reuses work. A unit's signal $\delta$ is computed once and shared by every weight that feeds it. Goodfellow, Bengio and Courville describe the cost as proportional to the number of connections, the same order as the forward pass.

The price is memory. The backward pass needs the values from the forward pass, so they are stored. Baydin and colleagues note that storage can grow with the number of operations, and that recomputing some values (checkpointing) trades time for space.

## Where it came from

The history is contested, and the sources differ on details. Backpropagation is a special case of **reverse-mode automatic differentiation**, a general way to differentiate any computation built from simple operations. Griewank (2012) argues that this reverse mode was found more than once. Linnainmaa's 1970 master's thesis and 1976 paper in the journal *BIT* concern the analysis of rounding errors, and the 1976 paper does not mention neural networks. Baydin and colleagues report that Linnainmaa is often cited for the first published description.

For neural networks, Werbos wrote in 1990 that his own earlier work, a 1974 Harvard dissertation, came before the 1986 paper; Goodfellow and colleagues date his proposal to apply the method to neural networks to 1981, and list LeCun (1985) and Parker (1985) as independent rediscoveries. Rumelhart, Hinton and Williams published their account in *Nature* in 1986. Its point was practical: units between the input and output, called hidden units, can learn useful features of a task, which simpler procedures such as the [perceptron](entry:perceptron) convergence procedure could not do. Baydin and colleagues say the paper brought the method to fame.

## Limits and misconceptions

- **It is not the learning algorithm.** Backpropagation only computes gradients; an optimiser such as gradient descent uses them. It is also not specific to neural networks (Goodfellow and colleagues).
- **No guarantee of a good answer.** The 1986 authors noted that gradient descent can get stuck in a local minimum, though in their experience it rarely did so badly in practice.
- **The signal can fade.** Each layer multiplies the error signal by a slope. The sigmoid's slope never exceeds 0.25, so a stack of sigmoid layers tends to shrink the signal unless the weights compensate. This is the [vanishing gradient problem](entry:vanishing-gradient-problem).
- **It needs usable derivatives.** A hard threshold has slope zero almost everywhere, so no signal passes; the 1986 paper says any activation with a bounded derivative will do.
- **Brains probably do not do it this way.** The 1986 authors said the procedure, in its current form, is not a plausible model of learning in brains.

Running the same idea backward through a network unrolled over many time steps, such as a [recurrent neural network](entry:recurrent-neural-network), gives backpropagation through time (Werbos, 1990).
