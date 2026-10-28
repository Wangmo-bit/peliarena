async page=>{
 const base='http://100.126.155.102:18765/docs/design/svg-fit/index.html';
 await page.emulateMedia({reducedMotion:'no-preference'});
 await page.setViewportSize({width:1440,height:1100});await page.goto(base);
 await page.waitForFunction(()=>[...document.querySelectorAll('.slot img')].every(i=>i.complete&&i.naturalWidth));
 const alpha=await page.locator('.slot img').evaluateAll(es=>es.map(im=>{let c=document.createElement('canvas');c.width=c.height=240;let x=c.getContext('2d');x.drawImage(im,0,0,240,240);return {file:im.getAttribute('src'),cornerAlpha:x.getImageData(0,0,1,1).data[3]}}));
 const one=await page.locator('#imgL').screenshot();await page.waitForTimeout(230);const two=await page.locator('#imgL').screenshot();const moves=!one.equals(two);if(!moves)throw Error('Embedded SVG does not visibly animate');
 const rect=()=>page.locator('#imgL').evaluate(el=>{const r=el.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,src:el.getAttribute('src')}});
 const before=await rect();const oldRight=await page.locator('#imgR').getAttribute('src');await page.locator('#pickL').click();await page.waitForFunction(()=>!document.querySelector('#pickL').disabled);const after=await rect();
 if(JSON.stringify(before)!==JSON.stringify(after))throw Error('Winner moved or reloaded');
 const automatic=(await page.locator('#imgR').getAttribute('src'))!==oldRight;if(!automatic)throw Error('No automatic replacement');
 const sizes=[];
 for(const device of ['desktop','mobile']){
   await page.setViewportSize(device==='desktop'?{width:1440,height:1100}:{width:390,height:1100});
   await page.locator(`#deviceSeg [data-device="${device}"]`).click();
   for(const bg of ['solid','minimal','detail']){
     await page.locator(`#bgSeg [data-bg="${bg}"]`).click();await page.waitForTimeout(180);
     await page.locator('#frame').screenshot({path:`output/svg-fit/${device}-${bg}.png`});
     sizes.push({device,bg,overflow:await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),left:await page.locator('#imgL').boundingBox(),right:await page.locator('#imgR').boundingBox()});
   }
 }
 return {visibleAnimation:moves,alpha,winnerUnchanged:true,automaticReplacement:automatic,sizes};
}
