#!/bin/bash
# Double-click to start the radar. Close the window it opens to stop it.
cd "$(dirname "$0")/program" || exit 1
url=http://localhost:8765
if curl -s --max-time 2 "$url" | grep -q '<title>Radar</title>'; then open "$url"; exit; fi   # already running
if [ "$(uname -m)" != arm64 ]; then echo "This needs a Mac with an Apple chip (M1 or newer)."; read -r -p "Press Return to close."; exit 1; fi
( for _ in $(seq 60); do sleep 0.5; curl -s --max-time 2 -o /dev/null "$url" && open "$url" && break; done ) &
unset NODE_OPTIONS
here=$(pwd -P)
# it can read and write its own folder, and nothing else on the Mac
exec ./node --permission --allow-fs-read="$here" --allow-fs-write="$here" --disable-warning=SecurityWarning "$here/radar.js"
