#!/usr/bin/env bash
set -euo pipefail

project_root=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
dist_root="$project_root/dist"

rm -rf "$dist_root"
mkdir -p "$dist_root/server"
"$project_root/node_modules/.bin/esbuild" "$project_root/worker/index.js" --bundle --format=esm --platform=browser --target=es2022 --outfile="$dist_root/server/index.js"

echo "Built $dist_root"
