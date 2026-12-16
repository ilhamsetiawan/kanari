#!/bin/sh
# Converts WAV clips to the MP3 files in assets/. The WAV originals are in the
# desktop program: data/resources/sounds and data/resources/kana.
#
#   tools/convert-audio.sh ../kanatest/data/resources && npm run build
#
# MP3 because every browser can decode it, older Safari included.
set -eu
from=$1
to=$(dirname "$0")/../assets

for folder in sounds kana; do
    for wav in "$from/$folder"/*.wav; do
        ffmpeg -v error -y -i "$wav" -map_metadata -1 -c:a libmp3lame -q:a 2 \
            -id3v2_version 0 -write_id3v1 0 -fflags +bitexact -flags:a +bitexact \
            "$to/$folder/$(basename "$wav" .wav).mp3" </dev/null
    done
done
