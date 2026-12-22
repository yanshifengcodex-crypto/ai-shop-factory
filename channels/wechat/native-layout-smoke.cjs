// Run against an isolated WeChat DevTools tourist simulator with automation enabled.
const assert = require('node:assert/strict');
const {setTimeout: sleep} = require('node:timers/promises');
const path = require('node:path');
const sdk = process.env.WAIKUAI_WECHAT_AUTOMATOR || 'miniprogram-automator';
const launcherPath = sdk.startsWith('/') ? path.join(sdk, 'out/Launcher') : sdk + '/out/Launcher';
// The 0.13 SDK's public connect also probes the simulator version. An
// already-running simulator can serve page queries while that probe stalls.
const Launcher = require(launcherPath).default;
const deadline = setTimeout(() => {
  console.error('WeChat native layout smoke timed out');
  process.exit(1);
}, 45000);
deadline.unref();

async function ready(app, route, readyState) {
  for (let attempt = 0; attempt < 30; attempt++) {
    const state = await app.evaluate(() => {
      const pages = getCurrentPages();
      const page = pages[pages.length - 1];
      return page && {route: page.route, data: page.data};
    });
    if (state?.route === route && readyState(state.data)) {
      await sleep(250);
      return state.data;
    }
    await sleep(250);
  }
  throw Error('WeChat page did not become ready: ' + route);
}

async function bounds(app, selectors) {
  return app.evaluate(names => new Promise(resolve => {
    const query = wx.createSelectorQuery();
    for (const name of names) query.selectAll(name).boundingClientRect();
    query.exec(items => resolve(Object.fromEntries(names.map((name, index) => [name, items[index]]))));
  }), selectors);
}

function fits(container, controls) {
  assert.ok(container && controls.length, 'Expected native container and controls');
  for (const control of controls) {
    assert.ok(control.width > 0 && control.left >= container.left - 1 &&
      control.right <= container.right + 1, 'Native control exceeds its container');
  }
}

function fullWidth(container, controls) {
  fits(container, controls);
  for (const control of controls) {
    assert.ok(Math.abs(control.width - container.width) <= 1, 'Native control did not fill its row');
  }
}

async function main() {
  const port = Number(process.argv[2] || 9420);
  assert.ok(Number.isInteger(port) && port > 0 && port <= 65535, 'Invalid automation port');
  const app = await new Launcher().connectTool({wsEndpoint: 'ws://127.0.0.1:' + port});
  try {
    await app.switchTab('/pages/discover/index');
    const discover = await ready(app, 'pages/discover/index', data => !data.busy && data.visible.length > 1);
    const home = await bounds(app, ['.home-intro', '.home-heading', '.home-art', '.home-search', '.quick-grid', '.quick', '.feature', '.feature-media', '.feature-image', '.feature-title', '.material-grid', '.material-card', '.entry']);
    fits(home['.home-intro'][0], [...home['.home-heading'], ...home['.home-art']]);
    assert.ok(home['.home-heading'][0].right <= home['.home-art'][0].left, 'Brand image overlaps the heading');
    assert.ok(home['.home-search'][0].bottom <= home['.feature'][0].top, 'Search must appear before the featured case');
    assert.equal(home['.quick'].length, 4);
    fits(home['.quick-grid'][0], home['.quick']);
    for (const [index, button] of home['.quick'].entries()) {
      assert.ok(button.height >= 44 && button.width >= 44, 'Category hit area is too small');
      for (const previous of home['.quick'].slice(0,index)) {
        assert.ok(previous.right <= button.left || previous.bottom <= button.top,
          'Category buttons overlap');
      }
    }
    fullWidth(home['.quick-grid'][0], [...home['.feature'], ...home['.entry']]);
    fits(home['.feature'][0], [...home['.feature-media'], ...home['.feature-title']]);
    fullWidth(home['.feature-media'][0], home['.feature-image']);
    assert.ok(home['.feature-title'][0].right <= home['.feature-media'][0].left, 'Cover overlaps the research title');
    if (home['.material-grid'].length) fits(home['.material-grid'][0], home['.material-card']);

    await app.switchTab('/pages/library/index');
    await ready(app, 'pages/library/index', data => !data.busy && data.visible.length > 0);
    const library = await bounds(app, ['.entry-list', '.entry', '.resource-tabs', '.tab']);
    fullWidth(library['.entry-list'][0], library['.entry']);
    fits(library['.resource-tabs'][0], library['.tab']);

    await app.navigateTo('/pages/article/index?kind=research&id=' + encodeURIComponent(discover.visible[0].id));
    await ready(app, 'pages/article/index', data => !data.busy && !!data.article);
    const reader = await bounds(app, ['.reader-actions', '.reader-actions .primary', '.reader-actions .outline-button']);
    const save = reader['.reader-actions .primary'][0];
    const share = reader['.reader-actions .outline-button'][0];
    assert.ok(save && share, 'Expected both native reader actions');
    fits(reader['.reader-actions'][0], [save, share]);
    assert.ok(save.right <= share.left, 'Reader actions overlap');
    await app.switchTab('/pages/profile/index');
    await ready(app, 'pages/profile/index', data => !data.accountChecking && !data.account);
    const personal = await bounds(app, ['.guest-panel', '.guest-panel .consent', '.login-primary']);
    const consent = personal['.guest-panel .consent'][0];
    const login = personal['.login-primary'][0];
    assert.ok(consent && login, 'Expected native consent and WeChat sign-in controls');
    fits(personal['.guest-panel'][0], [consent, login]);
    assert.ok(consent.bottom <= login.top, 'Consent and sign-in controls overlap');
    console.log('Native layout passed: discovery, resources, article actions and profile');
  } finally {
    await app.disconnect();
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
