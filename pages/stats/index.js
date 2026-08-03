import { injectPage, supabase, waitLogin } from '@wxshot/api'
const util = require('../../utils/util')

function lastDay(year, month) {
  return new Date(year, month, 0).getDate()
}

const STATUS_META = {
  late: { name: '迟到', cls: 'tag--warning' },
  early: { name: '早退', cls: 'tag--warning' },
  missing: { name: '缺卡', cls: 'tag--danger' },
}

Page(injectPage()({
  data: {
    year: 0,
    month: 0,
    monthLabel: '',
    canNext: false,
    // 部门筛选
    depts: ['本人'],
    deptIndex: 0,
    // 概览
    overview: {
      attend: 0,
      late: 0,
      early: 0,
      missing: 0,
      leave: 0,
      overtime: 0,
    },
    // 趋势
    trend: [],
    // 异常明细
    abnormals: [],
    loaded: false,
  },

  onLoad() {
    const now = new Date()
    this.setData({ year: now.getFullYear(), month: now.getMonth() + 1 })
    this.updateMonthLabel()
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
    this.loadDepts()
    this.loadStats()
  },

  updateMonthLabel() {
    const { year, month } = this.data
    const now = new Date()
    const isCurrent = year === now.getFullYear() && month === now.getMonth() + 1
    this.setData({
      monthLabel: `${year}年${util.pad(month)}月`,
      canNext: !isCurrent,
    })
  },

  prevMonth() {
    let { year, month } = this.data
    month -= 1
    if (month < 1) { month = 12; year -= 1 }
    this.setData({ year, month })
    this.updateMonthLabel()
    this.loadStats()
  },
  nextMonth() {
    if (!this.data.canNext) return
    let { year, month } = this.data
    month += 1
    if (month > 12) { month = 1; year += 1 }
    this.setData({ year, month })
    this.updateMonthLabel()
    this.loadStats()
  },

  async loadDepts() {
    try {
      const { data } = await supabase
        .from('miniapp_333_departments')
        .select('name')
        .order('sort', { ascending: true })
      const depts = ['本人'].concat((data || []).map(d => d.name))
      this.setData({ depts })
    } catch (e) {}
  },
  onDeptChange(e) {
    this.setData({ deptIndex: Number(e.detail.value) })
  },

  async loadStats() {
    const uid = util.getUserId()
    if (!uid) {
      this.setData({ loaded: true })
      return
    }
    this.setData({ loaded: false })
    const { year, month } = this.data
    const start = `${year}-${util.pad(month)}-01`
    const end = `${year}-${util.pad(month)}-${util.pad(lastDay(year, month))}`

    try {
      // 本月打卡
      const { data: checks } = await supabase
        .from('miniapp_333_checkin')
        .select('work_date, type, status')
        .eq('user_id', uid)
        .gte('work_date', start)
        .lte('work_date', end)
        .order('work_date', { ascending: false })
      const rows = checks || []

      let attend = 0, late = 0, early = 0, missing = 0
      const abnormals = []
      rows.forEach((r) => {
        if (r.type === 'on') attend += 1
        if (r.status === 'late') late += 1
        if (r.status === 'early') early += 1
        if (r.status === 'missing') missing += 1
        if (r.status && r.status !== 'normal') {
          const sm = STATUS_META[r.status] || { name: r.status, cls: 'tag--info' }
          abnormals.push({
            key: `${r.work_date}-${r.type}-${r.status}`,
            date: r.work_date,
            typeName: r.type === 'on' ? '上班卡' : (r.type === 'off' ? '下班卡' : r.type),
            statusName: sm.name,
            statusCls: sm.cls,
          })
        }
      })

      // 本月申请（请假 / 加班）
      const { data: apps } = await supabase
        .from('miniapp_333_applications')
        .select('type')
        .eq('user_id', uid)
        .gte('created_at', `${start}T00:00:00`)
        .lte('created_at', `${end}T23:59:59`)
      let leave = 0, overtime = 0
      ;(apps || []).forEach((a) => {
        if (a.type === 'leave') leave += 1
        if (a.type === 'overtime') overtime += 1
      })

      this.setData({
        overview: { attend, late, early, missing, leave, overtime },
        abnormals,
      })

      await this.loadTrend(uid)
      this.setData({ loaded: true })
    } catch (e) {
      this.setData({ loaded: true })
    }
  },

  async loadTrend(uid) {
    // 近 6 个月异常次数趋势
    const { year, month } = this.data
    const months = []
    for (let i = 5; i >= 0; i--) {
      let y = year, m = month - i
      while (m < 1) { m += 12; y -= 1 }
      months.push({ ym: `${y}-${util.pad(m)}`, label: `${m}月`, count: 0 })
    }
    const rangeStart = `${months[0].ym}-01`
    const lastM = months[months.length - 1]
    const [ly, lm] = lastM.ym.split('-').map(Number)
    const rangeEnd = `${lastM.ym}-${util.pad(lastDay(ly, lm))}`

    try {
      const { data } = await supabase
        .from('miniapp_333_checkin')
        .select('work_date, status')
        .eq('user_id', uid)
        .gte('work_date', rangeStart)
        .lte('work_date', rangeEnd)
      ;(data || []).forEach((r) => {
        if (!r.status || r.status === 'normal') return
        const ym = r.work_date.slice(0, 7)
        const hit = months.find(x => x.ym === ym)
        if (hit) hit.count += 1
      })
    } catch (e) {}

    const max = Math.max(1, ...months.map(m => m.count))
    const trend = months.map(m => ({
      label: m.label,
      count: m.count,
      heightPct: Math.round((m.count / max) * 100),
    }))
    this.setData({ trend })
  },

  goReport() {
    wx.navigateTo({ url: '/pages/report/index' })
  },

  noop() {},

  onShareAppMessage() {
    return { title: '小D协同 · 考勤统计', path: '/pages/index/index' }
  },
  onShareTimeline() {
    return { title: '小D协同 · 高效考勤协同' }
  },
}))
