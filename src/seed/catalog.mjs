export const categories = [
  { id: 'digital', name: '数码3C', image: 'assets/cat_digital.png' },
  { id: 'home', name: '品质家居', image: 'assets/cat_home.png' },
  { id: 'care', name: '植萃个护', image: 'assets/cat_care.png' },
  { id: 'food', name: '臻选食品', image: 'assets/cat_food.png' }
];

export const merchants = [
  { id: 'taowo', name: '韬沃科技直营', contact: '顾辰宇', phone: '400-616-2108', active: true },
  { id: 'huadong', name: '云栖生活商贸', contact: '徐沐', phone: '10000000017', account: '10000000017', active: true },
  { id: 'qingyan', name: '清研生物科技', contact: '沈知微', phone: '10000000016', account: '10000000016', active: true },
  { id: 'hewei', name: '禾味供应链集团', contact: '方敬之', phone: '10000000013', account: '10000000013', active: true }
];

const shopRecords = [
  ['self', 'taowo', '韬沃严选自营店', 'digital', '上海徐汇', '上海市徐汇区桂平路555号', 2.1, 0, true, 600, 9900, 80000, 8000, 4.9, '8.4万'],
  ['flagship', 'huadong', '韬沃严选1号旗舰店', 'home', '上海闵行', '上海市闵行区莲花路1555号', 3.8, 500, true, 800, 12900, 30000, 4000, 4.9, '5.2万'],
  ['jingan', 'huadong', '云栖静安体验店', 'home', '上海静安', '上海市静安区万航渡路50号', 5.4, 500, true, 800, 12900, 19900, 1500, 4.8, '2.1万'],
  ['qingyan', 'qingyan', '清研植萃个护专营店', 'care', '上海长宁', '上海市长宁区长宁路1018号', 4.6, 600, true, 600, 8900, 19900, 3000, 4.8, '3.9万'],
  ['hewei', 'hewei', '禾味长三角冷链仓店', 'food', '上海松江', '上海市松江区九新公路1005号', 13.2, 450, false, 1200, 13900, 15900, 1200, 4.9, '6.1万'],
  ['community', 'hewei', '禾味社区优选店', 'food', '上海徐汇', '上海市徐汇区田林路140号', 1.3, 450, true, 600, 8900, 10900, 800, 4.8, '1.7万']
];

export const shops = shopRecords.map(([
  id, merchantId, name, categoryId, city, address, distance, commissionBps, pickup, freight, freeOver, promoAt, reduction, rating, fans
]) => ({
  id, merchantId, name, categoryId, city, address, distance, commissionBps, commissionRate: commissionBps / 10000,
  pickup, delivery: true, freight, freeOver, promoAt, reduction, rating, fans, hours: '09:30–21:00',
  active: true, type: id === 'self' ? '平台自营' : '入驻门店'
}));

const productRecords = [
  ["TW-1001","星曜 Air Pro 主动降噪头戴耳机",null,"声域 SoundLab","self",829,899,142,1860,"销售中",["钛银灰","深空蓝","云雾白"],"自营直降"],
  ["TW-1002","140W 氮化镓四口桌面快充工作站",null,"韬沃智造","self",239,259,318,3240,"销售中",["星河银/2m线","曜石灰/2m线"],"限时特惠"],
  ["TW-1003","铝合金护眼智能屏幕挂灯 Pro",null,"明境 Lumen","self",299,329,86,1120,"销售中",["标准无线旋钮版","双光源感应版"],"热销榜"],
  ["TW-1004","磁吸无线三合一折叠充底座",null,"韬沃智造","flagship",179,199,12,940,"库存预警",["冰川蓝","冷岩灰"],"企业购专享"],
  ["TW-1005","机械矮轴三模静音办公键盘 84键",null,"键语 KeyCraft","flagship",439,469,64,785,"待平台审核",["静音茶轴/白蓝","红轴/深海灰"],"新品首发"],
  ["TW-1006","便携固态硬盘 1TB USB3.2 高速版",null,"存曜 DataCore","self",519,549,95,1510,"销售中",["1TB 银灰","2TB 银灰"],"自营保障"],
  ["TW-2001","云栖极简手作陶瓷手冲咖啡壶礼盒",null,"云栖 YunQi","flagship",338,368,94,1420,"销售中",["月白釉 600ml","青瓷釉 600ml"],"品牌推荐"],
  ["TW-2002","恒温控温拉丝不锈钢细口手冲壶",null,"云栖 YunQi","flagship",395,429,57,890,"销售中",["0.8L 哑光银","1.0L 奶霜白"],"限时特惠"],
  ["TW-2003","新疆长绒棉 80支贡缎四件套",null,"素眠 Loom","flagship",549,599,41,2130,"销售中",["1.5m床 浅雾蓝","1.8m床 燕麦白"],"爆款复购"],
  ["TW-2004","雪松琥珀无火藤条香薰 200ml",null,"云栖 YunQi","flagship",142,158,8,1650,"库存预警",["雨后雪松","白茶佛手柑"],"组合购"],
  ["TW-2005","可折叠实木岩板边几茶桌",null,"木言 Studio","flagship",628,680,26,310,"待平台审核",["白蜡木原色","胡桃木深色"],"门店自提"],
  ["TW-2006","食品级316L真空保温闷烧壶",null,"云栖 YunQi","self",125,139,210,2640,"销售中",["550ml 雾蓝","750ml 浅灰"],"自营热卖"],
  ["TW-3001","清研植萃积雪草修护精华液 50ml",null,"清研 PureLab","qingyan",258,288,165,3420,"销售中",["50ml 正装","50ml+15ml礼盒"],"口碑第一"],
  ["TW-3002","氨基酸云朵净澈洁面慕斯 180ml",null,"清研 PureLab","qingyan",105,118,420,5180,"销售中",["单瓶装","双瓶囤货装"],"满减爆品"],
  ["TW-3003","尤加利控油蓬松植萃洗发露 500ml",null,"森语 Botanica","qingyan",132,148,132,1920,"销售中",["控油蓬松型","柔顺滋养型"],"店铺券可用"],
  ["TW-3004","声波变频护龈电动牙刷礼盒",null,"净齿 OralPro","self",269,299,74,1340,"销售中",["冰海蓝+4刷头","珍珠白+4刷头"],"自营直降"],
  ["TW-3005","神经酰胺屏障保湿身体乳 300ml",null,"清研 PureLab","qingyan",119,136,14,980,"库存预警",["无香敏感肌","白桃乌龙香"],"换季必囤"],
  ["TW-3006","防晒隔离清透水感乳液 SPF50+",null,"清研 PureLab","qingyan",149,168,88,1190,"待平台审核",["50g 轻透版","50g 润色版"],"新品提报"],
  ["TW-4001","禾味冷萃阿拉比卡精品咖啡礼罐 18颗",null,"禾味 HeWei","hewei",149,168,240,4120,"销售中",["综合风味18颗","深烘醇厚18颗"],"限时特惠"],
  ["TW-4002","武夷正岩大红袍明前乌龙礼盒 150g",null,"茶源 ChaYuan","hewei",268,298,63,870,"销售中",["150g 礼罐装","300g 礼盒装"],"商务伴手礼"],
  ["TW-4003","长白山原生态椴树雪蜜 500g",null,"禾味 HeWei","hewei",106,118,185,2380,"销售中",["500g 玻璃瓶","1000g 家庭装"],"产地直采"],
  ["TW-4004","低温烘焙每日混合坚果礼箱 30包",null,"禾味 HeWei","hewei",135,149,310,6250,"销售中",["750g/30包","1500g/60包"],"企业福利热销"],
  ["TW-4005","冷链鲜制低糖手工生巧礼盒 24枚",null,"可可实验室","hewei",115,128,9,1540,"库存预警",["抹茶+原味双拼","72%黑巧纯享"],"顺丰冷链"],
  ["TW-4006","有机五常稻花香新米 5kg 真空装",null,"禾味 HeWei","hewei",98,109,176,3890,"销售中",["5kg 真空装","10kg 家庭装"],"社区团购爆品"],
  ["TW-1007","便携双单元防泼溅蓝牙音箱","digital","韬沃智造","self",159,189,53,519,"销售中",["晚风蓝","砂岩灰"],"便携音频"],
  ["TW-2007","细釉叠放早餐杯组","home","云栖 YunQi","jingan",88,98,28,256,"销售中",["2 只云雾白","4 只雨青釉"],"门店自提"],
  ["TW-3007","燕麦植萃轻润护手霜","care","清研 PureLab","qingyan",39,49,45,385,"已驳回",["45g","80g"],"日常护理"],
  ["TW-4007","原味蜂蜜燕麦谷物脆","food","禾味 HeWei","community",49,59,69,496,"销售中",["350g","600g"],"社区优选"],
];

const categoryByNumber = { 1: 'digital', 2: 'home', 3: 'care', 4: 'food' };
export const products = productRecords.map(([
  id, title, suppliedCategory, brand, shopId, price, listPrice, stock, sold, publicationStatus, specs, tag
]) => {
  const categoryId = suppliedCategory || categoryByNumber[id[3]];
  const stockWarning = publicationStatus === '库存预警';
  const status = stockWarning ? '销售中' : publicationStatus;
  const merchantId = shops.find(shop => shop.id === shopId).merchantId;
  const { name: category, image } = categories.find(item => item.id === categoryId);
  return {
    id, title, name: title, categoryId, category, cat: category, brand, shopId, merchantId, sold, sales: sold, status, tag, stockWarning,
    price: price * 100, vipPrice: price * 100, marketPrice: listPrice * 100, image, img: image,
    description: brand + ' · ' + category + '，提供 ' + specs.length + ' 款可选规格。',
    reviewReason: status === '已驳回' ? '请补充商品规格说明' : '',
    variants: specs.map((label, index) => ({
      id: id + '-' + (index + 1), label, name: label,
      price: price * 100 + (index ? Math.max(500, Math.round(price * .16) * 100) : 0),
      stock: index === 0 ? stock : Math.floor(stock * .58)
    }))
  };
});

export const coupons = [
  { id: 'CP-01', title: '全平台通用满减券', name: '全平台通用满减券', threshold: 30000, discount: 4000, shopId: null, active: true },
  { id: 'CP-02', title: 'SVIP 会员专享券', name: 'SVIP 会员专享券', threshold: 60000, discount: 8000, shopId: null, active: true, level: 'SVIP', categoryIds: ['digital', 'home'] },
  { id: 'CP-03', title: '云栖旗舰店店铺券', name: '云栖旗舰店店铺券', threshold: 19900, discount: 2500, shopId: 'flagship', active: true }
];

