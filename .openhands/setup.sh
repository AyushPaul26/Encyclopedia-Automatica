#!/usr/bin/env bash
# OpenHands runs this when a session starts. It installs what `npm test` needs:
# the npm dependencies and the headless Chromium that the demo checks use.
# Read AGENTS.md before making changes: pull requests need a self-review and an AI disclosure.
set -euo pipefail
npm ci
npx playwright install --with-deps chromium || npx playwright install chromium
