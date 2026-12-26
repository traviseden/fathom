#!/bin/sh
# Builds the website and deploys it to Cloudflare as static assets, served at fathom.fly.
# Needs the cf CLI, logged in to the account that holds the fathom.fly zone.
set -eu
cd "$(dirname "$0")"

pnpm --filter @fathom-fly/website... build
cf deploy dist --message "${1:-$(git rev-parse --short HEAD)}"

# cf writes the deployment's config here. An assets-only deploy has nowhere else to name a
# custom domain, so add it and apply the triggers again.
config=.cloudflare/output/v1/workers/default/worker.config.json
node -e '
  const fs = require("node:fs")
  const config = JSON.parse(fs.readFileSync(process.argv[1], "utf8"))
  fs.writeFileSync(process.argv[1], JSON.stringify({ ...config, domains: ["fathom.fly"] }))
' "$config"
cf workers triggers deploy --prebuilt
