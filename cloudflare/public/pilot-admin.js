'use strict';

const adminList = document.getElementById('pilotAdminList');
const adminStatus = document.getElementById('pilotAdminStatus');
const refresh = document.getElementById('pilotAdminRefresh');
const kinds = {catalog: '商品资料、表格或上架', 'finding-work': '找一份对口的活', other: '其他实际工作'};
const frequencies = {weekly: '几乎每周', monthly: '当月几次', once: '当月一次', none: '当月没有'};
const stages = {new: '新记录', interviewed: '已访谈', tested: '已实际试用', returned: '观察到再次使用', closed: '已结束'};
const format = new Intl.DateTimeFormat('zh-CN', {
  timeZone: 'Asia/Shanghai', dateStyle: 'medium', timeStyle: 'short'
});

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function feedback(node, message, error = false) {
  node.textContent = message;
  node.dataset.error = String(error);
}

async function request(options) {
  const response = await fetch('/api/admin/pilot', {cache: 'no-store', ...options});
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    const fallback = response.status === 401 ? '经营登录已失效，请重新登录。' : '暂时无法读取或保存，请重试。';
    throw new Error(body?.error || fallback);
  }
  return body;
}

function makeStageForm(item) {
  const form = element('form', undefined, 'pilot-admin-stage');
  const label = element('label', '跟进阶段');
  const select = element('select');
  const savedStage = Object.hasOwn(stages, item.stage) ? item.stage : 'new';
  for (const [value, text] of Object.entries(stages)) select.add(new Option(text, value));
  select.value = savedStage;
  label.append(select);
  const button = element('button', '保存阶段', 'pilot-secondary');
  button.type = 'submit';
  const notice = element('p', undefined, 'pilot-feedback');
  notice.setAttribute('role', 'status');
  form.append(label, button);
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (button.disabled) return;
    const stage = select.value;
    button.disabled = true;
    select.disabled = true;
    feedback(notice, '正在保存…');
    try {
      await request({
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({id: item.id, stage})
      });
      feedback(notice, '已保存。');
    } catch (error) {
      feedback(notice, error.message, true);
    } finally {
      button.disabled = false;
      select.disabled = false;
    }
  });
  return [form, notice];
}

function makeItem(item) {
  const itemNode = element('article', undefined, 'pilot-admin-item');
  const created = Number(item.created);
  const time = Number.isSafeInteger(created) && created > 0 && created < 1e13
    ? format.format(new Date(created < 1e12 ? created * 1000 : created))
    : '时间未知';
  const kind = Object.hasOwn(kinds, item.kind) ? kinds[item.kind] : '其他实际工作';
  const frequency = Object.hasOwn(frequencies, item.frequency) ? frequencies[item.frequency] : '频率未知';
  itemNode.append(
    element('h2', kind),
    element('p', frequency + ' · ' + time + ' · ' + item.id, 'pilot-admin-meta'),
    element('p', item.description, 'pilot-admin-description'),
    element('p', item.email ? '同意回访 · ' + item.email : '未添加回访邮箱', 'pilot-admin-contact'),
    ...makeStageForm(item)
  );
  return itemNode;
}

async function load() {
  refresh.disabled = true;
  feedback(adminStatus, '正在读取研究记录…');
  try {
    const data = await request();
    if (!Array.isArray(data?.items)) throw new Error('未收到研究记录，请重试。');
    adminList.replaceChildren(...data.items.map(makeItem));
    feedback(adminStatus, data.items.length ? '显示 ' + data.items.length + ' 条近期记录。' : '目前还没有人提交经历。');
  } catch (error) {
    adminList.replaceChildren();
    feedback(adminStatus, error.message, true);
  } finally {
    refresh.disabled = false;
  }
}

refresh.addEventListener('click', load);
load();
