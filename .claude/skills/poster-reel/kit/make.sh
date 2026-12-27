#!/bin/bash
# bash make.sh PROJECT [name] [music file]    renders 60 fps, places the sound cues, ducks everything under the voice, -15 LUFS
# Sound effects and mixer come from the ios-glass-ad skill. Set GLASS=/path/to/ios-glass-ad if it is not found.
set -e; K=$(cd "$(dirname "$0")" && pwd); P=$(cd "$1" && pwd); N=${2:-reel}; M=$3; O=$P/out; mkdir -p "$O"
G=${GLASS:-$(dirname "$(find ~/.claude -path '*ios-glass-ad/scripts/mix.py' 2>/dev/null | head -1)")/..}
[ -f "$G/scripts/mix.py" ] || { echo "ios-glass-ad skill not found; set GLASS"; exit 1; }
node "$K/render.js" "$P" video 60 4
D=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$O/silent.mp4")
python3 "$G/scripts/mix.py" "$P/cues.json" "$O/sfx.wav" --lib "$G/kinetic/sfx" --lib "$G/template/sfx" --len "$D" | tail -1
if [ -n "$M" ]; then ffmpeg -v error -y -i "$O/sfx.wav" -stream_loop -1 -i "$M" -filter_complex "[1]volume=-17dB,afade=t=in:d=0.5[m];[0][m]amix=inputs=2:normalize=0:duration=first" "$O/bed.wav"; else cp "$O/sfx.wav" "$O/bed.wav"; fi
ffmpeg -v error -y -i "$O/bed.wav" -i "$P/vo.mp3" -filter_complex "[1]aresample=48000,aformat=channel_layouts=stereo,volume=1.4,apad,asplit[a][b];[0][a]sidechaincompress=threshold=0.05:ratio=3:attack=15:release=200[d];[d][b]amix=inputs=2:normalize=0:duration=first,loudnorm=I=-15:TP=-1.5:LRA=11" -ar 48000 "$O/final.wav"
ffmpeg -v error -y -i "$O/silent.mp4" -i "$O/final.wav" -c:v libx264 -preset medium -crf 21 -maxrate 14M -bufsize 28M -pix_fmt yuv420p -c:a aac -b:a 256k -t "$D" -movflags +faststart "$O/$N.mp4"
echo "done: $O/$N.mp4"
