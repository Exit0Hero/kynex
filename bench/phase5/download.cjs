// Node 24, Playwright Chromium and Poppler. Run from the repository root.
const { chromium } = require('playwright');
const { stripTypeScriptTypes } = require('node:module');
const { readFileSync, mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { execFileSync } = require('node:child_process');
const assert = require('node:assert/strict');
const source = name => readFileSync('artifacts/web/src/lib/'+name+'.ts','utf8');
const fixture=source('session-timeline.test').split("const base=")[1].split('function fixture')[0];
const script=stripTypeScriptTypes('const base='+fixture);
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH || undefined});
 const dir=mkdtempSync(join(tmpdir(),'kynex-pdf-'));
 try{
   const page=await browser.newPage({viewport:{width:390,height:844},acceptDownloads:true});
   await page.route('https://kynex.test/**',route=>{
     const path=new URL(route.request().url()).pathname;
     if(path==='/')return route.fulfill({contentType:'text/html',body:`<button>Download session PDF</button><script type=module>
       import {SessionTimelineRecorder,readSessionTimeline} from './session-timeline.ts';
       import {downloadSessionPdf} from './session-pdf.ts';
       ${script}
       if(!readSessionTimeline(report.id)){
         const rec=new SessionTimelineRecorder(report.id,base);
         for(const [at,phase] of [[0,'starting'],[2000,'setup'],[10000,'exercise'],[55000,'rest'],[95000,'setup'],[100000,'exercise'],[130000,'transition'],[132000,'setup'],[135000,'exercise'],[145000,'paused'],[153000,'tracking-unavailable'],[156000,'exercise'],[170000,'feedback'],[178000,'finishing']])
           rec.mark(phase,at<132000?'Squat':'Manual exercise',base+at);
         rec.event('Manual exercise','Manual rep 1',base+140000);
         rec.bind('camera-result','Squat',base+10000);rec.finish(base+180000);
       }
       document.querySelector('button').onclick=()=>downloadSessionPdf(report,readSessionTimeline(report.id));
       document.body.dataset.ready='1';
     </script>`});
     if(!['/session-timeline.ts','/session-pdf.ts'].includes(path))return route.abort();
     return route.fulfill({contentType:'text/javascript',body:stripTypeScriptTypes(source(path.slice(1,-3)))});
   });
   page.on('pageerror',e=>console.error(e.message));
   await page.goto('https://kynex.test/');
   await page.waitForSelector('body[data-ready]',{timeout:5000});
   await page.reload();
   await page.waitForSelector('body[data-ready]',{timeout:5000});
   const [download]=await Promise.all([page.waitForEvent('download',{timeout:5000}),page.getByRole('button').click()]);
   assert.equal(download.suggestedFilename(),'Kynex-session-2026-12-17.pdf');
   const pdf=join(dir,'session.pdf');await download.saveAs(pdf);
   const raw=execFileSync('pdftotext',['-layout',pdf,'-'],{encoding:'utf8'});
   const content=raw.replace(/\s+/g,' ');
   for(const part of ['10:00:55.000-10:01:00.000','10:01:00.000-10:01:35.000','10:00:11.000-10:00:12.000',
      '10:01:41.000-10:01:42.000','Manual rep 1','Exercise transition','Scheduled rest','Setup / positioning','Paused','Tracking unavailable','Minute 3','Final session save'])
      assert.ok(content.includes(part),part);
   console.log('PASS',download.suggestedFilename(),raw.split('\f').length-1,'pages');
 }finally{await browser.close();rmSync(dir,{recursive:true,force:true});}
})().catch(err=>{console.error(err);process.exitCode=1});
