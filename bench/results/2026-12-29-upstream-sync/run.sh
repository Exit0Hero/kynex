set -u
S=C:/Users/kanch/AppData/Local/Temp/claude/s/036266782123/scratchpad; O=$S/sync-final; mkdir -p $O; L=bench/results/2026-12-20-drive-dataset/labels.tsv
cd /c/Users/kanch/kynex-lab/kynex-sync
echo "# Post-sync regression, final tree 7dca0e1e vs da03898, $(date -u +%FT%TZ)"
node bench/camera/eval-videos.ts ../data/poses-gpu-full $S/base/map-all.tsv $O/clips.md $L >/dev/null 2>&1
cmp -s $O/clips.json $S/dform2/clips-before.json && echo "- 65 real clips (patient setting): identical ($(grep -o 'exact [0-9]*/36, total |count error| [0-9]*' $O/clips.md))" || echo "- 65 real clips: DIFFERENT"
WR=2 node bench/camera/eval-videos.ts ../data/poses-gpu-full $S/base/map-all.tsv $O/clips-wr.md $L >/dev/null 2>&1
cmp -s $O/clips-wr.json $S/fr/clips-wr.json && echo "- 65 real clips (whole-rep check on): identical to da03898" || echo "- 65 clips WR: DIFFERENT"
node bench/camera/form-sweep.ts --json $O/form.json >/dev/null && cmp -s $O/form.json $S/dform2/form-before.json && echo "- form sweep (ROM/form): identical" || echo "- form sweep: DIFFERENT"
node bench/camera/gap-sweep.ts --json $O/gap.json >/dev/null && cmp -s $O/gap.json $S/dform2/gap-before.json && echo "- tracking-gap sweep: identical" || echo "- gap sweep: DIFFERENT"
WR=1 node bench/camera/gap-sweep.ts > $O/gap-wr.txt 2>&1; diff -q $O/gap-wr.txt bench/results/2026-12-29-whole-rep/gap-sweep-with-wr.txt >/dev/null && echo "- tracking-gap sweep with whole-rep check: identical" || echo "- gap sweep WR: differs (see gap-wr.txt)"
node bench/camera/occlusion-sweep.ts | diff -q - bench/results/2026-12-28-day5/C-occlusion.txt >/dev/null && echo "- occlusion sweep: identical" || echo "- occlusion: DIFFERENT"
node bench/camera/environment-matrix.ts | diff -q - bench/results/2026-12-28-day6/environment-matrix.txt >/dev/null && echo "- 120-condition matrix: identical" || echo "- matrix: DIFFERENT"
SWEEP_OPTS='{"wholeRepIdentity":true}' node bench/camera/environment-matrix.ts | diff -q - bench/results/2026-12-28-day6/environment-matrix.txt >/dev/null && echo "- 120-condition matrix, whole-rep on: identical" || echo "- matrix WR: DIFFERENT"
node bench/run-synthetic.ts --filter experimental-refined --name sync-synth >/dev/null 2>&1; diff -q <(grep "^| ALL" bench/out/sync-synth.md) <(grep "^| ALL" bench/results/2026-12-28-day7/V4-synthetic-patient.md) >/dev/null && echo "- 2,160 synthetic (patient): identical" || echo "- synthetic: DIFFERENT"
node bench/run-synthetic.ts --filter experimental-refined --whole-rep 1 --name sync-synth-wr >/dev/null 2>&1; diff -q <(grep "^| ALL" bench/out/sync-synth-wr.md) bench/results/2026-12-29-whole-rep/synthetic-all-row-with-wr.txt >/dev/null && echo "- 2,160 synthetic (whole-rep on): identical" || echo "- synthetic WR: compare manually: $(grep '^| ALL' bench/out/sync-synth-wr.md | cut -c1-120)"
EXERCISE=squat node $S/wr2-run.ts | tail -2 | sed 's/^/- composites: /'
node bench/camera/locked-original.ts ../data/poses-gpu-full $S/base/map-all.tsv $L $O/locked.json >/dev/null 2>&1; cmp -s $O/locked.json $S/fr/locked.json && echo "- original engine on 65 clips: identical to da03898's original" || echo "- original engine on 65 clips: CHANGED (upstream lib/motion); see locked.json"
echo done
