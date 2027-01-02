#!/usr/bin/env bash
# Sprint 3C: every study part in parallel, then the report. The output folder must be new.
#   bash bench/sprint-3c/run.sh <new out dir> <from-to> [old] [unseen]
set -u; cd "$(git rev-parse --show-toplevel)"; O=${1:?out dir}; R=${2:?seeds}; shift 2
[ -e "$O" ] && { echo "output folder exists: $O"; exit 1; }
mkdir -p "$O"
for ex in squat shoulder-abduction marching; do for part in views repeat still detect; do echo "$part $ex $R $* > $O/$part-$ex.json"; done
  c=9; [ $ex = shoulder-abduction ] && c=46; [ $ex = marching ] && c=35; echo "repeat $ex $R change=$c $* > $O/change-$ex.json"; done > "$O/jobs"
echo "arm shoulder-abduction $R $* > $O/arm.json" >> "$O/jobs"
xargs -P 14 -I{} bash -c 'node bench/sprint-3c/study.ts {}' < "$O/jobs"
node bench/sprint-3c/report.ts "$O" "$R $*"
