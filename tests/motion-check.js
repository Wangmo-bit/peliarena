async page => {
  const results=[];
  await page.setViewportSize({width:1440,height:1000});
  for(const v of ['v1','v2','v3']){
    await page.emulateMedia({reducedMotion:'no-preference'});
    await page.goto(`http://100.126.155.102:18765/${v}/`);
    await page.waitForFunction(()=>document.body.dataset.phase==='idle');
    await page.locator('[data-action="start"]:visible').first().click();
    await page.waitForFunction(()=>document.body.dataset.phase==='battle');
    const leg=page.locator('button[data-vote="0"] [data-peli-leg]').first();
    const wheel=page.locator('button[data-vote="0"] [data-peli-spokes]').first();
    const d1=await leg.evaluate(e=>getComputedStyle(e).d);
    const w1=await wheel.evaluate(e=>getComputedStyle(e).transform);
    await page.waitForTimeout(260);
    const d2=await leg.evaluate(e=>getComputedStyle(e).d);
    const w2=await wheel.evaluate(e=>getComputedStyle(e).transform);
    if(d1===d2||w1===w2)throw Error(`${v}: static cycling artwork`);
    await page.locator('button[data-vote="0"]:visible').click();
    await page.waitForFunction(()=>document.body.dataset.phase==='reveal');
    await page.waitForTimeout(360);
    await page.screenshot({path:`output/playwright/${v}-defeat-motion.png`});
    const visible=await page.locator('body').innerText();
    if(!/Demo Model [A-H]/.test(visible))throw Error(`${v}: loser not revealed during effect`);
    await page.waitForFunction(()=>document.body.dataset.phase==='battle',{timeout:5000});
    await page.emulateMedia({reducedMotion:'reduce'});
    const stopped=await page.locator('button[data-vote="0"] [data-peli-leg],button[data-vote="0"] [data-peli-spokes]').evaluateAll(es=>es.every(e=>getComputedStyle(e).animationName==='none'));
    if(!stopped)throw Error(`${v}: reduce does not stop cycling`);
    results.push({variant:v,pedaling:true,wheelRotation:true,loserRevealedDuringEffect:true,autoAdvances:true,reducedMotionStopsCycling:true});
  }
  return results;
}
