A protein such as [haemoglobin](entry:haemoglobin) starts out as a chain of amino acids, a string of letters from an alphabet of 20, and then folds into a specific three-dimensional shape that largely decides what it does. Working out that shape from the letters alone was one of biology's long-standing open problems. **AlphaFold** is a family of neural networks, developed at DeepMind, that predicts the shape from the sequence. At a blind contest in 2020, its second version came close to experimental accuracy in most cases. DeepMind's Demis Hassabis and John Jumper shared half of the 2024 Nobel Prize in Chemistry for protein structure prediction; the other half went to David Baker for computational protein design.

## The problem it addresses

In 1961 Christian Anfinsen concluded that a protein's shape is entirely governed by its amino acid sequence. Predicting that shape is still hard. In 1969 Cyrus Levinthal pointed out that even a 100-amino-acid chain has an astronomical number of possible shapes (the Nobel committee quotes about $10^{47}$), so a random search would take longer than the age of the universe, yet cells fold proteins within milliseconds.

The experimental route, such as X-ray crystallography, is slow. By 2021 the structures of around 100,000 unique proteins had been determined, a small fraction of the billions of known sequences. Since 1994 a contest called CASP has tested prediction: entrants receive sequences whose structures are withheld, and are scored against the experimental structures when they are revealed.

## How AlphaFold 2 works

The network's input is the amino acid sequence plus a multiple sequence alignment, which lines the sequence up against evolutionarily related proteins found in databases. Positions that vary together across relatives can be a sign that they touch in the folded protein, and the network learns to read such patterns.

```mermaid
flowchart LR
  A["Amino acid sequence"] --> B["Alignment of related sequences"]
  B --> C["Evoformer: 48 blocks"]
  C --> D["Structure module"]
  D --> E["3D coordinates and confidence"]
  D -->|"recycling"| C
```

AlphaFold 2 belongs to the [transformer](entry:transformer) family of networks. Its core, called the Evoformer, keeps two tables: one holding the alignment (a row per sequence, a column per position) and one with an entry for every pair of residues, the units of the chain. Over 48 blocks the tables exchange information: the alignment feeds the pair table, and the pair table steers an [attention mechanism](entry:attention-mechanism), which weighs which parts of the alignment matter. Triangle operations look at three residues at once, nudging the pair table toward distances that can fit together in real space. The structure module then treats each residue as a rigid frame with a position and an orientation, starting with all frames stacked at the origin, and refines them with an attention step that gives the same answer if the whole protein is rotated or shifted. The output is the 3D position of every non-hydrogen atom. The network is run several times, feeding each result back in, a step called recycling.

Training used experimental structures released up to 30 April 2018, plus about 350,000 further sequences whose structures an earlier version of the network had predicted. The network also reports a per-residue confidence score, pLDDT (predicted local distance difference test), trained to estimate how accurate that part of the prediction is. In the AlphaFold Protein Structure Database, scores above 90 are read as high accuracy, 70 to 90 as generally well modelled, 50 to 70 as low confidence, and below 50 as probably disordered.

## From distances to shape: the first AlphaFold

The first AlphaFold, entered in CASP13 in 2018, worked differently, and the demo above is a toy of its idea. A network predicted, for every pair of residues, a probability distribution over how far apart they are. These were combined into a score for any candidate shape $\mathbf{x}$:

$$V(\mathbf{x}) = -\sum_{i<j} \log p_{ij}\big(d_{ij}(\mathbf{x})\big)$$

Here $d_{ij}(\mathbf{x})$ is the distance between residues $i$ and $j$ in the candidate and $p_{ij}$ is the predicted probability of that distance, so a lower $V$ means a shape that agrees better with the predictions. (The real potential also includes a reference term and terms for backbone angles and overlapping atoms.) [Gradient descent](entry:gradient-descent) on $V$ yields a structure. Because it can stall in poor solutions, many runs were made from different starting shapes, 5,000 per chain in CASP13, and the lowest-scoring result was kept. AlphaFold produced accurate structures (TM-score of 0.7 or higher) for 24 of 43 "free-modelling" domains, the category with no known similar structure, against 14 for the next best method. AlphaFold 2 dropped this stage and predicts coordinates directly.

## What it achieved

In CASP14 (2020), AlphaFold 2 reached a median backbone error of 0.96 ångströms (0.096 nanometres) on 87 protein domains, against 2.8 for the next-best method; for all atoms, 1.5 against 3.5. The error measure, r.m.s.d.95, is computed over the best-matching 95 percent of positions. The organisers judged the 50-year-old challenge essentially solved. The authors released the code and trained weights. A database run by EMBL-EBI and DeepMind, begun in 2021 with a few hundred thousand predictions, held over 214 million by 2023, and by October 2024 more than two million people in 190 countries had used AlphaFold 2.

AlphaFold 3 (2024) replaces the Evoformer with a Pairformer and the structure module with a [diffusion model](entry:diffusion-model) that generates atom positions directly. It predicts complexes of proteins with DNA, RNA, small molecules and ions, and outperformed the docking program AutoDock Vina on a protein-ligand benchmark and AlphaFold-Multimer v2.3 on protein-protein complexes.

## Limits and open questions

"Solved" here means predicting a structure from a sequence. AlphaFold does not simulate how a protein folds, and each prediction is a single static structure. For AlphaFold 2, accuracy drops substantially when the median alignment has fewer than around 30 sequences. When Terwilliger and colleagues compared predictions with recent crystallography data, about 10 percent of residues predicted with very high confidence still deviated by over 2 ångströms from the deposited models. The predictions ignore ligands, chemical modifications and surroundings, so the authors call them exceptionally useful hypotheses to be verified experimentally.

AlphaFold 3's authors note that it can invent structure for disordered regions, sometimes gets handedness (chirality) wrong, and gives structures like those in the Protein Data Bank rather than ensembles of shapes in solution. Open questions therefore include predicting alternative conformations, the effects of ligands and environment, and structures of proteins with few known relatives.
