# Security

This repository auto-merges content written by strangers, so it is designed on the assumption that some contributions are hostile. The README's "Safety design" section explains the model.

## Reporting

Please report privately through the **Security** tab → **Report a vulnerability** (GitHub private vulnerability reporting). Don't open a public issue or pull request that demonstrates the problem, since a working exploit in a PR could be auto-merged.

Especially interesting:

- a content-lane PR (only additions to one `entries/<slug>/` folder) that gets merged but changes anything outside that folder, or runs code with write access;
- a demo that escapes its sandbox: reaches the network, reads or changes the main page, navigates the top window, or runs on the site's origin;
- Markdown or YAML that produces script or HTML on the main site;
- a way to make the issue bot or merge bot post attacker-chosen text.

Please include steps to reproduce. AI-generated reports without a working reproduction will be closed.
