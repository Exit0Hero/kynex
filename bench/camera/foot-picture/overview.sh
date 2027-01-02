# Reads whole-session clips at 4 pictures a second, three at a time. bash overview.sh <ids...>
M=../data/mmfit; export PLAYWRIGHT_DIR=C:/Users/kanch/kynex-lab/tools CHROME="C:/Program Files/Google/Chrome/Application/chrome.exe"
for w in "$@"; do [ -s $M/clips/$w.mp4 ] && [ ! -s $M/overview/$w.foot.json ] || continue; printf "$w\tC:/Users/kanch/kynex-lab/data/mmfit/clips/$w.mp4" > $M/overview/$w.tsv; LIST=$M/overview/$w.tsv OUT=$M/overview FPS=4 node bench/camera/foot-picture/measure.mjs & done; wait
