const taxonomy = {
  digital: [
    ['影音设备', [['耳机', /耳机/], ['音箱', /音箱/]]],
    ['充电与连接', [['充电器与充电底座', /充电|快充|氮化镓/], ['存储设备', /硬盘|存储/]]],
    ['桌面外设', [['键盘与输入设备', /键盘|鼠标/], ['桌面照明', /挂灯|灯/]]]
  ],
  home: [
    ['饮具与桌面', [['杯壶茶具', /杯|壶|咖啡|茶具/]]],
    ['起居陈设', [['床品与织物', /棉|床|枕|毯/], ['家居香氛', /香薰|香氛/], ['家具与收纳', /桌|椅|收纳/]]]
  ],
  care: [
    ['护肤清洁', [['面部护理', /洁面|精华|防晒/], ['身体护理', /身体乳|护手霜|润肤/]]],
    ['日常洗护', [['头发护理', /洗发|护发/], ['口腔护理', /牙刷|口腔/]]]
  ],
  food: [
    ['茶饮与冲泡', [['咖啡', /咖啡/], ['原叶茶', /茶|乌龙/], ['蜂蜜与饮品', /蜂蜜|雪蜜|蜂浆/]]],
    ['零食与主食', [['坚果与巧克力', /坚果|巧克力|生巧/], ['米面谷物', /燕麦|谷物|稻米|新米/]]]
  ]
};

export function categoryPath(product) {
  for (const [department, leaves] of taxonomy[product.categoryId] || []) {
    const leaf = leaves.find(([, pattern]) => pattern.test(product.title || product.name || ''));
    if (leaf) return [department, leaf[0]];
  }
  return ['其他', '其他商品'];
}

export function searchSuggestions(state, query) {
  const keyword = String(query || '').trim().toLowerCase();
  if (!keyword || state.flags?.empty) return [];
  const activeShops = state.shops.filter(item => item.active !== false);
  const shopIds = new Set(activeShops.map(item => item.id));
  const candidates = [];
  for (const item of state.products.filter(item => item.status === '销售中' && shopIds.has(item.shopId))) {
    candidates.push({ label: item.title || item.name, kind: '商品' }, { label: item.brand, kind: '品牌' });
  }
  candidates.push(...activeShops.map(item => ({ label: item.name, kind: '门店' })));
  const present = new Set();
  return candidates.filter(item => {
    if (!item.label || !item.label.toLowerCase().includes(keyword) || present.has(item.label)) return false;
    present.add(item.label);
    return true;
  }).sort((a, b) => Number(b.label.toLowerCase().startsWith(keyword)) - Number(a.label.toLowerCase().startsWith(keyword))).slice(0, 8);
}

export function bindSearchSuggestions(form, getState, escape) {
  const input = form.elements.query;
  const list = form.querySelector('[data-search-suggestions]');
  let results = [];
  let index = -1;
  input.setAttribute('role', 'combobox');
  input.setAttribute('aria-autocomplete', 'list');
  input.setAttribute('aria-controls', list.id);
  input.setAttribute('aria-expanded', 'false');
  input.autocomplete = 'off';

  function close() {
    index = -1;
    list.hidden = true;
    input.removeAttribute('aria-activedescendant');
    input.setAttribute('aria-expanded', 'false');
  }

  function open() {
    results = searchSuggestions(getState(), input.value);
    if (!results.length) return close();
    index = -1;
    input.removeAttribute('aria-activedescendant');
    list.innerHTML = results.map((item, number) => `<li id="${list.id}-${number}" role="option" aria-selected="false" data-suggestion="${number}"><span>${escape(item.label)}</span><small>${escape(item.kind)}</small></li>`).join('');
    list.hidden = false;
    input.setAttribute('aria-expanded', 'true');
  }

  function apply(position) {
    if (!results[position]) return;
    input.value = results[position].label;
    close();
    form.requestSubmit();
  }

  input.addEventListener('input', open);
  input.addEventListener('focus', open);
  input.addEventListener('blur', close);
  input.addEventListener('keydown', event => {
    if (event.isComposing) return;
    if (event.key === 'Escape' && !list.hidden) { event.preventDefault(); close(); return; }
    if (event.key === 'Enter' && !list.hidden && index >= 0) { event.preventDefault(); apply(index); return; }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    if (list.hidden) open();
    if (list.hidden) return;
    event.preventDefault();
    index = event.key === 'ArrowDown' ? (index + 1) % results.length : index <= 0 ? results.length - 1 : index - 1;
    [...list.children].forEach((option, number) => option.setAttribute('aria-selected', String(number === index)));
    input.setAttribute('aria-activedescendant', list.children[index].id);
    list.children[index].scrollIntoView({ block: 'nearest' });
  });
  list.addEventListener('pointerdown', event => event.preventDefault());
  list.addEventListener('click', event => {
    const option = event.target.closest('[data-suggestion]');
    if (option) apply(Number(option.dataset.suggestion));
  });
  form.addEventListener('submit', close);
  return close;
}
