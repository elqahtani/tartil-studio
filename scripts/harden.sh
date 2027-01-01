#!/bin/bash
# Harder versions of the test recordings: no pauses between verses, noise, and echo.
set -e; cd "$(dirname "$0")/../test/audio"
raw="-f f32le -ar 16000 -ac 1"
mk(){ ffmpeg -v error -y $raw -i $1.f32 "${@:3}" $raw $2.f32; cp $1.truth $2.truth; }
mk Husary_128kbps-078 Husary_noise-078 -filter_complex "anoisesrc=r=16000:c=pink:a=0.06:d=200[n];[0][n]amix=inputs=2:duration=first:normalize=0"
mk Alafasy_128kbps-036 Alafasy_echo-036 -af "aecho=0.8:0.7:120|260|420:0.5|0.35|0.2"
# tight: silence at both ends of every verse removed before joining, so the truth is exact
tight(){ out=$1-tight-$2; out=Tight$1-$2; : > $out.f32; : > $out.truth
 for f in $1/bsm.mp3 $1/$2/*.mp3; do n=$(basename $f .mp3); [[ $n == bsm ]] && { [[ $2 == 001 ]] && continue; n=0; }
  echo "$((10#$n)) $(echo "scale=3; $(stat -f %z $out.f32)/64000" | bc)" >> $out.truth
  ffmpeg -v error -i $f -af "silenceremove=1:0:-42dB,areverse,silenceremove=1:0:-42dB,areverse" $raw - >> $out.f32; done; }
tight Alafasy_128kbps 055; tight Husary_128kbps 036
