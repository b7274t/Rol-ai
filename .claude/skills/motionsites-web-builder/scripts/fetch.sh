#!/bin/sh
# Descarga examples/ y media/ (© MotionSites, no se redistribuyen en este repo).
set -eu
dest=$(cd "$(dirname "$0")/.." && pwd)
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
git -C "$tmp" init -q
git -C "$tmp" fetch -q --depth 1 https://github.com/Motionsites-AI/claude-skill a57e6d245ec4982fd804db5ac38711569bdfd094
git -C "$tmp" checkout -q FETCH_HEAD
for f in examples media; do
  rm -rf "$dest/$f"
  cp -r "$tmp/plugins/motionsites-web-builder/skills/motionsites-web-builder/$f" "$dest/$f"
done
