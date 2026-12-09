import { authenticateBuyer, getActor, setActor, clearActor, roleLinks, roleNames } from '../app/session.mjs?v=bbc-accounts1';
import { getState, subscribe, dispatch } from '../store/index.mjs';
import { quote, visibleOrders, visibleInvoices, invoiceLimits, refundPreview } from '../domain/index.mjs';
import { activeCoupons, activePromotions, buyerAppearance, describePromotion, effectiveVariant, shopPromotionsFor } from '../domain/operations.mjs';
import { activeCampaigns, campaignReady, returnRows } from '../domain/engagement.mjs';
import { buyerPhoto, createEngagementUi, engagementActions } from '../ui/buyer-engagement.mjs';
import { bindSearchSuggestions, categoryPath } from '../ui/buyer-discovery.mjs';

const channel = document.body.dataset.buyer;
const mobile = channel === 'h5';
const node = selector => document.querySelector(selector);
const all = selector => [...document.querySelectorAll(selector)];
const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const yuan = value => `¥${((Number(value) || 0) / 100).toFixed(2)}`;
const dateTimeFormat = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const timeLabel = value => value && Number.isFinite(Date.parse(value)) ? dateTimeFormat.format(new Date(value)) : '—';
const integer = new Intl.NumberFormat('zh-CN');
const actor = () => ({ ...getActor('buyer'), channel });
const member = state => state.members.find(item => item.id === actor().id && item.active !== false);
const cartOf = state => state.cart[actor().id] || [];
const shopFor = (state, id) => state.shops.find(shop => shop.id === id);
const published = state => state.flags?.empty ? [] : state.products.filter(item => item.status === '销售中' && shopFor(state, item.shopId)?.active !== false);
const onSale = (state, id) => published(state).find(item => item.id === id);
const stock = item => Math.max(0, Number(item?.stock) || 0);
const titleOf = item => item.title || item.name;
const labelOf = item => item.label || item.name;
const groups = [
  { id: 'digital', name: '数码3C', detail: '降噪耳机 / 氮化镓 / 外设', short: '数码', tone: '' },
  { id: 'home', name: '品质家居', detail: '咖啡器具 / 床品 / 收纳', short: '家居', tone: 'teal' },
  { id: 'care', name: '植萃个护', detail: '润肤 / 洁面 / 洗护', short: '个护', tone: 'gold' },
  { id: 'food', name: '臻选食品', detail: '咖啡 / 茶饮 / 坚果', short: '食品', tone: '' }
];
const sorts = [['default', '综合推荐'], ['sales', '销量优先'], ['price-asc', '价格从低到高'], ['price-desc', '价格从高到低']];
const allCategories = { id: 'all', name: '全部分类', detail: '数码 · 家居 · 个护 · 食品' };
const filter = { query: '', category: 'all', department: '', leaf: '', shop: '', brand: '', region: '', tag: '', min: '', max: '', sort: 'default', campaign: '', promotion: false };
const featuredIds = ['self', 'flagship', 'qingyan', 'community'];
const defaultAddress = '上海市徐汇区桂平路555号';
const statusBadges = {
  待付款: 'gold', 待发货: 'blue', 已发货: 'blue', 待收货: 'blue', 已完成: 'teal', 已取消: 'neutral',
  待审核: 'gold', 待退货: 'gold', 待验货: 'blue', 退款完成: 'teal', 退款失败: 'danger', 已驳回: 'danger'
};
const categoryOf = item => groups.find(group => item.categoryId === group.id || item.category === group.name) || groups[0];
const productImage = item => /^assets\/[\w.-]+\.(?:png|webp|jpe?g)$/i.test(item.image || item.img)
  ? item.image || item.img : `assets/cat_${categoryOf(item).id}.png`;
const iconPlus = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';
const appearanceTitle = node('[data-appearance-title]');
const appearanceNotice = node('[data-appearance-notice]');
const baselineTitle = appearanceTitle.cloneNode(true);
const baselineNotice = appearanceNotice.textContent;
const heroImage = node(mobile ? '.h5-hero img' : '.hero-banner img');
const heroImageDefault = heroImage.getAttribute('src');
let lastAppearance;
const bannerPicker=document.createElement('button');
bannerPicker.type='button';
bannerPicker.className='btn btn-sm buyer-banner-picker';
bannerPicker.hidden=true;
if(!mobile)heroImage.parentElement.append(bannerPicker);
const closeSuggestions = bindSearchSuggestions(node('[data-search]'), getState, escape);

const dialog = document.createElement('dialog');
dialog.className = 'buyer-dialog';
dialog.id = 'buyer-dialog';
dialog.setAttribute('aria-labelledby', 'buyer-dialog-title');
dialog.innerHTML = '<header class="drawer-head"><h2 id="buyer-dialog-title"></h2><button class="btn btn-sm" type="button" data-action="close">关闭</button></header><div class="drawer-body" id="buyer-dialog-body"></div><footer class="drawer-foot" id="buyer-dialog-footer"></footer>';
document.body.append(dialog);
const drawerTitle = node('#buyer-dialog-title');
const drawerBody = node('#buyer-dialog-body');
const drawerFooter = node('#buyer-dialog-footer');
let view = '';
let pendingLogin;
let productSelection;
let activeShopId = '';
let activeBrandName = '';
let commandBusy = false;
let lastTrigger;
let quotedPayAmount;
let orderFilter = '';
let activeCatGroup = groups[0].id;
let activeOrderId = '';
let quickOrderLine;
let activeOffer;

const toast = document.createElement('div');
toast.className = 'toast';
toast.setAttribute('role', 'status');
document.body.append(toast);
let toastTimer;

function notify(message) {
  toast.textContent = message;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 2500);
}

const button = (action, label, primary = false) => `<button type="button" class="btn${primary ? ' btn-primary' : ''}" data-action="${action}">${label}</button>`;
const badge = status => `<span class="badge badge-${statusBadges[status] || 'neutral'}">${escape(status)}</span>`;

function show(nextView, title, body, footer = '') {
  view = nextView;
  drawerTitle.textContent = title;
  drawerBody.innerHTML = `<p class="buyer-alert" data-panel-error role="alert" hidden></p>${body}`;
  drawerFooter.innerHTML = footer;
  if (!dialog.open) {
    lastTrigger = document.activeElement;
    dialog.showModal();
  }
  drawerBody.scrollTop = 0;
  paintTab();
}

function paintTab() {
  if (!mobile) return;
  const tab = ['cart', 'checkout'].includes(view) ? 'cart' : ['account', 'orders', 'order-detail', 'refund', 'sendback', 'login'].includes(view) ? 'account' : ['shops', 'categories'].includes(view) ? 'categories' : 'home';
  all('.h5-tab').forEach(button => {
    const active = button.dataset.action === tab;
    button.classList.toggle('active', active);
    if (active) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  });
}

function showError(error) {
  if (!dialog.open) return notify(error.message);
  const target = node('[data-panel-error]');
  target.textContent = error.message;
  target.hidden = false;
}

async function runCommand(type, input) {
  if (commandBusy) return null;
  commandBusy = true;
  try {
    return { value: await dispatch(actor(), type, input) };
  } catch (error) {
    showError(error);
    return null;
  } finally {
    commandBusy = false;
  }
}

function requireMember(resume, { enterpriseOnly = false } = {}) {
  const customer = member(getState());
  if (customer && (!enterpriseOnly || customer.level === '企业会员')) return resume();
  pendingLogin = { resume, enterpriseOnly };
  const help = enterpriseOnly ? '请使用企业会员账号登录' : '登录后可领取优惠券、跨门店下单和查询订单。';
  show('login', '登录会员商城', `<form id="buyer-login" class="buyer-stack">
    <p class="buyer-help">${help}</p>
    <label class="buyer-field">会员账号<input class="input" type="text" name="account" inputmode="numeric" autocomplete="username" maxlength="11" required></label>
    <label class="buyer-field">登录密码<input class="input" type="password" name="password" autocomplete="current-password" maxlength="128" required></label>
  </form>`, '<button type="submit" form="buyer-login" class="btn btn-primary">登录</button>');
  node('#buyer-login [name=account]').focus();
}

function finishBuyerLogin(form, { account, password }) {
  if (!pendingLogin) return;
  const { resume, enterpriseOnly } = pendingLogin;
  const identity = authenticateBuyer(account, password);
  const customer = identity && getState().members.find(item => item.id === identity.id);
  if (!customer) {
    showError(new Error('账号或密码不匹配，请核对后重试。'));
    form.elements.password.setAttribute('aria-invalid', 'true');
    form.elements.password.value = '';
    form.elements.password.focus();
    return;
  }
  if (enterpriseOnly && customer.level !== '企业会员') {
    showError(new Error('请使用企业会员账号登录'));
    return;
  }
  try {
    setActor(identity);
  } catch {
    showError(new Error('无法保存登录状态，请允许网站使用浏览器存储后重试。'));
    return;
  }
  pendingLogin = null;
  return resume();
}

function categoryButtons(list, selected = filter.category) {
  return list.map(group => `<button class="cat-btn${selected === group.id ? ' active' : ''}" type="button" data-category="${group.id}" aria-pressed="${selected === group.id}"><strong>${group.name}</strong><span>${group.detail}</span></button>`).join('');
}

function shopCards(state) {
  const preferred = featuredIds.map(id => shopFor(state, id)).filter(shop => shop && shop.active !== false);
  const additional = state.shops.filter(shop => shop.active !== false && !preferred.includes(shop));
  return [...preferred, ...additional].slice(0, 4).map(shop => `<button class="card shop-card${filter.shop === shop.id ? ' active' : ''}" type="button" data-shop-home="${escape(shop.id)}" data-shop="${escape(shop.id)}"><div class="shop-card-top"><h3>${escape(shop.name)}</h3><span class="badge badge-${shop.id === 'self' ? 'blue' : 'teal'}">${shop.id === 'self' ? '平台自营' : '入驻店铺'}</span></div><div class="shop-meta"><span>${escape(shop.district || shop.city || '上海')}</span><span>${shop.pickup === false ? '配送到家' : '支持到店自提'}</span></div></button>`).join('');
}

function productCard(item, state, index) {
  const id = escape(item.id);
  const title = escape(titleOf(item));
  const category = escape(categoryOf(item).name);
  const shop = shopFor(state, item.shopId);
  const image = `<img src="${escape(productImage(item))}" alt="" loading="${index < 8 ? 'eager' : 'lazy'}" decoding="${mobile && index < 4 ? 'sync' : 'async'}">`;
  const imageButton = `<button type="button" class="sku-media" data-open-product="${id}" aria-label="查看 ${title}">${image}${mobile ? '' : `<span class="sku-tag">${category}</span>`}</button>`;
  const soldOut = item.variants.every(option => stock(option) === 0);
  const promotional = item.variants.some(option => option.promotionId);
  const shopOffers = shopPromotionsFor(state, item.shopId, item.id);
  const specialTag = soldOut ? '暂时缺货' : promotional ? '限时特惠' : shopOffers[0]?.type || (shop?.pickup === false ? '配送到家' : '配送 / 自提');
  const marketDel = item.marketPrice && item.marketPrice > item.price ? `<del class="sku-market">${yuan(item.marketPrice)}</del>` : '';
  if (mobile) {
    return `<article class="h5-card" data-product-id="${id}">${imageButton}<div class="h5-card-body"><button type="button" class="h5-card-title" data-open-product="${id}">${title}</button><span class="h5-shop-label">${escape(shop?.name)}${promotional || shopOffers[0] ? ` · ${escape(specialTag)}` : ''}</span><div class="h5-card-price tabular"><span>${yuan(item.price)}</span><button class="h5-add" type="button" data-open-product="${id}" aria-label="选购 ${title}">${iconPlus}</button></div>${soldOut ? '<span class="buyer-help">暂时缺货</span>' : ''}</div></article>`;
  }
  return `<article class="card sku-card" data-product-id="${id}">${imageButton}<div class="sku-body"><span class="sku-shop">${escape(shop?.name)}</span><button type="button" class="sku-title" data-open-product="${id}">${title}</button><span class="sku-promo">${escape(specialTag)}</span><div class="sku-price-row tabular"><span class="sku-price-group"><strong class="sku-price">${yuan(item.price)}</strong>${marketDel}</span><span class="sku-sales">已售 ${integer.format(item.sold || 0)}</span></div><div class="sku-actions"><button type="button" class="btn btn-sm" data-open-product="${id}">选规格</button><button type="button" class="btn btn-primary btn-sm" data-open-product="${id}" ${soldOut ? 'disabled' : ''}>加购物车</button></div></div></article>`;
}

function catalogProduct(state, item) {
  const variants = item.variants.map(variant => effectiveVariant(state, item, variant));
  return { ...item, variants, price: Math.min(...variants.map(variant => variant.price)) };
}

function visibleProducts(state) {
  const campaign = filter.campaign ? activeCampaigns(state).find(item => item.id === filter.campaign) : null;
  const minimum = Number(filter.min || 0) * 100;
  const maximum = filter.max !== '' ? Number(filter.max) * 100 : Infinity;
  const list = published(state).filter(item => {
    const group = categoryOf(item);
    const shop = shopFor(state, item.shopId);
    const searchable = [titleOf(item), item.brand, group.name, shop?.name, item.tag].join(' ').toLowerCase();
    const matchesCampaign = !filter.campaign || campaign?.productIds.includes(item.id) && (!campaign.shopId || campaign.shopId === item.shopId);
    const [department, leaf] = categoryPath(item);
    return (filter.category === 'all' || group.id === filter.category) && (!filter.department || filter.department === department) && (!filter.leaf || filter.leaf === leaf) && (!filter.shop || filter.shop === item.shopId) && (!filter.brand || filter.brand === item.brand) && (!filter.region || filter.region === shop?.city) && (!filter.tag || filter.tag === item.tag) && matchesCampaign && searchable.includes(filter.query.toLowerCase());
  }).map(item => catalogProduct(state, item)).filter(item => item.price >= minimum && item.price <= maximum && (!filter.promotion || item.variants.some(variant => variant.promotionId)));
  if (filter.sort === 'sales') return list.sort((a, b) => (b.sold || 0) - (a.sold || 0));
  if (filter.sort === 'price-asc') return list.sort((a, b) => a.price - b.price);
  if (filter.sort === 'price-desc') return list.sort((a, b) => b.price - a.price);
  const columns = groups.map(group => list.filter(item => categoryOf(item).id === group.id));
  return Array.from({ length: Math.max(...columns.map(column => column.length)) }, (_, index) => columns.map(column => column[index]).filter(Boolean)).flat();
}

function availableCoupons(state) {
  return activeCoupons(state, actor());
}

function couponRow(coupon, customer) {
  const entry = customer?.coupons?.find(item => item.couponId === coupon.id);
  return `<div class="coupon-row"><div><strong class="tabular">${yuan(coupon.discount)}</strong><span> 满 ${yuan(coupon.threshold)} 可用</span><p class="buyer-help">${escape(coupon.title || coupon.name)}</p></div><button type="button" class="btn btn-sm ${entry ? '' : 'btn-primary'}" data-claim="${escape(coupon.id)}" ${entry ? 'disabled' : ''}>${entry?.status === '已使用' ? '已使用' : entry ? '已领取' : '领取'}</button></div>`;
}

function buyerOrders(state) {
  return member(state) ? visibleOrders(state, actor()) : [];
}

function paint() {
  const state = getState();
  paintAppearance(state);
  const customer = member(state);
  const orders = buyerOrders(state);
  const rows = visibleProducts(state);
  const selectedShop = shopFor(state, filter.shop);
  const cartQty = cartOf(state).reduce((sum, row) => sum + row.qty, 0);
  all('[data-cart-count]').forEach(element => { element.textContent = cartQty; });
  all('[data-member]').forEach(element => { element.textContent = customer ? `${customer.name} · ${customer.level || '会员'}` : '登录 / 会员中心'; });
  const nearby = node('[data-nearby]');
  if (nearby) nearby.textContent = selectedShop?.name || '附近门店';
  const categoryName = groups.find(group => group.id === filter.category)?.name;
  const activeFilters = [selectedShop?.name, categoryName, filter.department, filter.leaf, filter.brand, filter.region, filter.tag, filter.promotion ? '限时特惠' : '', activeCampaigns(state).find(item => item.id === filter.campaign)?.title, filter.min || filter.max ? '价格区间' : '', filter.query ? `“${filter.query}”` : ''].filter(Boolean);
  node('[data-result-count]').textContent = `${activeFilters.length ? `${activeFilters.join(' · ')}　` : ''}共 ${rows.length} 款商品`;
  node('[data-products]').innerHTML = rows.length ? rows.map((item,index) => productCard(item, state, index)).join('') : '<div class="card buyer-empty"><p>没有找到符合条件的商品。</p><button type="button" class="btn btn-sm" data-action="clear">清除筛选</button></div>';
  if (mobile) {
    const coupon = availableCoupons(state)[0];
    node('[data-coupon-mini]').innerHTML = coupon ? `<span class="buyer-h5-coupon-inner"><strong>${yuan(coupon.discount)}</strong> ${escape(coupon.title || coupon.name)}</span><button type="button" class="btn btn-sm btn-primary" data-action="coupons">查看券包</button>` : '<button type="button" class="btn btn-sm" data-action="coupons">查看优惠券</button>';
    paintPromoSpotlight(state);
    updateOfferTimers();
    return;
  }
  node('[data-categories]').innerHTML = categoryButtons([allCategories, ...groups]) + '<button type="button" class="text-action buyer-category-link" data-action="categories">查看细分分类</button>';
  node('[data-shop-strip]').innerHTML = shopCards(state);
  node('[data-sort-bar]').innerHTML = sorts.map(([key, label]) => `<button class="btn btn-sm${key === filter.sort ? ' btn-primary' : ''}" type="button" data-sort="${key}" aria-pressed="${key === filter.sort}">${label}</button>`).join('') + (activeFilters.length ? '<button type="button" class="btn btn-sm" data-action="clear">清除筛选</button>' : '');
  node('[data-filter-bar]').innerHTML = filterMarkup(state);
  node('[data-coupon-mini]').innerHTML = availableCoupons(state).slice(0, 2).map(item => couponRow(item, customer)).join('');
  const metrics = customer ? [customer.points || 0, customer.coupons?.filter(item => item.status === '可用').length || 0, orders.filter(item => item.status === '待收货').length] : ['—', '—', '—'];
  node('[data-member-card]').innerHTML = `<div class="svip-top"><strong>${escape(customer?.name || '欢迎来到韬沃严选')}</strong>${customer ? `<span class="svip-tag">${escape(customer.level || '会员')}</span>` : '<button type="button" class="text-action" data-action="account">登录</button>'}</div><div class="buyer-member-summary">${customer ? '查看会员资产与待收货订单' : '登录查看积分、券包与订单'}</div><div class="svip-stats tabular">${metrics.map((value, index) => `<div><strong>${escape(value)}</strong>${['可用积分', '优惠券', '待收货'][index]}</div>`).join('')}</div>`;
  paintPromoSpotlight(state);
  updateOfferTimers();
}

function paintPromoSpotlight(state) {
  const promos = activePromotions(state);
  const flash = promos.find(item => item.type === '限时特惠' && item.productId && onSale(state, item.productId));
  const flashSource = flash ? onSale(state, flash.productId) : null;
  const flashProduct = flashSource ? catalogProduct(state, flashSource) : null;
  const flashVariant = flashProduct?.variants.find(item => item.promotionId === flash.id) || flashProduct?.variants[0];
  if (mobile) {
    const slot = node('[data-h5-flash]');
    if (!slot) return;
    if (!promos.length) { slot.hidden = true; return; }
    slot.hidden = false;
    if (flashProduct && flashVariant) {
      slot.innerHTML = `<div class="h5-flash-copy"><span class="badge badge-gold">限时特惠</span><strong>${escape(titleOf(flashProduct))}</strong><span class="tabular h5-flash-price">${yuan(flashVariant.price)}${flashVariant.regularPrice ? ` <del>${yuan(flashVariant.regularPrice)}</del>` : ''}</span><span class="buyer-help tabular" data-offer-end="${escape(flash.endsAt)}"></span></div><button type="button" class="btn btn-sm btn-primary" data-open-product="${escape(flashProduct.id)}">立即抢购</button>`;
    } else {
      const lead = promos[0];
      slot.innerHTML = `<div class="h5-flash-copy"><span class="badge badge-gold">${escape(lead.type)}</span><strong>${escape(lead.title)}</strong><span class="buyer-help">${escape(describePromotion(lead))}</span></div><button type="button" class="btn btn-sm btn-primary" data-action="promotions">去看看</button>`;
    }
    return;
  }
  const slot = node('[data-promo-spotlight]');
  if (!slot) return;
  if (!promos.length) { slot.hidden = true; return; }
  slot.hidden = false;
  const others = promos.filter(item => item !== flash).slice(0, 4);
  const flashCard = flashProduct && flashVariant
    ? `<div class="promo-flash-box"><img src="${escape(productImage(flashProduct))}" alt="${escape(titleOf(flashProduct))}"><div class="promo-flash-info"><div class="buyer-flex"><span class="badge badge-gold">限时特惠</span><span class="promo-timer tabular" data-offer-end="${escape(flash.endsAt)}"></span></div><h3>${escape(titleOf(flashProduct))}</h3><div class="promo-flash-price tabular"><strong>${yuan(flashVariant.price)}</strong>${flashVariant.regularPrice ? `<del>${yuan(flashVariant.regularPrice)}</del>` : ''}</div><button type="button" class="btn btn-primary btn-sm" data-open-product="${escape(flashProduct.id)}">立即抢购</button></div></div>`
    : '';
  const chips = others.map(item => `<button type="button" class="promo-chip" data-action="promotions"><span class="badge badge-${item.type === '满赠' ? 'teal' : item.type === '组合购' ? 'blue' : 'gold'}">${escape(item.type)}</span><strong>${escape(item.title)}</strong><small>${escape(describePromotion(item))}</small></button>`).join('');
  slot.innerHTML = `<div class="promo-spotlight-head"><div><h2>限时特惠与组合促销</h2><p>满减、满折、满赠、加价购、组合购自动进入结算</p></div><button type="button" class="btn btn-sm" data-action="promotions">查看全部 ${promos.length} 项活动</button></div><div class="promo-spotlight-body">${flashCard}<div class="promo-chips-grid">${chips}</div></div>`;
}

function paintAppearance(state) {
  const configuration = buyerAppearance(state, channel);
  const current = configuration.publishedAt ? configuration : null;
  const signature = JSON.stringify(current);
  if (signature === lastAppearance) return;
  lastAppearance = signature;
  document.body.dataset.appearance = ['blue', 'ice', 'teal'].includes(current?.theme) ? current.theme : 'blue';
  if (current?.title) appearanceTitle.textContent = current.title;
  else appearanceTitle.replaceChildren(...baselineTitle.cloneNode(true).childNodes);
  appearanceNotice.textContent = current?.notice || baselineNotice;
  const isBanner=source=>/^assets\/(?:hero_retail|cat_digital|cat_home|cat_care|cat_food)\.png$/.test(source??'');
  const banner=isBanner(current?.banner)?current.banner:heroImageDefault;
  const slides=[banner];
  if(!mobile&&isBanner(current?.rotationBanner)&&current.rotationBanner!==banner)slides.push(current.rotationBanner);
  let activeSlide=0;
  const changeSlide=()=>{
    if(heroImage.getAttribute('src')!==slides[activeSlide])heroImage.src=slides[activeSlide];
    bannerPicker.textContent='切换主图 '+(activeSlide+1)+' / '+slides.length;
  };
  bannerPicker.hidden=slides.length===1;
  bannerPicker.onclick=()=>{activeSlide=(activeSlide+1)%slides.length;changeSlide();};
  changeSlide();
  if(mobile&&current?.openingNotice&&!document.querySelector('dialog[open]')&&
    sessionStorage.getItem('taowo-bbc-preview-opening-notice')!==current.publishedAt){
    sessionStorage.setItem('taowo-bbc-preview-opening-notice',current.publishedAt);
    show('opening-notice',current.title,'<p class="buyer-opening-notice">'+escape(current.openingNotice)+'</p>');
  }
}

function filterMarkup(state, includeBrandButton = true) {
  const products = published(state);
  const choices = {
    brand: ['品牌', products.map(item => item.brand)],
    region: ['发货地', state.shops.filter(item => item.active !== false).map(item => item.city)],
    tag: ['标签', products.map(item => item.tag)]
  };
  const select = key => {
    const [label, list] = choices[key];
    const distinct = [...new Set(list.filter(Boolean))].sort((a, b) => a.localeCompare(b, 'zh-CN'));
    return `<label class="buyer-filter-label"><span>${label}</span><select class="select" data-filter-key="${key}"><option value="">全部${label}</option>${distinct.map(value => `<option value="${escape(value)}" ${filter[key] === value ? 'selected' : ''}>${escape(value)}</option>`).join('')}</select></label>`;
  };
  return `<div class="buyer-filter-grid">${includeBrandButton ? '<button type="button" class="btn btn-sm" data-action="brands">品牌馆</button>' : ''}${select('brand')}${select('region')}${select('tag')}<form class="buyer-inline-form" data-price-form><label class="buyer-filter-label"><span>价格区间</span><span class="buyer-price-inputs"><input class="input" name="minimum" type="number" min="0" step="0.01" value="${escape(filter.min)}" placeholder="最低价"><span class="buyer-help">—</span><input class="input" type="number" name="maximum" aria-label="最高价" min="0" step="0.01" value="${escape(filter.max)}" placeholder="最高价"></span></label><button class="btn btn-sm" type="submit">筛选</button></form></div>`;
}

function scrollCatalog() {
  node('#buyer-catalog').scrollIntoView({ block: 'start', behavior: 'smooth' });
}

function showShops() {
  const shops = getState().shops.filter(shop => shop.active !== false).sort((a, b) => (a.distance ?? Infinity) - (b.distance ?? Infinity));
  const cards = shops.map(shop => `<button type="button" class="buyer-shop-option" data-shop-home="${escape(shop.id)}" data-shop="${escape(shop.id)}"><strong>${escape(shop.name)}</strong><span class="buyer-help">${escape(shop.address || shop.district || shop.city)} · ${Number.isFinite(shop.distance) ? `${shop.distance} km · ` : ''}${shop.pickup === false ? '配送到家' : '配送 / 自提'}</span></button>`).join('');
  show('shops', '选择商城门店', `<div class="buyer-stack">${cards}</div>`, button('all-shops', '浏览全部门店商品'));
}

function showShop(id) {
  const state = getState();
  const shop = shopFor(state, id);
  if (!shop || shop.active === false) return showShops();
  activeShopId = id;
  const customer = member(state);
  const merchant = state.merchants.find(item => item.id === shop.merchantId);
  const items = published(state).filter(item => item.shopId === id).map(item => catalogProduct(state, item));
  const coupons = availableCoupons(state).filter(item => item.shopId === id);
  show('shop', shop.name, `<div class="buyer-stack"><p>${escape(merchant?.name || '韬沃商城')} · ${escape(shop.type || '入驻门店')}</p><p class="buyer-help">${escape(shop.address)} · ${escape(shop.hours || '营业时间以门店为准')}${shop.rating ? ` · 评分 ${escape(shop.rating)}` : ''}</p><p>${shop.pickup ? '支持配送与到店自提' : '支持配送到家'}</p>${coupons.map(item => couponRow(item, customer)).join('')}<h3>店内商品 · ${items.length} 款</h3>${items.slice(0, 6).map(item => `<article class="buyer-amount"><span>${escape(item.title)} · ${yuan(item.price)}</span><button type="button" class="btn btn-sm" data-open-product="${escape(item.id)}">查看</button></article>`).join('') || '<p>该店铺暂未上架商品。</p>'}</div>`, `${followButton('shop', id, customer)}<button type="button" class="btn btn-primary" data-shop="${escape(id)}">查看店内全部商品</button>`);
}

function showBrands() {
  const counts = new Map();
  for (const item of published(getState())) counts.set(item.brand, (counts.get(item.brand) || 0) + 1);
  const cards = [...counts].map(([brand, count]) => `<button class="buyer-shop-option" type="button" data-brand-home="${escape(brand)}"><strong>${escape(brand)}</strong><span class="buyer-help">${count} 款在售商品</span></button>`).join('');
  show('brands', '品牌馆', `<div class="buyer-stack">${cards || '<p>暂无在售品牌。</p>'}</div>`);
}

function showBrand(name) {
  const state = getState();
  activeBrandName = name;
  const items = published(state).filter(item => item.brand === name);
  show('brand', name, `<div class="buyer-stack"><p>${items.length} 款在售商品</p>${items.map(item => `<article class="buyer-amount"><span>${escape(item.title)} · ${yuan(catalogProduct(state, item).price)}</span><button type="button" class="btn btn-sm" data-open-product="${escape(item.id)}">查看</button></article>`).join('')}</div>`, `${followButton('brand', name, member(state))}<button type="button" class="btn btn-primary" data-brand-filter="${escape(name)}">查看品牌商品</button>`);
}

function followButton(kind, id, customer) {
  const followed = (kind === 'shop' ? customer?.followedShops : customer?.followedBrands)?.includes(id) || false;
  const label = kind === 'shop' ? '门店' : '品牌';
  return `<button type="button" class="btn" data-follow-kind="${kind}" data-follow-target="${escape(id)}" aria-pressed="${followed}">${followed ? '取消关注' : '关注'}${label}</button>`;
}

function showFollows() {
  const state = getState();
  const customer = member(state);
  const entries = (ids, kind) => (ids || []).map(id => {
    const shop = kind === 'shop' ? shopFor(state, id) : null;
    const label = shop?.name || id;
    const disabled = kind === 'shop' && (!shop || shop.active === false);
    return `<div class="buyer-amount"><span>${escape(label)}${disabled ? ' · 未营业' : ''}</span><div class="buyer-flex">${disabled ? '' : `<button type="button" class="btn btn-sm" data-${kind}-home="${escape(id)}">查看</button>`}<button type="button" class="btn btn-sm" data-follow-kind="${kind}" data-follow-target="${escape(id)}">取消关注</button></div></div>`;
  }).join('') || '<p class="buyer-help">尚未关注。</p>';
  show('follows', '我的关注', `<div class="buyer-stack"><h3>关注的门店</h3>${entries(customer.followedShops, 'shop')}<h3>关注的品牌</h3>${entries(customer.followedBrands, 'brand')}</div>`, button('account', '返回会员中心'));
}

function showCategories() {
  const state = getState();
  const products = published(state);
  if (mobile) {
    const active = groups.find(g => g.id === activeCatGroup) || groups[0];
    const items = products.filter(item => item.categoryId === active.id).map(item => catalogProduct(state, item));
    const sections = new Map();
    for (const item of items) {
      const [department, leaf] = categoryPath(item);
      if (!sections.has(department)) sections.set(department, new Set());
      sections.get(department).add(leaf);
    }
    const buttonFor = (label, department = '', leaf = '') => `<button type="button" class="btn btn-sm" data-category="${active.id}" data-department="${escape(department)}" data-leaf="${escape(leaf)}">${escape(label)}</button>`;
    const rail = groups.map(group => `<button type="button" class="h5-cat-tab${group.id === active.id ? ' active' : ''}" data-cat-tab="${group.id}" aria-pressed="${group.id === active.id}">${escape(group.name)}</button>`).join('');
    const rightPane = `<div class="h5-cat-pane">
      <div class="h5-cat-cover"><img src="assets/cat_${active.id}.png" alt="${escape(active.name)}"><div><strong>${escape(active.name)}</strong><span>${escape(active.detail)}</span></div><button type="button" class="btn btn-sm btn-primary" data-category="${active.id}">全部</button></div>
      ${[...sections].map(([department, leaves]) => `<section class="h5-cat-section"><h4>${escape(department)}</h4><div class="buyer-flex">${[...leaves].map(leaf => buttonFor(leaf, department, leaf)).join('')}</div></section>`).join('')}
      ${items.length ? `<section class="h5-cat-section"><h4>类目热销 · ${items.length} 款</h4><div class="h5-cat-products">${items.slice(0, 4).map(item => `<button type="button" class="h5-cat-mini" data-open-product="${escape(item.id)}"><img src="${escape(productImage(item))}" alt=""><span>${escape(titleOf(item))}</span><strong class="tabular">${yuan(item.price)}</strong></button>`).join('')}</div></section>` : ''}
    </div>`;
    show('categories', '全部分类', `<div class="buyer-stack"><div class="h5-cat-split"><nav class="h5-cat-rail" aria-label="一级分类">${rail}</nav>${rightPane}</div><details class="buyer-taxonomy"><summary>按品牌、发货地与价格筛选</summary><div class="buyer-taxonomy-body">${filterMarkup(state, false)}</div></details></div>`, `${button('shops', '附近门店')}${button('brands', '品牌馆')}`);
    return;
  }
  const cards = groups.map(group => {
    const sections = new Map();
    for (const item of products.filter(item => item.categoryId === group.id)) {
      const [department, leaf] = categoryPath(item);
      if (!sections.has(department)) sections.set(department, new Set());
      sections.get(department).add(leaf);
    }
    const buttonFor = (label, department = '', leaf = '') => `<button type="button" class="btn btn-sm" data-category="${group.id}" data-department="${escape(department)}" data-leaf="${escape(leaf)}">${escape(label)}</button>`;
    return `<details class="buyer-taxonomy" ${filter.category === group.id ? 'open' : ''}><summary>${escape(group.name)}</summary><div class="buyer-taxonomy-body"><div>${buttonFor('查看全部')}</div>${[...sections].map(([department, leaves]) => `<section><h4>${escape(department)}</h4><div class="buyer-flex">${[...leaves].map(leaf => buttonFor(leaf, department, leaf)).join('')}</div></section>`).join('')}</div></details>`;
  }).join('');
  show('categories', '商品分类', `<div class="buyer-stack">${categoryButtons([allCategories])}${cards}${filterMarkup(state, false)}</div>`, `${button('shops', '查看附近门店')}${button('brands', '品牌馆')}`);
}

function showService(id) {
  const state = getState();
  const product = onSale(state, id);
  if (!product) return;
  const items = (state.serviceTickets || []).filter(item => item.buyerId === actor().id && item.productId === id);
  show('service', '商品咨询', `<div class="buyer-stack"><h3>${escape(product.title)}</h3><p class="buyer-help">${escape(shopFor(state, product.shopId)?.name)} · 平台服务热线 <a href="tel:4006162108">400-616-2108</a></p><form id="buyer-service" class="buyer-stack" data-product="${escape(id)}"><label class="buyer-field">咨询事项<select class="select" name="topic"><option>商品规格</option><option>配送与自提</option><option>订单服务</option></select></label><label class="buyer-field">请描述问题<textarea class="input" name="body" rows="3" maxlength="250" required></textarea></label></form>${items.length ? `<h3>本商品咨询记录</h3>${items.map(item => `<p>${escape(item.topic)} · ${escape(item.body)} ${badge(item.status)}</p>`).join('')}` : ''}</div>`, '<button class="btn btn-primary" type="submit" form="buyer-service">保存咨询</button>');
}

function showCoupons() {
  const state = getState();
  show('coupons', '领券中心', `<div class="buyer-stack">${availableCoupons(state).map(item => couponRow(item, member(state))).join('') || '<p>当前没有可领取的优惠券。</p>'}</div>`);
}

function showProduct(id, variantId, qty = 1, record = true) {
  const state = getState();
  const source = onSale(state, id);
  if (!source) return show('product', '商品暂不可购买', '<p>商品已停止销售，请返回商城查看其他商品。</p>');
  const product = catalogProduct(state, source);
  const variant = product.variants.find(item => item.id === variantId) || product.variants[0];
  if (!variant) return show('product', titleOf(product), '<p>当前没有可购规格。</p>');
  productSelection = { id, variantId: variant.id };
  const available = stock(variant);
  const options = product.variants.map(item => `<button type="button" class="spec-pill${item.id === variant.id ? ' active' : ''}" data-variant="${escape(item.id)}" aria-pressed="${item.id === variant.id}">${escape(labelOf(item))}${stock(item) === 0 ? ' · 缺货' : ''}</button>`).join('');
  const shop = shopFor(state, product.shopId);
  const favored = member(state)?.favorites.includes(id);
  const offer = variant.promotionId ? `<span class="badge badge-gold">限时特惠</span>${variant.offerEndsAt ? `<span class="buyer-help" data-offer-end="${escape(variant.offerEndsAt)}"></span>` : ''}` : '';
  const strikePrice = variant.regularPrice || (product.marketPrice && product.marketPrice > variant.price ? product.marketPrice : 0);
  const mainImg = productImage(product);
  const galleryImages = [...new Set([mainImg, 'assets/hero_retail.png'])];
  const gallery = `<div class="buyer-gallery"><img class="buyer-hero-detail" id="buyer-detail-photo" src="${escape(mainImg)}" alt="${escape(titleOf(product))}"><div class="buyer-gallery-thumbs">${galleryImages.map((src, i) => `<button type="button" class="buyer-thumb${i === 0 ? ' active' : ''}" data-gallery-src="${escape(src)}" aria-label="商品图 ${i + 1}"><img src="${escape(src)}" alt=""></button>`).join('')}</div></div>`;
  const promoEntries = [
    ...shopPromotionsFor(state, product.shopId, product.id).map(rule => ({ type: rule.type, text: describePromotion(rule) })),
    ...(shop?.promoAt > 0 && shop?.reduction > 0 ? [{ type: '店满减', text: `本店满 ${yuan(shop.promoAt)} 减 ${yuan(shop.reduction)}` }] : [])
  ];
  const promoStrip = promoEntries.length
    ? `<div class="buyer-promo-strip">${promoEntries.map(entry => `<span class="promo-pill"><em>${escape(entry.type)}</em> ${escape(entry.text)}</span>`).join('')}</div>`
    : '';
  const specsTable = `<dl class="buyer-specs-table">
    <div><dt>商品品牌</dt><dd>${escape(product.brand || '韬沃严选')}</dd></div>
    <div><dt>所属类目</dt><dd>${escape(categoryOf(product).name)}</dd></div>
    <div><dt>经营门店</dt><dd>${escape(shop?.name || '—')}</dd></div>
    <div><dt>发货地区</dt><dd>${escape(shop?.city || '上海')}</dd></div>
    <div><dt>履约方式</dt><dd>${shop?.pickup ? '快递配送 / 到店自提' : '快递配送到家'}</dd></div>
    <div><dt>售后保障</dt><dd>正品保障 · 7 天无忧退换 · 电子发票</dd></div>
  </dl>`;
  show('product', titleOf(product), `<div class="buyer-stack">${gallery}<div class="buyer-flex"><button type="button" class="text-action" data-shop-home="${escape(product.shopId)}">${escape(shop?.name)}</button><button type="button" class="text-action" data-brand-home="${escape(product.brand)}">${escape(product.brand)}</button><span class="badge badge-blue">VIP/SVIP 消费返积分</span></div><p>${escape(product.description || `${categoryOf(product).name} · ${product.variants.length} 款可选规格`)}</p><div class="buyer-flex"><p class="buyer-price">${yuan(variant.price)}</p>${strikePrice ? `<del class="buyer-help">${yuan(strikePrice)}</del>` : ''}${offer}</div>${promoStrip}<div><h3>选择规格</h3><div class="spec-pills">${options}</div></div><p class="${available ? 'buyer-help' : 'buyer-alert'}" data-stock>${available ? `可购库存 ${available} 件` : '该规格暂时缺货，请选择其他规格。'}</p><div class="buyer-qty-row"><label for="buyer-qty">购买数量</label><div class="buyer-stepper"><button type="button" class="btn btn-sm" data-qty-step="-1" aria-label="减少数量" ${available ? '' : 'disabled'}>−</button><input id="buyer-qty" class="input buyer-qty tabular" type="number" min="1" step="1" value="${Math.max(1, Number(qty) || 1)}" ${available ? `max="${available}"` : 'disabled'}><button type="button" class="btn btn-sm" data-qty-step="1" aria-label="增加数量" ${available ? '' : 'disabled'}>+</button></div></div><p class="buyer-help">配送运费 ${yuan(shop?.freight)} · 满 ${yuan(shop?.freeOver)} 免邮${shop?.pickup ? ' · 支持到店自提' : ''}</p>${specsTable}<div class="buyer-flex">${button('coupons', '查看可用优惠券')}${button('favorite', favored ? '取消收藏' : '收藏')}${button('service', '咨询客服')}</div>${engagement.productReviews(id, state)}</div>`, `<button type="button" class="btn" data-action="add-cart" ${available ? '' : 'disabled'}>加入购物车</button><button type="button" class="btn btn-primary" data-action="buy-now" ${available ? '' : 'disabled'}>立即购买</button>`);
  updateOfferTimers();
  if (record && member(state)) dispatch(actor(), 'footprint.record', { productId: id }).catch(() => {});
}

function updateOfferTimers() {
  all('[data-offer-end]').forEach(element => {
    const left = Math.max(0, Math.ceil((Date.parse(element.dataset.offerEnd) - Date.now()) / 1000));
    const hours = Math.floor(left / 3600);
    const minutes = Math.floor(left / 60) % 60;
    element.textContent = left ? `剩余 ${hours} 小时 ${minutes} 分 ${left % 60} 秒` : '活动已结束';
    if (!left && activeOffer !== element.dataset.offerEnd) {
      activeOffer = element.dataset.offerEnd;
      paint();
      if (view === 'product') showProduct(productSelection.id, productSelection.variantId, node('#buyer-qty')?.value, false);
    }
  });
}

function showPromotions() {
  const state = getState();
  const list = activePromotions(state);
  const offers = list.map(item => {
    const scope = item.shopId ? shopFor(state, item.shopId)?.name || item.shopId : '全平台通用';
    return `<article class="buyer-order"><div class="buyer-order-head"><h3>${escape(item.title || item.name || item.type)}</h3><span class="badge badge-${item.type === '满赠' ? 'teal' : item.type === '组合购' ? 'blue' : 'gold'}">${escape(item.type)}</span></div><p>${escape(describePromotion(item))}</p><p class="buyer-help">${escape(scope)}${item.endsAt ? ` · <span data-offer-end="${escape(item.endsAt)}"></span>` : ''}</p><div class="buyer-flex">${item.productId ? `<button type="button" class="btn btn-sm btn-primary" data-open-product="${escape(item.productId)}">查看活动商品</button>` : item.shopId ? `<button type="button" class="btn btn-sm" data-shop="${escape(item.shopId)}">逛活动门店</button>` : ''}</div></article>`;
  }).join('');
  show('promotions', '限时特惠与满减促销', `<div class="buyer-stack">${offers || '<p>当前没有进行中的促销活动。</p>'}</div>`, button('promotion-products', '查看限时特惠商品'));
  updateOfferTimers();
}

function cartHintForShop(state, shop, selectedSubtotal, selectedQty) {
  if (!shop) return '';
  const hints = [];
  if (shop.freeOver > 0) {
    hints.push(selectedSubtotal >= shop.freeOver ? '已享免运费' : `再凑 ${yuan(shop.freeOver - selectedSubtotal)} 免运费`);
  }
  const active = shopPromotionsFor(state, shop.id).filter(r => r.type !== '限时特惠');
  for (const rule of active.slice(0, 2)) {
    if (rule.type === '组合购') {
      const need = Math.max(0, (rule.bundleMinQty || 2) - selectedQty);
      hints.push(need === 0 ? `已满足 ${describePromotion(rule)}` : `再选 ${need} 件享组合立省 ${yuan(rule.discount)}`);
    } else if (rule.threshold > 0) {
      hints.push(selectedSubtotal >= rule.threshold ? `已达标 · ${describePromotion(rule)}` : `再买 ${yuan(rule.threshold - selectedSubtotal)} 享 ${describePromotion(rule)}`);
    }
  }
  if (!active.length && shop.promoAt > 0 && shop.reduction > 0) {
    hints.push(selectedSubtotal >= shop.promoAt ? `已享满 ${yuan(shop.promoAt)} 减 ${yuan(shop.reduction)}` : `再凑 ${yuan(shop.promoAt - selectedSubtotal)} 减 ${yuan(shop.reduction)}`);
  }
  return hints.length ? `<div class="cart-group-promo">${hints.map(h => `<span>${escape(h)}</span>`).join('')}</div>` : '';
}

function cartMarkup(state) {
  const grouped = new Map();
  for (const line of cartOf(state)) {
    const product = onSale(state, line.productId);
    const source = product?.variants.find(item => item.id === line.variantId);
    const variant = source && effectiveVariant(state, product, source);
    const shopId = product?.shopId || '';
    if (!grouped.has(shopId)) grouped.set(shopId, []);
    grouped.get(shopId).push({ line, product, variant });
  }
  return [...grouped].map(([shopId, lines]) => {
    const shop = shopFor(state, shopId);
    const activeLines = lines.filter(({ line, variant }) => line.selected !== false && variant && stock(variant) >= line.qty);
    const subtotal = activeLines.reduce((sum, { line, variant }) => sum + variant.price * line.qty, 0);
    const qtyTotal = activeLines.reduce((sum, { line }) => sum + line.qty, 0);
    return `<section class="cart-group"><div class="cart-group-head"><strong>${escape(shop?.name || '不可购买商品')}</strong><span class="tabular">小计 ${yuan(subtotal)}</span></div>${cartHintForShop(state, shop, subtotal, qtyTotal)}${lines.map(({ line, product, variant }) => {
      const id = escape(line.variantId);
      const valid = Boolean(variant) && stock(variant) >= line.qty;
      return `<div class="cart-line buyer-cart-row"><label class="buyer-check"><input type="checkbox" data-cart-select="${id}" aria-label="选择 ${escape(product ? titleOf(product) : '商品')}" ${line.selected !== false ? 'checked' : ''} ${valid ? '' : 'disabled'}></label><div class="buyer-cart-info"><strong>${escape(product ? titleOf(product) : '商品已停止销售')}</strong><p class="buyer-help">${variant ? `${escape(labelOf(variant))} · ${yuan(variant.price)}${valid ? '' : ' · 库存不足'}` : '请移除此商品'}</p></div><input type="number" class="input buyer-qty tabular" min="1" step="1" ${variant ? `max="${stock(variant)}"` : 'disabled'} data-cart-qty="${id}" value="${line.qty}" aria-label="${escape(product ? titleOf(product) : '商品')}数量"><button type="button" class="btn btn-sm" data-cart-remove="${id}">移除</button></div>`;
    }).join('')}</section>`;
  }).join('');
}

function showCart() {
  quickOrderLine = null;
  const state = getState();
  const rows = cartOf(state);
  show('cart', '购物车 · 按门店结算', rows.length ? cartMarkup(state) : '<p>购物车为空，先选购想要的商品。</p>', rows.some(row => row.selected !== false) ? button('checkout', '去结算', true) : button('close', '继续选购'));
}

function readCheckout(form) {
  const values = new FormData(form);
  const fulfillment = Object.fromEntries([...values].filter(([key]) => key.startsWith('shop-')).map(([key, value]) => [key.slice(5), value]));
  const couponChoice = values.get('couponId');
  const state = getState();
  const campaign = state.campaigns.find(item => item.id === filter.campaign);
  const chosen = quickOrderLine ? [quickOrderLine] : cartOf(state).filter(line => line.selected !== false);
  const campaignId = campaign && chosen.length && chosen.every(line => campaign.productIds.includes(line.productId)) ? campaign.id : undefined;
  const addonIds = values.getAll('addonIds').map(item => String(item)).filter(Boolean);
  return { fulfillment, address: String(values.get('address') || '').trim(), couponId: couponChoice === 'auto' ? undefined : couponChoice, payment: values.get('payment'), pointDeduct: Number(values.get('pointDeduct') || 0), ...(addonIds.length ? { addonIds } : {}), ...(quickOrderLine ? { lines: [quickOrderLine] } : {}), campaignId };
}

function quoteMarkup(result) {
  return `${result.shops.map(shop => {
    const chosenAddons = new Set((shop.addons || []).map(item => item.promotionId));
    const giftBlock = shop.gifts?.length
      ? `<p class="buyer-gift-line">随单赠品：${shop.gifts.map(g => escape(g.giftName)).join('、')}（¥0.00）</p>`
      : '';
    const addonBlock = shop.eligibleAddons?.length
      ? `<div class="buyer-addon-box"><strong>满足加价购条件（可选）</strong>${shop.eligibleAddons.map(addon => `<label class="buyer-check"><input type="checkbox" name="addonIds" value="${escape(addon.promotionId)}"${chosenAddons.has(addon.promotionId) ? ' checked' : ''}><span>加 ${yuan(addon.addPrice)} 换购：${escape(addon.giftName)}</span></label>`).join('')}</div>`
      : '';
    return `<section class="buyer-quote-group"><h3>${escape(shop.shopName)}</h3><ul class="buyer-quote-items">${shop.items.map(item => `<li>${escape(item.title)} · ${escape(item.label)} × ${item.qty}　${yuan(item.lineTotal)}</li>`).join('')}</ul>${giftBlock}${addonBlock}<p class="buyer-help">商品 ${yuan(shop.goodsSubtotal)} · 店铺优惠 ${yuan(shop.promoDiscount - (shop.campaignDiscount || 0))} · 优惠券 ${yuan(shop.couponDiscount)} · 积分抵扣 ${yuan(shop.pointDeduct)} · 运费 ${yuan(shop.freightAmount)}</p>${shop.campaignName ? `<p class="buyer-help">${escape(shop.campaignName)} · 活动优惠 ${yuan(shop.campaignDiscount)}</p>` : ''}<p class="buyer-amount"><span>本店应付</span><strong class="tabular">${yuan(shop.payAmount)}</strong></p></section>`;
  }).join('')}<div class="buyer-amount buyer-total"><strong>合计 · 拆分 ${result.shops.length} 笔订单</strong><strong class="buyer-price" data-pay-amount>${yuan(result.payAmount)}</strong></div>`;
}

function updateQuote() {
  const form = node('#buyer-checkout');
  const pay = node('[data-action=pay]');
  try {
    const result = quote(getState(), actor(), readCheckout(form));
    quotedPayAmount = result.payAmount;
    node('[data-quote]').innerHTML = quoteMarkup(result);
    node('[data-panel-error]').hidden = true;
    pay.disabled = false;
  } catch (error) {
    quotedPayAmount = undefined;
    node('[data-quote]').replaceChildren();
    pay.disabled = true;
    showError(error);
  }
}

function showCheckout() {
  const state = getState();
  const selected = quickOrderLine ? [quickOrderLine] : cartOf(state).filter(row => row.selected !== false);
  const shopIds = [...new Set(selected.map(row => onSale(state, row.productId)?.shopId).filter(Boolean))];
  const customer = member(state);
  const options = availableCoupons(state).filter(item => customer?.coupons?.some(claim => claim.couponId === item.id && claim.status === '可用') && (!item.shopId || shopIds.includes(item.shopId)));
  const methods = shopIds.map(id => {
    const shop = shopFor(state, id);
    return `<label class="buyer-field">${escape(shop.name)}的收货方式<select class="select" name="shop-${escape(id)}"><option value="delivery">配送到家</option>${shop.pickup === false ? '' : '<option value="pickup">到店自提</option>'}</select></label>`;
  }).join('');
  const addressChoices = customer?.addresses?.length ? `<label class="buyer-field">常用地址<select class="select" name="savedAddress"><option value="">输入新地址</option>${customer.addresses.map(item => `<option value="${escape(item.address)}"${item.preferred ? ' selected' : ''}>${escape(item.label)} · ${escape(item.address)}</option>`).join('')}</select></label>` : '';
  show('checkout', '确认订单', `<form id="buyer-checkout" class="buyer-checkout-form buyer-stack">${addressChoices}<label class="buyer-field">收货地址<input class="input" name="address" maxlength="120" value="${escape(customer?.address || defaultAddress)}" placeholder="请输入配送地址"></label>${methods}<label class="buyer-field">使用优惠券<select class="select" name="couponId"><option value="auto">自动选券</option><option value="none">不使用</option>${options.map(item => `<option value="${escape(item.id)}">${escape(item.title || item.name)}</option>`).join('')}</select></label><label class="buyer-field">积分抵扣（100 积分抵 ¥1）<input class="input" name="pointDeduct" type="number" min="0" max="${customer.points || 0}" step="1" value="0"></label><label class="buyer-field">支付方式<select class="select" name="payment"><option>微信支付</option><option>支付宝</option><option>线下转账</option></select></label><label class="buyer-check"><input name="invoiceAfter" type="checkbox">下单后申请电子发票</label><div class="buyer-stack" data-quote></div></form>`, `${button('cart', '返回购物车')}<button form="buyer-checkout" type="submit" class="btn btn-primary" data-action="pay">提交订单</button>`);
  updateQuote();
}

function orderCard(order, state) {
  const id = escape(order.id);
  const related = state.refunds.filter(item => item.orderId === order.id);
  const active = related.some(item => !['退款完成', '已驳回'].includes(item.status));
  const receive = order.status === '待收货' && !active;
  const refundable = ['待发货', '待收货', '已完成'].includes(order.status) && !active && refundLimit(state, order) > 0;
  const address = order.address?.text || order.address;
  const pickup = order.fulfillment === 'pickup' && order.status === '待发货' && order.pickupCode;
  const pending = order.status === '待付款';
  const transferStatus = order.transferStatus || order.transfer?.status;
  const transferReason = order.transferReason || order.transfer?.reason;
  const transfer = pending && ['线下转账', '对公线下转账'].includes(order.payment) && transferStatus !== '待审核';
  const campaignStatus = order.campaignName ? `<p class="buyer-help">${escape(order.campaignName)} · 活动优惠 ${yuan(order.campaignDiscount)}${order.campaignType === 'community' && !campaignReady(state, order) ? ' · 待成团' : ''}</p>` : '';
  const returns = related.map(item => {
    const waybill = item.returnTracking?.waybill;
    return `<div class="buyer-flex"><span>${escape(item.type)} ${badge(item.status)}</span>${item.status === '待退货' ? `<button type="button" class="btn btn-sm" data-sendback="${escape(item.id)}">填写回寄物流</button>` : ''}${waybill ? `<span class="buyer-help">回寄 ${escape(item.returnTracking.company)} · ${escape(waybill)}</span>` : ''}</div>`;
  }).join('');
  const giftNote = order.gifts?.length ? `<p class="buyer-gift-line">随单赠品：${order.gifts.map(g => escape(g.giftName)).join('、')}</p>` : '';
  return `<article class="buyer-order" data-order-id="${id}"><div class="buyer-order-head"><h3>${escape(order.shopName || shopFor(state, order.shopId)?.name)}</h3>${badge(order.status)}</div><small>订单号 ${id}${order.parentId ? ` · 合并单 ${escape(order.parentId)}` : ''}</small><p>${(order.items || []).map(item => `${escape(item.title || item.name)} × ${item.qty}`).join('、')}</p>${giftNote}<strong class="tabular">${pending ? '应付' : '实付'} ${yuan(order.payAmount)}</strong>${campaignStatus}${address ? `<p class="buyer-help">${order.fulfillment === 'pickup' ? '自提地址' : '收货地址'} ${escape(address)}</p>` : ''}${pickup ? `<p class="buyer-help">到店出示核销码 <strong class="tabular" data-pickup-code>${escape(pickup)}</strong></p>` : ''}${order.tracking ? `<p class="buyer-help">配送 ${escape(order.tracking.company)} · ${escape(order.tracking.waybill || order.tracking.number)}</p>` : ''}${transferStatus ? `<p class="buyer-help">转账 ${badge(transferStatus)}${transferReason ? ` · ${escape(transferReason)}` : ''}</p>` : ''}${returns}<div class="buyer-flex"><button type="button" class="btn btn-sm" data-order-detail="${id}">详情 / 物流</button>${receive ? `<button type="button" class="btn btn-primary btn-sm" data-receive="${id}">确认收货</button>` : ''}${refundable ? `<button type="button" class="btn btn-sm" data-refund="${id}">申请售后</button>` : ''}${transfer ? `<button type="button" class="btn btn-sm" data-transfer="${id}">提交转账凭证</button>` : ''}${pending && transferStatus !== '待审核' ? `<button type="button" class="btn btn-sm" data-cancel="${id}">取消订单</button>` : ''}${engagement.orderActions(order, state)}</div></article>`;
}

function showOrderDetail(id) {
  const state = getState();
  const order = buyerOrders(state).find(item => item.id === id);
  if (!order) return showOrders();
  activeOrderId = id;
  const related = state.refunds.filter(item => item.orderId === order.id);
  const active = related.some(item => !['退款完成', '已驳回'].includes(item.status));
  const receive = order.status === '待收货' && !active;
  const refundable = ['待发货', '待收货', '已完成'].includes(order.status) && !active && refundLimit(state, order) > 0;
  const tracking = order.tracking;
  const waybill = tracking?.waybill || tracking?.number;
  const steps = [
    { done: true, title: '提交订单', meta: `${timeLabel(order.createdAt)} · ${order.payment || '在线支付'}` },
    { done: Boolean(order.paidAt), title: order.status === '已取消' ? '订单已取消' : order.paidAt ? '支付成功，等待履约' : '等待买家付款', meta: order.paidAt ? timeLabel(order.paidAt) : (order.cancelledAt ? timeLabel(order.cancelledAt) : '待付款') },
    { done: Boolean(tracking || order.pickupAt || order.pickedUpAt || ['待收货', '已完成'].includes(order.status)),
      title: order.fulfillment === 'pickup' ? '门店自提核销' : (tracking ? `${tracking.company} 已揽收发出` : '等待门店出库发货'),
      meta: tracking ? `运单号 ${waybill}${order.shippedAt ? ` · ${timeLabel(order.shippedAt)}` : ''} · 正在派送中` : (order.pickupAt || order.pickedUpAt ? `核销时间 ${timeLabel(order.pickedUpAt || order.pickupAt)}` : (order.pickupCode ? `到店出示核销码 ${order.pickupCode}` : '门店备货中')) },
    { done: order.status === '已完成' || order.status === '已关闭（售后完成）',
      title: order.status === '已关闭（售后完成）' ? '售后全额退款关闭' : (order.status === '已完成' ? '已签收并确认收货' : '待买家确认收货'),
      meta: order.receivedAt ? timeLabel(order.receivedAt) : (order.status === '已完成' ? '交易完成' : '签收后可获订单积分奖励') }
  ];
  const timelineHtml = `<ol class="buyer-timeline">${steps.map(step => `<li class="${step.done ? 'done' : ''}"><strong>${escape(step.title)}</strong><span>${escape(step.meta)}</span></li>`).join('')}</ol>`;
  const itemsHtml = `<ul class="buyer-quote-items">${(order.items || []).map(item => `<li>${escape(item.title || item.name)} · ${escape(item.label || item.variantName)} × ${item.qty}　<strong>${yuan(item.lineTotal)}</strong></li>`).join('')}</ul>`;
  const feeHtml = `<dl class="buyer-specs-table">
    <div><dt>订单编号</dt><dd>${escape(order.id)}</dd></div>
    <div><dt>订单状态</dt><dd>${escape(order.status)}</dd></div>
    <div><dt>履约门店</dt><dd>${escape(order.shopName || shopFor(state, order.shopId)?.name)}</dd></div>
    <div><dt>收货方式</dt><dd>${order.fulfillment === 'pickup' ? '到店自提' : '快递配送'}</dd></div>
    <div><dt>商品总额</dt><dd>${yuan(order.goodsSubtotal)}</dd></div>
    <div><dt>促销 / 券 / 积分</dt><dd>-${yuan(order.promoDiscount)} / -${yuan(order.couponDiscount)} / -${yuan(order.pointDeduct)}</dd></div>
    <div><dt>运费</dt><dd>${yuan(order.freightAmount)}</dd></div>
    <div><dt>订单实付</dt><dd><strong>${yuan(order.payAmount)}</strong></dd></div>
  </dl>`;
  const giftHtml = order.gifts?.length ? `<p class="buyer-gift-line">随单赠品：${order.gifts.map(g => escape(g.giftName)).join('、')}（¥0.00）</p>` : '';
  show('order-detail', '订单详情与物流轨迹', `<div class="buyer-stack"><div class="buyer-order-head"><h3>${escape(order.shopName || shopFor(state, order.shopId)?.name)}</h3>${badge(order.status)}</div><h3>履约与物流进度</h3>${timelineHtml}<h3>商品明细</h3>${itemsHtml}${giftHtml}<h3>费用与履约信息</h3>${feeHtml}</div>`, `${button('orders', '返回订单列表')}${refundable ? `<button type="button" class="btn" data-refund="${escape(order.id)}">申请售后</button>` : ''}${receive ? `<button type="button" class="btn btn-primary" data-receive="${escape(order.id)}">确认收货</button>` : ''}`);
}

function showOrders(parentId) {
  const state = getState();
  const orders = buyerOrders(state).slice().sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  const fresh = orders.filter(order => order.parentId === parentId);
  const newest = fresh.length ? `<p role="status">${fresh.some(item => item.status === '待付款') ? '订单已创建，请提交线下转账凭证' : '支付成功'}。已生成 ${fresh.length} 笔门店订单。</p>` : '';
  const tabs = [['', '全部'], ['待付款', '待付款'], ['待发货', '待发货'], ['待收货', '待收货'], ['待评价', '待评价'], ['售后', '售后'], ['已完成', '已完成']];
  const selected = orders.filter(order => {
    if (orderFilter === '待评价') return order.status === '已完成' && order.items.some(item => !state.reviews.some(review => review.orderId === order.id && review.productId === item.productId && review.status !== '已驳回'));
    if (orderFilter === '售后') return state.refunds.some(refund => refund.orderId === order.id);
    return !orderFilter || order.status === orderFilter;
  });
  const filterBar = `<nav class="buyer-flex" aria-label="订单状态">${tabs.map(([key, label]) => `<button type="button" class="btn btn-sm${orderFilter === key ? ' btn-primary' : ''}" data-order-filter="${key}" aria-pressed="${orderFilter === key}">${label}</button>`).join('')}</nav>`;
  show('orders', '我的订单与售后', `<div class="buyer-stack">${newest}${filterBar}${selected.map(order => orderCard(order, state)).join('') || '<p>当前筛选条件下没有订单。</p>'}</div>`, button('account', '返回会员中心'));
}

function showTransfer(id) {
  show('transfer', '提交线下转账凭证', `<form class="buyer-stack" id="buyer-transfer" data-order-id="${escape(id)}"><p class="buyer-help">请填写银行回单中的转账流水号，提交后由平台审核。</p><label class="buyer-field">转账流水号<input class="input" name="reference" maxlength="64" required></label></form>`, `${button('orders', '返回订单')}<button form="buyer-transfer" type="submit" class="btn btn-primary">提交凭证</button>`);
}

function refundLimit(state, order) {
  return refundPreview(state, actor(), order.id).availableAmount;
}

function showRefund(id) {
  const state = getState();
  const order = buyerOrders(state).find(item => item.id === id);
  if (!order) return;
  const remaining = refundLimit(state, order);
  if (!remaining) return showOrders();
  const rows = returnRows(state, order).filter(item => item.maximum > 0);
  const customReasons = (state.configurations || [])
    .filter(item => item.routeId === 'order.ordersetting.aftersalesreason' && item.status === '启用' && item.name)
    .map(item => item.name);
  const reasonPresets = [...new Set([...customReasons, '不想要了 / 拍错规格', '商品质量或外观瑕疵', '少件 / 漏发 / 错发', '物流配送异常 / 超时未达', '价格变动申请补差'])];
  const returnLines = `<fieldset class="buyer-stack buyer-return-items" data-return-items hidden disabled><legend>回寄商品与数量</legend>${rows.map(item => `<label class="buyer-field">${escape(item.title || item.name)} · ${escape(item.label || item.variantName)} · 最多 ${item.maximum} 件<input class="input buyer-qty" type="number" min="0" max="${item.maximum}" step="1" value="${item.maximum}" data-return-qty="${escape(item.variantId)}" data-return-product="${escape(item.productId)}"></label>`).join('')}<p class="buyer-help">填写本次回寄数量，0 表示不退此规格。可退金额按下单实付明细计算。</p></fieldset>`;
  show('refund', '申请售后', `<form id="buyer-refund" class="buyer-refund-form" data-order-id="${escape(id)}"><p>订单号 ${escape(id)} · 可退金额 ${yuan(remaining)}</p><label class="buyer-field">售后类型<select class="select" name="type"><option>仅退款</option>${rows.length ? '<option>退货退款</option>' : ''}</select></label>${returnLines}<label class="buyer-field">退款金额（元）<input class="input tabular" name="amount" type="number" min="0.01" step="0.01" max="${(remaining / 100).toFixed(2)}" value="${(remaining / 100).toFixed(2)}" required></label><label class="buyer-field">快捷选择售后原因<select class="select" name="reasonPreset"><option value="">请选择常见原因或下方自定义填写</option>${reasonPresets.map(text => `<option value="${escape(text)}">${escape(text)}</option>`).join('')}</select></label><label class="buyer-field">申请原因说明<textarea class="input" name="reason" rows="3" maxlength="120" required></textarea></label><label class="buyer-field">上传凭证（可选）<input class="input" name="evidence" type="file" accept="image/png,image/jpeg,image/webp"></label><p class="buyer-help">支持一张 PNG、JPEG 或 WebP 图片，最大 340 KB。</p></form>`, `${button('orders', '返回订单')}<button type="submit" form="buyer-refund" class="btn btn-primary" data-action="submit-refund">提交售后申请</button>`);
}

function showSendback(id) {
  show('sendback', '填写回寄物流', `<form id="buyer-sendback" class="buyer-refund-form" data-refund-id="${escape(id)}"><label class="buyer-field">承运商<input class="input" name="company" maxlength="30" placeholder="如顺丰速运"></label><label class="buyer-field">运单号<input class="input" name="waybill" maxlength="50" required></label></form>`, `${button('orders', '返回订单')}<button type="submit" form="buyer-sendback" class="btn btn-primary" data-action="submit-sendback">提交回寄物流</button>`);
}

function showAccount() {
  const state = getState();
  const customer = member(state);
  const orders = buyerOrders(state);
  const waitReview = orders.filter(order => order.status === '已完成' && order.items.some(item => !state.reviews.some(review => review.orderId === order.id && review.productId === item.productId && review.status !== '已驳回'))).length;
  const openRefunds = state.refunds.filter(item => item.buyerId === customer.id && !['退款完成', '已驳回'].includes(item.status)).length;
  const orderGrid = [
    ['待付款', orders.filter(o => o.status === '待付款').length],
    ['待发货', orders.filter(o => o.status === '待发货').length],
    ['待收货', orders.filter(o => o.status === '待收货').length],
    ['待评价', waitReview],
    ['售后', openRefunds]
  ];
  const entries = [['coupons', '优惠券'], ['addresses', '收货地址'], ['favorites', '我的收藏'], ['follows', '我的关注'], ['footprints', '浏览足迹'], ['renewal', '会员续费'], ['points-history', '积分明细'], ...engagementActions];
  show('account', '会员中心', `<div class="buyer-stack"><div class="svip-box"><div class="svip-top"><strong>${escape(customer.name)}</strong><span class="svip-tag">${escape(customer.level || '会员')}</span></div><div class="svip-stats tabular"><div><strong>${integer.format(customer.points || 0)}</strong>可用积分</div><div><strong>${integer.format(customer.growth || 0)}</strong>成长值</div><div><strong>${customer.coupons?.filter(item => item.status === '可用').length || 0}</strong>可用优惠券</div></div></div><section class="member-order-panel"><div class="buyer-order-head"><h3>我的订单</h3><button type="button" class="text-action" data-action="orders">全部订单 →</button></div><div class="member-order-grid">${orderGrid.map(([status, count]) => `<button type="button" class="member-order-cell" data-order-filter="${status}"><strong class="tabular${count ? ' has-count' : ''}">${count}</strong><span>${status}</span></button>`).join('')}</div></section><div class="buyer-flex">${entries.map(([key, label]) => button(key, label)).join('')}</div></div>`, button('logout', '退出登录'));
}

function resetFilters() {
  Object.assign(filter, { query: '', category: 'all', department: '', leaf: '', shop: '', brand: '', region: '', tag: '', min: '', max: '', sort: 'default', campaign: '', promotion: false });
  node('[data-search] [name=query]').value = '';
  closeSuggestions();
  paint();
}

function openCampaign(id) {
  const campaign = activeCampaigns(getState()).find(item => item.id === id);
  if (!campaign?.members.some(item => item.buyerId === actor().id)) return;
  resetFilters();
  filter.campaign = id;
  dialog.close();
  paint();
  scrollCatalog();
}

const engagement = createEngagementUi({ getState, actor, member, show, node, button, badge, escape, yuan, requireMember, runCommand, notify, showProduct, showOrders, visibleInvoices, invoiceLimits, openCampaign, catalogProduct });

function selectedLine() {
  const selected = productSelection;
  const qty = Number(node('#buyer-qty')?.value);
  if (!selected || !Number.isInteger(qty) || qty < 1) {
    showError(new Error('请填写大于零的整数购买数量。'));
    return null;
  }
  const state = getState();
  const current = onSale(state, selected.id);
  const variant = current?.variants.find(item => item.id === selected.variantId);
  if (!variant || qty > stock(effectiveVariant(state, current, variant))) {
    showError(new Error('可用库存不足，请减少商品数量。'));
    return null;
  }
  return { productId: selected.id, variantId: selected.variantId, qty };
}

async function handleAction(action) {
  if (engagement.open(action)) return;
  switch (action) {
    case 'close': dialog.close(); break;
    case 'home': {
      if (dialog.open) dialog.close();
      resetFilters();
      const body = node('[data-h5-body]');
      if (body) body.scrollTop = 0;
      break;
    }
    case 'clear': resetFilters(); break;
    case 'all-shops': filter.shop = ''; dialog.close(); paint(); scrollCatalog(); break;
    case 'shops': showShops(); break;
    case 'brands': showBrands(); break;
    case 'categories': showCategories(); break;
    case 'follows': requireMember(showFollows); break;
    case 'service': if (productSelection) showService(productSelection.id); break;
    case 'promotions': showPromotions(); break;
    case 'promotion-products': resetFilters(); filter.promotion = true; paint(); dialog.close(); scrollCatalog(); break;
    case 'coupons': showCoupons(); break;
    case 'cart': requireMember(showCart); break;
    case 'checkout': quickOrderLine = null; requireMember(showCheckout); break;
    case 'orders': orderFilter = ''; requireMember(showOrders); break;
    case 'account': requireMember(showAccount); break;
    case 'expand': document.body.classList.toggle('buyer-frozen-fullscreen'); break;
    case 'logout': {
      clearActor('buyer');
      if (dialog.open) dialog.close();
      notify('已退出登录');
      break;
    }
    case 'favorite': {
      const selected = productSelection;
      const qty = Number(node('#buyer-qty')?.value || 1);
      if (selected) requireMember(async () => {
        const result = await runCommand('favorite.toggle', { productId: selected.id });
        if (result) {
          showProduct(selected.id, selected.variantId, qty, false);
          notify(result.value.favorited ? '已加入收藏' : '已取消收藏');
        }
      });
      break;
    }
    case 'buy-now':
    case 'add-cart': {
      const line = selectedLine();
      if (!line) return;
      const add = async () => {
        if (action === 'buy-now') {
          quickOrderLine = line;
          return showCheckout();
        }
        const result = await runCommand('cart.add', line);
        if (!result) return;
        showProduct(line.productId, line.variantId, line.qty, false);
        notify('已加入购物车');
      };
      requireMember(add);
      break;
    }
  }
}

document.addEventListener('click', async event => {
  const control = event.target.closest('button');
  if (!control || control.disabled) return;
  if (control.type === 'submit') return;
  const data = control.dataset;
  if (data.engage) engagement.click(control);
  else if (data.category) { filter.category = data.category; filter.department = data.department || ''; filter.leaf = data.leaf || ''; if (dialog.open) dialog.close(); paint(); scrollCatalog(); }
  else if (data.shopHome) showShop(data.shopHome);
  else if (data.shop) { resetFilters(); filter.shop = data.shop; if (dialog.open) dialog.close(); paint(); scrollCatalog(); }
  else if (data.brandHome) showBrand(data.brandHome);
  else if (data.brandFilter) { resetFilters(); filter.brand = data.brandFilter; if (dialog.open) dialog.close(); paint(); scrollCatalog(); }
  else if (data.followKind) {
    const previous = view;
    requireMember(async () => {
      const result = await runCommand('follow.toggle', { kind: data.followKind, target: data.followTarget });
      if (!result) return;
      if (previous === 'follows') showFollows();
      else if (data.followKind === 'shop') showShop(data.followTarget);
      else showBrand(data.followTarget);
      notify(result.value.followed ? '已添加关注' : '已取消关注');
    });
  }
  else if (data.sort) { filter.sort = data.sort; paint(); }
  else if (data.catTab) { activeCatGroup = data.catTab; showCategories(); }
  else if (data.gallerySrc) {
    const hero = node('#buyer-detail-photo');
    if (hero) hero.src = data.gallerySrc;
    all('.buyer-thumb').forEach(btn => btn.classList.toggle('active', btn.dataset.gallerySrc === data.gallerySrc));
  }
  else if (data.orderDetail) showOrderDetail(data.orderDetail);
  else if (data.openProduct) showProduct(data.openProduct);
  else if (data.variant) showProduct(productSelection.id, data.variant, node('#buyer-qty')?.value, false);
  else if (data.qtyStep) {
    const qtyInput = node('#buyer-qty');
    if (qtyInput && !qtyInput.disabled) {
      const max = Number(qtyInput.max) || 9999;
      const next = Math.min(max, Math.max(1, (Number(qtyInput.value) || 1) + Number(data.qtyStep)));
      qtyInput.value = String(next);
    }
  }
  else if (data.claim) requireMember(async () => {
    if (await runCommand('coupon.claim', { couponId: data.claim })) {
      if (dialog.open && view === 'shop' && activeShopId) showShop(activeShopId);
      else if (dialog.open) showCoupons();
      else paint();
      notify('优惠券已领取');
    }
  });
  else if (data.cartRemove) await runCommand('cart.update', { variantId: data.cartRemove, qty: 0 });
  else if (data.receive) { if (await runCommand('order.receive', { orderId: data.receive })) { showOrders(); notify('已确认收货'); } }
  else if (data.refund) showRefund(data.refund);
  else if (data.sendback) showSendback(data.sendback);
  else if (data.transfer) showTransfer(data.transfer);
  else if (data.cancel) {
    if (await runCommand('order.cancel', { orderId: data.cancel })) { showOrders(); notify('订单已取消'); }
  }
  else if (Object.hasOwn(data, 'orderFilter')) { orderFilter = data.orderFilter; showOrders(); }
  else if (data.action) await handleAction(data.action);
});

document.addEventListener('change', async event => {
  const input = event.target;
  const filterKey = input.dataset.filterKey;
  if (['brand', 'region', 'tag'].includes(filterKey)) { filter[filterKey] = input.value; if (dialog.open) dialog.close(); paint(); return scrollCatalog(); }
  if (input.form?.id === 'buyer-checkout') {
    if (input.name === 'savedAddress') input.form.elements.address.value = input.value;
    return updateQuote();
  }
  if (input.form?.id === 'buyer-refund' && input.name === 'reasonPreset' && input.value) {
    input.form.elements.reason.value = input.value;
    return;
  }
  if (input.form?.id === 'buyer-refund' && input.name === 'type') {
    const returnItems = node('[data-return-items]');
    const enabled = input.value === '退货退款';
    returnItems.hidden = !enabled;
    returnItems.disabled = !enabled;
    updateReturnAmount(input.form);
  }
  if (input.dataset.returnQty) updateReturnAmount(input.form);
  if (input.form?.id === 'buyer-invoice' && input.name === 'type') input.form.elements.taxNumber.required = input.value === '企业';
  if (input.dataset.cartSelect) {
    const result = await runCommand('cart.update', { variantId: input.dataset.cartSelect, selected: input.checked });
    if (!result) input.checked = !input.checked;
  }
  if (input.dataset.cartQty) {
    const variantId = input.dataset.cartQty;
    const qty = Number(input.value);
    if (qty < 1 || !input.checkValidity()) {
      input.value = cartOf(getState()).find(line => line.variantId === variantId)?.qty || 1;
      return showError(new Error('请填写不超过库存的正整数数量。'));
    }
    await runCommand('cart.update', { variantId, qty });
  }
});

function updateReturnAmount(form) {
  const amount = form.elements.amount;
  const items = selectedReturns(form);
  let limit = 0;
  try {
    limit = items?.length === 0 ? 0 : refundPreview(getState(), actor(), form.dataset.orderId, items).selectedAmount;
    node('[data-panel-error]').hidden = true;
  } catch (error) {
    showError(error);
  }
  amount.max = (limit / 100).toFixed(2);
  amount.value = amount.max;
  node('[data-action=submit-refund]').disabled = limit < 1;
}

function selectedReturns(form) {
  if (form.elements.type.value !== '退货退款') return undefined;
  return [...form.querySelectorAll('[data-return-qty]')].filter(input => Number(input.value) > 0).map(input => ({ productId: input.dataset.returnProduct, variantId: input.dataset.returnQty, qty: Number(input.value) }));
}

document.addEventListener('input', event => {
  const target = event.target;
  if (target.form?.id === 'buyer-login') {
    node('[data-panel-error]').hidden = true;
    target.form.elements.password.removeAttribute('aria-invalid');
    return;
  }
  if (target.form?.id === 'buyer-checkout' && (target.name === 'pointDeduct' || target.name === 'address')) {
    updateQuote();
    return;
  }
  if (target.dataset.returnQty) updateReturnAmount(target.form);
});

document.addEventListener('submit', async event => {
  const form = event.target;
  if (form.matches('[data-search]')) {
    event.preventDefault();
    filter.query = new FormData(form).get('query').trim();
    paint();
    scrollCatalog();
    return;
  }
  if (form.matches('[data-price-form]')) {
    event.preventDefault();
    const { minimum, maximum } = Object.fromEntries(new FormData(form));
    if (minimum !== '' && maximum !== '' && Number(minimum) > Number(maximum)) return showError(new Error('最低价不能高于最高价。'));
    filter.min = minimum;
    filter.max = maximum;
    if (dialog.open) dialog.close();
    paint();
    scrollCatalog();
    return;
  }
  if (!dialog.contains(form)) return;
  event.preventDefault();
  const values = Object.fromEntries(new FormData(form));
  if (form.dataset.engageForm) return engagement.submit(form, values);
  if (form.id === 'buyer-login') return finishBuyerLogin(form, values);
  if (form.id === 'buyer-checkout') {
    if (quotedPayAmount === undefined) return;
    const result = await runCommand('checkout.pay', { ...readCheckout(form), expectedPayAmount: quotedPayAmount });
    if (result) {
      quickOrderLine = null;
      orderFilter = '';
      if (values.invoiceAfter === 'on' && values.payment !== '线下转账') engagement.open('invoices');
      else showOrders(result.value.parentId);
    }
  } else if (form.id === 'buyer-refund') {
    const items = selectedReturns(form);
    if (items && !items.length) return showError(new Error('请填写需要回寄的商品数量。'));
    let evidence;
    try {
      evidence = await buyerPhoto(values.evidence);
      if (!form.isConnected || view !== 'refund') return;
    } catch (error) {
      return showError(error);
    }
    const result = await runCommand('refund.request', { orderId: form.dataset.orderId, type: values.type, reason: values.reason, amount: Math.round(Number(values.amount) * 100), items, evidence });
    if (result) { showOrders(); notify('售后申请已提交'); }
  } else if (form.id === 'buyer-sendback') {
    const result = await runCommand('refund.sendback', { refundId: form.dataset.refundId, company: values.company, waybill: values.waybill });
    if (result) { showOrders(); notify('回寄物流已提交'); }
  } else if (form.id === 'buyer-transfer') {
    if (await runCommand('order.transferProof', { orderId: form.dataset.orderId, reference: values.reference })) { showOrders(); notify('转账凭证已提交'); }
  } else if (form.id === 'buyer-service') {
    const id = form.dataset.product;
    requireMember(async () => {
      if (await runCommand('service.request', { productId: id, ...values })) { showService(id); notify('咨询已保存，可查看本商品咨询记录。'); }
    });
  }
});

dialog.addEventListener('close', () => {
  if (dialog.open) return;
  view = '';
  pendingLogin = null;
  lastTrigger?.focus?.({ preventScroll: true });
  paintTab();
});

all('[data-role-links]').forEach(nav => {
  nav.innerHTML = Object.entries(roleLinks).filter(([key]) => key !== channel && roleNames[key]).map(([key, href]) => `<a href="${escape(href)}">${roleNames[key]}</a>`).join('') + '<a href="login.html">登录入口</a>';
});

if (mobile) {
  const actions = [['promotions', '特惠', '限时特惠', 'gold'], ['community', '团购', '社区团购', 'teal'], ['points', '积分', '积分商城', ''], ['enterprise', '企购', '企业购', 'gold']];
  node('[data-quick-nav]').innerHTML = groups.map(group => `<button class="king-item ${group.tone}" type="button" data-category="${group.id}"><span class="king-icon">${group.short}</span>${group.name}</button>`).join('') + actions.map(([action, short, label, tone]) => `<button class="king-item ${tone}" type="button" data-action="${action}"><span class="king-icon">${short}</span>${label}</button>`).join('');
}

node('[data-market-nav]').innerHTML = [['promotions', '限时特惠'], ['shops', '附近门店'], ['brands', '品牌馆'], ...engagementActions].map(([key, label]) => button(key, label)).join('');

let signedInBuyerId = member(getState())?.id;
subscribe(() => {
  const identityNow = member(getState())?.id;
  if (signedInBuyerId && !identityNow) {
    clearActor('buyer');
    return;
  }
  paint();
  if (view === 'orders') showOrders();
  else if (view === 'order-detail' && activeOrderId) showOrderDetail(activeOrderId);
  else if (view === 'checkout') updateQuote();
  else if (view === 'cart') showCart();
  else if (view === 'coupons') showCoupons();
  else if (view === 'account') showAccount();
  else if (view === 'product' && productSelection) showProduct(productSelection.id, productSelection.variantId, node('#buyer-qty')?.value, false);
  else if (view === 'engagement') engagement.refresh();
});

function refreshBuyerIdentity() {
  signedInBuyerId = member(getState())?.id;
  filter.campaign = '';
  quickOrderLine = null;
  orderFilter = '';
  paint();
  if (dialog.open && !['login', 'product', 'shops', 'coupons', 'categories'].includes(view)) dialog.close();
}
window.addEventListener('taowo:identity', event => {
  if (['buyer', 'guest'].includes(event.detail?.role)) refreshBuyerIdentity();
});
window.addEventListener('pagehide', event => {
  if (event.persisted && signedInBuyerId && dialog.open) dialog.close();
});
window.addEventListener('pageshow', event => {
  if (event.persisted && signedInBuyerId !== member(getState())?.id) refreshBuyerIdentity();
});

paint();
paintTab();
setInterval(updateOfferTimers, 1000);
