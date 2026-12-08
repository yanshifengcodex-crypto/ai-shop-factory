'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const newForm = $('agentNew'), sendForm = $('agentSend'), chatList = $('agentChats');
  const [createButton, sendButton] = [newForm, sendForm].map(form => form.querySelector('button'));
  const status = $('agentStatus'), feed = $('agentMessages'), retry = $('agentRetry');
  let active = null, loadId = 0, connected = false, pending = false;

  async function api(path, data) {
    const options = data === undefined ? {} : {
      method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(data)
    };
    const res = await fetch('/api/admin/agent/chats' + path, options);
    const body = await res.json();
    if (!res.ok) throw Error(body.error || '助手请求失败，请重试');
    return body;
  }

  function select(button, selected) {
    if (selected) button.setAttribute('aria-current','true');
    else button.removeAttribute('aria-current');
  }

  function controls() {
    createButton.disabled = !connected;
    sendButton.disabled = !connected || !active || pending;
  }

  function renderChat(chat) {
    $('agentTitle').textContent = chat.title;
    feed.replaceChildren(...chat.messages.map(({role, text}) => {
      const entry = document.createElement('div'), author = document.createElement('span');
      entry.className = 'agent-message';
      entry.dataset.role = role;
      author.textContent = role === 'user' ? '你' : '多鱼';
      entry.append(author, document.createTextNode(text));
      return entry;
    }));
    feed.scrollTop = feed.scrollHeight;
  }

  async function showChat(id) {
    const cursor = ++loadId;
    active = null;
    controls();
    status.textContent = '正在读取聊天…';
    try {
      const chat = await api('/' + id);
      if (cursor !== loadId) return;
      active = chat.id;
      renderChat(chat);
      for (const b of chatList.querySelectorAll('button')) select(b, b.dataset.id === active);
      status.textContent = '';
    } catch (e) {
      if (cursor === loadId) status.textContent = e.message;
    } finally {
      controls();
    }
  }

  async function loadChats() {
    try {
      const chats = await api('');
      connected = true;
      retry.hidden = true;
      chatList.replaceChildren(...chats.items.map(({id, title}) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'secondary';
        button.textContent = title;
        button.dataset.id = id;
        select(button, id === active);
        button.addEventListener('click', () => showChat(id));
        return button;
      }));
      status.textContent = '';
    } catch (e) {
      connected = false;
      status.textContent = e.message;
      retry.hidden = false;
    }
    controls();
  }

  newForm.addEventListener('submit', async e => {
    e.preventDefault();
    createButton.disabled = true;
    try {
      const chat = await api('', {title: newForm.elements.title.value.trim() || '新聊天'});
      newForm.reset();
      await loadChats();
      await showChat(chat.id);
    } catch (error) {
      status.textContent = error.message;
    } finally {
      controls();
    }
  });

  sendForm.addEventListener('submit', async e => {
    e.preventDefault();
    const text = sendForm.elements.text.value.trim(), id = active;
    if (!id || !text || pending) return;
    pending = true;
    controls();
    status.textContent = '多鱼正在处理…';
    try {
      await api('/' + id + '/messages', {text});
      if (sendForm.elements.text.value.trim() === text) sendForm.reset();
      if (active === id) await showChat(id);
    } catch (error) {
      if (active === id) status.textContent = error.message;
    } finally {
      pending = false;
      controls();
    }
  });
  retry.addEventListener('click', loadChats);
  controls();
  loadChats();
})();
