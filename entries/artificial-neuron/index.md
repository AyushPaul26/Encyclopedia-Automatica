An artificial neuron is a small calculator with a few dials. It takes several numbers as input, scales each one by a **weight** (a dial saying how much that input counts), adds the results together with a constant offset called the **bias**, and passes the total through a fixed function to produce one output number. Neural networks are built by wiring very many of these units together, with the output of one feeding the inputs of others. The name comes from a loose resemblance to nerve cells, looser than the name suggests.

## Intuition

Picture a judge deciding whether to approve a loan. Several advisers each give a score. The judge trusts some advisers a lot and others little, and treats one contrarian as a warning: the higher that adviser's score, the less likely approval. The judge also has a built-in leaning, cautious or lenient, before hearing anyone. The judge adds the weighted scores to the leaning and approves if the total is above zero.

The weights are the trust, the bias is the leaning, and the final test is the activation function. The picture breaks down because a neuron does no reasoning: its weights are plain numbers that something else, usually a training procedure, has to set.

## Definition

For inputs $x_1, \dots, x_n$, weights $w_1, \dots, w_n$ and a bias $b$, the neuron computes

$$z = w_1 x_1 + \dots + w_n x_n + b, \qquad y = \varphi(z).$$

Here $z$ is the weighted sum, each $w_i$ says how strongly input $i$ pushes the output (a negative weight pushes it down), $b$ shifts the total whatever the inputs are, $\varphi$ is the [activation function](entry:activation-function), and $y$ is the output. With a step function ($y = 1$ if $z > 0$, otherwise $0$) this is the unit of the [perceptron](entry:perceptron). With a smooth S-shaped function such as the [sigmoid](entry:sigmoid-function), $\varphi(z) = 1/(1 + e^{-z})$, the output is a number between 0 and 1.

Geometrically, the points where $z = 0$ form a straight line when there are two inputs, a flat plane with three, and a hyperplane (the same idea in more dimensions) beyond that. Inputs on one side give a positive $z$ and inputs on the other side a negative one. The weights tilt this boundary and the bias slides it away from the origin.

## An example: logic gates

Let the inputs be 0 or 1 and use the step function. With weights $w_1 = w_2 = 1$ and bias $b = -1.5$, the four input pairs $(0,0)$, $(1,0)$, $(0,1)$, $(1,1)$ give $z = -1.5, -0.5, -0.5, 0.5$, so the outputs are 0, 0, 0, 1: the neuron computes AND. Changing only the bias to $-0.5$ gives sums $-0.5, 0.5, 0.5, 1.5$ and outputs 0, 1, 1, 1: OR. One input with weight $-1$ and bias $0.5$ outputs 1 for input 0 and 0 for input 1: NOT. Since AND, OR and NOT can be combined into any logical function, a network of such neurons can compute any of them.

A single step-function neuron cannot compute XOR, which outputs 1 when exactly one input is 1. Suppose one could. The rows $(0,0)$ and $(1,1)$ need $b \le 0$ and $w_1 + w_2 + b \le 0$. The rows $(1,0)$ and $(0,1)$ need $w_1 + b > 0$ and $w_2 + b > 0$. Adding the last two gives $w_1 + w_2 + 2b > 0$, so $w_1 + w_2 + b > -b \ge 0$, contradicting the second requirement. In the demo above, the best score for XOR stops at three rows out of four. This [XOR problem](entry:xor-problem) is a case of a general limit: a neuron with a step activation, or a sigmoid read at 0.5, can only separate classes that a single straight line can divide, called [linearly separable](entry:linear-separability) classes. The limit belongs to those activations, not to every possible $\varphi$. With the activation $\varphi(z) = |z|$ and weights $(1, -1)$, zero bias, one neuron outputs XOR exactly, but such non-monotonic activations are rare in practice.

## From logic to learning

McCulloch and Pitts (1943) modelled the nerve cell as an all-or-none unit that fires when enough of its excitatory inputs are active, unless an inhibitory input blocks it. They showed how networks of such units could realise logical expressions. In the account by Goodfellow, Bengio and Courville (2016), the weights of that model were set by a human operator. Rosenblatt (1958) described the perceptron, whose connections changed with experience, and Goodfellow and colleagues call it the first model that could learn its weights from examples.

Widrow and Hoff's ADALINE (1960), short for "adaptive linear", measured the error on the weighted sum before the threshold and changed each weight in the direction that reduced it. A common modern form of this idea, with $t$ the desired output and $\eta$ a small positive step size, is

$$w_i \leftarrow w_i + \eta\,(t - z)\,x_i, \qquad b \leftarrow b + \eta\,(t - z).$$

This is one step of [gradient descent](entry:gradient-descent) on the squared error $\tfrac{1}{2}(t - z)^2$. Starting from $w_1 = w_2 = b = 0$ with $\eta = 0.5$, the example $(1,1)$ with target 1 has $z = 0$, so each weight and the bias become 0.5. Goodfellow and colleagues note that ADALINE's training algorithm was a special case of [stochastic gradient descent](entry:stochastic-gradient-descent).

Goodfellow and colleagues describe a backlash against biologically inspired learning after Minsky and Papert (1969) criticised such flaws of linear models, the first major dip in neural network popularity. Stacking neurons into layers lifts the limit, and Rumelhart, Hinton and Williams (1986) described [back-propagation](entry:backpropagation), a procedure that adjusts the weights of such networks, including hidden units that are neither input nor output. A layer of neurons that read the same inputs is the building block of a [multilayer perceptron](entry:multilayer-perceptron).

## How close is it to a real neuron?

In a biological neuron, dendrites receive signals, an axon sends them on, and synapses connect neurons. The Stanford CS231n notes put the human nervous system at about 86 billion neurons joined by roughly $10^{14}$ to $10^{15}$ synapses. The artificial version treats synaptic strengths as weights and the output as a firing rate, assuming that only the rate of spikes carries information.

The same notes call this model very coarse: real neurons come in many types, dendrites perform complex nonlinear computation, and spike timing may matter. Beniaguev, Segev and London (2021) gave one measure of the gap. To reproduce the input and output behaviour of a detailed computer model of one layer 5 cortical pyramidal cell, they needed a temporally convolutional network of five to eight layers; with one receptor type (NMDA) removed from the model, a fully connected network with one hidden layer sufficed. That compares two models, not a living cell. Goodfellow and colleagues add that [deep learning](entry:deep-learning) should not be viewed as an attempt to simulate the brain, and the CS231n notes say many people prefer "units" to "neurons".

## Limits and misconceptions

- **A step or sigmoid neuron is a linear classifier.** Its decision boundary is a hyperplane, so it cannot separate classes that need a curved or disconnected boundary. Layers with nonlinear activations add that power.
- **The output is not automatically a probability.** A sigmoid neuron can be read as the probability of one class, and with the [cross-entropy](entry:cross-entropy) loss it becomes [logistic regression](entry:logistic-regression) (CS231n). The reading comes from the loss chosen, not from the sigmoid alone.
- **"Neuron" is a name, not a claim.** A unit called a neuron does not work as a brain cell does.
