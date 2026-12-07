**Quantum superposition** is a fundamental principle of quantum mechanics stating that if a physical system can be in any of several distinct states, it can also exist in a linear combination of those states at the same time. Unlike classical uncertainty—where an object is in one definite state and we simply do not know which—the components of a superposition can interfere with one another.

## Intuition

Think of ripples on a pond rather than coins in a box. A coin hidden under a cup is either heads or tails; your ignorance does not let heads and tails cancel out. By contrast, two water waves arriving at the same point add their heights together: crest plus crest makes a taller wave, while crest plus trough leaves flat water.

In the [double-slit experiment](entry:double-slit-experiment), individual electrons arrive at the detector one by one as localized particles, yet their arrival pattern shows bright and dark interference bands. Opening both slits allows the two alternative paths to interfere, so some spots on the screen receive *fewer* electrons than when only one slit is open.

## Mathematical definition

In quantum mechanics, the state of an isolated system is represented by a unit vector $|\psi\rangle$ in a complex Hilbert space. Given an orthonormal basis of measurable outcomes $\{|0\rangle, |1\rangle, \dots, |n-1\rangle\}$, a general pure superposition state is written as:

$$|\psi\rangle = \sum_{k=0}^{n-1} c_k |k\rangle, \qquad \sum_{k=0}^{n-1} |c_k|^2 = 1$$

Each coefficient $c_k \in \mathbb{C}$ is a **probability amplitude** with both a magnitude and a phase. According to the **Born rule**, measuring the system in this basis yields outcome $|k\rangle$ with probability $P(k) = |c_k|^2$.

For a two-state system—a [qubit](entry:qubit)—any pure state is a superposition of $|0\rangle$ and $|1\rangle$:

$$|\psi\rangle = \alpha|0\rangle + \beta|1\rangle, \qquad |\alpha|^2 + |\beta|^2 = 1$$

Because $\alpha$ and $\beta$ are complex numbers, their **relative phase** matters. Two states such as $|+\rangle = \frac{1}{\sqrt{2}}(|0\rangle + |1\rangle)$ and $|-\rangle = \frac{1}{\sqrt{2}}(|0\rangle - |1\rangle)$ give identical 50/50 probabilities if measured in the $\{|0\rangle, |1\rangle\}$ basis, yet behave oppositely under interference or rotation.

## Where it matters

- **Quantum computing:** Algorithms manipulate superpositions of [qubit](entry:qubit) states so that wrong computational paths interfere destructively while the right answer interferes constructively. Protecting those delicate superpositions from noise requires [quantum error correction](entry:quantum-error-correction).
- **Interferometry and metrology:** Atomic clocks and matter-wave interferometers split an atom or photon into a superposition of two internal energy levels or spatial paths, using the resulting phase difference to measure time, gravity, or rotation with extreme precision.

## Decoherence and common misconceptions

- **"Both at once" vs. classical mixture:** A superposition $\frac{1}{\sqrt{2}}(|0\rangle + |1\rangle)$ is not the same as flipping a fair coin and not looking. A coin is in a classical statistical mixture with no phase coherence; a superposition has a definite relative phase that produces observable interference.
- **Why we don't see macroscopic superpositions:** Large objects constantly interact with surrounding photons, air molecules, and thermal vibrations. This interaction—called **decoherence**—entangles the system with its environment, rapidly suppressing interference between macroscopically distinct states and making the system behave like a classical mixture.
