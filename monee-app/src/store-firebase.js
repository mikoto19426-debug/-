"use strict";
/* アプリ版の保存先：Firebase（Firestore＋メールとパスワードでログイン）。
   monee. の画面が使う db の形（collection(名前).onSnapshot / .doc(id).set / .delete、doc('config/settings')）に合わせて包む。
   データは users/{ログインした人のID}/ の下に入り、アクセスルール（../firestore.rules）で本人しか読み書きできない。 */
(function(){
  const cfg=window.MONEE_FIREBASE;
  if(!cfg||!cfg.app||!cfg.app.apiKey){window.MONEE_STORE={open:()=>new Promise(()=>{S.gate=()=>gateMessage('設定がまだありません','monee-app/src/config.js に Firebase の設定を入れてから、もう一度組み立ててください。');render()})};return}
  firebase.initializeApp(cfg.app);
  const auth=firebase.auth(),fs=firebase.firestore();
  fs.settings({ignoreUndefinedProperties:true,merge:true}); // 値が undefined の欄は保存しない
  if(cfg.emulator){auth.useEmulator(`http://${cfg.emulator}:9099`,{disableWarnings:true});fs.useEmulator(cfg.emulator,8080)}
  fs.enablePersistence({synchronizeTabs:true}).catch(()=>{}); // オフラインでも読み書きできるように端末に保存する

  // オフラインのとき、サーバーの返事を待つと保存ボタンが固まる。端末への保存はすぐ済むので、少し待って先に進む。
  // その間に失敗（権限など）が返ってきたときだけエラーにする。
  const quick=p=>new Promise((res,rej)=>{let done=false;p.then(()=>{done=true;res()},e=>{done=true;rej(e)});setTimeout(()=>{if(!done)res()},1500)});
  // オフラインのときは端末の中のデータが最新。「まだ読み込み中」の表示を出し続けないようにする。
  const fromCache=s=>navigator.onLine?s.metadata.fromCache:false;
  const wrapQuery=s=>({docs:s.docs.map(d=>({id:d.id,exists:d.exists,data:()=>d.data()})),size:s.size,metadata:{fromCache:fromCache(s)}});
  const wrapDoc=s=>({exists:s.exists,data:()=>s.data(),metadata:{fromCache:fromCache(s)}});
  const docRef=r=>({set:v=>quick(r.set(v)),delete:()=>quick(r.delete()),onSnapshot:(n,e)=>r.onSnapshot({includeMetadataChanges:true},s=>n(wrapDoc(s)),e)});
  function makeDb(uid){
    const base=`users/${uid}/`;
    return {
      collection:name=>{const c=fs.collection(base+name);return {onSnapshot:(n,e)=>c.onSnapshot({includeMetadataChanges:true},s=>n(wrapQuery(s)),e),doc:id=>docRef(c.doc(id))}},
      doc:path=>docRef(fs.doc(base+path)),
    };
  }

  /* ---------- ログイン画面 ---------- */
  const G={mode:'login',err:'',info:'',busy:false,email:''};
  function gateMessage(t,d){return `<div class="topbar"><span class="logo">monee.</span></div><div class="card">${emptyState('cloudoff',esc(t),esc(d))}</div>`}
  function gateView(){
    const reg=G.mode==='register';
    return `<div class="topbar"><span class="logo">monee.</span></div>
     <p class="sub" style="margin:0 0 16px">${reg?'メールアドレスとパスワードを決めると、ほかの端末でも同じ記録が見られます。':'ログインすると、記録がこの端末にも届きます。'}</p>
     <form id="loginform" class="card stack" novalidate>
      <h1 class="h" style="font-size:22px">${reg?'はじめて使う':'ログイン'}</h1>
      <label class="field"><span>メールアドレス</span><input id="lg-email" class="input" type="email" autocomplete="email" inputmode="email" value="${esc(G.email)}" required></label>
      <label class="field"><span>パスワード${reg?'（6文字以上）':''}</span><input id="lg-pass" class="input" type="password" autocomplete="${reg?'new-password':'current-password'}" required></label>
      ${G.err?`<div class="notice danger" role="alert">${ic('alert','sm')}<div>${esc(G.err)}</div></div>`:''}${G.info?`<div class="notice info" role="status">${ic('check','sm')}<div>${esc(G.info)}</div></div>`:''}
      <button class="btn primary block" type="submit" ${G.busy?'disabled':''}>${G.busy?ic('loader','sm spin'):''}${reg?'登録してはじめる':'ログイン'}</button>
      <div class="between"><button type="button" class="link" id="lg-switch">${reg?'アカウントを持っている':'はじめて使う'}</button>${reg?'':'<button type="button" class="link" id="lg-reset">パスワードを忘れた</button>'}</div>
     </form>
     <p class="sub" style="margin-top:14px">記録はあなたのアカウントだけが読み書きできる場所に保存されます。</p>`;
  }
  const authMsg=e=>({'auth/invalid-email':'メールアドレスの形が正しくありません。','auth/missing-password':'パスワードを入れてください。','auth/weak-password':'パスワードは6文字以上にしてください。','auth/email-already-in-use':'このメールアドレスはもう登録されています。「アカウントを持っている」からログインしてください。','auth/invalid-credential':'メールアドレスかパスワードが違います。','auth/wrong-password':'メールアドレスかパスワードが違います。','auth/user-not-found':'メールアドレスかパスワードが違います。','auth/too-many-requests':'何度も失敗したため、しばらく待ってからもう一度試してください。','auth/network-request-failed':'ネットにつながっていません。はじめてのログインには接続が必要です。'}[e?.code]||'ログインできませんでした。もう一度試してください。');
  document.addEventListener('submit',async e=>{
    if(e.target.id!=='loginform')return;e.preventDefault();
    G.email=$('#lg-email').value.trim();const pass=$('#lg-pass').value;G.err='';G.info='';G.busy=true;render();
    try{if(G.mode==='register')await auth.createUserWithEmailAndPassword(G.email,pass);else await auth.signInWithEmailAndPassword(G.email,pass)}
    catch(err){G.err=authMsg(err);G.busy=false;render()}
  });
  document.addEventListener('click',async e=>{
    if(e.target.closest('#lg-switch')){G.mode=G.mode==='login'?'register':'login';G.err='';G.info='';render();return}
    if(e.target.closest('#lg-reset')){G.email=$('#lg-email')?.value.trim()||G.email;if(!G.email){G.err='メールアドレスを入れてから押してください。';render();return}
      try{await auth.sendPasswordResetEmail(G.email);G.err='';G.info='パスワードを決め直すメールを送りました。';}catch(err){G.err=authMsg(err)}render();return}
    if(e.target.closest('#lg-delete')){ // アカウント削除：本人の記録をすべて消してから、アカウントを消す
      if(!await confirmDialog({title:'アカウントを削除',body:'記録・がまん貯金・0円の日・設定と、このアカウントをすべて消します。元に戻せません。必要なら先に「データを書き出す」で保存してください。',ok:'すべて削除',danger:true,typeWord:'削除'}))return;
      const u=auth.currentUser;if(!u)return;const base=`users/${u.uid}/`;toast('削除しています…');
      try{
        for(const c of ['txns','skips','days','inbox']){const qs=await fs.collection(base+c).get();for(const d of qs.docs)await d.ref.delete()}
        await fs.doc(base+'config/settings').delete();
        await u.delete();location.reload();
      }catch(err){
        if(err?.code==='auth/requires-recent-login'){toast('安全のため、もう一度ログインしてから削除してください',{err:true});setTimeout(async()=>{await auth.signOut();location.reload()},1800)}
        else toast('削除できませんでした。ネットにつながっているか確かめて、もう一度試してください',{err:true});
      }
      return;
    }
    if(e.target.closest('#lg-logout')){if(await confirmDialog({title:'ログアウトしますか？',body:'この端末からはログアウトします。記録はアカウントに残っています。',ok:'ログアウト'})){await auth.signOut();location.reload()}}
  });

  window.MONEE_STORE={
    offlineOK:true,
    open(){return new Promise(res=>{let opened=false;auth.onAuthStateChanged(u=>{
      if(u&&!opened){opened=true;S.gate=null;S.account={email:u.email||''};G.busy=false;res({db:makeDb(u.uid),user:{can:async()=>true}})}
      else if(!u){S.gate=gateView;render()}
    })})},
    settingsRows(){return S.account?`<button class="tx" id="lg-logout"><span class="cat-ic" style="background:var(--primary-light);color:var(--primary)">${ic('user','sm')}</span><span class="mid"><span class="t1" style="display:block">ログイン中のアカウント</span><span class="t2"><span>${esc(S.account.email)}</span></span></span><span class="sub">ログアウト</span></button>${window.MONEE_WEB?`<a class="tx" href="privacy.html"><span class="cat-ic" style="background:var(--primary-light);color:var(--primary)">${ic('shield','sm')}</span><span class="mid"><span class="t1" style="display:block">プライバシーポリシー</span><span class="t2"><span>集める情報と保存場所</span></span></span>${ic('right','sm')}</a>`:''}<button class="tx" id="lg-delete"><span class="cat-ic" style="background:var(--danger-bg);color:var(--danger)">${ic('trash','sm')}</span><span class="mid"><span class="t1" style="display:block;color:var(--danger)">アカウントを削除</span><span class="t2"><span>記録とアカウントをすべて消す</span></span></span>${ic('right','sm')}</button>`:''},
    afterRender(){window.MONEE_WIDGET?.update?.()}, // ウィジェット用（段階B）
  };
})();
