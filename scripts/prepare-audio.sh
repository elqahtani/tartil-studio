#!/bin/bash
# Joins per-verse MP3s into one recording and writes the true verse starts next to it.
# usage: prepare-audio.sh <reciter> <surah> [repeat]   (repeat: recites verse 3 twice)
set -e; cd "$(dirname "$0")/../test/audio"; d=$1/$2; out=$1-$2${3:+-$3}; list=(); 
[[ $2 != 001 && $2 != 009 ]] && list+=("0 $1/bsm.mp3")
for f in $d/*.mp3; do n=$((10#$(basename $f .mp3))); list+=("$n $f"); [[ $3 == repeat && $n == 3 ]] && list+=("$n $f"); done
: > $out.f32; : > $out.truth
for e in "${list[@]}"; do
  s=$(stat -f %z $out.f32); echo "${e%% *} $(echo "scale=3; $s/64000" | bc)" >> $out.truth
  ffmpeg -v error -i "${e#* }" -ac 1 -ar 16000 -f f32le - >> $out.f32
done
echo "$out $(echo "$(stat -f %z $out.f32)/64000" | bc)s"
