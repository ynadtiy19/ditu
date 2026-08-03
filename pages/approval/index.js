import { injectPage, supabase, waitLogin } from '@wxshot/api'
const util = require('../../utils/util')

// 审批分类：按状态映射当前用户的申请
const TABS = [
  { key: 'pending', name: '待我审批' },
  { key: 'mine', name: '我发起' },
  { key: 'done', name: '抄送我' },
]

// 申请类型元信息
const TYPE_META = {
  leave: { name: '请假', icon: '/images/icons/leave.png' },
  overtime: { name: '加班', icon: '/images/icons/overtime.png' },
  trip: { name: '出差', icon: '/images/icons/business-trip.png' },
  makeup: { name: '补卡', icon: '/images/icons/makeup-card.png' },
}

const STATUS_META = {
  pending: { name: '待审批', cls: 'tag--warning' },
  approved: { name: '已通过', cls: 'tag--success' },
  rejected: { name: '已驳回', cls: 'tag--danger' },
}

const TYPE_FILTERS = [
  { key: 'all', name: '全部' },
  { key: 'leave', name: '请假' },
  { key: 'overtime', name: '加班' },
  { key: 'trip', name: '出差' },
  { key: 'makeup', name: '补卡' },
]

Page(injectPage()({
  data: {
    tabs: TABS,
    tabIndex: 0,
    typeFilters: TYPE_FILTERS,
    typeKey: 'all',
    keyword: '',
    list: [],
    loaded: false,
  },

  onLoad() {},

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
    this.loadList()
  },

  async loadList() {
    const uid = util.getUserId()
    if (!uid) {
      this.setData({ list: [], loaded: true })
      return
    }
    this.setData({ loaded: false })
    try {
      let query = supabase
        .from('miniapp_333_applications')
        .select('id, type, applicant_name, dept, title, duration, start_time, status, created_at')
        .eq('user_id', uid)

      const tabKey = this.data.tabs[this.data.tabIndex].key
      if (tabKey === 'pending') {
        query = query.eq('status', 'pending')
      } else if (tabKey === 'done') {
        query = query.neq('status', 'pending')
      }

      if (this.data.typeKey !== 'all') {
        query = query.eq('type', this.data.typeKey)
      }
      const kw = this.data.keyword.trim()
      if (kw) {
        query = query.ilike('title', `%${kw}%`)
      }

      const { data } = await query.order('created_at', { ascending: false }).limit(50)
      const list = (data || []).map((r) => {
        const tm = TYPE_META[r.type] || { name: r.type, icon: '/images/icons/document.png' }
        const sm = STATUS_META[r.status] || { name: r.status, cls: 'tag--info' }
        return {
          id: r.id,
          typeName: tm.name,
          typeIcon: tm.icon,
          title: r.title || tm.name + '申请',
          applicant: r.applicant_name || '本人',
          dept: r.dept || '',
          duration: r.duration || '',
          statusName: sm.name,
          statusCls: sm.cls,
          timeText: util.formatDateTime(r.created_at),
        }
      })
      this.setData({ list, loaded: true })
    } catch (e) {
      this.setData({ list: [], loaded: true })
    }
  },

  switchTab(e) {
    const index = e.currentTarget.dataset.index
    if (index === this.data.tabIndex) return
    this.setData({ tabIndex: index })
    this.loadList()
  },

  selectType(e) {
    const key = e.currentTarget.dataset.key
    if (key === this.data.typeKey) return
    this.setData({ typeKey: key })
    this.loadList()
  },

  onKeywordInput(e) {
    this.setData({ keyword: e.detail.value })
  },
  onSearch() {
    this.loadList()
  },
  clearKeyword() {
    this.setData({ keyword: '' })
    this.loadList()
  },

  goDetail(e) {
    const id = e.currentTarget.dataset.id
    wx.navigateTo({ url: `/pages/approval-detail/index?id=${id}` })
  },

  noop() {},

  onShareAppMessage() {
    return { title: '小D协同 · 审批中心', path: '/pages/index/index' }
  },
  onShareTimeline() {
    return { title: '小D协同 · 高效考勤协同' }
  },
}))
