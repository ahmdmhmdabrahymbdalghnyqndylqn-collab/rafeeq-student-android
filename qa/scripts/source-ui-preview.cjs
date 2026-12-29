// Browser preview of real app components; no production APK or database access.
const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const root=path.resolve(process.argv[2]),out=path.resolve(process.argv[3]);
fs.mkdirSync(out,{recursive:true});
const mime={'.js':'text/javascript','.css':'text/css','.html':'text/html','.png':'image/png','.svg':'image/svg+xml','.ttf':'font/ttf','.woff2':'font/woff2','.json':'application/json'};
const server=http.createServer((req,res)=>{
 const name=path.resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));
 if(name!==root&&!name.startsWith(root+path.sep)){res.writeHead(403);return res.end();}
 let file=fs.existsSync(name)&&fs.statSync(name).isFile()?name:path.join(root,'index.html');
 res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');
 fs.createReadStream(file).on('error',()=>{res.statusCode=404;res.end();}).pipe(res);
});
(async()=>{
 await new Promise(resolve=>server.listen(4173,'127.0.0.1',resolve));
 const browser=await chromium.launch({headless:true});
 const errors=[];
 try{
  for(const [width,height] of [[390,844],[360,740]]){
   const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:2,locale:'ar-JO',isMobile:true,hasTouch:true});
   await context.route('**/*',route=>{const url=route.request().url();return url.startsWith('http://127.0.0.1:4173/')||url.startsWith('data:')?route.continue():route.abort();});
   const page=await context.newPage();page.on('pageerror',e=>errors.push(width+' page error: '+String(e)));
   page.on('console',m=>{if(m.type()==='error')errors.push(width+' console: '+m.text());});
   page.on('requestfailed',r=>{if(r.url().startsWith('http://127.0.0.1:4173/'))errors.push(width+' local request failure: '+r.url()+' '+r.failure()?.errorText);});
   await page.goto('http://127.0.0.1:4173/',{waitUntil:'networkidle'});
   const toggle=page.getByTestId('home-theme-toggle');
   try{await toggle.waitFor({timeout:30000});}catch(e){
    errors.push('Initial preview URL: '+page.url());
    errors.push('Initial visible page: '+(await page.locator('body').innerText().catch(()=>'' )).slice(0,2500));
    await page.screenshot({path:path.join(out,width+'-initial-failure.png')}).catch(()=>{});
    throw e;
   }
   await page.screenshot({path:path.join(out,width+'-light-home.png')});
   for(const theme of ['light','dark']){
    if(theme==='dark'){await toggle.click();await page.waitForTimeout(350);await page.screenshot({path:path.join(out,width+'-dark-home.png')});}
    for(const tab of ['teacher','competition','library','planner']){
     await page.getByTestId('liquid-tab-'+tab).click();
     if(tab==='teacher'){
      const composer=page.getByTestId('teacher-composer-bar');
      await composer.waitFor();
      const bar=await composer.boundingBox();
      for(const label of ['امتحان قصير','امتحان طويل']){
       const exam=page.getByText(label,{exact:true});
       await exam.waitFor();
       const box=await exam.boundingBox();
       if(!box||!bar||box.y+box.height>bar.y)throw new Error('Exam action behind composer at '+width+' '+theme);
      }
     }
     await page.waitForTimeout(1200);
     await page.screenshot({path:path.join(out,width+'-'+theme+'-'+tab+'.png')});
    }
    await page.getByTestId('liquid-tab-index').click();await toggle.waitFor();
   }
   await context.close();
   // Start a completely fresh isolated browser session at the root URL.
   // Reloading the existing tab after navigation can restore a non-home route.
   const empty=await browser.newContext({viewport:{width,height},deviceScaleFactor:2,locale:'ar-JO',isMobile:true,hasTouch:true});
   await empty.route('**/*',route=>{const url=route.request().url();return url.startsWith('http://127.0.0.1:4173/')||url.startsWith('data:')?route.continue():route.abort();});
   await empty.addInitScript(()=>{localStorage.setItem('preview.empty','1');localStorage.setItem('rafeeq.appearance','light');});
   const emptyPage=await empty.newPage();
   emptyPage.on('pageerror',e=>errors.push('empty '+width+': '+String(e)));
   emptyPage.on('console',m=>{if(m.type()==='error')errors.push('empty console '+width+': '+m.text());});
   try{
    await emptyPage.goto('http://127.0.0.1:4173/',{waitUntil:'networkidle'});
    const emptyToggle=emptyPage.getByTestId('home-theme-toggle');
    await emptyToggle.waitFor({timeout:30000});
    await emptyPage.getByTestId('liquid-tab-index').waitFor({state:'visible'});
    await emptyPage.waitForTimeout(350);
    for(const theme of ['light','dark']){
     if(theme==='dark'){await emptyToggle.click();await emptyPage.waitForTimeout(300);}
     await emptyPage.screenshot({path:path.join(out,width+'-'+theme+'-empty-home.png')});
     const serviceBoxes=[];
     for(const id of ['competition','planner','library','statistics','teacher']){
      const tile=emptyPage.getByTestId('home-service-'+id);
      await tile.waitFor({state:'visible',timeout:10000});
      const box=await tile.boundingBox(),bar=await emptyPage.getByTestId('liquid-tab-bar').boundingBox();
      if(!box||!bar||box.y+box.height>bar.y+1||box.x< -1||box.x+box.width>width+1)throw new Error('Service '+id+' is clipped in '+width+' '+theme+' empty home');
      if(id==='teacher'){
       if(box.width<width*0.70||serviceBoxes.some(b=>b.y+b.height>box.y+1))throw new Error('Tutor row overlaps shortcuts or is too narrow');
      }else serviceBoxes.push({id,...box});
     }
     // The approved reference has exactly two rows of two service tiles.
     const rows=[];
     for(const box of serviceBoxes.sort((a,b)=>a.y-b.y)){const row=rows.find(r=>Math.abs(r[0].y-box.y)<4);if(row)row.push(box);else rows.push([box]);}
     if(rows.length!==2||rows.some(row=>row.length!==2))throw new Error('Expected 2 × 2 service grid at '+width+' '+theme);
     for(const row of rows){row.sort((a,b)=>a.x-b.x);for(let i=1;i<row.length;i++)if(row[i-1].x+row[i-1].width>row[i].x+1)throw new Error('Overlapping service cards at '+width+' '+theme);}
     const hero=await emptyPage.getByTestId('hero-artwork').boundingBox();
     if(!hero||Math.abs(hero.x+hero.width/2-width/2)>10||hero.y+hero.height>rows[0][0].y)throw new Error('Hero must remain centered above the service grid at '+width+' '+theme);
     console.log('Visual geometry passed: '+width+' '+theme+' — centered hero, four shortcuts and separate tutor row.');
    }
   }catch(e){
    errors.push('Failed empty preview URL: '+emptyPage.url());
    errors.push('Visible page: '+(await emptyPage.locator('body').innerText().catch(()=>'' )).slice(0,1500));
    await emptyPage.screenshot({path:path.join(out,width+'-empty-failure.png')}).catch(()=>{});
    throw e;
   }finally{await empty.close();}
  }
 }catch(e){errors.push(String(e));throw e;}
 finally{fs.writeFileSync(path.join(out,'browser-notes.txt'),'Browser-only source preview; synthetic tasks; no external requests; native Android verification still required.\n'+errors.join('\n'));await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;server.close();});
