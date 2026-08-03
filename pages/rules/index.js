import { injectPage, supabase, waitLogin } from '@wxshot/api'
const util = require('../../utils/util')

// 规则分类元数据（顺序即展示顺序）
const CATEGORIES = [
  { key: 'worktime', name: '上下班时间', icon: '/images/icons/clock.png', cls: 'ic-blue' },
  { key: 'range', name: '打卡范围', icon: '/images/icons/location.png', cls: 'ic-green' },
  { key: 'field', name: '外勤规则', icon: '/images/icons/business-trip.png', cls: 'ic-purple' },
  { key: 'abnormal', name: '异常判定', icon: '/images/icons/warning.png', cls: 'ic-orange' },
]

const ACK_KEY = 'miniapp_333_rules_ack'

Page(injectPage()({
  data: {
    groups: [],
    loaded: false,
    acked: false,
  },

  onLoad() {
    this.setData({ acked: !!wx.getStorageSync(ACK_KEY) })
  },

  async onShow() {
    await Promise.race([
      waitLogin(),
      new Promise(resolve => setTimeout(resolve, 3000)),
    ])
    const userdata = wx.getStorageSync('wxshot-userinfo')
    if (!userdata) {
      wx.redirectTo({ url: '/pages/exit/index' })
      return
    }
    this.loadRules()
  },

  async loadRules() {
    this.setData({ loaded: false })
    try {
      const { data } = await supabase
        .from('miniapp_333_rules')
        .select('id, category, title, content, sort')
        .order('sort', { ascending: true })
      const rows = data || []
      const groups = CATEGORIES.map((cat) => ({
        ...cat,
        items: rows.filter(r => r.category === cat.key),
      })).filter(g => g.items.length)
      this.setData({ groups, loaded: true })
    } catch (e) {
      this.setData({ groups: [], loaded: true })
    }
  },

  confirmRead() {
    if (this.data.acked) {
      wx.navigateBack()
      return
    }
    wx.setStorageSync(ACK_KEY, util.formatDateTime(new Date()))
    this.setData({ acked: true })
    wx.showToast({ title: '已确认阅读', icon: 'success' })
    setTimeout(() => {
      wx.navigateBack()
    }, 800)
  },

  noop() {},

  onShareAppMessage() {
    return {
      title: '小D协同 · 考勤规则说明',
      path: '/pages/index/index',
    }
  },
  onShareTimeline() {
    return {
      title: '小D协同 · 高效考勤与审批',
    }
  },
}))
