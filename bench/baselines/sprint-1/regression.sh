set -u
# Compares the current tree with the frozen Sprint 1 baseline. Every line must say "identical" while new switches are off.
# Reference outputs live outside the repository (they come from private pose files); bench/baselines/sprint-1/SHA256SUMS fingerprints them.
B=${KYNEX_BASELINE:-C:/Users/kanch/kynex-lab/baselines/sprint-1-471ffd50}; S=$B/ref; O=${OUT:-$B/../sprint-1-check-$(date +%Y%m%d-%H%M%S)}; mkdir -p $O; L=bench/results/2026-12-20-drive-dataset/labels.tsv
cd "$(git rev-parse --show-toplevel)"
echo "# Regression against the Sprint 1 baseline (471ffd50), tree $(git rev-parse --short HEAD), $(date -u +%FT%TZ)"
node bench/camera/eval-videos.ts ${KYNEX_DATA:-C:/Users/kanch/kynex-lab/data}/poses-gpu-full $S/map-all.tsv $O/clips.md $L >/dev/null 2>&1
cmp -s $O/clips.json $S/clips-before.json && echo "- 65 real clips (patient setting): identical ($(grep -o 'exact [0-9]*/36, total |count error| [0-9]*' $O/clips.md))" || echo "- 65 real clips: DIFFERENT"
WR=2 node bench/camera/eval-videos.ts ${KYNEX_DATA:-C:/Users/kanch/kynex-lab/data}/poses-gpu-full $S/map-all.tsv $O/clips-wr.md $L >/dev/null 2>&1
cmp -s $O/clips-wr.json $S/clips-wr.json && echo "- 65 real clips (whole-rep check on): identical to da03898" || echo "- 65 clips WR: DIFFERENT"
node bench/camera/form-sweep.ts --json $O/form.json >/dev/null && cmp -s $O/form.json $S/form-before.json && echo "- form sweep (ROM/form): identical" || echo "- form sweep: DIFFERENT"
node bench/camera/gap-sweep.ts --json $O/gap.json >/dev/null && cmp -s $O/gap.json $S/gap-before.json && echo "- tracking-gap sweep: identical" || echo "- gap sweep: DIFFERENT"
WR=1 node bench/camera/gap-sweep.ts > $O/gap-wr.txt 2>&1; diff -q $O/gap-wr.txt bench/results/2026-12-29-whole-rep/gap-sweep-with-wr.txt >/dev/null && echo "- tracking-gap sweep with whole-rep check: identical" || echo "- gap sweep WR: differs (see gap-wr.txt)"
node bench/camera/occlusion-sweep.ts | diff -q - bench/results/2026-12-28-day5/C-occlusion.txt >/dev/null && echo "- occlusion sweep: identical" || echo "- occlusion: DIFFERENT"
node bench/camera/environment-matrix.ts | diff -q - bench/results/2026-12-28-day6/environment-matrix.txt >/dev/null && echo "- 120-condition matrix: identical" || echo "- matrix: DIFFERENT"
SWEEP_OPTS='{"wholeRepIdentity":true}' node bench/camera/environment-matrix.ts | diff -q - bench/results/2026-12-28-day6/environment-matrix.txt >/dev/null && echo "- 120-condition matrix, whole-rep on: identical" || echo "- matrix WR: DIFFERENT"
node bench/run-synthetic.ts --filter experimental-refined --name sync-synth >/dev/null 2>&1; diff -q <(grep "^| ALL" bench/out/sync-synth.md) <(grep "^| ALL" bench/results/2026-12-28-day7/V4-synthetic-patient.md) >/dev/null && echo "- 2,160 synthetic (patient): identical" || echo "- synthetic: DIFFERENT"
node bench/run-synthetic.ts --filter experimental-refined --whole-rep 1 --name sync-synth-wr >/dev/null 2>&1; diff -q <(grep "^| ALL" bench/out/sync-synth-wr.md) bench/results/2026-12-29-whole-rep/synthetic-all-row-with-wr.txt >/dev/null && echo "- 2,160 synthetic (whole-rep on): identical" || echo "- synthetic WR: compare manually: $(grep '^| ALL' bench/out/sync-synth-wr.md | cut -c1-120)"
C=$(EXERCISE=squat node bench/baselines/sprint-1/composites.ts | tail -2); [ "$(echo "$C" | head -1)" = '{"today":{"wrongM":196,"wrongRepsAll":1,"wrongRepsSwap":1,"wrongFaults":0,"reps":40,"disc":0,"discWrong":0},"WR":{"wrongM":196,"wrongRepsAll":0,"wrongRepsSwap":0,"wrongFaults":0,"reps":39,"disc":0,"discWrong":0}}' ] && echo "- composites (identity, 4 sets): identical" || echo "- composites: DIFFERENT: $C"; echo "$C" | tail -1 | grep -q 'none' && echo "- composites: lost (alone/background/reflection): none" || echo "- composites lost: DIFFERENT"
node bench/camera/locked-original.ts ${KYNEX_DATA:-C:/Users/kanch/kynex-lab/data}/poses-gpu-full $S/map-all.tsv $L $O/locked.json >/dev/null 2>&1; cmp -s $O/locked.json $S/locked.json && echo "- original engine on 65 clips: identical to da03898's original" || echo "- original engine on 65 clips: CHANGED (upstream lib/motion); see locked.json"
echo done
