"use strict";
/* 買ってよかった？（満足度） */
const FEEL={good:{l:'よかった',c:'var(--feel-good)',bg:'var(--feel-good-bg)',bar:'#83B49D'},meh:{l:'ふつう',c:'var(--feel-meh)',bg:'var(--feel-meh-bg)',bar:'#C3CFC8'},bad:{l:'モヤっと',c:'var(--feel-bad)',bg:'var(--feel-bad-bg)',bar:'#D99A8B'}};
function faceSVG(k){const f=FEEL[k];return f?`<span class="fdot" style="background:${f.bar}" aria-hidden="true"></span>`:''} // 顔の絵はやめて、小さな色の点だけ
const feelButtons=t=>['good','meh','bad'].map(k=>`<button type="button" class="feelb" data-act="feel" data-id="${esc(t.id)}" data-v="${k}" aria-pressed="${t.feel===k}"><span>${FEEL[k].l}</span></button>`).join('');
function feelTotals(from,to){const o={good:0,meh:0,bad:0,none:0,n:{good:0,meh:0,bad:0}};for(const t of S.txns){if(!inRange(t,from,to))continue;const e=netExpense(t);if(!e)continue;if(FEEL[t.feel]){o[t.feel]+=e;o.n[t.feel]++}else o.none+=e}return o}
// 買ってすぐは「よかった」になりがち。2〜7日たってから聞く
const unratedRecent=()=>{const since=ymd(new Date(Date.now()-7*864e5)),t0=ymd(new Date(Date.now()-2*864e5));return S.txns.filter(t=>t.date>=since&&t.date<=t0&&t.type==='expense'&&live(t)&&!t.feel&&!t.recurringId)};
