---
name: cite-sources
description: Find and format good sources for an Encyclopedia Automatica entry, so every important claim is backed by a reliable, real, reachable work. Use when writing an entry, when an entry has no or weak sources, or when a "citation needed" issue asks for one.
---

# Provide good citations

Sources live in the entry's `meta.yml`:

```yaml
sources:
  - title: "Author (Year), Title of the work, Venue"
    url: https://doi.org/10.xxxx/xxxxx
```

Between 1 and 10 sources, `https` only. The validator checks the format; this skill is about choosing the right ones.

## 1. List what needs support

Go through the text and list the claims that need a source:

- every number, date, measured value, record or statistic;
- every "first", "only", "largest", "proved", "discovered by";
- every quotation;
- every claim about what research, experts or a field believes;
- anything surprising, contested or recent.

General background that any textbook states ("water is made of hydrogen and oxygen") doesn't need its own source, but should be covered by at least one general source for the entry.

## 2. Find sources, best first

1. **The primary source** for a discovery or result: the original paper, the original report, the official dataset. Cite it for "who first did X" and for exact figures.
2. **A standard textbook, review article or authoritative reference** (IUPAC, NIST, CODATA, the Stanford Encyclopedia of Philosophy, major university course notes) for established background.
3. **Reputable science journalism** (Quanta, Nature News, Science News, Ars Technica science desk) for recent events and accessible explanations, but prefer the paper they report on when you can.

Avoid: content farms, SEO listicles, AI-generated pages, forums, social media posts, press releases making claims about their own product, predatory journals, and Wikipedia itself (use it to find sources, then cite those).

## 3. Verify each one yourself

For every candidate source:

- **Open it.** Confirm the URL resolves and the page is the work you think it is: matching authors, year and title.
- **Find the supporting passage.** The source must actually say what you cite it for, not something nearby. Note the section or page.
- **Check it isn't misleading out of context.** A preprint later retracted, a figure since revised, a single study contradicted by later ones, or a quote whose original meaning differs are all wrong to cite as if settled.
- **Never cite a source you haven't opened**, and never construct a DOI or URL from memory. If you can't reach a source, leave it out.

## 4. Format

- **Title:** `Authors (Year), Title, Venue`. For more than two authors, `First author et al. (Year)`. Add a short descriptor when helpful: `..., chapter 3: Model selection`.
- **URL:** prefer a DOI (`https://doi.org/...`), then an arXiv abstract page (`https://arxiv.org/abs/...`), then the publisher or institution page. No tracking parameters, no shortened links, no links to PDFs on personal file-sharing sites.
- Quote the title in YAML if it contains a colon.

## 5. Match sources to the text

Order sources roughly by how central they are. If a specific claim rests on a single source, say so in the text where it helps ("according to a 2019 survey of …"). If you couldn't find a reliable source for a claim, change the claim, not the standard.

## Output

When run on an existing entry, report a table:

| Claim | Source that supports it | Where in the source | Status |
|---|---|---|---|

with status `supported`, `partially supported`, `unsupported` or `no source`, followed by the proposed `sources:` block. Unsupported claims and missing sources can be filed with `report-article-issue`.
