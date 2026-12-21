#!/bin/sh
# Copy the previous site (the gh-pages branch, checked out in $1) to $2 and point its absolute links there.
set -e
SRC="$1"; DEST="$2"
mkdir -p "$DEST"
rsync -a --exclude '.git' --exclude 'CNAME' --exclude '.nojekyll' \
  --include 'node_modules/' --include 'node_modules/jquery/' --include 'node_modules/jquery/dist/' --include 'node_modules/jquery/dist/jquery.js' \
  --include 'node_modules/owl.carousel/' --include 'node_modules/owl.carousel/dist/***' \
  --exclude 'node_modules/**' "$SRC"/ "$DEST"/
for f in "$DEST"/*.html; do
  sed -i.bak -E 's#(href|src)="/#\1="/ancien/#g; s#src="\.\./script\.js"#src="/ancien/script.js"#g' "$f"
  rm -f "$f.bak"
done
