const E=require('./engine.js');const N=30;let tot=[0,0,0,0],hit=[0,0,0,0],bid=[0,0,0,0];const t=Date.now();
for(let i=0;i<N;i++)for(let r=0;r<5;r++){const x=E.refRound('t'+i,r);if(x.won.reduce((a,b)=>a+b)!==E.ROUNDS[r])throw 1;x.pts.forEach((v,p)=>{tot[p]+=v;hit[p]+=x.bids[p]===x.won[p];bid[p]+=x.bids[p]})}
console.log('ms/Partie',(Date.now()-t)/N,'Punkte',tot.map(v=>v/N),'Treffer%',hit.map(v=>(v/N/5*100).toFixed(0)),'Ansagen',bid.map(v=>v/N));
console.log('deterministisch',JSON.stringify(E.refRound('a',4))===JSON.stringify(E.refRound('a',4)));
const T=(...c)=>E.winner(c.map((c,p)=>({p,c})),1).p;console.log('Regeln',T(56,57,58,59)===0,T(12,53,52,20)===1,T(5,13,12,30)===1,T(56,4,30,6)===3,T(5,30,40,2)===0, E.legal([1,20,52,57],[{c:56},{c:3}]).join()==='1,52,57',E.legal([1,20],[{c:52},{c:3}]).length===2);
