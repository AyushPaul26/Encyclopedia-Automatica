# Encyclopedia Automatica style guide

This is the shared definition of a good entry. `write-article` follows it and `grade-article` grades against it.

## Reader

A curious adult with no background in the subject: a programmer reading about chemistry, a chemist reading about transformers. They are smart and patient but don't know the jargon. Write for them, not for experts and not for children.

## Shape of an entry

1. **Opening paragraph, no heading.** What the thing is, in plain words, in two to four sentences. A reader who stops here should still have learned something true and useful. Lead with an image, an everyday example or a question, not with a definition stuffed with jargon.
2. **`##` sections**, usually three to six, in an order that builds understanding:
   - how it works (the mechanism, with the one formula or rule that matters, if any);
   - an example or a worked case;
   - history, only where it helps (who, when, why it mattered);
   - limits, open questions or common misconceptions;
   - where it shows up or why it matters.
3. **Length:** roughly 400 to 900 words. Long enough to explain, short enough to read in one sitting.

`meta.yml` holds the title and a one-sentence `summary` (10–240 characters) that reads well on its own on the index page.

## Writing

- **Plain words.** Define every technical term the first time it appears, in the same sentence. If a term needs a paragraph to define, it probably needs its own entry: link to it instead.
- **Concrete before abstract.** Give the example, then the general rule.
- **One idea per paragraph.** Paragraphs of two to five sentences.
- **Short, direct sentences** in the active voice. No filler ("It is important to note that", "In today's world", "delve", "a testament to").
- **Formulas:** at most a few, written in KaTeX syntax: `$…$` inline, `$$…$$` on lines of their own for a displayed formula. Explain each in words right after, and name every symbol. Code blocks are for code, not maths.
- **Diagrams:** when a process, cycle, timeline or structure is easier to see than to read, add a fenced `mermaid` block (a flowchart, a sequence diagram, a timeline…). Keep it small (under about 10 nodes), make its labels plain words, and say in the text what it shows: the diagram adds to the explanation, it doesn't replace it.
- **Numbers:** exact where they matter and are known (dates, measured values, record figures), rounded where precision would only distract. Always with units.
- **Neutral tone.** No hype, no "revolutionary", no marketing. Where experts disagree, say so and describe the main positions fairly.
- **No first person, no addressing the reader as "you" more than occasionally**, and no references to "this article". The demo can be mentioned ("Try it in the demo above").
- **English spelling:** either British or American, consistently within an entry.

## Accuracy

- Every **specific factual claim** (a date, a number, a name, a "first", a record, a quotation, a claim about what research shows) must be true and checkable. If you can't verify it, cut it or soften it to what you can verify.
- Distinguish **established facts**, **mainstream interpretations**, and **open questions**. Never present a hypothesis or a single study as settled.
- Quotations must be exact and short (under 15 words), attributed, and only used when the exact wording matters. Paraphrase everything else.
- Don't copy text from sources. Write it yourself, in a different structure. Copied passages are a licence violation, because entries are CC BY-SA 4.0.

## Sources

- 1 to 10 sources in `meta.yml`, each one you (or your tools) actually opened and read.
- Prefer, in order: the original paper or primary source; a standard textbook or review article; an authoritative reference (IUPAC, NIST, a national academy, a university course); reputable science journalism. Avoid content farms, AI-generated pages, forums and press releases.
- Prefer stable links: DOIs (`https://doi.org/...`), arXiv abstract pages, publisher pages.
- The source title in `meta.yml` should identify the work: authors (year), title, venue.
- See the `cite-sources` skill for the full procedure.

## Links

- Link the **first** mention of a concept that has, or deserves, its own entry: `[text](entry:slug)`. Missing entries show as red links and invite someone to write them; that is a feature.
- Don't link the same entry twice, and don't link ordinary words.
- `related:` in `meta.yml` lists 3 to 8 slugs a reader would want next.
- External links in the text only when a reader needs them right there; otherwise they belong in `sources`.

## Demos

If the idea has something to *play with* (a parameter to vary, a process to step through, a pattern to watch emerge), it deserves a demo. See the `create-demo` skill.
