import { activeCampaigns, membershipPlans } from '../domain/engagement.mjs';

export const engagementActions = [
  ['points', '积分商城'], ['community', '社区团购'], ['enterprise', '企业购'], ['discover', '发现社区'], ['invoices', '发票中心']
];

export async function buyerPhoto(file) {
  if (!file?.size) return undefined;
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 340000) throw new Error('请上传不超过 340 KB 的 PNG、JPEG 或 WebP 图片。');
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('无法读取所选图片，请重新选择。'));
    reader.readAsDataURL(file);
  });
}

export function createEngagementUi({ getState, actor, member, show, node, button, badge, escape, yuan, requireMember, runCommand, notify, showProduct, showOrders, visibleInvoices, invoiceLimits, openCampaign, catalogProduct }) {
  const e = escape;
  const image = (src, alt = '') => src ? `<img class="buyer-content-image" src="${e(src)}" alt="${e(alt)}" loading="lazy">` : '';
  const field = (name, label, attributes = '') => `<label class="buyer-field">${label}<input class="input" name="${name}" ${attributes}></label>`;
  const textarea = (name, label, attributes = '') => `<label class="buyer-field">${label}<textarea class="input" name="${name}" rows="4" ${attributes}></textarea></label>`;
  const opts = list => list.map(([value, label]) => `<option value="${e(value)}">${e(label)}</option>`).join('');
  const action = (key, id, label) => `<button type="button" class="btn btn-sm" data-engage="${key}" data-engage-id="${e(id)}">${label}</button>`;
  const primary = (form, label) => `<button type="submit" form="${form}" class="btn btn-primary">${label}</button>`;
  const stack = body => `<div class="buyer-stack">${body}</div>`;
  const form = (name, body, id = '') => `<form class="buyer-stack" id="buyer-${name}" data-engage-form="${name}" data-record-id="${e(id)}">${body}</form>`;
  const wrap = (heading, body) => `<article class="buyer-order"><h3>${e(heading)}</h3>${body}</article>`;
  const key = () => globalThis.crypto?.randomUUID?.() || String(Date.now());
  const empty = message => `<p class="buyer-help">${message}</p>`;
  const availableAddress = customer => customer?.addresses?.find(item => item.preferred)?.address || customer?.address || '';
  let refreshView;

  function present(title, content, footer = '', refresh) {
    refreshView = refresh;
    show('engagement', title, content, footer);
  }

  function showPoints() {
    const state = getState();
    const customer = member(state);
    const orders = state.pointOrders.filter(item => item.buyerId === actor().id);
    const items = state.pointProducts.filter(product => product.active);
    present('积分商城', stack(`<p>${customer ? `可用积分 <strong class="buyer-price">${customer.points}</strong>` : '登录后查看可用积分与兑换记录。'}</p>${items.map(item => wrap(item.title, `<div class="buyer-media-row">${image(item.image)}<div><p>${item.points} 积分 / 件</p><p class="buyer-help">库存 ${item.stock} 件</p></div></div>${item.stock ? action('point-product', item.id, '兑换商品') : badge('暂不可兑换')}`)).join('') || empty('暂无可兑换商品。')}${orders.length ? `<h3>我的积分订单</h3>${orders.map(order => wrap(order.title, `<div class="buyer-amount"><span>${order.qty} 件 · ${order.points} 积分</span>${badge(order.status)}</div><p class="buyer-help">${e(order.address)}</p>${order.tracking ? `<p class="buyer-help">物流 ${e(order.tracking.company)} · ${e(order.tracking.waybill)}</p>` : ''}${order.status === '已发货' ? `<div class="buyer-flex">${action('point-order-complete', order.id, '确认签收')}</div>` : ''}`)).join('')}` : ''}`), '', showPoints);
  }

  function showPointsHistory() {
    const state = getState();
    const customer = member(state);
    const credit = state.orders.filter(item => item.buyerId === customer.id).flatMap(item => [
      ...(item.receiptPoints ? [{ label: '订单收货奖励', amount: item.receiptPoints, date: item.receivedAt }] : []),
      ...(item.pointDeduct ? [{ label: '订单抵扣', amount: -item.pointDeduct, date: item.createdAt }] : []),
      ...(item.restoredPoints ? [{ label: '订单退回抵扣积分', amount: item.restoredPoints, date: item.updatedAt || item.cancelledAt }] : []),
      ...(item.revokedReceiptPoints ? [{ label: '售后撤回收货奖励', amount: -item.revokedReceiptPoints, date: item.updatedAt }] : [])
    ]);
    const redemption = state.pointOrders.filter(item => item.buyerId === customer.id).map(item => ({ label: `兑换 ${item.title}`, amount: -item.points, date: item.createdAt }));
    const rows = [...credit, ...redemption].sort((a, b) => String(b.date).localeCompare(String(a.date)));
    present('积分明细', stack(`<p>可用积分 <strong class="buyer-price">${customer.points}</strong></p>${rows.map(item => wrap(item.label, `<p class="buyer-amount"><span class="buyer-help">${e(item.date?.slice(0, 10))}</span><strong>${item.amount > 0 ? '+' : ''}${item.amount} 积分</strong></p>`)).join('') || empty('暂无积分变动记录。')}`), button('account', '返回会员中心'));
  }

  function showPointProduct(id) {
    const state = getState();
    const item = state.pointProducts.find(product => product.id === id && product.active && product.stock > 0);
    if (!item) return showPoints();
    const customer = member(state);
    present(item.title, form('redeem', `${image(item.image)}<p>每件 ${item.points} 积分 · 可用 ${customer.points} 积分</p>${field('qty', '兑换数量', `type="number" min="1" max="${Math.min(99, item.stock)}" value="1" required`)}${field('address', '收货地址', `required maxlength="160" value="${e(availableAddress(customer))}"`)}<input type="hidden" name="requestId" value="${key()}">`, id), `${action('points', '', '返回积分商城')}${primary('buyer-redeem', '确认兑换')}`);
  }

  function showAddresses() {
    const list = member(getState())?.addresses || [];
    present('收货地址簿', stack(list.map(item => wrap(item.label, `<p>${e(item.recipient)} ${e(item.phone)}${item.preferred ? ` ${badge('默认地址')}` : ''}</p><p>${e(item.address)}</p><div class="buyer-flex">${action('address-edit', item.id, '编辑')}${action('address-remove', item.id, '删除')}</div>`)).join('') || empty('请添加常用收货地址。')), `${button('account', '返回会员中心')}${action('address-edit', '', '添加地址')}`);
  }

  function showAddressEdit(id) {
    const entry = member(getState()).addresses.find(item => item.id === id) || {};
    const checked = entry.preferred ? 'checked' : '';
    present(id ? '编辑收货地址' : '添加收货地址', form('address-edit', `${field('label', '地址标签', `maxlength="20" value="${e(entry.label)}" placeholder="如家中、公司"`)}${field('recipient', '收货人', `required maxlength="30" value="${e(entry.recipient)}"`)}${field('phone', '联系号码', `type="tel" maxlength="20" value="${e(entry.phone)}"`)}${field('address', '详细地址', `required maxlength="160" value="${e(entry.address)}"`)}<label class="buyer-check"><input type="checkbox" name="preferred" ${checked}>设为默认地址</label>`, id), `${action('addresses', '', '返回地址簿')}${primary('buyer-address-edit', '保存地址')}`);
  }

  function showCollection(kind) {
    const state = getState();
    const customer = member(state);
    const ids = kind === 'favorites' ? customer.favorites : customer.footprints.map(item => item.productId);
    const rows = ids.map(id => state.products.find(item => item.id === id && item.status === '销售中')).filter(Boolean)
      .map(item => catalogProduct ? catalogProduct(state, item) : item);
    present(kind === 'favorites' ? '我的收藏' : '浏览足迹', stack(rows.map(item => wrap(item.title, `<div class="buyer-amount"><span>${yuan(item.price)}</span><div class="buyer-flex">${action('product', item.id, '查看商品')}${kind === 'favorites' ? action('favorite-remove', item.id, '取消收藏') : ''}</div></div>`)).join('') || empty('这里还没有商品。')), button('account', '返回会员中心'));
  }

  function showRenewal() {
    const customer = member(getState());
    if (customer.level === '企业会员') return present('会员权益', '<p>当前为企业会员，请联系企业管理员维护有效期。</p>', button('account', '返回会员中心'));
    const enabled = membershipPlans.filter(plan => plan.level !== 'VIP' || customer.level !== 'SVIP');
    const history = customer.renewals.map(item => `<p class="buyer-amount"><span>${e(item.title)} · ${badge(item.status)}</span><strong>${yuan(item.amount)}</strong></p>`).join('');
    present('会员续费', stack(`${form('renew', `<p>当前等级 ${e(customer.level)}${customer.membershipExpiresAt ? ' · 有效至 ' + e(customer.membershipExpiresAt.slice(0, 10)) : ''}</p><label class="buyer-field">续费方案<select name="plan" class="select">${opts(enabled.map(plan => [plan.id, `${plan.label} · ${yuan(plan.amount)}`]))}</select></label><input type="hidden" name="requestId" value="${key()}">`)}${history ? `<h3>续费记录</h3>${history}` : ''}`), `${button('account', '返回会员中心')}${primary('buyer-renew', '立即支付并续费')}`);
  }

  function showCampaigns(kind) {
    const state = getState();
    const entry = kind === 'enterprise' ? '企业购' : '社区团购';
    const list = activeCampaigns(state).filter(item => item.kind === kind);
    present(entry, stack(list.map(item => {
      const joined = item.members.some(record => record.buyerId === actor().id);
      const available = item.kind === 'community' || member(state)?.level === '企业会员';
      const discount = item.discountBps > 0 ? `<p class="buyer-help">活动商品下单即享 ${item.discountBps / 100}% 优惠</p>` : '';
      const enrolled = item.kind === 'community' ? '已报名' : '企业资格已确认';
      return wrap(item.title, `<p>${e(item.description)}</p>${item.kind === 'community' ? `<p class="buyer-help">${item.members.length} 人已报名 · ${item.minimum} 人成团</p>` : `<p class="buyer-help">${e(item.company)} · 企业会员专享</p>`}${discount}<div class="buyer-flex">${joined ? badge(enrolled) + action('campaign-products', item.id, '选购活动商品') : available || !member(state) ? action('campaign-join', item.id, item.kind === 'community' ? '参加团购' : '进入企业购') : badge('仅限企业会员')}</div>`);
    }).join('') || empty('当前没有开放的活动。')));
  }

  function showDiscover(topic = '') {
    const state = getState();
    const published = state.articles.filter(item => item.status === '已发布');
    const topics = [...new Set(published.map(item => item.topic).filter(Boolean))];
    const own = state.articles.filter(item => item.buyerId === actor().id && item.status !== '已发布');
    const cards = published.filter(item => !topic || item.topic === topic).map(item => wrap(item.title, `${image(item.image, item.title)}<p class="buyer-help">${item.kind === 'article' ? '品牌资讯' : '购物笔记'} · ${e(item.author)}${item.topic ? ` · ${e(item.topic)}` : ''}</p><p>${e(item.body.slice(0, 100))}${item.body.length > 100 ? '…' : ''}</p>${action('read', item.id, '阅读与讨论')}`)).join('');
    present('发现社区与品牌资讯', stack(`${topics.length ? `<nav class="buyer-flex" aria-label="话题">${action('topic', '', '全部话题')}${topics.map(item => action('topic', item, e(item))).join('')}</nav>` : ''}${cards || empty('尚未发布相关内容。')}${own.length ? `<h3>我的投稿</h3>${own.map(item => `<p>${e(item.title)} ${badge(item.status)}${item.reason ? ` · ${e(item.reason)}` : ''}</p>`).join('')}` : ''}`), action('note', '', '写购物笔记'));
  }

  function showArticle(id) {
    const entry = getState().articles.find(item => item.id === id && item.status === '已发布');
    if (!entry) return showDiscover();
    const comments = entry.comments.filter(item => item.status === '已发布');
    present(entry.title, stack(`${image(entry.image, entry.title)}<p class="buyer-help">${e(entry.author)}${entry.topic ? ` · ${e(entry.topic)}` : ''}</p><p class="buyer-prose">${e(entry.body)}</p><h3>评论</h3>${comments.map(item => wrap(item.author, `<p>${e(item.body)}</p>`)).join('') || empty('还没有评论。')}${form('comment', textarea('body', '添加评论', 'maxlength="250" required'), id)}`), `${action('discover', '', '返回发现社区')}${primary('buyer-comment', '提交评论')}`);
  }

  function showNote() {
    present('写购物笔记', form('note', `${field('title', '标题', 'required maxlength="70"')}${field('topic', '话题', 'maxlength="24"')}${textarea('body', '正文', 'required maxlength="2500"')}`), `${action('discover', '', '返回发现社区')}${primary('buyer-note', '提交审核')}`);
  }

  function showReview(orderId, productId) {
    const state = getState();
    const order = state.orders.find(item => item.id === orderId && item.buyerId === actor().id);
    const item = order?.items.find(item => item.productId === productId);
    if (!item) return showOrders();
    present('评价商品', form('review', `<p>${e(item.title)}</p><input type="hidden" name="productId" value="${e(productId)}"><label class="buyer-field">商品评分<select class="select" name="score">${opts([[5, '5 分 · 满意'], [4, '4 分'], [3, '3 分'], [2, '2 分'], [1, '1 分 · 不满意']])}</select></label>${textarea('body', '购买体验', 'required maxlength="300"')}${field('image', '添加图片', 'type="file" accept="image/png,image/jpeg,image/webp"')}<p class="buyer-help">可上传一张 PNG、JPEG 或 WebP 图片，大小不超过 340 KB。</p>`, orderId), `${button('orders', '返回订单')}${primary('buyer-review', '提交商品评价')}`);
  }

  const invoiceList = invoices => invoices.map(item => wrap(item.title, `<div class="buyer-amount"><strong>${yuan(item.amount)}</strong>${badge(item.status)}</div><p class="buyer-help">订单 ${e(item.orderId)} · ${e(item.type)}${item.number ? ` · 发票 ${e(item.number)}` : ''}${item.reason ? ` · ${e(item.reason)}` : ''}</p>`)).join('');

  function showInvoices() {
    const state = getState();
    const list = visibleInvoices(state, actor());
    const pick = state.orders.filter(order => order.buyerId === actor().id && invoiceLimits(state, actor(), order.id).availableAmount > 0);
    present('电子发票中心', stack(`${list.length ? invoiceList(list) : empty('暂无电子发票申请。')}${pick.length ? '<h3>可申请发票的订单</h3>' + pick.map(item => wrap(item.shopName || '商城订单', `<p class="buyer-help">${e(item.id)} · 可开 ${yuan(invoiceLimits(state, actor(), item.id).availableAmount)}</p>${action('invoice', item.id, '申请电子发票')}`)).join('') : ''}`), button('account', '返回会员中心'), showInvoices);
  }

  function showInvoice(orderId) {
    const state = getState();
    const amount = invoiceLimits(state, actor(), orderId).availableAmount;
    if (!amount) return showInvoices();
    const exAmount = (amount / 100).toFixed(2);
    present('申请电子发票', form('invoice', `<p>订单 ${e(orderId)} · 可开金额 ${yuan(amount)}</p><label class="buyer-field">抬头类型<select class="select" name="type"><option>个人</option><option>企业</option></select></label>${field('title', '发票抬头', `required maxlength="80" value="${e(member(state).name)}"`)}${field('taxNumber', '统一社会信用代码（企业）', 'maxlength="22"')}${field('email', '接收邮箱', 'type="email" required maxlength="120"')}${field('amount', '开票金额（元）', `type="number" min="0.01" max="${exAmount}" step="0.01" value="${exAmount}" required`)}`, orderId), `${action('invoices', '', '返回发票中心')}${primary('buyer-invoice', '提交开票申请')}`);
  }

  function orderActions(order, state) {
    const invoices = visibleInvoices(state, actor()).filter(item => item.orderId === order.id);
    const lines = [...new Set(order.items?.map(item => item.productId) || [])];
    const reviews = state.reviews.filter(item => item.orderId === order.id && item.buyerId === actor().id);
    return `${invoiceLimits(state, actor(), order.id).availableAmount ? action('invoice', order.id, '申请发票') : ''}${order.status === '已完成' ? lines.map(productId => reviews.some(item => item.productId === productId && item.status !== '已驳回') ? '' : `<button type="button" class="btn btn-sm" data-engage="review" data-engage-id="${e(order.id)}" data-engage-product="${e(productId)}">评价商品</button>`).join('') : ''}${invoices.length ? action('invoices', '', '发票进度') : ''}${reviews.length ? reviews.map(item => `<span class="buyer-help">评价 ${badge(item.status)}</span>`).join('') : ''}`;
  }

  function productReviews(id, state) {
    const reviews = state.reviews.filter(item => item.productId === id && item.status === '已发布');
    return `<section class="buyer-stack"><h3>买家评价</h3>${reviews.map(item => wrap(`${item.author} · ${item.score} / 5`, `<p>${e(item.body)}</p>${image(item.image, '买家晒单')}`)).join('') || empty('该商品尚无已发布评价。')}</section>`;
  }

  async function command(type, input, next, message) {
    if (await runCommand(type, input)) { next(); notify(message); }
  }

  const views = {
    points: () => requireMember(showPoints), community: () => showCampaigns('community'), discover: () => showDiscover(),
    enterprise: () => requireMember(() => showCampaigns('enterprise'), { enterpriseOnly: true }),
    invoices: () => requireMember(showInvoices), addresses: () => requireMember(showAddresses), renewal: () => requireMember(showRenewal), 'points-history': () => requireMember(showPointsHistory),
    favorites: () => requireMember(() => showCollection('favorites')), footprints: () => requireMember(() => showCollection('footprints'))
  };

  function open(name) {
    if (!views[name]) return false;
    views[name]();
    return true;
  }

  function click(control) {
    const { engage, engageId: id, engageProduct: productId } = control.dataset;
    if (open(engage)) return;
    if (engage === 'point-product') requireMember(() => showPointProduct(id));
    else if (engage === 'point-order-complete') requireMember(() => command('points.order.complete', { orderId: id }, showPoints, '已确认签收积分商品'));
    else if (engage === 'address-edit') requireMember(() => showAddressEdit(id));
    else if (engage === 'address-remove') requireMember(() => command('address.remove', { addressId: id }, showAddresses, '地址已删除'));
    else if (engage === 'product') showProduct(id);
    else if (engage === 'favorite-remove') requireMember(() => command('favorite.toggle', { productId: id }, () => showCollection('favorites'), '已取消收藏'));
    else if (engage === 'campaign-join') requireMember(() => command('campaign.join', { campaignId: id }, () => showCampaigns(getState().campaigns.find(item => item.id === id)?.kind), '活动资格已确认'));
    else if (engage === 'campaign-products') openCampaign(id);
    else if (engage === 'topic') showDiscover(id);
    else if (engage === 'read') showArticle(id);
    else if (engage === 'note') requireMember(showNote);
    else if (engage === 'review') requireMember(() => showReview(id, productId));
    else if (engage === 'invoice') requireMember(() => showInvoice(id));
  }

  async function submit(formNode, values) {
    const id = formNode.dataset.recordId;
    const type = formNode.dataset.engageForm;
    const actions = {
      redeem: () => command('points.redeem', { ...values, productId: id }, showPoints, '积分商品已兑换'),
      'address-edit': () => command('address.save', { ...values, addressId: id || undefined, preferred: values.preferred === 'on' }, showAddresses, '收货地址已保存'),
      renew: () => command('membership.renew', values, showRenewal, '会员续费成功'),
      note: () => command('content.save', { ...values, kind: 'note' }, showDiscover, '购物笔记已提交审核'),
      comment: () => command('content.comment', { contentId: id, body: values.body }, () => showArticle(id), '评论已发布'),
      invoice: () => command('invoice.request', { ...values, orderId: id, amount: Math.round(Number(values.amount) * 100) }, showInvoices, '开票申请已提交'),
      review: async () => {
        let uploaded;
        try {
          uploaded = await buyerPhoto(values.image);
        } catch (problem) {
          const error = node('[data-panel-error]');
          error.textContent = problem.message;
          error.hidden = false;
          return;
        }
        return command('review.submit', { ...values, orderId: id, image: uploaded }, showOrders, '评价已提交审核');
      }
    };
    const task = actions[type];
    if (task) requireMember(task);
  }

  const refresh = () => refreshView?.();
  const pauseRefresh = () => { refreshView = undefined; };
  return { open, click, submit, orderActions, productReviews, refresh, pauseRefresh };
}
