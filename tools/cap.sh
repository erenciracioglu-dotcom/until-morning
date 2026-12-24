#!/bin/bash
# tools/cap.sh "wake:0 wake:1 boss:5" : several captures at once (4 at a time)
O=${OUT:-shots/}; mkdir -p "$O"
cd "$(dirname "$0")/.."; for j in $1; do echo $j; done | xargs -P 4 -I{} bash -c 'j={}; M=${j%%:*} I=${j##*:} node tools/shot.cjs '$O' tools/s-cine.cjs'
