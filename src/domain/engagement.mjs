import { guard, int, nextId, requireBuyer, requireRole, scopedItem, text, tracking } from './common.mjs';

export const membershipPlans = [
  { id: 'vip-30', label: 'VIP · 30 天', level: 'VIP', days: 30, amount: 900 },
  { id: 'svip-30', label: 'SVIP · 30 天', level: 'SVIP', days: 30, amount: 1900 },
  { id: 'svip-365', label: 'SVIP · 365 天', level: 'SVIP', days: 365, amount: 19900 }
];

const buyerOnly = (state, actor) => {
  const buyer = requireBuyer(state, actor);
  guard(buyer.active !== false, '当前会员账号已停用。');
  return buyer;
};
const timestamp = () => new Date().toISOString();
const localImage = value => /^assets\/cat_(digital|home|care|food)\.png$/.test(value || '') ? value : '';
const image = value => localImage(value) || (typeof value === 'string' && value.length <= 480000 && /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(value) ? value : '');
const record = (list, id, message) => guard(list.find(item => item.id === id), message);
const cleanDecision = input => typeof input.approved === 'boolean' && (input.approved || text(input.reason, 160));
const newRecord = (state, idPrefix) => ({ id: nextId(state, idPrefix), createdAt: timestamp() });
const publishedItem = (state, id) => guard(state.products.some(item => item.id === id && item.status === '销售中'), '商品当前不可购买。');

export function returnRows(state, order) {
  const refunded = new Map();
  for (const entry of state.refunds.filter(item => item.orderId === order.id && item.status === '退款完成')) {
    for (const line of entry.restoredItems || []) refunded.set(line.variantId, (refunded.get(line.variantId) || 0) + line.qty);
  }
  return order.items.map(item => ({ ...item, maximum: Math.max(0, item.qty - (refunded.get(item.variantId) || 0)) }));
}

export function engagementSeed(state = { members: [] }) {
  state.pointProducts ??= [
    { id: 'POINT-01', title: '云栖陶瓷随行杯', points: 180, stock: 26, image: 'assets/cat_home.png', active: true },
    { id: 'POINT-02', title: '禾味原叶茶分享包', points: 120, stock: 36, image: 'assets/cat_food.png', active: true },
    { id: 'POINT-03', title: '清研植物润手体验装', points: 220, stock: 18, image: 'assets/cat_care.png', active: true }
  ];
  state.pointOrders ??= [];
  state.articles ??= [
    { id: 'READ-01', kind: 'article', title: '从器具开始，准备一杯手冲咖啡', body: '先用热水冲洗滤纸预热器具，再放入研磨后的咖啡粉。注水时以小圆圈缓慢绕开滤纸边缘。器具和豆子可分别从家居与食品分类选购。', image: 'assets/cat_home.png', status: '已发布', author: '韬沃严选编辑部', topic: '品质居家', comments: [
      { id: 'NOTE-01', buyerId: 'zhou-minyi', author: '周敏仪', body: '按这个注水节奏冲云栖滤杯，口感确实更干净。', status: '已发布', createdAt: new Date(Date.now() - 8 * 3600000).toISOString() }
    ] },
    { id: 'READ-02', kind: 'note', title: '一副耳机的通勤记录', body: '在地铁里开启降噪模式，到户外步行时切换通透模式。回家顺手把耳机和充电线放在同一个位置，第二天出门更从容。', image: 'assets/cat_digital.png', status: '已发布', author: '林嘉诚', topic: '通勤好物', comments: [
      { id: 'NOTE-02', buyerId: 'xu-qinghe', author: '许清禾', body: '同款钛银灰佩戴很轻，连续通勤两小时不夹耳。', status: '已发布', createdAt: new Date(Date.now() - 5 * 3600000).toISOString() }
    ] },
    { id: 'READ-03', kind: 'article', title: '看懂门店自提与配送选项', body: '查看店铺是否支持自提。结算时可为各店分别选择配送或自提。自提订单显示取货码，前往所选门店时出示即可。', image: 'assets/cat_food.png', status: '已发布', author: '韬沃商城服务', topic: '商城服务', comments: [] }
  ];
  state.reviews ??= [];
  state.serviceTickets ??= [];
  state.campaigns ??= [
    { id: 'GROUP-01', kind: 'community', title: '田林社区日常食品团', description: '邻里一起选购蜂蜜燕麦谷物脆，在社区门店安排自提。', shopId: 'community', productIds: ['TW-4007'], active: true, minimum: 3, discountBps:500, members: [] },
    { id: 'CORP-01', kind: 'enterprise', title: '韬沃企业礼品采购', description: '企业福利与商务礼赠，按门店选购并可申请电子发票。', company: '韬沃科技', productIds: ['TW-1001', 'TW-2001', 'TW-4004'], active: true, discountBps:1000, members: [] }
  ];
  for (const member of state.members || []) {
    member.addresses ??= member.address ? [{ id: 'ADDR-' + member.id, label: '默认地址', recipient: member.name, phone: '', address: member.address, preferred: true }] : [];
    member.favorites ??= [];
    member.followedShops ??= [];
    member.followedBrands ??= [];
    member.footprints ??= [];
    member.renewals ??= [];
  }
  return state;
}

function pointProductSave(state, actor, input) {
  requireRole(actor, 'platform');
  const existing = input.productId ? record(state.pointProducts, input.productId, '积分商品不存在。') : null;
  const next = {
    title: guard(text(input.title, 64), '请填写积分商品名称。'),
    points: int(input.points, 1, 10000000, '所需积分须为正整数。'),
    stock: int(input.stock, 0, 1000000, '库存须为非负整数。'),
    active: input.active !== false,
    image: localImage(input.image) || existing?.image || 'assets/cat_home.png'
  };
  if (existing) return Object.assign(existing, next);
  const item = { ...newRecord(state, 'POINT'), ...next };
  state.pointProducts.unshift(item);
  return item;
}

function redeem(state, actor, input) {
  const buyer = buyerOnly(state, actor);
  const requestId = text(input.requestId, 100);
  if (requestId) {
    const existing = state.pointOrders.find(order => order.buyerId === buyer.id && order.requestId === requestId);
    if (existing) return existing;
  }
  const product = guard(state.pointProducts.find(item => item.id === input.productId && item.active), '该积分商品当前不可兑换。');
  const qty = int(input.qty ?? 1, 1, 99, '兑换数量有误。');
  guard(product.stock >= qty, '积分商品库存不足。');
  const points = product.points * qty;
  guard(buyer.points >= points, '积分不足，无法兑换。');
  const address = guard(text(input.address || buyer.address, 160), '请选择收货地址。');
  const order = { ...newRecord(state, 'EX'), buyerId: buyer.id, productId: product.id, title: product.title, points, qty, address, requestId, status: '待发货' };
  buyer.points -= points;
  product.stock -= qty;
  state.pointOrders.unshift(order);
  return order;
}

function pointOrderFulfill(state, actor, input) {
  requireRole(actor, 'platform');
  const order = record(state.pointOrders, input.orderId, '积分订单不存在。');
  guard(order.status === '待发货', '仅待发货的积分订单可出库发货。');
  const info = tracking(input);
  guard(info.company, '请填写承运商。');
  order.tracking = info;
  order.shippedAt = timestamp();
  order.status = '已发货';
  return order;
}

function pointOrderComplete(state, actor, input) {
  requireRole(actor, 'platform', 'buyer');
  const order = record(state.pointOrders, input.orderId, '积分订单不存在。');
  if (actor.role === 'buyer') guard(order.buyerId === actor.id, '无权操作他人积分订单。');
  guard(order.status === '已发货', '仅已发货的积分订单可确认签收。');
  order.completedAt = timestamp();
  order.status = '已完成';
  return order;
}

function addressSave(state, actor, input) {
  const buyer = buyerOnly(state, actor);
  const existing = input.addressId ? record(buyer.addresses, input.addressId, '收货地址不存在。') : null;
  guard(existing || buyer.addresses.length < 25, '最多保存 25 个收货地址。');
  const next = {
    label: text(input.label, 20) || '收货地址',
    recipient: guard(text(input.recipient, 30), '请填写收货人。'),
    phone: text(input.phone, 20),
    address: guard(text(input.address, 160), '请填写详细收货地址。'),
    preferred: Boolean(input.preferred || existing?.preferred || !buyer.addresses.length)
  };
  guard(!next.phone || /^[+\d][\d\s-]{5,19}$/.test(next.phone), '请核对联系号码。');
  if (next.preferred) {
    buyer.addresses.forEach(item => { item.preferred = false; });
    buyer.address = next.address;
  }
  if (existing) return Object.assign(existing, next);
  const entry = { ...newRecord(state, 'ADDR'), ...next };
  buyer.addresses.push(entry);
  return entry;
}

function addressRemove(state, actor, input) {
  const buyer = buyerOnly(state, actor);
  const item = record(buyer.addresses, input.addressId, '收货地址不存在。');
  buyer.addresses = buyer.addresses.filter(entry => entry !== item);
  if (item.preferred) {
    if (buyer.addresses[0]) buyer.addresses[0].preferred = true;
    buyer.address = buyer.addresses[0]?.address || '';
  }
  return buyer.addresses;
}

function favoriteToggle(state, actor, input) {
  const buyer = buyerOnly(state, actor);
  const exists = buyer.favorites.includes(input.productId);
  if (!exists) publishedItem(state, input.productId);
  buyer.favorites = exists ? buyer.favorites.filter(id => id !== input.productId) : [input.productId, ...buyer.favorites].slice(0, 100);
  return { favorited: !exists };
}

function toggleFollow(state, actor, input) {
  const buyer = buyerOnly(state, actor);
  const target = text(input.target, 80);
  guard(target && ['shop', 'brand'].includes(input.kind), '请选择需要关注的品牌或门店。');
  const key = input.kind === 'shop' ? 'followedShops' : 'followedBrands';
  const list = buyer[key] ?? [];
  if (list.includes(target)) {
    buyer[key] = list.filter(item => item !== target);
    return { followed: false };
  }
  const available = input.kind === 'shop'
    ? state.shops.some(item => item.id === target && item.active !== false)
    : state.products.some(item => item.brand === target && item.status === '销售中' && state.shops.some(shop => shop.id === item.shopId && shop.active !== false));
  guard(available, '该品牌或门店当前不可关注。');
  guard(list.length < 100, '最多可关注 100 项。');
  buyer[key] = [target, ...list];
  return { followed: true };
}

function requestService(state, actor, input) {
  const buyer = buyerOnly(state, actor);
  const product = guard(state.products.find(item => item.id === input.productId && item.status === '销售中'), '该商品当前不可咨询。');
  const shop = guard(state.shops.find(item => item.id === product.shopId && item.active !== false), '该门店当前不可咨询。');
  const body = guard(text(input.body, 250), '请填写咨询内容。');
  const topic = text(input.topic, 30);
  guard(['商品规格', '配送与自提', '订单服务'].includes(topic), '请选择咨询事项。');
  const ticket = { ...newRecord(state, 'SERVICE'), buyerId: buyer.id, productId: product.id, title: product.title, shopId: shop.id, merchantId: shop.merchantId, topic, body, status: '已保存' };
  (state.serviceTickets ??= []).unshift(ticket);
  return ticket;
}

function recordFootprint(state, actor, input) {
  const buyer = buyerOnly(state, actor);
  publishedItem(state, input.productId);
  buyer.footprints = [{ productId: input.productId, viewedAt: timestamp() }, ...buyer.footprints.filter(item => item.productId !== input.productId)].slice(0, 50);
  return buyer.footprints[0];
}

function renew(state, actor, input) {
  const buyer = buyerOnly(state, actor);
  const plan = record(membershipPlans, input.plan, '请选择可用会员方案。');
  guard(buyer.level !== '企业会员', '企业会员请联系企业管理员维护权益。');
  const requestId = text(input.requestId, 100);
  const prior = requestId && buyer.renewals.find(item => item.requestId === requestId);
  if (prior) return prior;
  guard(!(buyer.level === 'SVIP' && plan.level === 'VIP' && Date.parse(buyer.membershipExpiresAt) > Date.now()), '现有 SVIP 权益期间请选择对应续费方案。');
  const expiresAt = new Date(Math.max(Date.now(), Date.parse(buyer.membershipExpiresAt) || 0) + plan.days * 86400000).toISOString();
  const receipt = { ...newRecord(state, 'VIP'), requestId, plan: plan.id, title: plan.label, amount: plan.amount, status: '已支付', expiresAt };
  buyer.level = plan.level;
  buyer.membershipExpiresAt = expiresAt;
  buyer.renewals.unshift(receipt);
  return receipt;
}

function reviewSubmit(state, actor, input) {
  const buyer = buyerOnly(state, actor);
  const order = scopedItem(actor, state.orders, input.orderId, '订单');
  guard(order.status === '已完成', '确认收货后方可评价。');
  guard(order.items.some(item => item.productId === input.productId), '所选商品不在当前订单中。');
  guard(!state.reviews.some(item => item.buyerId === buyer.id && item.orderId === order.id && item.productId === input.productId && item.status !== '已驳回'), '已提交过评价，该商品在本订单已经评价。');
  const score = int(input.score, 1, 5, '请给出 1 至 5 分评价。');
  const body = guard(text(input.body, 300), '请填写评价内容。');
  const safeImage = image(input.image);
  guard(!input.image || safeImage, '请上传可识别的 PNG、JPEG 或 WebP 图片。');
  const review = { ...newRecord(state, 'RV'), buyerId: buyer.id, author: buyer.name, orderId: order.id, shopId: order.shopId, merchantId: order.merchantId, productId: input.productId, score, body, image: safeImage, status: '待审核' };
  state.reviews.unshift(review);
  return review;
}

function reviewModerate(state, actor, input) {
  requireRole(actor, 'platform', 'shop');
  const review = scopedItem(actor, state.reviews, input.reviewId, '商品评价');
  guard(cleanDecision(input), '请选择审核结果并补充驳回原因。');
  const nextStatus = input.approved ? '已发布' : '已驳回';
  guard(review.status !== nextStatus, '该评价已处于目标状态。');
  return Object.assign(review, { status: nextStatus, reason: input.approved ? '' : text(input.reason, 160), updatedAt: timestamp() });
}

function contentSave(state, actor, input) {
  requireRole(actor, 'platform', 'buyer');
  const existingId = input.contentId || input.articleId;
  const existing = existingId ? record(state.articles, existingId, '内容不存在。') : null;
  const buyer = actor.role === 'buyer' ? buyerOnly(state, actor) : null;
  const kind = input.kind || existing?.kind || 'article';
  guard(['article', 'note'].includes(kind), '请选择有效内容类型。');
  guard(!buyer || (kind === 'note' && (!existing || existing.buyerId === buyer.id)), '没有此内容的编辑权限。');
  const next = {
    kind, title: guard(text(input.title, 70), '请填写内容标题。'), body: guard(text(input.body, 2500), '请填写正文。'),
    topic: text(input.topic, 24), image: image(input.image) || existing?.image || '',
    status: buyer ? '待审核' : ['已发布', '待审核', '已驳回', '已停用'].includes(input.status) ? input.status : '已发布',
    author: buyer?.name || text(input.author, 50) || existing?.author || '韬沃严选编辑部', updatedAt: timestamp()
  };
  if (existing) return Object.assign(existing, next);
  const entry = { ...newRecord(state, 'POST'), ...next, buyerId: buyer?.id || null, comments: [] };
  state.articles.unshift(entry);
  return entry;
}

function contentReview(state, actor, input) {
  requireRole(actor, 'platform');
  const entry = record(state.articles, input.contentId || input.articleId, '内容不存在。');
  guard(cleanDecision(input), '请选择审核结果并补充驳回原因。');
  return Object.assign(entry, { status: input.approved ? '已发布' : '已驳回', reason: input.approved ? '' : text(input.reason, 160), updatedAt: timestamp() });
}

function createComment(state, actor, input) {
  const buyer = buyerOnly(state, actor);
  const entry = record(state.articles, input.contentId, '内容不存在。');
  guard(entry.status === '已发布', '内容发布后才可以参与讨论。');
  const comment = { ...newRecord(state, 'NOTE'), buyerId: buyer.id, author: buyer.name, body: guard(text(input.body, 250), '请填写评论。'), status: '已发布' };
  entry.comments.push(comment);
  return comment;
}

function moderateComment(state, actor, input) {
  requireRole(actor, 'platform');
  const entry = record(state.articles, input.contentId || input.articleId, '内容不存在。');
  const comment = record(entry.comments, input.commentId, '评论不存在。');
  guard(cleanDecision(input), '请选择处理结果并补充原因。');
  return Object.assign(comment, { status: input.approved ? '已发布' : '已驳回', reason: input.approved ? '' : text(input.reason, 160) });
}

function saveCampaign(state, actor, input) {
  requireRole(actor, 'platform', 'shop');
  const existing = input.campaignId ? record(state.campaigns, input.campaignId, '活动不存在。') : null;
  const shopId = actor.role === 'shop' ? actor.shopId : text(input.shopId, 60) || existing?.shopId || null;
  guard(actor.role !== 'shop' || (shopId && (!existing || existing.shopId === shopId) && (!input.shopId || input.shopId === shopId)), '没有此活动的经营权限。');
  if (shopId) record(state.shops, shopId, '门店不存在。');
  const kind = input.kind || existing?.kind;
  guard(kind === 'community' || (kind === 'enterprise' && actor.role === 'platform'), '请选择可经营的活动类型。');
  const productIds = [...new Set(input.productIds || existing?.productIds || [])];
  guard(productIds.every(id => state.products.some(item => item.id === id && (actor.role !== 'shop' || item.shopId === shopId))), '所选商品不在可经营范围内。');
  const startAt = text(input.startAt || existing?.startAt, 32);
  const endAt = text(input.endAt || existing?.endAt, 32);
  guard((!startAt || Number.isFinite(Date.parse(startAt))) && (!endAt || Number.isFinite(Date.parse(endAt))) && (!startAt || !endAt || Date.parse(startAt) < Date.parse(endAt)), '请核对活动起止时间。');
  const next = { kind, shopId, productIds, startAt, endAt, title: guard(text(input.title, 76), '请填写活动名称。'),
    description: text(input.description, 350), active: input.active !== false, company: text(input.company, 80),
    minimum: int(input.minimum ?? existing?.minimum ?? 3, 1, 9999, '成团人数须为正整数。'),
    discountBps:int(input.discountBps??existing?.discountBps??0,0,9000,'活动折扣须介于 0–90%。'), updatedAt: timestamp() };
  if (existing) return Object.assign(existing, next);
  const entry = { ...newRecord(state, 'GROUP'), ...next, members: [] };
  state.campaigns.unshift(entry);
  return entry;
}

export function activeCampaigns(state) {
  const now = Date.now();
  return state.campaigns.filter(item => item.active && (!item.startAt || Date.parse(item.startAt) <= now) && (!item.endAt || Date.parse(item.endAt) >= now));
}

export function campaignReady(state,order) {
  if(order.campaignType!=='community')return true;
  const campaign=state.campaigns.find(item=>item.id===order.campaignId);
  return Boolean(campaign&&new Set(campaign.members.map(item=>item.buyerId)).size>=(campaign.minimum??1));
}

function joinCampaign(state, actor, input) {
  const buyer = buyerOnly(state, actor);
  const campaign = record(activeCampaigns(state), input.campaignId, '当前活动不可报名。');
  guard(campaign.kind !== 'enterprise' || buyer.level === '企业会员', '该活动仅面向企业会员。');
  let participation = campaign.members.find(item => item.buyerId === buyer.id);
  if (!participation) {
    participation = { ...newRecord(state, 'JOIN'), buyerId: buyer.id, campaignId: campaign.id, status: '已报名' };
    campaign.members.push(participation);
  }
  return participation;
}

function memberUpdate(state, actor, input) {
  requireRole(actor, 'platform');
  const member = record(state.members, input.memberId, '会员不存在。');
  if (input.level) guard(['普通会员', 'VIP', 'SVIP', '企业会员'].includes(input.level), '会员等级无效。');
  if (input.level) member.level = input.level;
  if (typeof input.active === 'boolean') member.active = input.active;
  return member;
}

export const engagementCommands = new Map([
  ['points.product.save', pointProductSave], ['points.redeem', redeem],
  ['points.order.fulfill', pointOrderFulfill], ['points.order.complete', pointOrderComplete],
  ['address.save', addressSave], ['address.remove', addressRemove], ['favorite.toggle', favoriteToggle], ['footprint.record', recordFootprint],
  ['follow.toggle', toggleFollow], ['service.request', requestService],
  ['membership.renew', renew], ['review.submit', reviewSubmit], ['review.moderate', reviewModerate],
  ['content.save', contentSave], ['content.review', contentReview], ['content.comment', createComment], ['content.comment.moderate', moderateComment],
  ['campaign.save', saveCampaign], ['campaign.join', joinCampaign], ['member.update', memberUpdate]
]);
