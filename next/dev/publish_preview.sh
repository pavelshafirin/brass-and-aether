#!/bin/sh
# Publishes the current `rework` branch as a playable preview next to the live game: copies the game's files (not
# dev/ or the agent notes) into the folder rework/ on `main` and pushes it, so GitHub Pages serves the old game at
# the site root and this one at <site>/rework/. Run from the repo: sh dev/publish_preview.sh
set -e
cd "$(dirname "$0")/.."
src=$(git rev-parse --short rework)
wt=$(mktemp -d)
git fetch -q origin main
git worktree add -q --detach "$wt" origin/main
rm -rf "$wt/rework"; mkdir "$wt/rework"
git archive rework -- index.html style.css data.json $(git ls-tree --name-only rework | grep '\.js$') | tar -x -C "$wt/rework"
cd "$wt"
git add -A rework
if git diff --cached --quiet; then echo "preview already up to date ($src)"; else
  git commit -q -m "Rework preview at /rework/ (branch rework at $src); the game at the site root is unchanged

Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>"
  git push -q origin HEAD:main
  echo "published $src as $(git rev-parse --short HEAD) on main"
fi
cd - >/dev/null; git worktree remove --force "$wt"
