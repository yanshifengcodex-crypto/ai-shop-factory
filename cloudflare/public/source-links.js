const searchTools = document.querySelector('#source-search-tools');
const search = document.querySelector('#source-search');
const status = document.querySelector('#source-count');
const groups = [...document.querySelectorAll('.source-group')].map(group => ({
  group,
  source: [...group.querySelectorAll('h2, p')].map(node => node.textContent).join(' '),
  rows: [...group.querySelectorAll('[data-source-id]')]
}));

function filter() {
  const query = search.value.trim().toLocaleLowerCase();
  let total = 0;
  for (const {group, source, rows} of groups) {
    let count = 0;
    for (const row of rows) {
      row.hidden = !`${source} ${row.textContent}`.toLocaleLowerCase().includes(query);
      if (!row.hidden) count += 1;
    }
    group.hidden = count === 0;
    total += count;
  }
  status.textContent = query ? `找到 ${total} 条线索` : status.dataset.initialText;
}

status.dataset.initialText = status.textContent;
searchTools.hidden = false;
search.addEventListener('input', filter);
