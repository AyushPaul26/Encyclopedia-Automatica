Imagine standing on a foggy hillside, trying to reach the bottom of the valley. You can't see the valley, but you can feel which way the ground slopes under your feet. So you take a step downhill, feel the slope again, and repeat. That is gradient descent.

In machine learning, the "hillside" is the [loss function](entry:loss-function): a measure of how wrong a model's predictions are, for every possible setting of its parameters. Training a model means finding parameters where the loss is low.

## How it works

The **gradient** of the loss is a vector that points in the direction where the loss increases fastest. Gradient descent steps the other way:

$$
\text{parameters} \leftarrow \text{parameters} - \text{learning rate} \times \nabla\,\text{loss}(\text{parameters})
$$

Here $\nabla$ ("nabla") stands for the gradient.

The [learning rate](entry:learning-rate) controls the size of each step.

- **Too small**, and training crawls: thousands of tiny steps to cross a gentle slope.
- **Too large**, and each step overshoots the valley floor, so the parameters bounce from wall to wall or fly off entirely.

Try both in the demo above.

In a neural network, the gradient is computed with [backpropagation](entry:backpropagation), which applies the chain rule layer by layer so that the gradient for millions of parameters costs about as much as one extra pass through the network.

## Variants

- **Batch gradient descent** computes the gradient on the whole dataset before every step. Accurate, but slow on large datasets.
- **[Stochastic gradient descent](entry:stochastic-gradient-descent)** estimates the gradient from a small random batch of examples. Each step is noisier but far cheaper, and the noise can even help escape poor regions.
- **Momentum** keeps a running average of recent gradients, like a heavy ball that keeps rolling. It speeds up progress along long, shallow valleys and damps the zig-zag across steep, narrow ones.
- **Adaptive methods** such as [Adam](entry:adam-optimizer) give each parameter its own effective learning rate, based on how large and how consistent its gradients have been.

## Limits

Gradient descent only uses local information, so on a bumpy surface it can settle in a **local minimum** or stall on a flat **plateau** or **saddle point**. In practice, the loss surfaces of large neural networks turn out to be surprisingly forgiving: many low points are about equally good, and saddle points are more of a nuisance than local minima.

It also needs the loss to be differentiable. Problems with discrete choices, such as picking the best route through a graph, need other tools.
