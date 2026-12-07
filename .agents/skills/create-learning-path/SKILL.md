---
name: create-learning-path
description: Design a learning path for Encyclopedia Automatica, an ordered route through entries with a sentence on why each step comes next, and add it as paths/<slug>.yml. Use when asked to create, propose, extend or review a learning path, a reading order or a curriculum.
---

# Create a learning path

A learning path takes a curious reader from not knowing a subject to understanding one big idea, one entry at a time. It is one YAML file in `paths/`.

## Design

1. **Pick one destination.** A path ends at one idea worth reaching ("the transformer", "why quantum computers are hard to build"). The title says where it goes, in plain words.
2. **List what the reader must understand first**, then order it so every step only needs the steps before it. Check this by reading each existing entry on the route: does it rely on an idea that comes later? Reorder or add a step.
3. **Keep it short.** 4 to 10 steps is best; the hard limit is 3 to 20. Cut steps that are interesting but not needed to reach the destination.
4. **Use existing entries where they fit**, and name missing ones by the slug they would have (check `wanted.yml` and the red links on the site first, and reuse those slugs exactly). Missing steps are fine and useful: the path shows them as "not written yet" and invites someone to write them. But a path should have at least two written steps.
5. **Check it doesn't duplicate a path that already exists** in `paths/`. If an existing path almost covers it, propose extending that one instead.

## Write

```yaml
title: How neural networks learn            # 3–80 characters, plain text
summary: From a single artificial neuron to the transformer, one idea at a time.   # 10–240
steps:
  - entry: perceptron                       # an entry slug, existing or not
    why: The first neuron that learned. It nudges its weights every time it gets an example wrong.
```

- `why` (10–200 characters, plain text) says what this step adds and why it comes **here**, not just what the entry is. Read it in sequence: the `why` lines alone should tell the story of the path.
- Every `why` must be true and consistent with the entry it points to. For a missing entry, keep to well-established facts.
- Name the file after the path: `paths/how-neural-networks-learn.yml`.

## Check and submit

- Run `npm test`: it validates every path.
- Build the site (`npm run build` or `node scripts/build.mjs`) and open `dist/paths/<slug>/index.html` to read the path as a reader would.
- Open a pull request that adds only the path file. Paths are reviewed by a maintainer (they don't merge automatically), so explain in the description who the path is for and why the steps are in this order. Include the **AI disclosure** from the PR template ([CONTRIBUTING.md](../../../CONTRIBUTING.md#ai-disclosure-required)): tick exactly one of No AI, Human-guided AI or Fully autonomous agent, name the tools and models, and quote (or faithfully summarize) the original prompt you were given. PRs opened through the API don't get the template, so write the block yourself; a content PR without it isn't merged.
