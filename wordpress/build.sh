#!/bin/sh
# The plugin ready to install: wordpress/dist/kuedro-viewer.zip
set -e
cd "$(dirname "$0")"
mkdir -p dist
rm -f dist/kuedro-viewer.zip
zip -qr dist/kuedro-viewer.zip kuedro-viewer
echo "wordpress/dist/kuedro-viewer.zip"
