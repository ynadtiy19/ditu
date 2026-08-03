import { injectPage, supabase, waitLogin } from '@wxshot/api'
const util = require('../../utils/util')

const TABS = [
  { key: 'all', name: '全部' },
  { key: 'approval', name: '审批' },
  { key: 'attendance', name: '考勤' },
  { key: 'system', name: '系统' },
]

const CAT_META = {
  approval: { label: '审批', icon: '/images/icons/document.png', cls: 'ic-blue' },
  attendance: { label: '考勤', icon: '/images/icons/calendar.png', cls: 'ic-green' },
  system: { label: '系统', icon: '/images/icons/bell.png', cls: 'ic-orange' },
}

// TabBar 页面用 switchTab，其余用 navigateTo
const TAB_PAGES = [
  '/pages/index/index',
  '/pages/approval/index',
  '/pages/stats/index',
  '/pages/profile/index',
]

Page(injectPage()({
  data: {
    tabs: TABS,
    tabKey: 'all',
    rawList: [],
    list: [],
    unreadCount: 0,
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
      this.setData({ loaded: true })
      return
    }
    this.setData({ loaded: false })
    try {
      const { data } = await supabase
        .from('miniapp_333_notifications')
        .select('id, category, title, content, link, is_read, created_at')
        .eq('user_id', uid)
        .order('created_at', { ascending: false })
        .limit(100)
      const rows = data || []
      const rawList = rows.map((r) => {
        const meta = CAT_META[r.category] || CAT_META.system
        return {
          id: r.id,
          category: r.category,
          catLabel: meta.label,
          icon: meta.icon,
          iconCls: meta.cls,
          title: r.title || '系统通知',
          content: r.content || '',
          link: r.link || '',
          isRead: !!r.is_read,
          timeText: util.formatDateTime(r.created_at),
        }
      })
      const unreadCount = rawList.filter(n => !n.isRead).length
      this.setData({ rawList, unreadCount, loaded: true })
      this.applyFilter()
    } catch (e) {
      this.setData({ rawList: [], list: [], unreadCount: 0, loaded: true })
    }
  },

  applyFilter() {
    const { rawList, tabKey } = this.data
    const list = tabKey === 'all' ? rawList : rawList.filter(n => n.category === tabKey)
    this.setData({ list })
  },

  switchTab(e) {
    const key = e.currentTarget.dataset.key
    if (key === this.data.tabKey) return
    this.setData({ tabKey: key })
    this.applyFilter()
  },

  async onItemTap(e) {
    const id = e.currentTarget.dataset.id
    const item = this.data.rawList.find(n => n.id === id)
    if (!item) return

    // 标记已读
    if (!item.isRead) {
      await this.markRead(id)
    }
    // 快捷跳转
    if (item.link) {
      if (TAB_PAGES.includes(item.link)) {
        wx.switchTab({ url: item.link })
      } else {
        wx.navigateTo({ url: item.link })
      }
    }
  },

  async markRead(id) {
    const uid = util.getUserId()
    try {
      await supabase
        .from('miniapp_333_notifications')
        .update({ is_read: true })
        .eq('user_id', uid)
        .eq('id', id)
    } catch (e) {}
    const rawList = this.data.rawList.map(n => n.id === id ? { ...n, isRead: true } : n)
    const unreadCount = rawList.filter(n => !n.isRead).length
    this.setData({ rawList, unreadCount })
    this.applyFilter()
  },

  async markAllRead() {
    if (!this.data.unreadCount) {
      wx.showToast({ title: '没有未读消息', icon: 'none' })
      return
    }
    const uid = util.getUserId()
    try {
      const { error } = await supabase
        .from('miniapp_333_notifications')
        .update({ is_read: true })
        .eq('user_id', uid)
        .eq('is_read', false)
      if (error) throw error
      const rawList = this.data.rawList.map(n => ({ ...n, isRead: true }))
      this.setData({ rawList, unreadCount: 0 })
      this.applyFilter()
      wx.showToast({ title: '已全部标记为已读', icon: 'success' })
    } catch (e) {
      wx.showToast({ title: '操作失败，请重试', icon: 'none' })
    }
  },

  noop() {},

  onShareAppMessage() {
    return {
      title: '小D协同 · 消息通知',
      path: '/pages/index/index',
    }
  },
  onShareTimeline() {
    return {
      title: '小D协同 · 高效考勤与审批',
    }
  },
}))
