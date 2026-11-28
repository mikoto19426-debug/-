/* Firebase の設定。Firebase コンソール →「プロジェクトの設定」→「マイアプリ」のウェブアプリの値を貼る。
   ここの値はアプリに入れて配る前提のもので、秘密ではない（守りはアクセスルール firestore.rules で行う）。
   emulator: テスト用。'127.0.0.1' にすると手元の Firebase エミュレーターを使う。本番では null。 */
window.MONEE_FIREBASE = {
  app: {
    apiKey: '',
    authDomain: '',
    projectId: '',
    storageBucket: '',
    messagingSenderId: '',
    appId: '',
  },
  emulator: null,
};
