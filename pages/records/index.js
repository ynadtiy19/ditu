import { injectPage, supabase, waitLogin } from '@wxshot/api'
const util = require('../../utils/util')

const WEEK = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']

// 状态筛选项
const FILTERS = [
  { key: 'all', name: '全部' },
  { key: 'normal', name: '正常' },
  { key: 'late', name: '迟到' },
  { key: 'early', name: '早退' },
  { key: 'missing', name: '缺卡' },
  { key: 'field', name: '外勤' },
]

// 状态 → 标签文案与样式
const STATUS_MAP = {
  normal: { text: '正常', cls: 'tag--success' },
  late: { text: '迟到', cls: 'tag--danger' },
  early: { text: '早退', cls: 'tag--warning' },
  missing: { text: '缺卡', cls: 'tag--danger' },
  field: { text: '外勤', cls: 'tag--info' },
}

Page(injectPage()({
  data: {
    filters: FILTERS,
    activeStatus: 'all',
    ym: '',          // 选中月份 YYYY-MM
    monthText: '',   // 展示文案 2026年6月
    isCurMonth: true,
    stats: { normal: 0, late: 0, early: 0, missing: 0, field: 0 },
    groups: [],
    loading: true,
    loaded: false,
  },

  onLoad() {
    const now = new Date()
    const ym = `${now.getFullYear()}-${util.pad(now.getMonth() + 1)}`
    this.setData({
      ym,
      monthText: `${now.getFullYear()}年${now.getMonth() + 1}月`,
      isCurMonth: true,
    })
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
    this.loadRecords()
  },

  // 月份切换
  setMonth(year, month) {
    const now = new Date()
    const isCur = year === now.getFullYear() && month === now.getMonth() + 1
    this.setData({
      ym: `${year}-${util.pad(month)}`,
      monthText: `${year}年${month}月`,
      isCurMonth: isCur,
    }, () => this.loadRecords())
  },
  prevMonth() {
    const [y, m] = this.data.ym.split('-').map(Number)
    if (m === 1) this.setMonth(y - 1, 12)
    else this.setMonth(y, m - 1)
  },
  nextMonth() {
    if (this.data.isCurMonth) return
    const [y, m] = this.data.ym.split('-').map(Number)
    if (m === 12) this.setMonth(y + 1, 1)
    else this.setMonth(y, m + 1)
  },
  onMonthPick(e) {
    const [y, m] = e.detail.value.split('-').map(Number)
    this.setMonth(y, m)
  },

  // 状态筛选
  onFilter(e) {
    const key = e.currentTarget.dataset.key
    if (key === this.data.activeStatus) return
    this.setData({ activeStatus: key })
    this.applyFilter()
  },

  async loadRecords() {
    this.setData({ loading: true })
    const uid = util.getUserId()
    if (!uid) {
      this.allEntries = []
      this.setData({ loading: false, loaded: true })
      this.applyFilter()
      return
    }

    const [y, m] = this.data.ym.split('-').map(Number)
    const start = `${y}-${util.pad(m)}-01`
    const endDate = new Date(y, m, 1) // 下月一号
    const end = `${endDate.getFullYear()}-${util.pad(endDate.getMonth() + 1)}-01`
    const startISO = new Date(`${start} 00:00:00`).toISOString()
    const endISO = endDate.toISOString()

    try {
      const [checkRes, fieldRes] = await Promise.all([
        supabase
          .from('miniapp_333_checkin')
          .select('id, work_date, type, check_time, location, status')
          .eq('user_id', uid)
          .gte('work_date', start)
          .lt('work_date', end),
        supabase
          .from('miniapp_333_field')
          .select('id, client_name, location, check_time')
          .eq('user_id', uid)
          .gte('check_time', startISO)
          .lt('check_time', endISO),
      ])

      const entries = []

      ;(checkRes.data || []).forEach(r => {
        const status = r.status || 'normal'
        const sm = STATUS_MAP[status] || STATUS_MAP.normal
        entries.push({
          id: 'c' + r.id,
          dateKey: util.formatDate(r.work_date),
          ts: r.check_time ? new Date(r.check_time.replace(/-/g, '/')).getTime() : 0,
          icon: '/images/icons/clock.png',
          label: r.type === 'off' ? '下班打卡' : '上班打卡',
          sub: r.location || '',
          time: r.check_time ? util.formatTime(r.check_time) : '--:--',
          status,
          statusText: sm.text,
          statusCls: sm.cls,
        })
      })

      ;(fieldRes.data || []).forEach(r => {
        entries.push({
          id: 'f' + r.id,
          dateKey: util.formatDate(r.check_time),
          ts: new Date(r.check_time.replace(/-/g, '/')).getTime(),
          icon: '/images/icons/location.png',
          label: r.client_name ? '外勤 · ' + r.client_name : '外勤签到',
          sub: r.location || '',
          time: util.formatTime(r.check_time),
          status: 'field',
          statusText: STATUS_MAP.field.text,
          statusCls: STATUS_MAP.field.cls,
        })
      })

      this.allEntries = entries
      this.setData({ loading: false, loaded: true })
      this.applyFilter()
    } catch (e) {
      this.allEntries = []
      this.setData({ loading: false, loaded: true })
      this.applyFilter()
    }
  },

  applyFilter() {
    const all = this.allEntries || []

    // 月度统计（不受筛选影响）
    const stats = { normal: 0, late: 0, early: 0, missing: 0, field: 0 }
    all.forEach(e => {
      if (stats[e.status] != null) stats[e.status] += 1
    })

    // 按状态筛选
    const active = this.data.activeStatus
    const filtered = active === 'all' ? all : all.filter(e => e.status === active)

    // 按日期分组
    const map = {}
    filtered.forEach(e => {
      if (!map[e.dateKey]) map[e.dateKey] = []
      map[e.dateKey].push(e)
    })
    const groups = Object.keys(map)
      .sort((a, b) => (a < b ? 1 : -1)) // 日期倒序
      .map(dateKey => {
        const d = new Date(dateKey.replace(/-/g, '/'))
        const entries = map[dateKey].sort((a, b) => a.ts - b.ts)
        return {
          dateKey,
          dayLabel: dateKey.slice(5), // MM-DD
          weekText: WEEK[d.getDay()],
          entries,
        }
      })

    this.setData({ stats, groups })
  },

  noop() {},

  onShareAppMessage() {
    return { title: '小D协同 · 我的考勤记录', path: '/pages/index/index' }
  },
  onShareTimeline() {
    return { title: '小D协同 · 我的考勤记录' }
  },
}))
