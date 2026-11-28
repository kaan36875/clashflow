#!/usr/bin/env bash
# Tiles review frames matching a prefix into a 3-column sheet. Usage: bash scripts/tile.sh Scene3
cd "$(dirname "$0")/../out/check" || exit 1
files=( $(ls "$1"-*.png | sort) )
n=${#files[@]}
inputs=(); for f in "${files[@]}"; do inputs+=( -i "$f" ); done
cols=3; layout=""
for ((i=0;i<n;i++)); do x=$(( i % cols )); y=$(( i / cols )); layout+="$((x*960))_$((y*540))|"; done
ffmpeg -hide_banner -loglevel error -y "${inputs[@]}" -filter_complex "xstack=inputs=$n:layout=${layout%|}:fill=black" "sheet-$1.png"
