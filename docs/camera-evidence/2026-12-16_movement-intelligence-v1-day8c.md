# Day 8C — exercise-specific measurement evidence (experimental candidate)

Parent: 8b1bdd48cdf4a09dae9b25efe4d8ca9d13883862, validated Day 8B.
Day 8B retained 178/179 selected knee observations with one possible
angular jump withheld and recovery. 652/720 frames delivered, no errors.
Cold-start delivery varies between repeat runs, not a resolved performance fix.

Every one of the 25 current exercise IDs has an explicit research profile.
Seven have a primary projected joint-angle proxy; five have supporting
projections only; thirteen explicitly lack a suitable primary or supporting
measurement in this layer. The registry is checked against actual exercise
definitions. No exercise prescription, patient counting, form feedback,
care plan or camera view instruction is changed.

Profiles select existing Day 8B channels and their point triplets. Each
independent context requires at least 50% accepted samples and a consecutive
segment of at least three samples. Unassigned delivered frames are shown
separately. No pooled side/context coverage; no inferred missing landmarks.
Only the three previously defined experimental excursion gates remain
enabled, and only when profile coverage is adequate. These are not reps.
Squat and elbow curl research side-view profiles do not alter their
patient exercise front-view requirement. Unsupported/diagonal views,
mixed exercises, and insufficient evidence are explicitly withheld.
No new thresholds for clinical ROM, tempo, correctness or phase completion.
No dependencies, model changes, original engine or patient UI changes.

Upstream main divergence reviewed, no unreviewed merge. Fork main's
regional-depth study found no evidence-supported 3D withholding fix.
Acceptance: full pnpm check, exact 288 parent replay identity, same 12
local clips and all Day 8B smoke checks. Relative delivery >=90% Day 8B.
All four side-view squat clips need adequate knee primary-proxy evidence;
all front/diagonal clips must withhold these side-view profiles. Profile
counts must reconcile with the same frame set's Day 8B summaries.
No clinical or broader exercise accuracy claim; 12-clip benchmark is squat
only. Other exercise profiles require independent real-video validation.
