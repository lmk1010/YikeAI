/* 易客官网集中配置：联系方式、备案号、算力规则、套餐与加购。改这里即可，页面不用动。
 * 价格与额度为对外报价草案，以签约为准。所有金额单位：元（人民币）。 */
window.YIKE_SITE = {
  // TODO(上线前填写)：商务联系方式。留空时页面显示「商务联系方式即将公布」，不出现任何假号码。
  contact: {
    email: '',    // 例：'bd@yike.example'
    phone: '',    // 例：'400-000-0000'
    wechat: '',   // 企业微信 / 微信号
    hours: ''     // 例：'工作日 9:30–18:30'
  },
  // TODO(需要时填写)：ICP 备案号，留空则页脚不显示。
  icp: '',

  // AI 算力扣次规则（与后端 apps/brain 计费规则一致）。0 表示不扣。
  points: [
    { id: 'reply',   name: 'AI 回复',   desc: 'AI 起草或自动回复一条消息，含查商品、查订单、查知识库',     cost: 1 },
    { id: 'image',   name: '识图',      desc: '买家消息带图片时，识图另算 1 次（带图回复共 2 次）',         cost: 1 },
    { id: 'welcome', name: '欢迎语',    desc: '新会话首条欢迎语走模型时计 1 次（后台可关闭计费）',          cost: 1 },
    { id: 'handoff', name: '转人工',    desc: '售后、投诉、要人工直接给转人工话术，不调用模型',             cost: 0 }
  ],

  yearly: 1,

  // 套餐（对齐后端种子 005-billing-zhike）。perMonth = 折合每月可用次数，用于估算器推荐。
  plans: [
    { id: 'lite', name: '轻享版', for: '单店起步、一台电脑', month: null, priceText: '¥368', priceSub: '/ 月',
      power: '6,000 次 / 月', perMonth: 6000, shops: '8', pcs: '1 台', staff: '—', learn: '1,000', cta: '联系开通' },
    { id: 'pro', name: '专业版', for: '多店商家、小团队', month: null, priceText: '¥3,790', priceSub: '/ 年',
      power: '19 万次 / 年', perMonth: 15833, shops: '不限', pcs: '5 台', staff: '5 个', learn: '10,000', cta: '联系开通' },
    { id: 'ent', name: '企业版', for: '多品牌、多团队', month: null, priceText: '¥8,990', priceSub: '/ 年', recommend: true,
      power: '60 万次 / 年', perMonth: 50000, shops: '不限', pcs: '不限', staff: '30 个', learn: '不限', cta: '联系开通' },
    { id: 'vip', name: '尊享版', for: '规模化客服中心', month: null, priceText: '¥14,990', priceSub: '/ 年',
      power: '120 万次 / 年', perMonth: 100000, shops: '不限', pcs: '不限', staff: '200 个', learn: '不限', cta: '联系开通' },
    { id: 'custom', name: '定制版', for: '集团与代运营', month: null, priceText: '¥39,990', priceSub: '/ 年',
      power: '400 万次 / 年', perMonth: 333333, shops: '不限', pcs: '不限', staff: '不限', learn: '不限', cta: '联系我们' }
  ],

  // 对比表。值：true = 有，false = 无，字符串原样显示；数组按 plans 顺序给出。
  rows: [
    { group: 'AI 算力' },
    { name: 'AI 算力', key: 'power', big: true },
    { name: '识图回复', vals: [false, true, true, true, true] },
    { group: '规模' },
    { name: '店铺数量', key: 'shops' },
    { name: '电脑登录数量', key: 'pcs' },
    { name: '员工子账号', key: 'staff' },
    { name: '商品 / 详情页学习', key: 'learn' },
    { group: '接待' },
    { name: '多店收件箱 · 自动接待 · 欢迎语', vals: [true, true, true, true, true] },
    { name: '避让人工 · 防重复回复 · 送达回执', vals: [true, true, true, true, true] },
    { name: '掉线提醒 · 自动重连 · 卡消息刷新', vals: [true, true, true, true, true] },
    { group: '售后' },
    { name: '售后监控与工单（仅退款提醒人工核实）', vals: [false, true, true, true, true] },
    { group: '服务' },
    { name: '专员 1V1 配置', vals: [false, true, true, true, true] },
    { name: '高级配置师', vals: [false, false, true, true, true] },
    { name: '指纹防关联 · 代理 IP', vals: ['—', '—', '即将支持', '即将支持', '即将支持'] },
    { name: '服务器托管', vals: [false, false, false, '即将支持', '即将支持'] },
    { name: '深度驻场', vals: [false, false, false, false, true] }
  ],

  // 加购（在任一付费套餐上叠加）。
  addons: [
    { name: '算力包 · 1 万次', price: '499', unit: '元', note: '12 个月有效；先扣套餐内算力，再扣算力包' },
    { name: '算力包 · 5 万次', price: '1,990', unit: '元', note: '12 个月有效' },
    { name: '加店铺（轻享版）', price: '29', unit: '元 / 店 / 月', note: '其他版本店铺不限' },
    { name: '加电脑登录', price: '49', unit: '元 / 台 / 月', note: '轻享版、专业版可加购' }
  ]
};
