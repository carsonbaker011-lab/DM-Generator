#!/bin/bash
# build.sh REFERENCE.mp4 RENDERS OUT.mp4  -- composite in 4 parallel chunks, then mux the reference's audio (reel starts at 0.6 s)
set -e; cd "$(dirname "$0")"; T=$(mktemp -d); N=2988; pids=()
for i in 0 1 2 3; do python3 composite.py "$2" $T/$i.mp4 $((N*i/4)) $((N*(i+1)/4)) & pids+=($!); done
for p in ${pids[@]}; do wait $p; done
for i in 0 1 2 3; do echo "file '$T/$i.mp4'"; done > $T/l.txt
ffmpeg -v error -y -i "$1" -vn -af "aresample=async=1:first_pts=0,atrim=0.6:50.4,asetpts=PTS-STARTPTS,afade=t=in:d=0.03,afade=t=out:st=49.55:d=0.25" $T/a.wav
ffmpeg -v error -y -f concat -safe 0 -i $T/l.txt -i $T/a.wav -map 0:v -map 1:a -c:v copy -c:a aac -b:a 192k -ar 48000 -movflags +faststart "$3"
rm -rf $T
