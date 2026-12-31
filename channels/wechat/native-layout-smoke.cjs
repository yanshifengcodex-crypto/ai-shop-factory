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
    const discover = await ready(app, 'pages/discover/index', data => !data.homeBusy && data.highlights.length > 0);
    const home = await bounds(app, ['.discover-shell', '.home-search', '.discover-topic-grid', '.discover-topic', '.home-masthead', '.home-masthead-primary', '.home-masthead-secondary', '.feature', '.home-feature-art', '.feature-title', '.discover-resource', '.entry']);
    assert.ok(home['.home-masthead'][0].bottom <= home['.feature'][0].top, 'The discovery masthead should precede the example');
    fits(home['.home-masthead'][0], [...home['.home-masthead-primary'], ...home['.home-masthead-secondary']]);
    assert.ok(home['.feature'][0].bottom <= home['.home-search'][0].top, 'The practical example should precede search');
    assert.equal(home['.discover-topic'].length, 4);
    assert.equal(home['.discover-resource'].length, 3);
    fits(home['.discover-topic-grid'][0], home['.discover-topic']);
    for (const [index, button] of home['.discover-topic'].entries()) {
      assert.ok(button.height >= 44 && button.width >= 44, 'Topic hit area is too small');
      for (const previous of home['.discover-topic'].slice(0,index)) {
        assert.ok(previous.right <= button.left || previous.bottom <= button.top,'Topic buttons overlap');
      }
    }
    fullWidth(home['.discover-topic-grid'][0], [...home['.feature'], ...home['.entry']]);
    fits(home['.feature'][0], [...home['.home-feature-art'], ...home['.feature-title']]);

    await app.switchTab('/pages/library/index');
    await ready(app, 'pages/library/index', data => data.overview && !data.templateBusy);
    const library = await bounds(app, ['.resource-route-list', '.resource-route', '.resource-pick-card']);
    assert.equal(library['.resource-route'].length, 4);
    fullWidth(library['.resource-route-list'][0], library['.resource-route']);
    assert.ok(library['.resource-route'].every(control=>control.height>=44), 'Resource route is below minimum touch height');

    await app.navigateTo('/pages/article/index?kind=research&id=' + encodeURIComponent(discover.highlights[0].id));
    await ready(app, 'pages/article/index', data => !data.busy && !!data.article);
    const reader = await bounds(app, ['.reader-actions', '.reader-actions .primary', '.reader-actions .outline-button']);
    const save = reader['.reader-actions .primary'][0];
    const share = reader['.reader-actions .outline-button'][0];
    assert.ok(save && share, 'Expected both native reader actions');
    fits(reader['.reader-actions'][0], [save, share]);
    assert.ok(save.right <= share.left, 'Reader actions overlap');
    await app.switchTab('/pages/profile/index');
    await ready(app, 'pages/profile/index', data => !data.accountChecking && !data.account);
    const personal = await bounds(app, ['.guest-panel', '.guest-panel .subtle-button', '.login-primary']);
    const privacy = personal['.guest-panel .subtle-button'][0];
    const login = personal['.login-primary'][0];
    assert.ok(privacy && login, 'Expected privacy guide and native sign-in controls');
    fits(personal['.guest-panel'][0], [privacy, login]);
    assert.ok(login.bottom <= privacy.top, 'Privacy and sign-in controls overlap');
    console.log('Native layout passed: discovery, resources, article actions and profile');
  } finally {
    await app.disconnect();
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
