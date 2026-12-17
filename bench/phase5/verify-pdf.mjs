// Run from the repository root with Node 24 and Poppler. No browser required.
import {execFileSync} from 'node:child_process';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import assert from 'node:assert/strict';
const folder=mkdtempSync(join(tmpdir(),'kynex-check-'));
try {
  const path=join(folder,'report.pdf');
  execFileSync(process.execPath,['--test','artifacts/web/src/lib/session-timeline.test.ts'],
    {env:{...process.env,KYNEX_TEST_PDF_PATH:path}});
  const text=execFileSync('pdftotext',['-layout',path,'-'],{encoding:'utf8'}).replace(/\s+/g,' ');
  for(const expected of ['Scheduled rest: 40.000 s','10:00:55.000-10:01:00.000','10:01:00.000-10:01:35.000',
    '10:00:11.000-10:00:12.000','10:01:41.000-10:01:42.000','Manual rep 1',
    '10:02:10.000-10:02:12.000 UTC | Exercise transition','Setup / positioning',
    '10:02:25.000-10:02:33.000 UTC | Paused','Minute 3','Final session save'])
    assert.ok(text.includes(expected),expected);
  console.log('Verified timeline in extracted PDF text');
} finally {rmSync(folder,{recursive:true,force:true});}
