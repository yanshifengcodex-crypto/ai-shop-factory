const search = document.querySelector('#source-search');
const status = document.querySelector('#source-count');
const list = document.querySelector('#source-list');
const pagination = document.querySelector('#source-pagination');
const previous = document.querySelector('#source-previous');
const next = document.querySelector('#source-next');
const pageSize = 50;
let links = [];
let page = 0;

function link(text, url) {
  const anchor = document.createElement('a');
  anchor.textContent = text;
  anchor.href = url;
  anchor.rel = 'noreferrer';
  return anchor;
}

function render() {
  const query = search.value.trim().toLocaleLowerCase();
  const matches = links.filter(row =>
    [row.title, row.category, row.source.repo].join(' ').toLocaleLowerCase().includes(query)
  );
  const start = page * pageSize;
  const rows = matches.slice(start, start + pageSize).map(row => {
    const li = document.createElement('li');
    const source = row.source;
    const filePath = source.path.split('/').map(encodeURIComponent).join('/');
    const original = `https://github.com/${source.repo}/blob/${source.revision}/${filePath}#L${source.line}`;
    li.dataset.sourceId = row.id;
    const date = document.createElement('time');
    date.dateTime = row.source_updated_at;
    date.textContent = row.source_updated_at.slice(0, 10);
    li.append(link(row.title, row.url), ` · ${row.category} · `, date,
      ' · ', link(source.repo, original));
    return li;
  });
  list.replaceChildren(...rows);
  status.textContent = matches.length
    ? `共 ${matches.length} 条线索，当前显示 ${start + 1}–${start + rows.length} 条`
    : '没有符合条件的线索';
  pagination.hidden = matches.length <= pageSize;
  previous.disabled = page === 0;
  next.disabled = start + pageSize >= matches.length;
}

search.addEventListener('input', () => {
  page = 0;
  render();
});
previous.addEventListener('click', () => {
  page -= 1;
  render();
});
next.addEventListener('click', () => {
  page += 1;
  render();
});

async function load() {
  try {
    const response = await fetch('/source-link-catalog.json');
    if (!response.ok) throw new Error('catalog unavailable');
    links = await response.json();
    search.disabled = false;
    render();
  } catch {
    status.textContent = '暂时无法加载线索，请刷新页面重试。';
  }
}
load();
