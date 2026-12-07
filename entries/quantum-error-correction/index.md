**Quantum error correction** (QEC) is a set of techniques for protecting quantum information against noise, decoherence, and imperfect operations. By encoding a single **logical qubit** across several physical [qubits](entry:qubit), a quantum computer can detect and reverse errors without destroying the underlying [quantum superposition](entry:quantum-superposition).

## Why classical copying fails

Classical computers protect bits with simple redundancy: copy `0` to `000` and `1` to `111`, then take a majority vote if one bit flips. Three obstacles prevent this naive strategy from working on quantum states:

1. **No cloning:** The no-cloning theorem proves that an arbitrary unknown quantum state $\alpha|0\rangle + \beta|1\rangle$ cannot be copied into $(\alpha|0\rangle + \beta|1\rangle)^{\otimes 3}$.
2. **Measurement collapse:** Measuring a physical qubit directly to see whether it is `0` or `1` collapses its superposition and erases the stored quantum information.
3. **Continuous errors:** A classical bit only flips between `0` and `1`. A qubit can suffer a bit flip ($X$), a phase flip ($Z$), or any continuous combination of small rotations on the Bloch sphere.

## How quantum error correction works

Instead of cloning a state, QEC entangles multiple physical qubits into a carefully chosen subspace of their joint state space. To check for errors without reading the encoded data, the computer measures **error syndromes**—collective parity checks across subsets of physical qubits, often using auxiliary (ancilla) qubits.

Measuring a syndrome reveals *which* error occurred and *where*, while revealing nothing about the logical amplitudes $\alpha$ and $\beta$. Crucially, syndrome measurement also **discretizes** continuous noise: it projects a small arbitrary drift onto either "no error" or a discrete Pauli error ($X$, $Z$, or $Y = iXZ$), which can then be reversed with a single corrective gate.

## Shor's nine-qubit code

In 1995, Peter Shor showed that quantum error correction is possible by constructing the first quantum error-correcting code, encoding 1 logical qubit into 9 physical qubits. It concatenates two layers of 3-qubit protection:

- **Phase-flip layer:** Encodes $|0\rangle_L$ and $|1\rangle_L$ using three blocks of $|+\rangle = \frac{1}{\sqrt{2}}(|0\rangle + |1\rangle)$ and $|-\rangle = \frac{1}{\sqrt{2}}(|0\rangle - |1\rangle)$ states.
- **Bit-flip layer:** Replaces each qubit in those blocks with a three-qubit entangled repetition ($|000\rangle$ or $|111\rangle$):

$$|0\rangle_L = \frac{(|000\rangle + |111\rangle)^{\otimes 3}}{2\sqrt{2}}, \qquad |1\rangle_L = \frac{(|000\rangle - |111\rangle)^{\otimes 3}}{2\sqrt{2}}$$

Any single-qubit bit flip, phase flip, or combined error on any of the nine physical qubits produces a distinct syndrome and can be corrected exactly.

## Stabilizer codes and fault tolerance

In 1997, Daniel Gottesman introduced the **stabilizer formalism**, unifying Shor's 9-qubit code and later codes (such as Steane's 7-qubit code and topological surface codes) under a single algebraic framework. A stabilizer code defines its valid logical subspace as the joint $+1$ eigenspace of an abelian subgroup $\mathcal{S}$ of $n$-qubit Pauli operators. Syndrome extraction simply measures the generators of $\mathcal{S}$.

Error correction alone is not enough if the correction circuits themselves introduce new errors faster than they remove old ones. **Fault-tolerant** QEC designs gates and syndrome circuits so that a single physical failure cannot cascade into an uncorrectable multi-qubit error.

## Limits and challenges

Quantum error correction carries a steep **qubit overhead**: depending on the physical error rate and code family, a single reliable logical qubit can require dozens to thousands of physical qubits. Moreover, syndrome measurements must be decoded and acted upon in real time before additional errors accumulate, making classical decoding speed and low physical gate error rates central engineering bottlenecks for large-scale quantum computers.
