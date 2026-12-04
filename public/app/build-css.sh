#!/bin/sh
# Rebuild app.bundle.css from css-order.txt (cascade order preserved). Run after editing any listed CSS.
cd "$(dirname "$0")"
: > app.bundle.css
while read f; do cat "$f" >> app.bundle.css; echo >> app.bundle.css; done < css-order.txt
