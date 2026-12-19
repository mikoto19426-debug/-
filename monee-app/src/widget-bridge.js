"use strict";
/* ウィジェットとの橋渡し（アプリ版だけで読み込む）。
   アプリ → ウィジェット：要約（残り予算・お知らせ・いつもの・今日の状態）を端末に保存する。
   ウィジェット → アプリ：ウィジェットで押した記録（いつもの・0円でした）は端末の「順番待ち」に入る。
     アプリを開いたときに保存し、保存できたものだけ順番待ちから消す。各記録はウィジェットで決めたIDで保存するので、二重にならない。
   ネイティブ側：Android は MoneeWidgetPlugin.java、iPhone は MoneeWidgetPlugin.swift（どちらも名前は "MoneeWidget"）。 */
(function(){
  const plug=()=>window.Capacitor?.Plugins?.MoneeWidget;
  let timer=null,last='',draining=false,drainedOnce=false;
  const short=s=>{s=String(s||'');return s.length>7?s.slice(0,6)+'…':s};
  function summary(){
    const st=settings(),m=rangeOf('month'),{exp}=totals(m.from,m.to),b=toInt(st.budget),t0=today();
    const td=S.txns.filter(t=>t.date===t0&&netExpense(t));const n=homeNotes()[0];
    return {v:1,at:new Date().toISOString(),date:t0,
      budget:b||0,spent:exp,left:b?b-exp:null,
      today:{spent:td.reduce((a,t)=>a+netExpense(t),0),count:td.length,state:dayState(t0)},
      note:n?{tone:n.tone,text:n.text}:{tone:'info',text:'いつものをタップすると、今日の記録に入ります。'},
      favs:favorites().slice(0,3).map(t=>({merchant:t.merchant,label:short(t.merchant),amount:toInt(t.amount),category:t.category,method:t.method||''}))};
  }
  function update(){
    if(!plug()||!S.db||!ready())return;
    if(!drainedOnce){drainedOnce=true;drain()}
    clearTimeout(timer);
    timer=setTimeout(async()=>{const s=JSON.stringify({...summary(),at:''});if(s===last)return;last=s;try{await plug().save({json:JSON.stringify(summary())})}catch(e){}},800);
  }
  async function drain(){
    if(!plug()||!S.db||draining)return;draining=true;
    try{
      const items=(await plug().getQueue()).items||[];const done=[];
      for(const a of items){try{
        if(a.type==='fav')await saveTxn(a.id,buildTxn({type:'expense',amount:toInt(a.amount),date:a.date,merchant:a.merchant,category:a.category,method:a.method},'widget'));
        else if(a.type==='zero'){if(dayState(a.date)!=='spent')await setZeroDay(a.date,true)}
        done.push(a.id)}catch(e){/* 保存できなかったものは順番待ちに残し、次に開いたときにもう一度 */}}
      if(done.length){await plug().ack({ids:done});toast(`ウィジェットで押した${done.length}件を保存しました`)}
    }catch(e){}finally{draining=false}
  }
  window.MONEE_WIDGET={update,drain,summary};
  document.addEventListener('visibilitychange',()=>{if(!document.hidden){drain();update()}});
})();
