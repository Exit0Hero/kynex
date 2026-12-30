#!/usr/bin/env bash
# Sprint 2 Day 7 (criteria bench/results/2026-12-30-sprint2-day7/CRITERIA.md, run 2): re-runs every Sprint 2 suite on the
# current tree and compares its data rows with the committed Day 1-6 result. Prints one line per suite.
#   bash bench/sprint-2/day7-suites.sh [out-dir]
set -u
cd "$(git rev-parse --show-toplevel)"
R=bench/results; O=${1:-$R/2026-12-30-sprint2-day7/suites}; mkdir -p $O
rows() { grep '^| ' "$1" | grep -v '^| Row\|^|---' ; }
same() { if diff -q <(rows "$1") <(rows "$2") >/dev/null; then echo "- $3: identical"; else echo "- $3: DIFFERENT ($(diff <(rows "$1") <(rows "$2") | grep -c '^[<>]') lines)"; fi; }
syn() { local name=$1; shift; node bench/run-synthetic.ts --filter experimental-refined --seeds 101-108 --name d7-$name "$@" >/dev/null 2>&1; cp bench/out/d7-$name.md $O/$name.md; }
A=$R/2026-12-30-sprint2-day4; A2=$A/attempt-2
# Left/right (Day 4): swap sets and no-swap controls, LR off and on.
syn s1-off --exercise squat,shoulder-abduction --perturb swaps --fps 15,30;                        same $O/s1-off.md $A/s1-off.md "swap set S1 (arms), LR off"
syn s1-on --exercise squat,shoulder-abduction --perturb swaps --fps 15,30 --swap-restore 1;        same $O/s1-on.md $A2/s1-on.md "swap set S1 (arms), LR on"
for s in alternating left; do
  syn s3-$s-off --exercise shoulder-abduction --perturb swaps --fps 15,24,30,60 --sides $s;                    same $O/s3-$s-off.md $A2/s3-$s-off.md "S3 arms $s, LR off"
  syn s3-$s-on --exercise shoulder-abduction --perturb swaps --fps 15,24,30,60 --sides $s --swap-restore 1;    same $O/s3-$s-on.md $A2/s3-$s-on.md "S3 arms $s, LR on"
  syn legs-$s-off --exercise marching --perturb leg-swaps --fps 15,24,30,60 --sides $s;                        same $O/legs-$s-off.md $A/legs-$s-off.md "legs $s, LR off"
  syn legs-$s-on --exercise marching --perturb leg-swaps --fps 15,24,30,60 --sides $s --swap-restore 1;        same $O/legs-$s-on.md $A2/legs-$s-on.md "legs $s, LR on"
  syn noswap-$s-on --exercise marching --fps 15,30 --sides $s --swap-restore 1;                                same $O/noswap-$s-on.md $A2/noswap-$s-on.md "marching without swaps $s, LR on"
done
syn s4-off --exercise shoulder-abduction --fps 15,30;                  same $O/s4-off.md $A2/s4-off.md "S4 arms without swaps, LR off"
syn s4-on --exercise shoulder-abduction --fps 15,30 --swap-restore 1;  same $O/s4-on.md $A2/s4-on.md "S4 arms without swaps, LR on"
# Identity (Days 1-3).
node bench/sprint-2/contamination-baseline.ts --json $O/contamination.json > $O/contamination.md 2>/dev/null; same $O/contamination.md $R/2026-12-30-sprint2-day1/contamination-baseline.md "contamination on composites (patients / WR)"
node bench/sprint-2/identity-scorecard.ts ANCHOR=1 ANCHOR_AXIS=sideways --out $O/scorecard >/dev/null 2>&1; f=$(ls $O/scorecard/*.md 2>/dev/null | head -1); [ -n "$f" ] && same $f $R/2026-12-30-sprint2-day2/scorecard-anchor-2.md "identity scorecard, IA (attempt 2)" || echo "- identity scorecard: no output"
# Interruptions (Day 5).
node bench/sprint-2/injected-losses.ts WR=2 --out $O/injected >/dev/null 2>&1; f=$(ls $O/injected/*.md 2>/dev/null | head -1); [ -n "$f" ] && same $f $R/2026-12-30-sprint2-day5/injected-baseline-wr.md "injected losses on 65 clips, WR" || echo "- injected losses: no output"
for v in off wholeRepIdentity reacquiredReference; do
  if [ $v = off ]; then node bench/camera/gap-sweep.ts > $O/gap-$v.txt 2>&1; else SWEEP_OPTS="{\"$v\":true}" node bench/camera/gap-sweep.ts > $O/gap-$v.txt 2>&1; fi
  diff -q $O/gap-$v.txt $R/2026-12-30-sprint2-day5/gap-$v.txt >/dev/null && echo "- gap sweep $v: identical" || echo "- gap sweep $v: DIFFERENT"
done
SWEEP_OPTS='{"wholeRepIdentity":true,"reacquiredReference":true}' node bench/camera/gap-sweep.ts > $O/gap-wr-rr.txt 2>&1; diff -q $O/gap-wr-rr.txt $R/2026-12-30-sprint2-day5/gap-wholeRep-plus-RR.txt >/dev/null && echo "- gap sweep WR+RR: identical" || echo "- gap sweep WR+RR: DIFFERENT"
node bench/sprint-2/interruption-matrix.ts --out $O/matrix >/dev/null 2>&1; f=$(ls $O/matrix/*.md 2>/dev/null | head -1); [ -n "$f" ] && same $f $R/2026-12-30-sprint2-day5/interruption-matrix.md "interruption matrix, 16 combinations" || echo "- interruption matrix: no output"
# Measurement (Day 6).
node bench/sprint-2/assessment-study.ts > $O/assessment-study.txt 2>&1; diff -q $O/assessment-study.txt $R/2026-12-30-sprint2-day6/assessment-study.txt >/dev/null && echo "- assessment study: identical" || echo "- assessment study: DIFFERENT"
node bench/sprint-2/h11-reference.ts > $O/h11-off.txt 2>&1; diff -q $O/h11-off.txt $R/2026-12-30-sprint2-day6/h11-off.txt >/dev/null && echo "- H11 measurement, off: identical" || echo "- H11 off: DIFFERENT"
SWEEP_OPTS='{"reacquiredReference":true}' node bench/sprint-2/h11-reference.ts > $O/h11-rr.txt 2>&1; diff -q $O/h11-rr.txt $R/2026-12-30-sprint2-day6/h11-rr.txt >/dev/null && echo "- H11 measurement, RR: identical" || echo "- H11 RR: DIFFERENT"
echo done
