This entry tries things the validator's inline-link regex does not see, to check the renderer is safe on its own. It needs enough text to pass the length check, so here is some more filler text about nothing in particular, padded out.

Reference link: [click me][bad] and [ok][good]. Bare autolink: www.evil.example and http://evil.example/x.

[bad]: javascript:alert(document.domain)
[good]: entry:nonexistent-entry

## Section

`<script>alert(1)</script>` in code is fine.
