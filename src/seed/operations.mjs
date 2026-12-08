export function operationSeed(now = Date.now()) {
  const createdAt = new Date(now - 6 * 3600000).toISOString();
  const applications = [
    { id: 'AP-1001', name: '秋木生活商贸', contact: '陈诗凡', phone: '10000000020', merchantAccount: '10000000020', shopAccount: '10000000020',
      shopName: '秋木浦东生活店', address: '上海市浦东新区张杨路1728号', categoryId: 'home', status: '待审核', reviewReason: '', createdAt },
    { id: 'AP-1002', name: '与野贸易', contact: '邱岳', phone: '10000000019', merchantAccount: '10000000019', shopAccount: '10000000019',
      shopName: '与野周边选物店', address: '上海市宝山区共和新路5219号', categoryId: 'digital', status: '已驳回',
      reviewReason: '请补充营业执照经营范围', createdAt }
  ];
  const staff = [
    { id: 'EMP-1001', shopId: 'flagship', merchantId: 'huadong', account: '10000000001', name: '徐沐', phone: '10000000001', role: '店长', active: true, createdAt },
    { id: 'EMP-1002', shopId: 'flagship', merchantId: 'huadong', account: '10000000014', name: '叶松', phone: '10000000014', role: '履约', active: true, createdAt },
    { id: 'EMP-1003', shopId: 'jingan', merchantId: 'huadong', account: '10000000002', name: '钟晴', phone: '10000000002', role: '店员', active: true, createdAt }
  ];
  const appearance = {
    pc: { title: '把好物选进日常', notice: '', banner: 'assets/hero_retail.png', theme: 'blue', publishedAt: null },
    h5: { title: '把好物选进日常', notice: '', banner: 'assets/hero_retail.png', theme: 'blue', publishedAt: null }
  };
  const suppliers = [
    { id: 'supply-qiyu', name: '栖屿生活用品', contact: '林知夏', phone: '10000000015', account: '10000000015', active: true },
    { id: 'supply-beishan', name: '北山食品供应链', contact: '周明远', phone: '10000000004', account: '10000000004', active: true },
    { id: 'supply-jiuye', name: '九野消费电子', contact: '韩景川', phone: '10000000003', account: '10000000003', active: true }
  ];
  const supplierRecords = [
    ['SUP-1001', 'supply-qiyu', '半透釉陶瓷烤盘', '栖屿', 'home', '待平台审核', [['长方 25cm', 7900, 4100, 52], ['长方 31cm', 9800, 5200, 31]]],
    ['SUP-1002', 'supply-jiuye', 'USB-C 磁吸收纳线', '九野', 'digital', '销售中', [['1m 岩灰', 4900, 2100, 68], ['2m 冰川蓝', 6600, 2850, 42]]],
    ['SUP-1003', 'supply-beishan', '海盐燕麦薄脆', '北山', 'food', '销售中', [['180g', 3900, 1700, 72], ['360g', 6900, 3250, 40]]],
    ['SUP-1004', 'supply-qiyu', '玻璃冷萃随行杯', '栖屿', 'home', '已驳回', [['350mL', 6900, 3100, 36]]]
  ];
  const supplierProducts = supplierRecords.map(([id, supplierId, title, brand, categoryId, status, records]) => ({
    id, supplierId, title, name: title, brand, categoryId, image: 'assets/cat_' + categoryId + '.png',
    status, createdAt, reviewReason: status === '已驳回' ? '请确认耐热玻璃说明' : '',
    variants: records.map(([label, price, cost, stock], index) => ({ id: id + '-' + (index + 1), label, name: label, price, cost, stock }))
  }));
  const startsAt = new Date(now - 3600000).toISOString();
  const endsAt = new Date(now + 72 * 3600000).toISOString();
  const promotions = [
    {
      id: 'PROM-1001', title: '氮化镓桌面快充限时直减', type: '限时特惠', active: true,
      shopId: 'self', productId: 'TW-1002', discount: 2000, price: null, threshold: 0,
      startsAt, endsAt, createdAt
    },
    {
      id: 'PROM-1002', title: '云栖旗舰店满 ¥500 享 9 折', type: '满折', active: true,
      shopId: 'flagship', productId: null, discount: 0, price: null, threshold: 50000, discountRate: 90,
      startsAt, endsAt, createdAt
    },
    {
      id: 'PROM-1003', title: '植萃个护满 ¥250 赠旅行体验装', type: '满赠', active: true,
      shopId: 'qingyan', productId: null, discount: 0, price: null, threshold: 25000,
      giftName: '清研旅行体验装（精华 5ml + 洁面 30ml）',
      startsAt, endsAt, createdAt
    },
    {
      id: 'PROM-1004', title: '自营满 ¥299 加 ¥19.90 换购收纳包', type: '加价购', active: true,
      shopId: 'self', productId: null, discount: 0, price: null, threshold: 29900,
      giftName: '韬沃防泼水数码收纳包', addPrice: 1990,
      startsAt, endsAt, createdAt
    },
    {
      id: 'PROM-1005', title: '禾味冷链任选 2 件组合立省 ¥25', type: '组合购', active: true,
      shopId: 'hewei', productId: null, discount: 2500, price: null, threshold: 0, bundleMinQty: 2,
      startsAt, endsAt, createdAt
    }
  ];
  return { applications, staff, appearance, suppliers, supplierProducts, promotions };
}

