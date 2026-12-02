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
   const page=await context.newPage();page.on('pageerror',e=>errors.push(String(e)));
   await page.goto('http://127.0.0.1:4173/',{waitUntil:'networkidle'});
   const toggle=page.getByTestId('home-theme-toggle');
   await toggle.waitFor({timeout:30000});
   await page.screenshot({path:path.join(out,width+'-light-home.png')});
   for(const theme of ['light','dark']){
    if(theme==='dark'){await toggle.click();await page.waitForTimeout(350);await page.screenshot({path:path.join(out,width+'-dark-home.png')});}
    for(const tab of ['teacher','competition','library','planner']){
     await page.getByTestId('liquid-tab-'+tab).click();await page.waitForTimeout(450);
     await page.screenshot({path:path.join(out,width+'-'+theme+'-'+tab+'.png')});
    }
    await page.getByTestId('liquid-tab-index').click();await toggle.waitFor();
   }
   // Match the empty schedule in the approved visual reference, as well as the populated state.
   await page.evaluate(()=>{localStorage.setItem('preview.empty','1');localStorage.setItem('rafeeq.appearance','light');});
   await page.reload({waitUntil:'networkidle'});
   await toggle.waitFor({timeout:30000});
   await page.waitForTimeout(250);
   for(const theme of ['light','dark']){
    if(theme==='dark'){await toggle.click();await page.waitForTimeout(300);}
    await page.screenshot({path:path.join(out,width+'-'+theme+'-empty-home.png')});
    for(const id of ['teacher','competition','planner','library','schedule','statistics']){
      const tile=page.getByTestId('home-service-'+id);
      await tile.waitFor({state:'visible'});
      const box=await tile.boundingBox(),bar=await page.getByTestId('liquid-tab-bar').boundingBox();
      if(!box||!bar||box.y+box.height>bar.y+1)throw new Error('Service '+id+' is clipped in '+width+' '+theme+' empty home');
    }
   }
   await context.close();
  }
 }catch(e){errors.push(String(e));throw e;}
 finally{fs.writeFileSync(path.join(out,'browser-notes.txt'),'Browser-only source preview; synthetic tasks; no external requests; native Android verification still required.\n'+errors.join('\n'));await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;server.close();});
