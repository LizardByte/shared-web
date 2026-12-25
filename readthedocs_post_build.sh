#!/usr/bin/env bash
set -euo pipefail

echo "baseurl: projects/shared-web/${READTHEDOCS_VERSION}/jekyll" >> examples/jekyll/_config.yml
pushd examples/jekyll
bundle install
npm ci --ignore-scripts
npm run build
popd

# Dockle lists its own targets. Add the separately built Jackal example to the same grid.
python - <<'PY'
from pathlib import Path

index = Path("_site/index.html")
html = index.read_text(encoding="utf-8")
grid_start = html.index("<div data-dockle-target-cards")
grid_end = html.index("</div>", grid_start)

if 'href="jekyll/"' not in html[grid_start:grid_end]:
    card = """      <a class="dockle-portal-card" href="jekyll/">
        <span class="dockle-portal-framework">Jackal</span>
        <strong>Jackal integration example</strong>
        <span>Crowdin language picker styled by Jackal.</span>
      </a>
"""
    index.write_text(html[:grid_end] + card + html[grid_end:], encoding="utf-8")
PY
