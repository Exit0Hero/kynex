#!/usr/bin/env bash
# Sprint 3 Day 7 (criteria bench/results/2026-12-31-sprint3-day7/CRITERIA.md, run 2): re-runs every Sprint 3 suite and
# compares its data rows with the committed result. Committed results are never overwritten.
#   bash bench/sprint-3/day7-suites.sh <out-dir outside the repository>
set -u
cd "$(git rev-parse --show-toplevel)"
O=${1:?out dir}; mkdir -p "$O"; R=bench/results
D=${KYNEX_DATA:-C:/Users/kanch/kynex-lab/data}; S=${KYNEX_BASELINE:-C:/Users/kanch/kynex-lab/baselines/sprint-1-471ffd50}/ref
rows() { grep '^|' "$1"; }
same() { # new, committed, name
  if [ ! -s "$1" ] || [ "$(rows "$1" | wc -l)" -lt 3 ]; then echo "- $3: NO OUTPUT"; return; fi
  if diff -q <(rows "$1") <(rows "$2") >/dev/null; then echo "- $3: identical ($(rows "$1" | wc -l) rows)"; else echo "- $3: DIFFERENT ($(diff <(rows "$1") <(rows "$2") | grep -c '^[<>]') lines)"; fi; }
echo "# Sprint 3 suites, tree $(git rev-parse --short HEAD), $(date -u +%FT%TZ)"
run() { local name=$1; shift; node "$@" > "$O/$name.md" 2> "$O/$name.err" || echo "- $name: exit $?"; }
run episodes bench/sprint-3/episodes-study.ts val;            same "$O/episodes.md" $R/2026-12-30-sprint3-day1/episodes-validation.md "S3-2 episodes study (val)"
run arm-combined bench/sprint-3/arm-breakdown.ts combined;    same "$O/arm-combined.md" $R/2026-12-31-sprint3-day3/arm-breakdown-combined.md "S3-4 arm breakdown, combined"
run arm-occlusion bench/sprint-3/arm-breakdown.ts occlusion;  same "$O/arm-occlusion.md" $R/2026-12-31-sprint3-day3/arm-breakdown-occlusion.md "S3-4 arm breakdown, occlusion"
run view-sweep bench/sprint-3/view-sweep.ts;                  same "$O/view-sweep.md" $R/2026-12-31-sprint3-day3/view-sweep.md "S3-5 view sweep"
run occlusion bench/sprint-3/occlusion-study.ts;              same "$O/occlusion.md" $R/2026-12-31-sprint3-day4/occlusion-study.md "S3-6 / S3-7 occlusion study"
run noisy bench/sprint-3/noisy-investigation.ts;              same "$O/noisy.md" $R/2026-12-31-sprint3-day4/noisy-investigation.md "noisiest-set investigation"
run rep-dev bench/sprint-3/repeatability.ts dev;              same "$O/rep-dev.md" $R/2026-12-31-sprint3-day5/repeatability-dev.md "S3-8 repeatability (dev)"
run rep-val bench/sprint-3/repeatability.ts val;              same "$O/rep-val.md" $R/2026-12-31-sprint3-day5/repeatability-val.md "S3-8 repeatability (val)"
run baseline bench/sprint-3/baseline-session.ts;              same "$O/baseline.md" $R/2026-12-31-sprint3-day6/baseline-session.md "S3-9d baseline session"
run sampling bench/sprint-3/sampling-study.ts "$D/poses-gpu-full" "$S/map-all.tsv"
noM6() { grep '^|' "$1" | cut -d'|' -f1-9,11-; }
noM6 "$O/sampling.md" > "$O/sampling-a.md"; noM6 $R/2026-12-30-sprint3-sampling/sampling-study.md > "$O/sampling-b.md"; same "$O/sampling-a.md" "$O/sampling-b.md" "S3-11 sampling study (host-time column left out)"
OPTS='{"measurementEpisodes":true}' node bench/camera/eval-videos.ts "$D/poses-gpu-full" "$S/map-all.tsv" "$O/clips-on.md" $R/2026-12-20-drive-dataset/labels.tsv > /dev/null 2> "$O/clips-on.err"
cmp -s "$O/clips-on.json" "$S/clips-before.json" && echo "- S3-1 65 clips, switch on: identical to Sprint 1 ($(grep -o 'exact [0-9]*/36, total |count error| [0-9]*' "$O/clips-on.md"))" || echo "- S3-1 65 clips, switch on: DIFFERENT"
node bench/run-synthetic.ts --filter experimental-refined --tracker-opts '{"measurementEpisodes":true}' --name s3d7-on > /dev/null 2>&1; cp bench/out/s3d7-on.md "$O/synth-on.md"
diff -q <(grep '^| ALL' "$O/synth-on.md") <(grep '^| ALL' $R/2026-12-28-day7/V4-synthetic-patient.md) > /dev/null && echo "- S3-1 / G4 2,160 synthetic, switch on: ALL row identical" || echo "- S3-1 / G4 synthetic, switch on: DIFFERENT"
grep -m1 '^| Case\|^| Scenario\|^| Group' "$O/synth-on.md"; grep '^| ALL' "$O/synth-on.md"
echo done
