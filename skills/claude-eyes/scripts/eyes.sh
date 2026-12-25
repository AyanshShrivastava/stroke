#!/usr/bin/env bash
# claude-eyes: turn a video into timestamped frame sheets that Claude can read (macOS / Linux / Git Bash).
#   eyes.sh clip.mp4                          overview: 18 frames over the whole clip
#   eyes.sh clip.mp4 --start 3 --end 5 --frames 18    zoom into 3 s .. 5 s
#   eyes.sh ref.mp4 --compare mine.mp4        side by side: reference (left) | yours (right)
# Needs ffmpeg + ffprobe (macOS: brew install ffmpeg). Made by fwjelaa (FWJ STUDIOS).
set -euo pipefail
VIDEO="${1:-}"; shift || true
COMPARE=""; OUT=""; FRAMES=0; START=0; END=0; CSTART=0; CEND=0; WIDTH=640
while [ $# -gt 0 ]; do
  case "$1" in
    --compare) COMPARE="$2"; shift 2 ;;
    --cstart) CSTART="$2"; shift 2 ;;
    --cend) CEND="$2"; shift 2 ;;
    --out) OUT="$2"; shift 2 ;;
    --frames) FRAMES="$2"; shift 2 ;;
    --start) START="$2"; shift 2 ;;
    --end) END="$2"; shift 2 ;;
    --width) WIDTH="$2"; shift 2 ;;
    *) echo "unknown option $1"; exit 1 ;;
  esac
done
[ -n "$VIDEO" ] && [ -f "$VIDEO" ] || { echo "usage: eyes.sh <video> [--start s --end s --frames n | --compare other]"; exit 1; }
for t in ffmpeg ffprobe; do
  command -v "$t" >/dev/null || { echo "MISSING: $t. Install ffmpeg (macOS: brew install ffmpeg), then try again."; exit 2; }
done
calc() { awk "BEGIN { printf \"%.3f\", $1 }"; }
dur() { ffprobe -v error -show_entries format=duration -of csv=p=0 "$1" | head -1; }
FONT=""
for f in "/System/Library/Fonts/Supplemental/Arial Bold.ttf" "/Library/Fonts/Arial Bold.ttf" \
         "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf" "/c/Windows/Fonts/arialbd.ttf"; do
  if [ -f "$f" ]; then
    case "$f" in /c/*) f="C\\:/${f#/c/}" ;; esac
    FONT="fontfile='$f':"; break
  fi
done
NAME="$(basename "${VIDEO%.*}")"
[ -n "$OUT" ] || OUT="$(cd "$(dirname "$VIDEO")" && pwd)/${NAME}_eyes"
mkdir -p "$OUT"
FS=$(awk "BEGIN { v=int($WIDTH/22); print (v<18?18:v) }")
H=$(awk "BEGIN { h=int($WIDTH*9/16); print (h%2?h+1:h) }")
BOX="fontsize=${FS}:fontcolor=yellow:box=1:boxcolor=black@0.65:boxborderw=6:x=10:y=10"

if [ -n "$COMPARE" ]; then
  [ "$FRAMES" -gt 0 ] || FRAMES=12
  # --start/--end trim the reference, --cstart/--cend trim yours, so both cover just the action.
  FULLA=$(dur "$VIDEO"); FULLB=$(dur "$COMPARE")
  awk "BEGIN { exit !($END <= 0 || $END > $FULLA) }" && END="$FULLA"
  awk "BEGIN { exit !($START < 0 || $START >= $END) }" && START=0
  awk "BEGIN { exit !($CEND <= 0 || $CEND > $FULLB) }" && CEND="$FULLB"
  awk "BEGIN { exit !($CSTART < 0 || $CSTART >= $CEND) }" && CSTART=0
  DA=$(calc "$END-$START"); DB=$(calc "$CEND-$CSTART")
  FA=$(calc "$FRAMES/$DA"); FB=$(calc "$FRAMES/$DB")
  FIT="scale=${WIDTH}:${H}:force_original_aspect_ratio=decrease,pad=${WIDTH}:${H}:(ow-iw)/2:(oh-ih)/2"
  G="[0:v]fps=$FA,trim=end_frame=$FRAMES,$FIT,drawtext=${FONT}text='REFERENCE %{pts\\:hms}':$BOX,settb=AVTB,setpts=N/TB[a];"
  G+="[1:v]fps=$FB,trim=end_frame=$FRAMES,$FIT,drawtext=${FONT}text='YOURS %{pts\\:hms}':$BOX,settb=AVTB,setpts=N/TB[b];"
  G+="[a][b]hstack=inputs=2,tile=1x3:padding=6:color=white[o]"
  rm -f "$OUT"/compare_*.png
  ffmpeg -hide_banner -loglevel error -y -ss "$START" -t "$DA" -i "$VIDEO" -ss "$CSTART" -t "$DB" -i "$COMPARE" \
    -filter_complex "$G" -map "[o]" -fps_mode vfr "$OUT/compare_%02d.png"
  echo "claude-eyes compare"
  echo "reference: $VIDEO ($START-$END s)   yours: $COMPARE ($CSTART-$CEND s)"
  echo "times in the labels count from the start of each trimmed window"
  echo "$FRAMES pairs, each row = the same moment (same % of each clip). Read these in order:"
  ls "$OUT"/compare_*.png
  exit 0
fi

[ "$FRAMES" -gt 0 ] || FRAMES=18
D=$(dur "$VIDEO")
awk "BEGIN { exit !($END <= 0 || $END > $D) }" && END="$D"
awk "BEGIN { exit !($START < 0 || $START >= $END) }" && START=0
WIN=$(calc "$END-$START"); FPS=$(calc "$FRAMES/$WIN"); STEP=$(calc "$WIN/$FRAMES")
TAG="sheet"
awk "BEGIN { exit !($START > 0 || $END < $D) }" && TAG="zoom_$(echo "$START" | tr . _)s"
G="fps=$FPS,trim=end_frame=$FRAMES,scale=${WIDTH}:-2,drawtext=${FONT}text='%{pts\\:hms\\:$START}':$BOX,tile=3x3:padding=6:color=white"
rm -f "$OUT"/"${TAG}"_*.png
ffmpeg -hide_banner -loglevel error -y -ss "$START" -t "$WIN" -i "$VIDEO" -vf "$G" -fps_mode vfr "$OUT/${TAG}_%02d.png"
echo "claude-eyes"
echo "video: $VIDEO ($D s)"
echo "window: $START-$END s, $FRAMES frames, one every $STEP s, 9 per sheet, left to right, top to bottom"
echo "sheets (read them in order):"
ls "$OUT"/"${TAG}"_*.png
