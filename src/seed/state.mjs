import { categories, coupons, merchants, products, shops } from './catalog.mjs';
import { operationSeed } from './operations.mjs';
import { engagementSeed } from '../domain/engagement.mjs';
import { currentConnectorMode } from './config-profiles.mjs';

const seededInvoiceEmail='finance@example.com';

const memberProfiles = [
  ['lin-jiacheng', '林嘉诚', 'SVIP', 520, 1680, '上海市徐汇区桂平路555号'],
  ['zhou-minyi', '周敏仪', 'VIP', 340, 1280, '上海市静安区南京西路1266号'],
  ['chen-siyuan', '陈思远', '普通会员', 120, 430, '南京市建邺区江东中路222号'],
  ['wu-jianming', '吴建明', '企业会员', 790, 3240, '苏州市工业园区星湖街328号'],
  ['xu-qinghe', '许清禾', 'SVIP', 620, 2960, '上海市徐汇区田林路140号'],
  ['he-wenbo', '何文博', 'VIP', 260, 1230, '杭州市滨江区网商路699号'],
  ['zhao-wanqing', '赵婉清', 'SVIP', 430, 2410, '北京市朝阳区建国门外大街1号'],
  ['zheng-haoran', '郑浩然', '普通会员', 75, 180, '广州市天河区珠江新城']
];
const memberPhones = new Map([
  ['lin-jiacheng', '10000000005'],
  ['wu-jianming', '10000000006'],
  ['zhou-minyi', '10000000007'],
  ['xu-qinghe', '10000000008'],
  ['he-wenbo', '10000000009'],
  ['zhao-wanqing', '10000000010'],
  ['chen-siyuan', '10000000011'],
  ['zheng-haoran', '10000000012']
]);

function buildOrders(now, members) {
  const sellable = products.filter(product => product.status === '销售中');
  const statuses = ['待发货', '待付款', '待收货', '已完成', '已取消', '已关闭（售后完成）'];
  return Array.from({ length: 36 }, (_, index) => {
    const product = index === 0 ? products.find(row => row.id === 'TW-2001') :
      index === 1 ? products.find(row => row.id === 'TW-1001') : sellable[index % sellable.length];
    const shop = shops.find(row => row.id === product.shopId);
    const member = members[index < 5 ? 0 : index % members.length];
    const variant = product.variants[index % product.variants.length];
    const status = statuses[index % statuses.length];
    const qty = 1 + index % 3;
    const fulfillment = shop.pickup && index % 3 === 0 ? 'pickup' : 'delivery';
    const goodsSubtotal = variant.price * qty;
    const freightAmount = fulfillment === 'delivery' && goodsSubtotal < shop.freeOver ? shop.freight : 0;
    const payAmount = goodsSubtotal + freightAmount;
    const refundedAmount = status === '已关闭（售后完成）' ? payAmount : 0;
    const commissionBps = shop.commissionBps;
    const platformFee = Math.round((payAmount - refundedAmount) * commissionBps / 10000);
    const parentId = 'TW' + (202612040030 - index);
    const offsetMs = index < 4 ? (index * 12 + 5) * 60000 : (Math.floor(index / 3) * 24 + index % 3 + 1) * 3600000;
    const createdAt = new Date(now - offsetMs).toISOString();
    const paid = status !== '待付款' && status !== '已取消';
    return {
      id: parentId + '-01', parentId, shopId: shop.id, shopName: shop.name, merchantId: shop.merchantId,
      buyerId: member.id, buyerName: member.name, createdAt, paidAt: paid ? createdAt : null,
      channel: index % 2 ? 'pc' : 'h5', fulfillment, payment: index % 3 ? '微信支付' : '支付宝',
      address: fulfillment === 'pickup' ? shop.address : member.address,
      pickupCode: fulfillment === 'pickup' ? String(627100 + index) : null,
      status, goodsSubtotal, promoDiscount: 0, couponDiscount: 0, pointDeduct: 0, freightAmount,
      payAmount, refundedAmount, commissionBps, commissionRate: commissionBps / 10000, platformFee,
      netSettlement: payAmount - refundedAmount - platformFee,
      invoicedAmount: 0, couponIds: [],
      items: [{
        productId: product.id, variantId: variant.id, sku: variant.id, title: product.title, name: product.title,
        label: variant.label, variantName: variant.label, qty, unitPrice: variant.price, lineTotal: goodsSubtotal, image: product.image
      }],
      ...(fulfillment === 'delivery' && ['待收货', '已完成', '已关闭（售后完成）'].includes(status) ?
        { tracking: { company: '顺丰速运', waybill: 'SF740930561' + String(index).padStart(2, '0'), number: 'SF740930561' + String(index).padStart(2, '0') } } : {})
    };
  });
}

function buildRefunds(orders) {
  return orders.flatMap((order, index) => {
    const closed = order.status === '已关闭（售后完成）';
    const pendingStatus = { 2: '待审核', 8: '待验货', 14: '退款失败' }[index];
    if (!closed && !pendingStatus) return [];
    const hasWaybill = ['待验货', '退款失败'].includes(pendingStatus);
    const returnTracking = hasWaybill ? { company: '顺丰速运', waybill: 'SF741100055' + index, number: 'SF741100055' + index } : null;
    return [{
      id: 'RF' + (202612040001 + index), orderId: order.id, shopId: order.shopId, merchantId: order.merchantId,
      buyerId: order.buyerId, type: closed ? '仅退款' : '退货退款', amount: order.payAmount,
      reason: closed ? '商品规格与买家需求不符' : '规格选择需要调整', status: closed ? '退款完成' : pendingStatus,
      createdAt: order.createdAt, updatedAt: order.createdAt, ...(returnTracking ? { returnTracking } : {}),
      ...(pendingStatus === '退款失败' ? { failureReason: '退款通道暂时不可用', inspectedAt: order.createdAt, attempts: 1 } : { attempts: closed ? 1 : 0 }),
      items: order.items.map(item => ({
        productId: item.productId, variantId: item.variantId, qty: item.qty
      })),
      restoredItems: []
    }];
  });
}

function buildLedger(orders, refunds) {
  return [
    ...orders.filter(order => order.paidAt).map(order => ({
      id: 'PAY-' + order.id, type: 'payment', orderId: order.id, parentId: order.parentId, shopId: order.shopId,
      merchantId: order.merchantId, buyerId: order.buyerId, amount: order.payAmount, payment: order.payment,
      createdAt: order.paidAt
    })),
    ...refunds.filter(refund => refund.status === '退款完成').map(refund => {
      const order = orders.find(item => item.id === refund.orderId);
      return {
        id: 'REF-' + refund.id, type: 'refund', orderId: order.id, parentId: order.parentId, refundId: refund.id,
        buyerId: order.buyerId, shopId: order.shopId, merchantId: order.merchantId, amount: refund.amount, createdAt: refund.updatedAt
      };
    })
  ];
}

export function createState(now = Date.now()) {
  const members = memberProfiles.map(([id, name, level, points, growth, address]) => ({
    id, name, level, points, growth, address, phone: memberPhones.get(id), coupons: []
  }));
  const orders = buildOrders(now, members);
  const refunds = buildRefunds(orders);
  const state = {
    version: 4, sequence: 100,
    categories: structuredClone(categories), merchants: structuredClone(merchants),
    shops: structuredClone(shops), products: structuredClone(products), coupons: structuredClone(coupons),
    orders, refunds, ledger: buildLedger(orders, refunds), cart: {}, members, configurations: [], invoices: [], exports: [], auditLog: [],
    ...operationSeed(now),
    flags: { inventoryConflict: false, empty: false, refundFailure: false }
  };
  const examples=orders.filter(order=>order.buyerId!==members[0].id&&order.shopId!=='flagship'&&order.status==='已完成').slice(0,2);
  state.invoices=examples.map((order,index)=>{
    const issued=index===1, amount=Math.min(order.payAmount,12000);
    if(issued)order.invoicedAmount=amount;
    return {id:'FP2620110'+index,orderId:order.id,buyerId:order.buyerId,shopId:order.shopId,
      merchantId:order.merchantId,type:'个人',title:order.buyerName,email:seededInvoiceEmail,taxNumber:'',amount,
      status:issued?'已开':'待开',number:issued?'TW202612040001':undefined,createdAt:order.createdAt,updatedAt:order.createdAt};
  });
  const seeded = engagementSeed(state);
  const xu = seeded.members.find(item => item.id === 'xu-qinghe');
  const he = seeded.members.find(item => item.id === 'he-wenbo');
  if (xu && !xu.coupons.length) {
    xu.coupons.push({ couponId: 'CP-01', status: '可用', claimedAt: new Date(now - 9 * 3600000).toISOString(), source: '商城领取' });
  }
  if (he && !he.coupons.length) {
    he.coupons.push({ couponId: 'CP-03', status: '可用', claimedAt: new Date(now - 4 * 3600000).toISOString(), source: '后台发放', operatorId: '10000000018' });
  }
  if (!seeded.pointOrders.length && he) {
    seeded.pointOrders.push({
      id: 'EX-1001', buyerId: he.id, productId: 'POINT-02', title: '禾味原叶茶分享包',
      points: 120, qty: 1, address: he.address, requestId: 'seed-ex-1001', status: '待发货',
      createdAt: new Date(now - 3 * 3600000).toISOString()
    });
  }
  return seeded;
}

function migrateBusinessState(state) {
  const current=state.version>=2 ? state : engagementSeed({
    ...operationSeed(), invoices:[], exports:[], auditLog:[], ...state
  });
  const configurations=(current.configurations??[]).map(record=>{
    if(record.profile!=='connector'||!record.values?.mode)return record;
    return {...record,values:{...record.values,mode:currentConnectorMode(record.values.mode)}};
  });
  // Replace the retired address only on the two records shipped with earlier builds.
  const retiredSeedEmail='billing@example'+'.test';
  const invoices=(current.invoices??[]).map(invoice=>
    /^FP2620110[01]$/.test(invoice.id)&&invoice.email===retiredSeedEmail
      ? {...invoice,email:seededInvoiceEmail}
      : invoice);
  return {...current,version:3,configurations,invoices};
}

export function migrateState(state) {
  if (state.version >= 4) return state;
  const current = state.version >= 3 ? state : migrateBusinessState(state);
  const existing = new Set(current.members.map(member => member.phone));
  const members = current.members.map(member => {
    const phone = memberPhones.get(member.id);
    return member.phone || !phone || existing.has(phone) ? member : { ...member, phone };
  });
  return { ...current, version: 4, members };
}

