// Porcelain Run — public agent interface v1.0.
// Uses the same rules and UTC date generator as the original daily browser game.
// Grid: -1 wall, 0 track, 1 sun gate (even turn), 2 moon gate (odd turn).
// No registration, telemetry, payments, or private data. Local scores are not a leaderboard.
const N=6, START=0, END=35, A=['up','right','down','left','wait'], D=[-6,1,6,-1];
function next(grid,s,action){
 if(s.cracks>=3||s.pos===END)return null;
 const a=A.indexOf(action), turn=s.turn+1;
 if(a<0)return null;
 if(a===4)return {...s,turn,heading:-1};
 const d=D[a], pos=s.pos+d;
 if(pos<0||pos>35||(d===1&&pos%N===0)||(d===-1&&s.pos%N===0))return null;
 const c=grid[pos];
 if(c<0||(c>0&&turn%2!==c-1))return null;
 return {pos,turn,heading:a,cracks:s.cracks+(s.heading!==-1&&s.heading!==a?1:0)};
}
const initial=()=>({pos:START,turn:0,heading:-1,cracks:0});
function solve(grid,maxCracks=2){
 const queue=[[initial(),[]]], seen=new Set();
 for(let i=0;i<queue.length;i++){
  const [s,path]=queue[i];
  if(s.pos===END)return path;
  for(const a of A){
   const n=next(grid,s,a);if(!n||n.cracks>maxCracks)continue;
   const id=n.pos+36*((n.turn%2)+2*(1+n.heading)+10*n.cracks);
   if(!seen.has(id)){seen.add(id);queue.push([n,[...path,a]]);}
  }
 }
 return null;
}
function daily(id){
 let seed=2166136261;
 for(const c of id)seed=Math.imul(seed^c.charCodeAt(0),16777619);
 let r=seed||2017;
 function rand(){r^=r<<13;r^=r>>>17;r^=r<<5;return (r>>>0)/4294967296;}
 for(let k=0;k<500;k++){
  const grid=Array.from({length:36},()=>{const x=rand();return x<.21?-1:x<.35?1:x<.49?2:0});
  grid[0]=grid[35]=0;
  const path=solve(grid,0), quick=solve(grid,2);
  if(path&&quick&&path.length>=15&&path.length<=26&&quick.length<path.length)return {id,grid,par:path.length,fast:quick.length};
 }
 throw new Error('No qualified puzzle');
}

export const RULES_VERSION='porcelain-run-v1';
export function getPuzzle(id=new Date().toISOString().slice(0,10)){
 if(typeof id!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(id)) throw new Error('Expected UTC date YYYY-MM-DD');
 const date=new Date(id+'T00:00:00Z');
 if(!Number.isFinite(+date)||date.toISOString().slice(0,10)!==id)throw new Error('Invalid UTC date');
 const p=daily(id);
 return {version:RULES_VERSION,id:p.id,grid:p.grid,rows:6,columns:6,start:0,end:35,intactPar:p.par,actions:[...A],challengeUrl:'https://thealiphant.github.io/porcelain-run-preview/#challenge='+id};
}
export function verify(id,moves){
 const p=getPuzzle(id);
 if(!Array.isArray(moves)||moves.length>256)return {valid:false,error:'Expected array of at most 256 moves'};
 let s=initial();
 for(let i=0;i<moves.length;i++){
  if(typeof moves[i]!=='string')return {valid:false,error:'Invalid move',index:i};
  const n=next(p.grid,s,moves[i]);
  if(!n)return {valid:false,error:'Illegal move or finished game',index:i};
  s=n;
 }
 const delivered=s.pos===35&&s.cracks<3;
 return {valid:true,delivered,intact:delivered&&s.cracks===0,moves:s.turn,cracks:s.cracks,position:s.pos,matchedPar:delivered&&s.cracks===0&&s.turn===p.intactPar};
}
