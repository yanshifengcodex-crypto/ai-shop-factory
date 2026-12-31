const assert = require('node:assert/strict');
const test = require('node:test');
const C = require('./miniprogram/lib/content');

const articleId = 'opp-route-test';
const materialId = '12345678-1234-1234-1234-123456789abc';
const research = {id: articleId, title: '原创研究', editorial_version: 2, markdown: '## 实操'};
const book = {name: 'ch0448.md', title: '副业教程', markdown: '## 正文'};
const material = {id: materialId, title: '实用资料', state: 'published'};

function runtime(read) {
  const storage = new Map(), navigation = [];
  const app = {globalData: {requestedLibrary: null}};
  global.getApp = () => app;
  global.wx = {
    request({url, success, fail, data, header}) {
      const path = url.slice(C.ORIGIN.length);
      Promise.resolve().then(() => read(path, data, header)).then(data => {
        success({statusCode: 200, data});
      }, error => error.status ? success({statusCode: error.status, data: error.data}) : fail(error));
    },
    showModal: ({success}) => success({confirm:true}),
    navigateTo: ({url}) => navigation.push(url),
    switchTab: ({url}) => navigation.push(url),
    setNavigationBarTitle() {},
    getStorageSync: key => storage.get(key),
    setStorageSync: (key, value) => storage.set(key, value),
    removeStorageSync: key => storage.delete(key),
  };
  return {navigation};
}

function page(route) {
  let config;
  global.Page = value => { config = value };
  const file = require.resolve('./miniprogram/pages/' + route + '/index.js');
  delete require.cache[file];
  require(file);
  return {...config, data: structuredClone(config.data), setData(update,callback) { Object.assign(this.data, update); callback?.(); }};
}

const event = dataset => ({currentTarget: {dataset}});
const turn = () => new Promise(resolve => setImmediate(resolve));

test('发现 → 阅读 → 我的收藏 → 重开 → 取消收藏', async () => {
  const {navigation} = runtime(path => {
    if (path.startsWith('/api/opportunities?')) return {items: path.includes('&q=') ? [] : [research], next_offset: null};
    if (path === '/api/experience/public?id=' + articleId) return {experience: research};
    throw Error(path);
  });
  const discover = page('discover');
  await discover.onLoad();
  assert.equal(discover.data.highlights[0].id,articleId);
  assert.equal(discover.data.collection,false);
  discover.search({detail: {value: '没有命中的词'}});
  await discover.submitSearch();
  assert.equal(discover.data.visible.length, 0);
  await discover.clearSearch();
  assert.equal(discover.data.query, '');
  assert.equal(discover.data.visible[0].id, articleId);
  discover.open(event(discover.data.visible[0]));
  assert.equal(navigation.at(-1), '/pages/article/index?kind=research&id=' + articleId);

  const detail = page('article');
  await detail.onLoad({kind: 'research', id: articleId});
  assert.equal(detail.data.article.version, 2);
  detail.save();
  assert.equal(detail.data.saved, true);

  const profile = page('profile');
  profile.onLoad();
  profile.onShow();
  await turn();
  assert.equal(profile.data.visible[0].title, research.title);
  profile.open(event(profile.data.visible[0]));
  assert.equal(navigation.at(-1), '/pages/article/index?kind=research&id=' + articleId);
  const reopened = page('article');
  await reopened.onLoad({kind: 'research', id: articleId});
  assert.equal(reopened.data.saved, true);
  reopened.save();
  profile.onShow();
  assert.deepEqual(profile.data.visible, []);
});

test('资源列表保留已读数据，分页与刷新分别重试，切换栏目忽略过时结果', async () => {
  let offline = false, holdPage;
  const paths = [];
  const {navigation} = runtime(path => {
    paths.push(path);
    if (offline) throw Error('network timeout');
    if (path === '/api/customer/catalog') return {goods: [material]};
    if (path === '/api/materials/detail/' + materialId) {
      return {id: materialId, version: 3, kit: {title: material.title, sections: [{heading: '用法', body: '步骤'}], templates:[{title:'公开模板',text:'检查商品规格'}]}};
    }
    if (path === '/api/handbook?offset=0') return {items: [book], next_offset: 24};
    if (path === '/api/handbook?offset=24') return new Promise(resolve => { holdPage = resolve });
    throw Error(path);
  });
  const library = page('library');
  await library.onLoad();
  await library.choose(event({kind:'handbook'}));
  offline = true;
  await library.load();
  assert.match(library.data.error, /已保留/);
  assert.equal(library.data.next, 24);
  assert.equal(library.data.visible[0].title, book.title);
  await library.reload();
  assert.equal(paths.at(-1), '/api/handbook?offset=0');
  offline = false;
  await library.load();
  assert.equal(paths.at(-1), '/api/handbook?offset=0');
  assert.equal(library.data.error, '');
  const old = library.load();
  await turn();
  await library.choose(event({kind: 'materials'}));
  holdPage({items: [book], next_offset: null});
  await old;
  assert.deepEqual(library.data.visible.map(row => row.id), [materialId]);
  library.open(event(library.data.visible[0]));
  assert.equal(navigation.at(-1), '/pages/article/index?kind=materials&id=' + materialId);
  const detail = page('article');
  await detail.onLoad({kind: 'materials', id: materialId});
  assert.equal(detail.data.article.version, 3);
  assert.ok(detail.data.article.blocks.some(block => block.text === '步骤'));
});

test('教程来源故障时可重试，双源确认缺失时显示不可读', async () => {
  const lesson = {id: 'public-lesson', title: '教程', markdown: '完整正文'};
  let response = 'offline';
  runtime(path => {
    if (path === '/learn-lessons-v1.json') return {lessons: []};
    if (response === 'offline') throw Error('network timeout');
    return {lessons: response === 'found' ? [lesson] : []};
  });
  const detail = page('article');
  await detail.onLoad({kind: 'learn', id: lesson.id});
  assert.equal(detail.data.retryable, true);
  response = 'found';
  await detail.load();
  assert.equal(detail.data.article.title, lesson.title);
  assert.equal(detail.data.retryable, false);
  response = 'missing';
  await detail.load();
  assert.equal(detail.data.article, null);
  assert.match(detail.data.error, /已撤回/);
  assert.equal(detail.data.retryable, false);
});

test('跨端收藏在弱网下保留账号和本机收藏，连接恢复后可重试', async () => {
  const A = require('./miniprogram/lib/account');
  const user = {id: 'offline-fixture'};
  let offline = true;
  runtime(path => {
    if (path === '/api/wechat/login') return {state:'signed-in', token:'d'.repeat(64), expires:Math.floor(Date.now()/1000)+300, user};
    if (path === '/api/wechat/me') return {user};
    assert.equal(path, '/api/wechat/benefit-personal');
    if (offline) throw Error('network timeout');
    return {saved:[], active:[]};
  });
  wx.login = ({success}) => success({code:'mock-offline-code'});
  try {
    await A.authenticate(true);
    const profile = page('profile');
    require('./miniprogram/lib/favorites').toggle({...research, key:'research:'+articleId, kind:'research'});
    profile.onLoad();
    await profile.onShow();
    assert.equal(profile.data.account.id, user.id);
    assert.equal(profile.data.accountReadError, true);
    assert.equal(profile.data.visible[0].id, articleId);
    offline = false;
    await profile.refreshAccount();
    assert.equal(profile.data.accountReadError, false);
  } finally {
    A.clear();
  }
});

test('现网五类公开目录可打开真实首条正文，并可搜索到后续页案例', {skip: process.env.WAIKUAI_WECHAT_LIVE !== '1'}, async () => {
  const get = async path => {
    const response = await fetch(C.ORIGIN + path, {signal: AbortSignal.timeout(12000)});
    assert.equal(response.status, 200, path);
    return response.json();
  };
  await Promise.all(C.KINDS.map(async kind => {
    const result = await C.list(get, kind);
    assert.ok(result.items.length, kind);
    assert.equal(result.partial, false, kind);
    const entry = result.items[0];
    const detail = await C.detail(get, kind, entry.id);
    assert.equal(detail?.id, entry.id, kind);
    assert.ok(detail.blocks.length, kind);
    if(kind==='research'&&result.next!==null){
      const later=(await C.list(get,kind,result.next)).items.find(item=>item.title.length<=100&&item.title.trim().split(/\s+/).length<=12);
      assert.ok(later,'expected a searchable headline on the next page');
      const matches=await C.list(get,kind,0,later.title);
      assert.ok(matches.items.some(item=>item.id===later.id),'search must find a headline outside the first page');
    }
  }));
});

test('本机收藏读写异常时，内容可读、原收藏保留且可重试', async () => {
  const other = {...research, id: 'opp-other-test', title: '已有的其他收藏'};
  runtime(path => {
    if (path.startsWith('/api/experience/public?id=')) return {experience: research};
    throw Error(path);
  });
  const favorites = require('./miniprogram/lib/favorites');
  favorites.toggle({...other, key: 'research:' + other.id, kind: 'research'});
  const profile = page('profile');
  profile.onLoad();
  profile.onShow();
  assert.equal(profile.data.visible[0].id, other.id);

  const readStorage = wx.getStorageSync, writeStorage = wx.setStorageSync;
  wx.getStorageSync = () => { throw Error('storage temporarily unavailable') };
  const article = page('article');
  await article.onLoad({kind: 'research', id: articleId});
  assert.equal(article.data.article.title, research.title);
  assert.equal(article.data.error, '');
  assert.match(article.data.favoriteError, /无法读取/);

  let writes = 0;
  wx.setStorageSync = (...args) => { writes++; writeStorage(...args) };
  assert.throws(() => favorites.toggle({...research, key: 'research:' + articleId, kind: 'research'}));
  article.save();
  assert.equal(writes, 0);
  profile.onShow();
  assert.match(profile.data.error, /已保留/);
  assert.equal(profile.data.visible[0].id, other.id);

  wx.getStorageSync = readStorage;
  article.readSaved();
  assert.equal(article.data.favoriteError, '');
  wx.setStorageSync = () => { throw Error('storage full') };
  article.save();
  assert.equal(article.data.saved, false);
  assert.match(article.data.favoriteError, /未能更新/);

  wx.setStorageSync = writeStorage;
  article.readSaved();
  article.save();
  assert.equal(article.data.saved, true);
  await profile.reload();
  assert.equal(profile.data.error, '');
  assert.deepEqual(profile.data.visible.map(row => row.id), [articleId, other.id]);
});

test('微信域名拒绝时显示请求配置提示，保留公开内容重试入口', async () => {
  runtime(() => { throw Error('unexpected request'); });
  wx.request = ({fail}) => fail({errMsg:'request:fail url not in domain list'});
  const discover = page('discover');
  await discover.onLoad();
  assert.match(discover.data.homeError, /请求域名尚未配置/);
  assert.deepEqual(discover.data.visible, []);
});

test('首页只读三篇，优先显示上次结果，弱网保留并能重试刷新', async () => {
  const next={...research,id:'opp-latest-home',title:'AI副业实操：一次新的验证'};
  let fail=false, stall, rows=[research];
  const calls=[];
  runtime(path=>{
    calls.push(path);
    if(fail)throw Error('offline');
    if(stall)return stall;
    return {items:rows,next_offset:null};
  });
  await page('discover').onLoad();
  let complete;
  stall=new Promise(resolve=>{complete=resolve});
  const reopened=page('discover');
  const pending=reopened.onLoad();
  assert.equal(reopened.data.highlights[0].id,articleId);
  assert.equal(reopened.data.lead.headline,research.title);
  complete({items:[next],next_offset:null});
  await pending;
  assert.equal(reopened.data.highlights[0].id,next.id);
  assert.equal(reopened.data.lead.headline,'一次新的验证');
  stall=null;
  fail=true;
  await reopened.loadHome();
  assert.match(reopened.data.homeError,/上次/);
  assert.equal(reopened.data.highlights[0].id,next.id);
  fail=false;
  rows=[];
  await reopened.loadHome();
  assert.deepEqual(reopened.data.highlights,[]);
  assert.equal(reopened.data.homeError,'');
  assert.ok(calls.every(path=>path==='/api/opportunities?limit=3&offset=0'));
});

test('正文目录只能跳到实际标题，我的页可以折叠账号但不暴露游客的跨端收藏', async () => {
  runtime(() => ({experience: {...research, markdown:'# 起点\n正文\n## 操作\n正文\n## 核对'}}));
  const detail = page('article');
  await detail.onLoad({kind: 'research', id: articleId});
  const jumps = [];
  wx.pageScrollTo = options => jumps.push(options);
  assert.deepEqual(detail.data.headings.map(heading => heading.text), ['起点','操作','核对']);
  detail.toggleContents();
  assert.equal(detail.data.contentsOpen, true);
  detail.jumpToSection(event({key: 1}));
  detail.jumpToSection(event({key: detail.data.headings[1].key}));
  assert.deepEqual(jumps, [{selector:'#section-' + detail.data.headings[1].key,offsetTop:-58,duration:200}]);
  assert.equal(detail.data.contentsOpen,false);

  const profile=page('profile');
  profile.toggleAccount();
  assert.equal(profile.data.accountExpanded,true);
  profile.chooseSavedView(event({view:'cloud'}));
  assert.equal(profile.data.savedView,'local');
  profile.setData({account:{nickname:'Fixture'}});
  profile.chooseSavedView(event({view:'cloud'}));
  assert.equal(profile.data.savedView,'cloud');
});

test('新用户直接使用微信登录，退出后仍可查看本机收藏', async () => {
  const accountApi = require('./miniprogram/lib/account');
  const user = {id: 'wechat-test-user', nickname: '测试用户', auth_method: 'wechat'};
  let logins = 0;
  runtime((path, data, header) => {
    if (path === '/api/wechat/me') return {user};
    if (path === '/api/wechat/benefit-personal') return {saved: [], active: []};
    if (path === '/api/wechat/logout') {
      assert.equal(header.Authorization, 'Bearer ' + 'a'.repeat(64));
      return {};
    }
    if (path === '/api/wechat/login') {
      assert.deepEqual(data, {code: 'mock-code', consent: true});
      return {state: 'signed-in', token: 'a'.repeat(64), expires: Math.floor(Date.now()/1000)+300, user};
    }
    throw Error(path);
  });
  wx.login = ({success}) => {
    logins++;
    success({code: 'mock-code'});
  };
  accountApi.clear();
  const profile = page('profile');
  const favorites = require('./miniprogram/lib/favorites');
  favorites.toggle({...research, key: 'research:' + articleId, kind: 'research'});
  try {
    await profile.onShow();
    assert.equal(profile.data.accountChecking, false);
    wx.showModal=({success})=>success({confirm:false});
    await profile.requestSignIn();
    assert.equal(logins, 0);
    wx.showModal=({success})=>success({confirm:true});
    await profile.requestSignIn();
    assert.equal(logins, 1);
    assert.deepEqual(profile.data.account, user);
    assert.equal(profile.data.savedView, 'local');
    assert.equal(profile.data.visible[0].id, articleId);
    await profile.signOut();
    assert.equal(accountApi.signed(), false);
    assert.equal(profile.data.account, null);
    assert.equal(profile.data.visible[0].id, articleId);
  } finally {
    accountApi.clear();
  }
});

test('微信账号注销要求本人确认和新凭证，失败时保留会话，成功后保留本机收藏', async () => {
  const accountApi = require('./miniprogram/lib/account');
  const user = {id: 'wechat-test-user', nickname: '测试用户', auth_method: 'wechat'};
  let requestedCodes = 0, deleted = false, deleteAttempts = 0, confirm = false;
  runtime((path, data, header) => {
    if (path === '/api/wechat/me') return {user};
    if (path === '/api/wechat/benefit-personal') return {saved: [], active: []};
    if (path === '/api/wechat/login') return {state: 'signed-in', token: 'b'.repeat(64), expires: Math.floor(Date.now()/1000)+300, user};
    if (path === '/api/wechat/delete') {
      assert.equal(header.Authorization, 'Bearer ' + 'b'.repeat(64));
      deleteAttempts++;
      assert.deepEqual(data, {code: 'mock-code-' + (deleteAttempts+1), confirm: true});
      if (!deleted) throw {status: 401, data: {error: '微信凭证已失效，请重试。', state: 'credential-rejected'}};
      return {ok: true};
    }
    throw Error(path);
  });
  wx.login = ({success}) => success({code: 'mock-code-' + ++requestedCodes});
  wx.showModal = ({title,success}) => {
    assert.equal(title, '注销外快账号');
    success({confirm});
  };
  const profile = page('profile');
  const favorites = require('./miniprogram/lib/favorites');
  favorites.toggle({...research, key: 'research:' + articleId, kind: 'research'});
  try {
    await profile.onShow();
    profile.setData({consent:true});
    await profile.signIn();
    profile.toggleAccount();
    profile.chooseSavedView(event({view:'cloud'}));
    await profile.deleteAccount();
    assert.equal(requestedCodes, 1);
    assert.equal(deleteAttempts, 0);
    confirm = true;
    await profile.deleteAccount();
    assert.equal(deleteAttempts, 1);
    assert.equal(accountApi.signed(), true);
    assert.equal(profile.data.account.id, user.id);
    assert.match(profile.data.accountNotice, /微信凭证已失效/);
    deleted = true;
    await profile.deleteAccount();
    assert.equal(deleteAttempts, 2);
    assert.equal(accountApi.signed(), false);
    assert.equal(profile.data.account, null);
    assert.equal(profile.data.accountExpanded, false);
    assert.equal(profile.data.savedView, 'local');
    assert.equal(profile.data.visible[0].id, articleId);
  } finally {
    accountApi.clear();
  }
});

test('首页主题使用服务端过滤并分页，开工资源按需请求', async () => {
  const {navigation}=runtime(path=>{
    const {pathname,searchParams}=new URL(path,C.ORIGIN);
    if(pathname==='/api/customer/catalog')return {goods:[material]};
    assert.equal(pathname,'/api/opportunities');
    if(searchParams.get('limit')==='3')return {items:[research],next_offset:null};
    const topic=searchParams.get('topic');
    assert.equal(topic,'design');
    const offset=Number(searchParams.get('offset'));
    return {topic,items:[offset===0?research:{...research,id:'opp-second-design'}],next_offset:offset===0?20:null};
  });
  const discover=page('discover');
  await discover.onLoad();
  await discover.chooseTopic(event({topic:'design'}));
  assert.equal(discover.data.collection,true);
  assert.equal(discover.data.topic,'design');
  await discover.load();
  assert.deepEqual(discover.data.visible.map(row=>row.id),[articleId,'opp-second-design']);
  await assert.rejects(C.list(async()=>({items:[research],next_offset:null}),'research',0,'',{topic:'design'}),/主题暂不可用/);
  discover.returnHome();
  assert.equal(discover.data.collection,false);
  assert.equal(discover.data.highlights[0].id,articleId);
  discover.openLibrary(event({kind:'materials'}));
  assert.equal(navigation.at(-1),'/pages/library/index');
  const library=page('library');
  await library.onLoad();
  assert.equal(library.data.visible[0].id,materialId);
  library.open(event({kind:'materials',id:materialId}));
  assert.equal(navigation.at(-1),'/pages/article/index?kind=materials&id='+materialId);
});

test('资料正文复制对应的正式站地址并反馈剪贴板结果', async () => {
  runtime(path => {
    if (path === '/api/materials/detail/' + materialId) {
      return {id: materialId, version: 3, kit: {title: material.title, sections: [{heading: '用法', body: '步骤'}], templates:[{title:'公开模板',text:'检查商品规格'}]}};
    }
    throw Error(path);
  });
  const article = page('article');
  await article.onLoad({kind: 'materials', id: materialId});
  wx.setClipboardData = ({fail}) => fail();
  article.copyMaterialPage();
  assert.match(article.data.materialNotice, /复制链接失败/);
  wx.setClipboardData = ({data, success}) => {
    assert.equal(data, C.ORIGIN + '/resources?kit=' + materialId);
    success();
  };
  article.copyMaterialPage();
  assert.match(article.data.materialNotice, /已复制/);
  wx.setClipboardData = ({data, success}) => {
    assert.equal(data,'检查商品规格');
    success();
  };
  article.copyTemplate(event({index:0}));
  assert.match(article.data.templateNotice.message,/已复制/);
  wx.setClipboardData = () => assert.fail('invalid template index');
  article.copyTemplate(event({index:2}));
});

test('游客不等待状态请求，微信登录超时后可直接重试', async t => {
  const A = require('./miniprogram/lib/account');
  const user = {id:'retry-fixture'};
  let logins = 0;
  const calls = [];
  runtime((path,data) => {
    calls.push(path);
    if (path === '/api/wechat/login') {
      assert.equal(data.code, 'retry-code-2');
      return {state:'signed-in',token:'e'.repeat(64),expires:Math.floor(Date.now()/1000)+300,user};
    }
    assert.equal(path, '/api/wechat/benefit-personal');
    return {saved:[], active:[]};
  });
  wx.login = ({success}) => success({code:'retry-code-'+ ++logins});
  const request = wx.request;
  let aborted = 0;
  wx.request = ({url}) => {
    assert.equal(url, C.ORIGIN+'/api/wechat/login');
    return {abort() {aborted++}};
  };
  t.mock.timers.enable({apis: ['setTimeout']});
  const profile = page('profile');
  try {
    await profile.onShow();
    assert.equal(profile.data.accountChecking, false);
    assert.equal(logins, 0);
    profile.setData({consent:true});
    const initial = profile.signIn();
    await turn();
    assert.equal(profile.data.accountBusy, true);
    t.mock.timers.tick(12000);
    await initial;
    assert.equal(aborted, 1);
    assert.equal(profile.data.accountBusy, false);
    assert.match(profile.data.accountNotice, /超时/);
    wx.request = request;
    await profile.signIn();
    assert.equal(profile.data.account.id, user.id);
    assert.equal(logins, 2);
    assert.deepEqual(calls, ['/api/wechat/login','/api/wechat/benefit-personal']);
  } finally {
    A.clear();
  }
});

test('仅在微信明确拒绝凭证时换一个新码并重试一次', async () => {
  runtime(() => {throw Error('unexpected request')});
  const {authenticate} = require('./miniprogram/lib/account');
  let logins = 0;
  const sent = [];
  wx.login = ({success}) => success({code: 'fresh-code-' + ++logins});
  wx.request = ({data,success}) => {
    sent.push(data.code);
    success({statusCode:401,data:{state:'credential-rejected'}});
  };
  await assert.rejects(authenticate(true), error => error.state === 'credential-rejected');
  assert.deepEqual(sent,['fresh-code-1','fresh-code-2']);
  wx.request = ({success}) => success({statusCode:503,data:{state:'provider-configuration'}});
  await assert.rejects(authenticate(true), error => error.state === 'provider-configuration');
  assert.equal(logins,3);
});


test('微信会话可冷启动恢复，服务端退出后重开仍为游客', async () => {
  const file=require.resolve('./miniprogram/lib/account');
  const sessionToken='c'.repeat(64);
  const calls=[];
  runtime((path,data,header) => {
    calls.push(path);
    if(path==='/api/wechat/login')return {state:'signed-in',token:sessionToken,expires:Math.floor(Date.now()/1000)+300,user:{id:'reopen-user'}};
    assert.equal(header.Authorization,'Bearer '+sessionToken);
    if(path==='/api/wechat/me')return {user:{id:'reopen-user'}};
    if(path==='/api/wechat/logout')return {ok:true};
    throw Error(path);
  });
  wx.login=({success})=>success({code:'mock-reopen-code'});
  const reopen=()=>{
    delete require.cache[file];
    return require(file);
  };
  await reopen().authenticate(true);
  const restored=reopen();
  assert.equal(restored.signed(),true);
  assert.equal((await restored.api('me',null,true)).user.id,'reopen-user');
  await restored.logout();
  assert.equal(reopen().signed(),false);
  assert.deepEqual(calls,['/api/wechat/login','/api/wechat/me','/api/wechat/logout']);
});

test('首次微信登录不打断用户，主动编辑可保存本机头像与昵称', async () => {
  const A = require('./miniprogram/lib/account');
  const user = {id:'profile-fixture', nickname:'微信用户', auth_method:'wechat'};
  const requests = [];
  runtime((path,data,header) => {
    requests.push(path);
    if (path==='/api/wechat/login') return {state:'signed-in',token:'f'.repeat(64),expires:Math.floor(Date.now()/1000)+300,user};
    if (path==='/api/wechat/benefit-personal') return {saved:[],active:[]};
    if (path==='/api/wechat/logout') return {ok:true};
    assert.equal(path,'/api/wechat/update-profile');
    assert.equal(header.Authorization,'Bearer '+'f'.repeat(64));
    assert.deepEqual(data,{nickname:'外快读者'});
    return {user:{...user,nickname:data.nickname}};
  });
  wx.login=({success})=>success({code:'profile-fixture-code'});
  wx.getFileSystemManager=()=>({
    saveFile({tempFilePath,success}) {
      assert.equal(tempFilePath,'wxfile://tmp_avatar');
      success({savedFilePath:'wxfile://local_avatar'});
    }
  });
  const profile=page('profile');
  const enter=async()=>{
    profile.setData({consent:true});
    await profile.signIn();
  };
  try {
    await enter();
    assert.equal(profile.data.profileEditing,false);
    assert.equal(profile.data.account.id,user.id);
    await profile.signOut();
    await enter();
    assert.equal(profile.data.profileEditing,false);
    profile.openProfileEditor();
    profile.chooseAvatar({detail:{avatarUrl:'wxfile://tmp_avatar'}});
    await profile.saveProfile({detail:{value:{nickname:' 外快读者 '}}});
    assert.equal(profile.data.account.nickname,'外快读者');
    assert.equal(profile.data.avatar,'wxfile://local_avatar');
    assert.equal(profile.data.profileEditing,false);
    assert.equal(require('./miniprogram/lib/profile-avatar').read(user.id),'wxfile://local_avatar');
    assert.deepEqual(requests,['/api/wechat/login','/api/wechat/benefit-personal','/api/wechat/logout','/api/wechat/login','/api/wechat/benefit-personal','/api/wechat/update-profile']);
  } finally {
    A.clear();
  }
});

test('文章分享卡使用原标题、审核封面和可重新打开的原文路径', async () => {
  const cover='/api/experience/image/'+articleId+'/2/'+'a'.repeat(64);
  const reads=[], menus=[];
  runtime(path=>{
    reads.push(path);
    assert.equal(path,'/api/experience/public?id='+articleId);
    return {experience:{...research,cover:{url:cover}}};
  });
  wx.showShareMenu=({menus:shown})=>menus.push(shown);
  const sender=page('article');
  await sender.onLoad({kind:'research',id:articleId});
  assert.deepEqual(menus,[['shareAppMessage','shareTimeline']]);
  const share=sender.onShareAppMessage();
  assert.deepEqual(share,{title:research.title,path:'/pages/article/index?kind=research&id='+articleId,imageUrl:C.ORIGIN+cover});
  assert.deepEqual(sender.onShareTimeline(),{title:research.title,query:'kind=research&id='+articleId,imageUrl:C.ORIGIN+cover});
  const recipient=page('article');
  await recipient.onLoad(Object.fromEntries(new URL(share.path,C.ORIGIN).searchParams));
  assert.equal(recipient.data.article.id,articleId);
  assert.equal(reads.length,2);
  sender.coverError();
  assert.equal(sender.onShareAppMessage().imageUrl,'/assets/brand/workbench.jpg');
  sender.setData({coverFailed:false,article:{...sender.data.article,cover:'https://unrelated.example/p.png'}});
  assert.equal(sender.onShareTimeline().imageUrl,'/assets/brand/workbench.jpg');
});

test('从朋友圈打开资料直达公开正文，不读账号、不写收藏也不复制附件链接', async () => {
  runtime(path=>{
    assert.equal(path,'/api/materials/detail/'+materialId);
    return {id:materialId,version:1,kit:{title:material.title,sections:[{heading:'用法',body:'公开正文'}]}};
  });
  const sender=page('article');
  await sender.onLoad({kind:'materials',id:materialId});
  const {query,imageUrl}=sender.onShareTimeline();
  assert.equal(imageUrl,'/assets/brand/workbench.jpg');
  wx.getEnterOptionsSync=()=>({scene:1154});
  wx.showShareMenu=()=>assert.fail('朋友圈单页不显示分享入口');
  wx.setClipboardData=()=>assert.fail('朋友圈单页不复制资料链接');
  wx.getStorageSync=()=>assert.fail('朋友圈单页不读收藏或会话');
  wx.setStorageSync=()=>assert.fail('朋友圈单页不写收藏');
  const recipient=page('article');
  await recipient.onLoad(Object.fromEntries(new URLSearchParams(query)));
  assert.equal(recipient.data.article.id,materialId);
  assert.ok(recipient.data.article.blocks.some(block=>block.text==='公开正文'));
  assert.equal(recipient.data.singlePage,true);
  recipient.save();
  recipient.copyMaterialPage();
  assert.equal(recipient.onShareAppMessage(),undefined);
  assert.equal(recipient.onShareTimeline(),undefined);
});

test('资料面板仅在服务端启用后兑换微信手机号授权码，取消后可重试', async () => {
  const A=require('./miniprogram/lib/account');
  const user={id:'phone-fixture',nickname:'微信用户',auth_method:'wechat',phone_enabled:true,phone_last4:null};
  const submitted=[];
  let release;
  runtime((path,data,header)=>{
    if(path==='/api/wechat/login')return {state:'signed-in',token:'a'.repeat(64),expires:Math.floor(Date.now()/1000)+300,user};
    if(path==='/api/wechat/benefit-personal')return {saved:[],active:[]};
    assert.equal(header.Authorization,'Bearer '+'a'.repeat(64));
    if(path==='/api/wechat/update-profile')return {user:{id:user.id,nickname:data.nickname,auth_method:'wechat'}};
    assert.equal(path,'/api/wechat/verify-phone');
    submitted.push(data);
    if(submitted.length===1)throw {status:503,data:{error:'手机号暂不可验证，请重试。'}};
    return new Promise(resolve=>{release=resolve});
  });
  wx.login=({success})=>success({code:'profile-phone-session-code'});
  const profile=page('profile');
  try{
    profile.setData({consent:true});
    await profile.signIn();
    assert.equal(profile.data.profileEditing,false);
    profile.openProfileEditor();
    profile.setData({account:{...user,phone_enabled:false}});
    await profile.verifyPhone({detail:{code:'disabled-fixture-code'}});
    assert.deepEqual(submitted,[]);
    profile.setData({account:user});
    await profile.verifyPhone({detail:{errMsg:'getPhoneNumber:fail user deny'}});
    assert.match(profile.data.phoneNotice,/已取消/);
    assert.deepEqual(submitted,[]);
    await profile.verifyPhone({detail:{code:'phone-code-1'}});
    assert.match(profile.data.phoneNotice,/重试/);
    assert.equal(profile.data.phoneBusy,false);
    const verification=profile.verifyPhone({detail:{code:'phone-code-2'}});
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(profile.data.phoneBusy,true);
    await profile.verifyPhone({detail:{code:'duplicate-fixture-code'}});
    profile.closeProfileEditor();
    assert.equal(profile.data.profileEditing,true);
    release({phone_last4:'0092'});
    await verification;
    assert.equal(profile.data.phoneBusy,false);
    assert.equal(profile.data.account.phone_last4,'0092');
    assert.equal(profile.data.phoneNotice,'');
    await profile.verifyPhone({detail:{code:'already-verified-fixture-code'}});
    assert.deepEqual(submitted,[{code:'phone-code-1'},{code:'phone-code-2'}]);
    await profile.saveProfile({detail:{value:{nickname:'外快读者'}}});
    assert.equal(profile.data.profileEditing,false);
    assert.equal(profile.data.account.nickname,'外快读者');
    assert.equal(profile.data.account.phone_enabled,true);
    assert.equal(profile.data.account.phone_last4,'0092');
  }finally{A.clear()}
});

test('发现搜索使用完整目录并忽略清空前的过期响应', async () => {
  const later = {...research,id:'opp-result-later',title:'后续案例'};
  const calls = [];
  let release;
  runtime(path => {
    if(path==='/api/customer/catalog')return {goods:[]};
    calls.push(path);
    const query=new URL(path,C.ORIGIN).searchParams.get('q');
    if(query==='等网络')return new Promise(resolve=>{release=resolve});
    return query==='后续案例'?{items:[later],next_offset:null}:{items:[research],next_offset:20};
  });
  const discover=page('discover');
  await discover.onLoad();
  discover.search({detail:{value:'后续案例'}});
  assert.equal(calls.length,1);
  await discover.submitSearch();
  assert.deepEqual(discover.data.visible.map(row=>row.id),[later.id]);
  assert.equal(new URL(calls.at(-1),C.ORIGIN).searchParams.get('q'),'后续案例');

  discover.search({detail:{value:'等网络'}});
  const pending=discover.submitSearch();
  await turn();
  await discover.clearSearch();
  release({items:[later],next_offset:null});
  await pending;
  assert.equal(discover.data.query,'');
  assert.deepEqual(discover.data.visible.map(row=>row.id),[research.id]);
});

test('资源首页只需模板目录，副业库按服务端方向和关键词查找', async () => {
  const paths=[];
  runtime(path=>{
    paths.push(path);
    if(path==='/api/customer/catalog')return {goods:[material]};
    assert.ok(path.startsWith('/api/handbook?'));
    return {items:[book],next_offset:24};
  });
  const library=page('library');
  await library.onLoad();
  assert.deepEqual(paths,['/api/customer/catalog']);
  assert.equal(library.data.template.id,materialId);
  await library.choose(event({kind:'materials'}));
  assert.deepEqual(paths,['/api/customer/catalog']);
  assert.equal(library.data.overview,false);
  await library.choose(event({kind:'handbook'}));
  await library.chooseCategory(event({category:'tech'}));
  library.search({detail:{value:'未出现在标题的词'}});
  assert.equal(paths.at(-1),'/api/handbook?offset=0&category=tech');
  await library.submitSearch();
  await library.load();
  const params=new URL(paths.at(-1),C.ORIGIN).searchParams;
  assert.equal(params.get('category'),'tech');
  assert.equal(params.get('q'),'未出现在标题的词');
  assert.equal(params.get('offset'),'24');
  assert.equal(library.data.visible[0].id,book.name,'服务端可能匹配正文，客户端不能再按标题过滤掉');
  await library.goOverview();
  assert.equal(library.data.template.id,materialId);
  assert.equal(paths.filter(path=>path==='/api/customer/catalog').length,1);
});

test('首页焦点保留审核摘要、原始链接和封面失败回退', async () => {
 const image='/api/experience/image/'+articleId+'/2/'+'a'.repeat(64);
 const summary='四页合成样稿已做验证，保留测试范围和限制。';
 const {navigation}=runtime(path=>{
  assert.equal(path,'/api/opportunities?limit=3&offset=0');
  return {items:[{...research,title:'AI副业实操：给电子练习册做四页可点击标签模板，改顺序也能找到章节',summary,cover:{url:image}},
    {...research,id:'opp-second-card',cover:{url:'https://example.org/image.png'}}],next_offset:null};
 });
 const discover=page('discover');
 await discover.onLoad();
 assert.equal(discover.data.lead.headline,'给电子练习册做四页可点击标签模板');
 assert.equal(discover.data.lead.summary,summary);
 assert.equal(discover.data.lead.cover,C.ORIGIN+image);
 assert.equal(discover.data.highlights[1].cover,null);
 discover.hideLeadCover(event({cover:'https://example.org/ignored.png'}));
 assert.equal(discover.data.failedCover,'');
 discover.hideLeadCover(event({cover:C.ORIGIN+image}));
 assert.equal(discover.data.failedCover,C.ORIGIN+image);
 discover.open(event({kind:'research',id:discover.data.lead.id}));
 assert.equal(navigation.at(-1),'/pages/article/index?kind=research&id='+articleId);
});


test('实战正文提供真实样稿、做法和验收跳转，没有匹配章节时不提供捷径', async () => {
  const markdown='## 从问题开始\n解释\n## 可以直接交给店主的样品结果\n成品\n## 完整可运行的制作脚本\n步骤\n## 小试单怎么确定验收\n检查';
  runtime(()=>({experience:{...research,markdown}}));
  const jumps=[];
  wx.pageScrollTo=point=>jumps.push(point.selector);
  const reader=page('article');
  await reader.onLoad({kind:'research',id:articleId});
  assert.deepEqual(reader.data.practical.map(section=>section.label),['看样稿','看做法','看试单验收']);
  assert.equal(reader.data.practical[0].title,'可以直接交给店主的样品结果');
  reader.jumpToSection(event({key:reader.data.practical[0].key}));
  assert.deepEqual(jumps,['#section-'+reader.data.practical[0].key]);
  runtime(()=>({experience:research}));
  await reader.load();
  assert.deepEqual(reader.data.practical,[]);
  runtime(()=>({experience:{...research,markdown}}));
  wx.getEnterOptionsSync=()=>({scene:1154});
  const shared=page('article');
  await shared.onLoad({kind:'research',id:articleId});
  assert.deepEqual(shared.data.practical,[]);
});
