async page => {
  const base='http://100.126.155.102:18765';
  const results=[];
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  const check=(condition,message)=>{if(!condition)throw new Error(message)};
  for(const v of ['v2','v3','v1']){
    await page.setViewportSize({width:1440,height:1000});
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.goto(`${base}/${v}/`);
    await page.waitForFunction(()=>document.body.dataset.phase==='idle');
    const overflow=()=>page.evaluate(()=>document.documentElement.scrollWidth>innerWidth);
    check(!await overflow(),`${v}: desktop overflow`);
    check(await page.locator('[data-rank]:visible').count()===0,`${v}: ranking visible before voting`);
    check(!/Demo Model [A-H]/.test(await page.locator('body').innerText()),`${v}: identity leaks in idle`);
    await page.locator('[data-action="language"]').click();
    await page.locator('[data-action="language"]').click();
    await page.screenshot({path:`output/playwright/${v}-desktop.png`});
    await page.locator('[data-action="start"]:visible').first().click();
    await page.waitForFunction(()=>document.body.dataset.phase==='battle');
    check(!/Demo Model [A-H]/.test(await page.locator('body').innerText()),`${v}: identity leaks during first battle`);
    await page.screenshot({path:`output/playwright/${v}-battle.png`});
    for(let i=0;i<7;i++){
      await page.locator(`button[data-vote="${i%2}"]:visible`).click();
      await page.waitForFunction(()=>document.body.dataset.phase==='reveal');
      check(await page.locator('button[data-vote="0"]').isDisabled(),`${v}: repeated vote possible`);
      if(i===0)await page.screenshot({path:`output/playwright/${v}-reveal.png`});
      const skip=page.locator('[data-action="skip"]:visible');
      if(await skip.count())await skip.first().click();
      await page.waitForFunction(expected=>document.body.dataset.phase===expected,i===6?'complete':'battle',{timeout:5000});
    }
    check(await page.locator('[data-rank]:visible').count()===8,`${v}: expected eight ranking rows`);
    check(/Demo Model [A-H]/.test(await page.locator('body').innerText()),`${v}: no champion identity`);
    await page.screenshot({path:`output/playwright/${v}-complete.png`,fullPage:true});
    await page.locator('[data-action="details"]:visible').first().click();
    check(await page.locator('dialog[open]').count()>0,`${v}: details not open`);
    await page.evaluate(()=>{
      window.__qaCopiedText=null;
      document.addEventListener('copy',()=>{window.__qaCopiedText=document.activeElement?.value || window.getSelection()?.toString() || '';},{once:true});
    });
    await page.locator('dialog[open] [data-action="copy"]').click();
    const copiedExactly=await page.evaluate(()=>window.__qaCopiedText===Peli.prompt);
    check(copiedExactly,`${v}: copy did not select the canonical cycling prompt`);
    await page.keyboard.press('Escape');
    check(await page.locator('dialog[open]').count()===0,`${v}: Escape did not close details`);
    await page.locator('[data-action="language"]').click();
    await page.screenshot({path:`output/playwright/${v}-english.png`});
    await page.setViewportSize({width:390,height:844});
    await page.waitForFunction(()=>document.documentElement.scrollWidth<=innerWidth,null,{timeout:3000});
    check(!await overflow(),`${v}: mobile completion overflow`);
    await page.locator('[data-action="start"]:visible').first().click();
    check(!await overflow(),`${v}: mobile battle overflow`);
    await page.screenshot({path:`output/playwright/${v}-mobile.png`,fullPage:true});
    await page.reload();
    await page.waitForFunction(()=>document.body.dataset.phase==='idle');
    check(await page.locator('[data-rank]:visible').count()===0,`${v}: reload unlocks ranking`);
    results.push({variant:v,desktop:true,mobile:true,completedVotes:7,rankingRows:8,details:true,copyClicked:true,replay:true,bilingual:true,errors:[...errors]});
  }
  check(errors.length===0,errors.join(';'));
  return results;
}
