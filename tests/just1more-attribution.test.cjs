const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const path=require('node:path');
const root=path.join(__dirname,'..');
const game='https://example.test/game/';
const product='https://example.test/pay';
const realProduct='https://tindeth.gumroad.com/l/porcelain-run-paper-edition';
function execute(file,query,referrer='',kind='none'){
 const script=fs.readFileSync(path.join(root,file),'utf8').split('<script>').at(-1).split('</script>')[0];
 const paid=[{href:realProduct+'?utm_source='+(file==='index.html'?'porcelain_run_game&utm_medium=owned':'free_print_sample&utm_medium=product_sample')+'&utm_campaign=porcelain_run_paper'}];
 if(file==='index.html')paid.push({href:paid[0].href+'&utm_content=game_footer'});
 const sample={href:game+'starter.html'},back={href:game};
 const document={referrer,querySelector(sel){return sel.includes('starter.html')?sample:sel.includes('gumroad')?paid[0]:back;},querySelectorAll(){return paid;}};
 vm.runInNewContext(script,{URL,URLSearchParams,location:{search:query},document,challenge:{kind}});
 return {paid:paid.map(x=>new URL(x.href)),sample:new URL(sample.href),back:new URL(back.href)};
}
function labels(url){return ['utm_source','utm_medium','utm_campaign'].map(k=>url.searchParams.get(k));}
function source(url){return labels(url).slice(0,2);}
for(const [name,q,r] of [
 ['native listing','?utm_source=just1more.games&utm_medium=referral',''],
 ['full campaign','?utm_source=just1more.games&utm_medium=referral&utm_campaign=porcelain_run_daily',''],
 ['exact origin','','https://just1more.games/games/porcelain-run-handle-with-care?uid=secret'],
 ['canonical','?utm_source=just1more&utm_medium=referral&utm_campaign=porcelain_run_daily',''],
]){
 test(name+' carries exact public label via game and sample',()=>{
  const a=execute('index.html',q+(q?'&':'?')+'email=secret&uid=private',r);
  for(const p of a.paid){assert.deepEqual(source(p),['just1more','referral']);assert.equal(p.origin,new URL(realProduct).origin);assert.equal(p.searchParams.get('email'),null);}
  assert.deepEqual(labels(a.sample),['just1more','referral','porcelain_run_daily']);assert.equal(a.sample.searchParams.get('uid'),null);
  const b=execute('starter.html',a.sample.search);
  assert.deepEqual(source(b.paid[0]),['just1more','referral']);assert.deepEqual(labels(b.back),['just1more','referral','porcelain_run_daily']);
  assert.deepEqual(source(execute('starter.html',q,r).paid[0]),['just1more','referral']);
 });
}
for(const [q,r] of [
 ['?utm_source=just1more.games&utm_medium=paid',''],
 ['?utm_source=just1more.games&utm_medium=referral&utm_campaign=private',''],
 ['?utm_source=just1more.games.evil.example&utm_medium=referral&utm_campaign=porcelain_run_daily',''],
 ['', 'https://just1more.games.evil.example/games/private'],
]){
 test('reject '+(q||r),()=>{
  assert.deepEqual(source(execute('index.html',q,r).paid[0]),['porcelain_run_game','owned']);
  assert.deepEqual(source(execute('starter.html',q,r).paid[0]),['free_print_sample','product_sample']);
 });
}
test('dated challenge remains higher priority',()=>{
 const a=execute('index.html','?utm_source=just1more.games&utm_medium=referral','','dated');
 assert.deepEqual(source(a.paid[0]),['friend_challenge','referral']);
 assert.deepEqual(labels(a.sample),['friend_challenge','referral','porcelain_run_daily']);
});
test('Wordleverse alias remains single Qorble channel',()=>{
 const a=execute('index.html','?utm_source=wordleverse.net&utm_medium=referral');
 assert.deepEqual(source(a.paid[0]),['qorble','referral']);
 assert.deepEqual(source(execute('starter.html',a.sample.search).paid[0]),['qorble','referral']);
});
