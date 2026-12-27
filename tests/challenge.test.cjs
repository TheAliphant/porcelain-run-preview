// Browser regression suite: run with Node >=20, puppeteer, and a local Chrome.
// No requests to the live game, purchases, or external services are allowed.
const {test,before,after} = require('node:test');
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const {readFile} = require('node:fs/promises');
const http = require('node:http');
const path = require('node:path');
const puppeteer = require('puppeteer');

const root = process.env.GAME_ROOT || path.resolve(__dirname,'..');
const fixture = {
 '2026-12-25':[15,'0b2d2361e55084fef3aff3cf1aa6792433bbe7b6b41710cddec606e17408eb83'],
 '2026-12-26':[15,'398aea12b6a5afa89b22e55848c16a342d5998168e1026cc3e5db61711cb52a6'],
 '2026-12-27':[16,'2c271c41001d78dae63b280f1d6d3c33493442fd7ded67bdea0392b1a42a0a6f'],
 '2024-02-29':[15,'a16ea808429968ffbcd8979218b082ffbcf9f3d2e1a14dc5a67b196e9fa4d3d1'],
};
const live='https://thealiphant.github.io/porcelain-run-preview/';
const product='https://tindeth.gumroad.com/l/porcelain-run-paper-edition';
const dailyCampaign='porcelain_run_daily', paperCampaign='porcelain_run_paper';
const folder='/porcelain-run-preview/';
let browser,server,origin,base;
before(async()=>{
 server=http.createServer(async(req,res)=>{
  const pathname=new URL(req.url,'http://localhost').pathname;
  const file=pathname===folder||pathname===folder+'index.html'?'index.html':pathname===folder+'starter.html'?'starter.html':null;
  if(!file){res.writeHead(404);res.end();return;}
  res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});
  res.end(await readFile(path.join(root,file)));
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 origin='http://127.0.0.1:'+server.address().port;
 base=origin+folder;
 browser=await puppeteer.launch({headless:true, ...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{}),args:['--disable-dev-shm-usage','--no-first-run','--no-default-browser-check']});
 console.log('Browser:',await browser.version(),'| source:',root);
});
after(async()=>{if(browser)await browser.close();if(server)await new Promise(resolve=>server.close(resolve));});
async function pageFor(t,{now='2026-12-27T12:00:00Z',zone='UTC',clipboard='reject',nativeShare='absent'}={}){
 const page=await browser.newPage();
 t.after(()=>page.close());
 page.setDefaultTimeout(4000);
 const external=[], errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.setRequestInterception(true);
 page.on('request',req=>{
  if(new URL(req.url()).origin===origin)req.continue();
  else {external.push(req.url());req.abort();}
 });
 await page.emulateTimezone(zone);
 await page.evaluateOnNewDocument(({now,clipboard,nativeShare})=>{
  const RealDate=Date, ms=RealDate.parse(now);
  // Freeze the wall clock, not explicit date construction or ISO parsing.
  class FixedDate extends RealDate {
   constructor(...args){super(...(args.length?args:[ms]));}
   static now(){return ms;}
  }
  window.Date=FixedDate;
  window.copiedResults=[];
  window.nativeShares=[];
  Object.defineProperty(navigator,'share',{configurable:true,value:nativeShare==='absent'?undefined:async payload=>{
   window.nativeShares.push(payload);
   if(nativeShare==='cancel')throw new DOMException('Cancelled','AbortError');
   if(nativeShare==='reject')throw new Error('Share unavailable');
  }});
  Object.defineProperty(navigator,'clipboard',{configurable:true,value:{
   async writeText(value){if(clipboard==='reject')throw new Error('Clipboard denied');window.copiedResults.push(value);}
  }});
 },{now,clipboard,nativeShare});
 t.after(()=>{assert.deepEqual(errors,[],'no page script errors');assert.deepEqual(external,[],'no external requests');});
 return page;
}
async function board(page,id){
 const result=await page.evaluate(()=>({
  id:p.id,grid:p.grid,par:p.par,date:document.getElementById('date').textContent,
  parText:document.getElementById('par').textContent,board:document.getElementById('text-board').textContent,
  lead:document.querySelector('.lead').textContent,
 }));
 const [par,hash]=fixture[id];
 assert.equal(result.id,id);
 assert.equal(result.date,id);
 assert.equal(result.par,par);
 assert.equal(result.parText,'Intact par '+par);
 assert.equal(createHash('sha256').update(JSON.stringify(result.grid)).digest('hex'),hash);
 assert.match(result.board,/Six rows of six columns/);
 return result;
}
async function solveBoard(page){
 const moves=await page.evaluate(()=>solve(p.grid,0));
 for(const move of moves)await page.click('[data-move="'+move+'"]');
 assert.equal(await page.$eval('#board',e=>e.dataset.result),'delivered');
 assert.equal(await page.$eval('#after-solve',e=>e.hidden),false);
 assert.equal(await page.$eval('#condition',e=>e.textContent),'INTACT');
 return moves.length;
}
function params(url){
 const pairs=[...new URL(url).searchParams];
 assert.equal(new Set(pairs.map(([key])=>key)).size,pairs.length,'no duplicate attribution parameters');
 return Object.fromEntries(pairs);
}
function assertProduct(url,source,medium,content){
 const u=new URL(url);
 assert.equal(u.origin+u.pathname,product);
 assert.equal(u.hash,'');
 assert.deepEqual(params(url),{utm_source:source,utm_medium:medium,utm_campaign:paperCampaign,...(content?{utm_content:content}:{})});
}
function campaign(source,medium='referral',name=dailyCampaign){return {utm_source:source,utm_medium:medium,utm_campaign:name};}
async function gameLinks(page){
 return page.evaluate(()=>{
  const a=[...document.querySelectorAll('a')];
  return {
   paid:a.filter(x=>x.href.startsWith('https://tindeth.gumroad.com/l/porcelain-run-paper-edition?')).map(x=>({href:x.href,target:x.target,rel:x.rel})),
   sample:a.find(x=>new URL(x.href).pathname.endsWith('/starter.html')).href,
  };
 });
}
async function assertGameLinks(page,source,medium,sampleCampaign){
 const links=await gameLinks(page);
 assert.equal(links.paid.length,2);
 links.paid.forEach((a,i)=>{
  assertProduct(a.href,source,medium,i===0?'after_solve':'game_footer');
  assert.equal(a.target,'_blank');assert.equal(a.rel,'noopener');
 });
 const sample=new URL(links.sample);assert.equal(sample.origin+sample.pathname,base+'starter.html');assert.equal(sample.hash,'');
 assert.deepEqual(params(links.sample),sampleCampaign?campaign(source,medium,sampleCampaign):{});
 return links.sample;
}
async function assertSample(page,source,medium,backCampaign,content='free_print_sample'){
 const paid=await page.$eval('.actions a',a=>({href:a.href,target:a.target,rel:a.rel}));
 assertProduct(paid.href,source,medium,content);
 assert.equal(paid.target,'_blank');assert.equal(paid.rel,'noopener');
 const downloads=await page.$$eval('a[download]',as=>as.map(a=>a.getAttribute('href')));
 assert.deepEqual(downloads,['./Two-Doors-Free-Puzzle-A4.pdf','./Two-Doors-Free-Puzzle-US-Letter.pdf']);
 const back=await page.$eval('.back a',a=>a.href);
 assert.equal(new URL(back).origin+new URL(back).pathname,base);
 assert.equal(new URL(back).hash,'');
 assert.deepEqual(params(back),backCampaign?campaign(source,medium,backCampaign):{});
 return back;
}
test('ordinary UTC daily puzzles retain exact baseline grids and pars',async t=>{
 for(const [now,zone,id] of [
  ['2026-12-25T23:50:00Z','Pacific/Kiritimati','2026-12-25'],
  ['2026-12-26T00:05:00Z','America/Los_Angeles','2026-12-26'],
  ['2026-12-27T00:05:00Z','Pacific/Honolulu','2026-12-27'],
 ]){
  const page=await pageFor(t,{now,zone});await page.goto(base);const b=await board(page,id);
  assert.match(b.lead,/Carry the workshop/);await assertGameLinks(page,'porcelain_run_game','owned');
 }
});
test('share from 25 December and open from 26/27 December: exact same board, including clipboard fallback',async t=>{
 const sender=await pageFor(t,{now:'2026-12-25T23:59:50Z'});
 await sender.goto(base);const original=await board(sender,'2026-12-25');
 assert.equal(await solveBoard(sender),15);
 await sender.click('#share-result');
 await sender.waitForFunction(()=>!document.getElementById('share-text').hidden);
 const slip=await sender.$eval('#share-text',e=>e.value);
 const link=slip.split('\n').at(-1);
 assert.equal(link,live+'#challenge=2026-12-25');
 assert.match(slip,/Porcelain Run · 2026-12-25\nDelivered intact · 15 moves \(intact par 15\)/);
 assert.equal(new URL(link).search,'');
 for(const [now,zone] of [['2026-12-26T00:00:10Z','Pacific/Kiritimati'],['2026-12-27T12:00:00Z','America/Los_Angeles']]){
  const receiver=await pageFor(t,{now,zone});
  await receiver.goto(base+new URL(link).hash);
  const actual=await board(receiver,'2026-12-25');
  assert.equal(actual.board,original.board);
  assert.match(actual.lead,/Your challenge for 2026-12-25/);
  await assertGameLinks(receiver,'friend_challenge','referral',dailyCampaign);
 }
});
test('dated 26 and 27 December plus leap day resolve regardless of receiver date',async t=>{
 for(const id of ['2026-12-26','2026-12-27','2024-02-29']){
  const page=await pageFor(t,{now:'2026-12-25T12:00:00Z'});await page.goto(base+'#challenge='+id);await board(page,id);
 }
});
test('resharing historical board uses its date, and copy/undo/reset behavior is retained',async t=>{
 const page=await pageFor(t,{clipboard:'accept'});
 await page.goto(base+'#challenge=2026-12-25');
 await board(page,'2026-12-25');assert.equal(await solveBoard(page),15);
 await page.click('#share-result');await page.waitForFunction(()=>window.copiedResults.length===1);
 const copied=await page.evaluate(()=>window.copiedResults[0]);
 assert.equal(copied.split('\n').at(-1),live+'#challenge=2026-12-25');
 assert.equal(await page.$eval('#share-text',e=>e.hidden),true);
 await page.click('#undo');
 assert.equal(await page.$eval('#after-solve',e=>e.hidden),true);
 assert.equal(await page.$eval('#share-feedback',e=>e.textContent),'');
 await page.click('#reset');await board(page,'2026-12-25');
 assert.equal(await page.$eval('#turn',e=>e.textContent),'MOVE 0');
});
test('fragment-only navigation, Back and Forward replace the board',async t=>{
 const page=await pageFor(t);await page.goto(base);await board(page,'2026-12-27');
 for(const id of ['2026-12-25','2026-12-26']){
  await page.evaluate(id=>location.hash='#challenge='+id,id);
  await page.waitForFunction(id=>document.getElementById('date')?.textContent===id,{},id);
  await board(page,id);
 }
 await page.goBack();await page.waitForFunction(()=>document.getElementById('date')?.textContent==='2026-12-25');await board(page,'2026-12-25');
 await page.goForward();await page.waitForFunction(()=>document.getElementById('date')?.textContent==='2026-12-26');await board(page,'2026-12-26');
 await page.evaluate(()=>location.hash='');await page.waitForFunction(()=>document.getElementById('date')?.textContent==='2026-12-27');await board(page,'2026-12-27');
});
test('legacy fragment keeps referral but clearly falls back to current UTC date',async t=>{
 const page=await pageFor(t);await page.goto(base+'#challenge');
 const b=await board(page,'2026-12-27');assert.match(b.lead,/older challenge has no date/);
 await assertGameLinks(page,'friend_challenge','referral',dailyCampaign);
});
test('invalid and unrelated fragments do not select a board or fake a friend referral',async t=>{
 const page=await pageFor(t);
 for(const value of ['2026-02-29','2026-04-31','2026-13-01','2026-12-5','2026-12-25%20','2026-12-25&user=123','']){
  await page.goto(base+'?case='+encodeURIComponent(value)+'#challenge='+value);
  const b=await board(page,'2026-12-27');assert.match(b.lead,/challenge date is invalid/);
  await assertGameLinks(page,'porcelain_run_game','owned');
 }
 await page.goto(base+'#unrelated');const b=await board(page,'2026-12-27');assert.match(b.lead,/Carry the workshop/);
});
test('friend attribution survives free sample; date and arbitrary IDs do not leak, back returns to daily',async t=>{
 const page=await pageFor(t);
 await page.goto(base+'?utm_source=xander_develops&utm_medium=creator_review&utm_campaign=porcelain_run_daily&user=private-id&utm_content=private#challenge=2026-12-25');
 await board(page,'2026-12-25');
 const sample=await assertGameLinks(page,'friend_challenge','referral',dailyCampaign);
 const exit=await page.$eval('#daily-return a',a=>a.href);
 assert.deepEqual(params(exit),campaign('friend_challenge'));assert.equal(new URL(exit).hash,'');
 await page.click('a[href="'+sample+'"]');
 await page.waitForSelector('.actions.noprint');
 const back=await assertSample(page,'friend_challenge','referral',dailyCampaign);
 await page.goto(back);await board(page,'2026-12-27');
 await assertGameLinks(page,'friend_challenge','referral',dailyCampaign);
 assert.deepEqual(await page.evaluate(()=>[document.cookie,localStorage.length,sessionStorage.length]),['',0,0]);
});
for(const [name,query,referrer,source,medium,expectedCampaign] of [
 ['Xander','?utm_source=xander_develops&utm_medium=creator_review&utm_campaign=porcelain_run_daily',null,'xander_develops','creator_review',dailyCampaign],
 ['DLE Arena','?utm_source=dle_arena&utm_medium=referral&utm_campaign=porcelain_run_daily',null,'dle_arena','referral',dailyCampaign],
 ['SlowDen explicit','?utm_source=slowden&utm_medium=referral&utm_campaign=porcelain_run_daily',null,'slowden','referral',dailyCampaign],
 ['SlowDen referrer','','https://slowden.com/private-path?id=secret','slowden','referral',dailyCampaign],
 ['Relaydle explicit','?utm_source=relaydle&utm_medium=referral&utm_campaign=porcelain_run_daily',null,'relaydle','referral',dailyCampaign],
 ['Relaydle short','?utm_source=relaydle',null,'relaydle','referral',dailyCampaign],
 ['Relaydle referrer','','https://relaydle.com/private-path?id=secret','relaydle','referral',dailyCampaign],
 ['Playground Arcade','?utm_source=playgroundarcade&utm_medium=community&utm_campaign=e08_playable_daily',null,'playgroundarcade','community','e08_playable_daily'],
 ['Friend explicit','?utm_source=friend_challenge&utm_medium=referral&utm_campaign=porcelain_run_daily',null,'friend_challenge','referral',dailyCampaign],
]){
 test(name+' attribution through both purchase links and free sample',async t=>{
  const page=await pageFor(t);
  // Local HTTP fixture: explicitly preserve the synthetic HTTPS referrer
  // so the browser does not strip it under its downgrade policy.
  await page.goto(base+query,referrer?{referer:referrer,referrerPolicy:'unsafe-url'}:{});
  if(referrer)assert.equal(new URL(await page.evaluate(()=>document.referrer)).origin,new URL(referrer).origin);
  const sample=await assertGameLinks(page,source,medium,expectedCampaign);
  await page.goto(sample);await assertSample(page,source,medium,expectedCampaign);
 });
}
test('Pinterest free sample attribution stays unchanged',async t=>{
 const page=await pageFor(t);await page.goto(base+'starter.html?utm_source=pinterest&utm_medium=organic_social&utm_campaign=porcelain_run_paper&utm_content=e08_brace_opening&id=secret');
 await assertSample(page,'pinterest','organic_social',null,'e08_brace_opening_free_sample');
});
test('unapproved sources are not forwarded; default sample and purchase links remain',async t=>{
 const page=await pageFor(t);await page.goto(base+'?utm_source=private&utm_medium=referral&utm_campaign=porcelain_run_daily&email=private');
 const sample=await assertGameLinks(page,'porcelain_run_game','owned');
 await page.goto(sample+'?utm_source=private&utm_medium=referral&utm_campaign=porcelain_run_daily');
 await assertSample(page,'free_print_sample','product_sample',null,null);
});

test('invite before solving: uses exact historical board and exposes no result or private query',async t=>{
 const page=await pageFor(t);
 await page.goto(base+'?id=private#challenge=2026-12-25');
 await page.click('#invite');
 await page.waitForFunction(()=>!document.getElementById('invite-text').hidden);
 const text=await page.$eval('#invite-text',e=>e.value);
 assert.equal(text.split('\n').at(-1),live+'#challenge=2026-12-25');
 assert.doesNotMatch(text,/private|Delivered|moves/);
 await solveBoard(page);
 assert.equal(await page.$eval('#invite-friend',e=>e.hidden),true);
});
test('native share before and after solve passes only canonical dated URL, no identifiers',async t=>{
 const page=await pageFor(t,{nativeShare:'accept',clipboard:'accept'});
 await page.goto(base+'?id=private#challenge=2026-12-25');
 await page.click('#invite');
 await page.waitForFunction(()=>window.nativeShares.length===1);
 await solveBoard(page);
 await page.click('#share-result');
 await page.waitForFunction(()=>window.nativeShares.length===2);
 const share=await page.evaluate(()=>({native:window.nativeShares,copied:window.copiedResults}));
 assert.equal(share.copied.length,0);
 for(const payload of share.native){
  assert.equal(payload.url,live+'#challenge=2026-12-25');
  assert.doesNotMatch(JSON.stringify(payload),/private/);
 }
 assert.match(share.native[1].text,/Delivered intact · 15 moves/);
});
test('native share cancellation is quiet and a real failure falls back to clipboard',async t=>{
 for(const nativeShare of ['cancel','reject']){
  const page=await pageFor(t,{nativeShare,clipboard:'accept'});
  await page.goto(base);await page.click('#invite');
  await page.waitForFunction(()=>window.nativeShares.length===1);
  if(nativeShare==='reject')await page.waitForFunction(()=>window.copiedResults.length===1);
  else {await new Promise(r=>setTimeout(r,100));assert.equal(await page.evaluate(()=>window.copiedResults.length),0);}
 }
});
for(const [host,source] of [['dles.gg','dles_gg'],['dledirectory.com','dle_directory'],['mydailydle.com','mydailydle'],['krillionverse.com','krillionverse'],['qorble.com','qorble']]){
 test(source+' referral through free sample without forwarding path or IDs',async t=>{
  const page=await pageFor(t);
  await page.goto(base,{referer:'https://'+host+'/private?email=secret',referrerPolicy:'unsafe-url'});
  const sample=await assertGameLinks(page,source,'referral',dailyCampaign);
  await page.goto(sample);await assertSample(page,source,'referral',dailyCampaign);
 });
}

// Wordleverse is the Qorble placement, not a second acquisition channel.
for(const [name,query,referrer] of [
 ['full UTM','?utm_source=wordleverse.net&utm_medium=referral&utm_campaign=porcelain_run_daily',null],
 ['source only','?utm_source=wordleverse.net',null],
 ['missing medium','?utm_source=wordleverse.net&utm_campaign=porcelain_run_daily',null],
 ['missing campaign','?utm_source=wordleverse.net&utm_medium=referral',null],
 ['referrer only','','https://wordleverse.net/games/porcelain-run-handle-with-care?email=secret'],
 ['source and referrer','?utm_source=wordleverse.net&utm_medium=referral&utm_campaign=porcelain_run_daily&utm_source=qorble','https://wordleverse.net/games/porcelain-run-handle-with-care'],
 ['canonical Qorble','?utm_source=qorble&utm_medium=referral&utm_campaign=porcelain_run_daily',null],
]){
 test('Wordleverse / Qorble: '+name+' maps to ONE channel through game, sample, purchase and back',async t=>{
  const page=await pageFor(t);
  const privateQuery=(query?'&':'?')+'email=secret&uid=private&utm_content=private';
  await page.goto(base+query+privateQuery,referrer?{referer:referrer,referrerPolicy:'unsafe-url'}:{});
  await board(page,'2026-12-27');
  if(name==='full UTM')await solveBoard(page);
  const sample=await assertGameLinks(page,'qorble','referral',dailyCampaign);
  await page.click('a[href="'+sample+'"]');
  await page.waitForSelector('.actions.noprint');
  const back=await assertSample(page,'qorble','referral',dailyCampaign);
  await page.goto(back);await board(page,'2026-12-27');
  await assertGameLinks(page,'qorble','referral',dailyCampaign);
  assert.deepEqual(await page.evaluate(()=>[document.cookie,localStorage.length,sessionStorage.length]),['',0,0]);
 });
}
test('Wordleverse direct sample: full and short aliases plus exact catalogue referrer map to Qorble',async t=>{
 const page=await pageFor(t);
 for(const [query,referrer] of [
  ['?utm_source=wordleverse.net&utm_medium=referral&utm_campaign=porcelain_run_daily',null],
  ['?utm_source=wordleverse.net',null],
  ['?utm_source=wordleverse.net&utm_campaign=porcelain_run_daily',null],
  ['?utm_source=wordleverse.net&utm_medium=referral',null],
  ['?utm_source=qorble&utm_medium=referral&utm_campaign=porcelain_run_daily',null],
  ['', 'https://wordleverse.net/games/porcelain-run-handle-with-care?email=secret'],
  ['', 'https://qorble.com/games/private?email=secret'],
 ]){
  await page.goto(base+'starter.html'+query+(query?'&':'?')+'id=secret&utm_content=private',referrer?{referer:referrer,referrerPolicy:'unsafe-url'}:{});
  await assertSample(page,'qorble','referral',dailyCampaign);
 }
});
test('Wordleverse rejects wrong campaign, wrong medium and lookalike sources/referrers',async t=>{
 const page=await pageFor(t);
 for(const [query,referrer] of [
  ['?utm_source=wordleverse.net&utm_medium=paid&utm_campaign=porcelain_run_daily',null],
  ['?utm_source=wordleverse.net&utm_medium=referral&utm_campaign=private',null],
  ['?utm_source=wordleverse.net.evil.example&utm_medium=referral&utm_campaign=porcelain_run_daily',null],
  ['', 'https://wordleverse.net.evil.example/games/private'],
 ]){
  const opts=referrer?{referer:referrer,referrerPolicy:'unsafe-url'}:{};
  await page.goto(base+query,opts);
  await assertGameLinks(page,'porcelain_run_game','owned');
  await page.goto(base+'starter.html'+query,opts);
  await assertSample(page,'free_print_sample','product_sample',null,null);
 }
});
test('dated friend challenge takes precedence over Wordleverse and shares only its public date',async t=>{
 const page=await pageFor(t,{clipboard:'accept'});
 await page.goto(base+'?utm_source=wordleverse.net&utm_medium=referral&utm_campaign=porcelain_run_daily&uid=secret#challenge=2026-12-25');
 await board(page,'2026-12-25');
 await page.click('#invite');await page.waitForFunction(()=>window.copiedResults.length===1);
 assert.equal((await page.evaluate(()=>window.copiedResults[0])).split('\n').at(-1),live+'#challenge=2026-12-25');
 const sample=await assertGameLinks(page,'friend_challenge','referral',dailyCampaign);
 await page.goto(sample);await assertSample(page,'friend_challenge','referral',dailyCampaign);
});
