const field=(key,label,type='text',options)=>({key,label,type,options});
const count=(key,label)=>field(key,label,'number');
const note=(key,label)=>field(key,label,'textarea');
const choice=(key,label,values)=>field(key,label,'select',values);
const toggle=(key,label)=>field(key,label,'checkbox');
const scope=choice('channel','适用渠道',['全渠道','PC 商城','移动商城','线下门店']);
const timing=[field('start','开始日期','date'),field('end','结束日期','date')];
const priority=count('priority','显示优先级');
const standard=(id,label,fields)=>({id,label,fields});
const definitions={
  catalogue:standard('catalogue','类目与属性', [field('code','业务编码'),field('parent','所属类目或分组'),priority,toggle('visible','对买家展示')]),
  brand:standard('brand','品牌档案', [field('code','品牌编码'),field('origin','品牌归属'),field('contact','运营联系人'),note('description','品牌简介')]),
  product:standard('product','商品参数', [field('sku','商品或规格编码'),field('property','属性名称'),field('value','属性值'),priority]),
  picture:standard('picture','商城素材', [choice('asset','素材库图片',['数码棚拍','家居棚拍','个护棚拍','食品棚拍','商城主图']),field('alt','素材说明'),scope,priority]),
  orderPolicy:standard('orderPolicy','交易规则',[count('hours','处理时限（小时）'),count('maximum','数量上限'),scope,note('buyerText','买家提示')]),
  shipping:standard('shipping','配送规则',[field('region','配送区域'),field('carrier','物流服务商'),count('fee','起步运费（元）'),count('free','包邮金额（元）'),toggle('pickup','支持门店自提')]),
  carrier:standard('carrier','履约人员',[field('person','姓名'),field('account','工作账号'),field('area','配送区域'),choice('method','履约方式',['送货到家','到店自提'])]),
  returns:standard('returns','售后规则',[choice('type','售后类型',['仅退款','退货退款','全部']),count('days','可申请天数'),field('proof','凭证要求'),note('message','用户填写说明')]),
  people:standard('people','账号与岗位',[field('account','登录账号'),field('person','责任人'),field('organization','所属组织'),choice('position','岗位',['负责人','运营','财务','客服','配送']),toggle('mayExport','允许导出')]),
  permissions:standard('permissions','访问与审批',[field('account','申请账号'),field('resource','数据范围'),choice('decision','审批结果',['待审批','已同意','已拒绝']),field('expires','到期日期','date'),note('reason','用途及理由')]),
  memberSetting:standard('memberSetting','会员设置',[choice('level','会员等级',['普通会员','VIP','SVIP','企业会员']),field('rule','识别或注册条件'),count('days','有效期（天）'),note('notice','会员须知')]),
  memberActions:standard('memberActions','会员运营',[field('memberId','会员编号或账号'),field('value','处理值'),choice('operation','处理方式',['会员资料','标签','权益','付费延期','手机号','发券','短信']),note('message','处理内容或通知')]),
  campaign:standard('campaign','活动安排',[field('audience','参与对象'),count('limit','参与上限'),...timing,note('terms','活动规则')]),
  promotion:standard('promotion','营销优惠',[field('target','适用商品或店铺'),count('threshold','适用门槛'),count('benefit','优惠值'),...timing]),
  couponBook:standard('couponBook','券包与触达',[field('couponId','关联优惠券'),field('audience','会员或受众'),count('quantity','计划发放数量'),field('date','发放日期','date'),note('noteText','使用说明')]),
  reward:standard('reward','积分权益',[count('points','积分值'),count('expiry','有效期（天）'),field('condition','适用条件'),scope]),
  contribution:standard('contribution','内容运营',[field('topic','频道或话题'),field('editor','内容负责人'),scope,priority,note('body','正文或说明')]),
  moderation:standard('moderation','审核与展示',[field('target','审核对象'),choice('decision','审核结论',['待审核','通过','驳回','下架']),toggle('visible','展示已审内容'),note('reason','审核依据')]),
  distribution:standard('distribution','分销业务',[field('promoter','推广员或团队'),field('goods','推广商品'),count('rate','佣金比例（%）'),count('minimum','最低结算金额（元）'),...timing]),
  events:standard('events','报名与表单',[field('event','关联活动'),field('key','字段或表单编码'),choice('input','字段类型',['短文本','数字','单选','日期']),toggle('required','必填'),note('description','约束和说明')]),
  money:standard('money','财务结算',[field('payee','结算主体'),field('channel','支付或分账渠道'),count('rate','结算比例（%）'),count('cycle','结算周期（天）'),note('rule','对账规则')]),
  invoice:standard('invoice','票务规则',[field('seller','销方名称'),field('taxNumber','纳税人识别号'),choice('kind','发票类型',['电子普票','电子专票']),count('tax','税率（%）'),note('rule','开票要求')]),
  banking:standard('banking','结算进件',[field('party','结算主体'),field('serial','申请或交易编号'),count('amount','申请金额（元）'),choice('decision','核对状态',['待审核','通过','驳回','已结算']),note('reason','核对说明')]),
  data:standard('data','报表口径',[field('metric','统计指标'),field('dimension','统计维度'),choice('interval','统计周期',['日','周','月']),scope]),
  layout:standard('layout','渠道装修',[scope,field('heading','显示标题'),choice('asset','素材库图片',['商城主图','数码棚拍','家居棚拍','个护棚拍','食品棚拍']),priority,note('notice','显示文案')]),
  labels:standard('labels','标签字典',[field('code','标签编码'),field('group','使用分组'),choice('visible','展示范围',['平台','商家','门店','买家']),priority]),
  seller:standard('seller','组织与门店档案',[field('organization','主体名称'),field('contact','联系岗位'),field('region','经营区域'),field('address','运营或售后地址')]),
  enterprise:standard('enterprise','企业内购',[field('organization','企业名称'),field('account','员工工号'),field('group','可购品类'),count('budget','采购额度（元）'),...timing]),
  community:standard('community','社区团购',[field('community','社区或网格'),field('captain','团长或责任人'),field('pickup','提货地址'),count('minimum','成团人数'),...timing]),
  geography:standard('geography','门店地理配置',[field('city','服务城市'),field('address','服务地点'),count('radius','服务半径（公里）'),toggle('pickup','作为自提点')]),
  connector:standard('connector','服务接入',[field('organization','业务主体'),field('serviceId','服务接入标识'),field('directory','接入路径或渠道'),choice('mode','处理模式',['人工','文件导入','站内处理']),note('mapping','字段映射与交付频次')]),
  message:standard('message','服务通知',[field('template','消息模板编号'),field('event','触发事件'),scope,note('body','模板正文')]),
  assurance:standard('assurance','商城服务',[field('key','设置标识'),field('value','设置值'),scope,note('policy','对外说明')])
};

const mappings=[
  [/invoice|invoince/,'invoice'],
  [/bspay|adapay|financial\.examine/,'banking'],
  [/settlement|basecurrency|payment/,'money'],
  [/after.*address|storemanager|^sellers|^store\./,'seller'],
  [/nearbystore|mapsetting|subdistrict/,'geography'],
  [/goodscategory|goodsmaincategory|goodsgroup|storecategory/,'catalogue'],
  [/tag|ugcflags|menumanage/,'labels'],
  [/goodsbrand/,'brand'],
  [/goodsattributes|goodsparams|physicalupload/,'product'],
  [/brandmaterial/,'picture'],
  [/shippingtemplates|logistics|kdniao|dada/,'shipping'],
  [/deliverystaff/,'carrier'],
  [/aftersalesreason/,'returns'],
  [/ordersetting|goodslimit|normalordersupload/,'orderPolicy'],
  [/datapass|apply$|(?:approve|privacy|closeaccount)$/,'permissions'],
  [/role|staff|setting\.account|supplymanage/,'people'],
  [/point|reward/,'reward'],
  [/memberlist|managecustomer|member\.member\.\d|smssend|crowdmarking/,'memberActions'],
  [/member\.card|membersetting|whitelist/,'memberSetting'],
  [/coupongive|couponsend|couponspackage/,'couponBook'],
  [/marketing|promotion/,'promotion'],
  [/register|registration|liveroom/,'campaign'],
  [/formattrs|formtemplate/,'events'],
  [/popularize|promoter|taskbrokerage/,'distribution'],
  [/article|ugctopic|share/,'contribution'],
  [/ugcreview|ugctpos|evaluate|\.rate$/,'moderation'],
  [/wxapp\.(manage|pcmall)|store-home|seo|workwechat|guide/,'layout'],
  [/companydata|statistics|report|baseexport|operatorlogs/,'data'],
  [/applications\.ec/,'enterprise'],
  [/community/,'community'],
  [/sms|notice|chat|mail|datamessage|arrivalnotice/,'message'],
  [/integration|appcenter|crm|wdtsetting|jstsetting|certificate|domain_setting|yilianyun|extminilink/,'connector']
];
const precedence=[
  [/community/,'community'],[/popularize|promoter|taskbrokerage/,'distribution'],
  [/registration|liveroom|fission/,'campaign'],[/formattrs|formtemplate/,'events'],[/itemtags|distributortags/,'labels'],
  [/nearbystore|storecategory/,'geography']
];

export function profileFor(route) {
  if (!route) return null;
  const kind=precedence.find(([pattern])=>pattern.test(route.id))?.[1]??
    mappings.find(([pattern])=>pattern.test(route.id))?.[1]??'assurance';
  return definitions[kind];
}

// Accept earlier connector labels in saved records and CSV imports.
export function currentConnectorMode(value) {
  if(value==='\u79bb\u7ebf导入')return '文件导入';
  if(value==='本机\u6a21\u62df')return '站内处理';
  return value;
}

