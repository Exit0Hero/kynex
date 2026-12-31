# Sprint 3C result and updated scorecard (31 Dec 2026)

**All of it is SIMULATED.** It is off for everyone and has no app switch. Two attempts were used, so 3C is closed: rules
that failed twice stay failed. The original Sprint 3 results are unchanged.

| Row | Block 1 (attempt 1) | Block 2 (attempt 2, final) | Verdict |
|---|---|---|---|
| 3C-1 still person, false movements per 10 min (limit 1) | squat 0.30, arm **2.05**, marching 0.75, unseen sets **2.48** | 0.57, 0.14, 0.09, unseen 0.60 | **pass** |
| 3C-2 resting limb (limit 1) | arm 0.46, marching 0.33 | 0.07, 0.22 | **pass** |
| 3C-3 detection kept | 98.9 % found; 10-degree squat **86.5 %** | 99.0 % found; 10-degree squat **89.8 %** (limit 90) | **FAIL twice, closed** |
| 3C-4 noisy and hidden views, beyond band (limit 5 %) | squat 3.7, arm 4.5, marching **7.9** | 1.8, 1.2, marching **5.9** | **FAIL twice for marching, closed** |
| 3C-5 repeatability | false change 2.7 / 0 / 0 %; too often "not sure": arm **7.9**, marching **8.7** | 2.0 / 0 / 0 %; arm **7.9** (limit 5.8), marching **7.8** (limit 4.6) | **FAIL twice, closed** |
| 3C-6a error breakdown | pass | largest gap 2.3 points (limit 5) | **pass** |
| 3C-6b arm raise accuracy, 95th percentile (limit 7.5) | 15 fps **7.73**, 30 fps 5.40 | 5.29, 4.46 | **pass** |
| 3C-7 nothing else changes | | G1 and G2 identical; 65 clips and 2,160 sequences identical with the switch on; added time 0.39 ms per frame on the laptop (limit 0.5; it was 0.003 before 3C) | **pass** on the laptop; phone PENDING |

Known cost of attempt 2: 20-degree marches are found in 55 % of cases (77 % in attempt 1; reported, no limit was set).
After block 2 was run, two shared functions moved to their own file to fix a load-order crash. Output on three development
parts is byte-identical.

## Engineering GO / NO-GO (simulated; the original verdict stays on record)
| Item | Sprint 3 | With 3C | Why |
|---|---|---|---|
| S3-2b still arm | NO-GO | GO | 0.14 per 10 min |
| S3-4a breakdown | NO-GO | GO for the new method | hidden joints cause over 90 % of the arm error |
| S3-6 noisy views | NO-GO | GO squat and arm raise; NO-GO marching | 1.8 / 1.2 / 5.9 % |
| S3-8b false change | NO-GO | GO for false change; NO-GO for how often it says "not sure" | see 3C-5 |
| Live camera benefit | none | **none** | nothing here runs in the live app |
| Patients | NO-GO | **NO-GO** | no goniometer, no real-person study |
