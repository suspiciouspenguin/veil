#!/usr/bin/env bash
# Run from the project root after npm run build.
set -eu
mkdir -p deliverables
stage=$(mktemp -d)
(cd dist && zip -q -r "$stage/Veil-site.zip" .)
zip -q -r "$stage/Veil-source.zip" README.md package.json package-lock.json tsconfig.json vite.config.ts playwright.config.ts .github/workflows/pages.yml .gitignore .prettierrc.json index.html src public tools tests submission -x 'public/engine/*'
(cd "$stage" && zip -q -0 Veil-entry.zip Veil-site.zip Veil-source.zip)
zip -q -r "$stage/Veil-entry.zip" submission
mv "$stage"/Veil-*.zip deliverables/
rmdir "$stage"
