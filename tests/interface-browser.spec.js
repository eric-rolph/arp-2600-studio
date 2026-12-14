import {test,expect} from '@playwright/test';

test.beforeEach(async({page})=>{
 await page.route('https://static.cloudflareinsights.com/beacon.min.js',r=>r.fulfill({status:200,contentType:'application/javascript',body:''}));
});

test('patch and tape imports open from the keyboard',async({page})=>{
 await page.goto('/');
 for(const id of ['import-patch','import-audio']){
  const chooser=page.waitForEvent('filechooser');await page.locator(`[data-file-for="${id}"]`).press('Enter');
  const file=await chooser;expect(await file.element().getAttribute('id')).toBe(id);await file.setFiles([]);
 }
});

test('desktop viewports render cleanly with zero console errors, no label overlap, and unclipped tape reels',async({page})=>{
 for(const viewport of [{width:1440,height:900},{width:1280,height:800}]){
  const pageErrors=[],consoleIssues=[];
  page.on('pageerror',e=>pageErrors.push(e.message));
  page.on('console',m=>{if(m.type()==='error'||m.type()==='warning')consoleIssues.push(`${m.type()}: ${m.text()}`);});
  await page.setViewportSize(viewport);
  await page.goto('/');
  const layout=await page.evaluate(()=>{
   const overlaps=[];
   for(const row of document.querySelectorAll('.faders')){
    const labels=[...row.querySelectorAll(':scope > .fader > span')].map(el=>({text:el.textContent.trim(),rect:el.getBoundingClientRect()}));
    for(let i=0;i<labels.length-1;i++){
     if(labels[i].rect.right>labels[i+1].rect.left+0.5)overlaps.push(`${labels[i].text} / ${labels[i+1].text}`);
    }
   }
   const reelsBox=document.querySelector('.reels').getBoundingClientRect();
   const canvasBox=document.querySelector('#reels').getBoundingClientRect();
   return {overflow:document.documentElement.scrollWidth-window.innerWidth,overlaps,reelsClipped:reelsBox.height+0.5<canvasBox.height};
  });
  expect(pageErrors).toEqual([]);
  expect(consoleIssues).toEqual([]);
  expect(layout.overflow).toBeLessThanOrEqual(0);
  expect(layout.overlaps).toEqual([]);
  expect(layout.reelsClipped).toBe(false);
  page.removeAllListeners('pageerror');
  page.removeAllListeners('console');
 }
});
