#!/usr/bin/env bash
set -euo pipefail

OUT_DIR="download"
rm -rf "$OUT_DIR"
mkdir -p "$OUT_DIR"

echo "=== Building homepage-index.html ==="
VITE_DEFAULT_ROUTE="" npx vite build 2>&1 | tail -6
cp dist/index.html "$OUT_DIR/homepage-index.html"

echo ""
echo "=== Building admin-index.html ==="
VITE_DEFAULT_ROUTE="/admin" npx vite build 2>&1 | tail -6
cp dist/index.html "$OUT_DIR/admin-index.html"

echo ""
echo "=== Done ==="
ls -lh "$OUT_DIR/"
