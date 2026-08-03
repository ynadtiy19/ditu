import { injectPage, supabase, waitLogin } from '@wxshot/api'
const util = require('../../utils/util')

function lastDay(year, month) {
  return new Date(year, month, 0).getDate()
}

// 统计某月内的工作日天数（周一至周五）
function workdaysOfMonth(year, month) {
  const days = lastDay(year, month)
  let count = 0
  for (let d = 1; d <= days; d++) {
    const wd = new Date(year, month - 1, d).getDay()
    if (wd !== 0 && wd !== 6) count += 1
  }
  return count
}

const SCOPES = ['个人', '本部门', '全公司']

Page(injectPage()({
  data: {
    year: 0,
    month: 0,
    monthLabel: '',
    canNext: false,
    scopes: SCOPES,
    scopeIndex: 0,
    userName: '',
    userDept: '',
    // 汇总
    summary: {
      shouldDays: 0,
      attendDays: 0,
      attendRate: '0%',
      late: 0,
      early: 0,
      missing: 0,
      leaveCount: 0,
      overtimeCount: 0,
      fieldCount: 0,
    },
    loaded: false,
    sending: false,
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
    this.loadProfile()
    this.loadReport()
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
    this.loadReport()
  },
  nextMonth() {
    if (!this.data.canNext) return
    let { year, month } = this.data
    month += 1
    if (month > 12) { month = 1; year += 1 }
    this.setData({ year, month })
    this.updateMonthLabel()
    this.loadReport()
  },

  onScopeChange(e) {
    this.setData({ scopeIndex: Number(e.detail.value) })
  },

  async loadProfile() {
    const uid = util.getUserId()
    if (!uid) return
    try {
      const { data } = await supabase
        .from('miniapp_333_profile')
        .select('name, dept')
        .eq('user_id', uid)
        .maybeSingle()
      if (data) {
        this.setData({ userName: data.name || '', userDept: data.dept || '' })
      }
    } catch (e) {}
  },

  async loadReport() {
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
      const { data: checks } = await supabase
        .from('miniapp_333_checkin')
        .select('work_date, type, status')
        .eq('user_id', uid)
        .gte('work_date', start)
        .lte('work_date', end)
      const rows = checks || []
      let attendDays = 0, late = 0, early = 0, missing = 0
      rows.forEach((r) => {
        if (r.type === 'on') attendDays += 1
        if (r.status === 'late') late += 1
        if (r.status === 'early') early += 1
        if (r.status === 'missing') missing += 1
      })

      const { data: apps } = await supabase
        .from('miniapp_333_applications')
        .select('type')
        .eq('user_id', uid)
        .gte('created_at', `${start}T00:00:00`)
        .lte('created_at', `${end}T23:59:59`)
      let leaveCount = 0, overtimeCount = 0
      ;(apps || []).forEach((a) => {
        if (a.type === 'leave') leaveCount += 1
        if (a.type === 'overtime') overtimeCount += 1
      })

      const { data: fields } = await supabase
        .from('miniapp_333_field')
        .select('id')
        .eq('user_id', uid)
        .gte('check_time', `${start}T00:00:00`)
        .lte('check_time', `${end}T23:59:59`)
      const fieldCount = (fields || []).length

      const shouldDays = workdaysOfMonth(year, month)
      const rate = shouldDays > 0 ? Math.round((attendDays / shouldDays) * 100) : 0

      this.setData({
        summary: {
          shouldDays,
          attendDays,
          attendRate: `${rate > 100 ? 100 : rate}%`,
          late, early, missing,
          leaveCount, overtimeCount, fieldCount,
        },
        loaded: true,
      })
    } catch (e) {
      this.setData({ loaded: true })
    }
  },

  buildReportText() {
    const { monthLabel, userName, userDept, summary, scopes, scopeIndex } = this.data
    return [
      `【${monthLabel} 考勤月度报表】`,
      `范围：${scopes[scopeIndex]}${userName ? ' · ' + userName : ''}${userDept ? '（' + userDept + '）' : ''}`,
      `应出勤：${summary.shouldDays} 天`,
      `实际出勤：${summary.attendDays} 天（出勤率 ${summary.attendRate}）`,
      `迟到 ${summary.late} 次 / 早退 ${summary.early} 次 / 缺卡 ${summary.missing} 次`,
      `请假 ${summary.leaveCount} 次 / 加班 ${summary.overtimeCount} 次 / 外勤 ${summary.fieldCount} 次`,
    ].join('\n')
  },

  download() {
    wx.setClipboardData({
      data: this.buildReportText(),
      success: () => {
        wx.showToast({ title: '报表已复制到剪贴板', icon: 'none' })
      },
    })
  },

  async sendToManager() {
    if (this.data.sending) return
    this.setData({ sending: true })
    const uid = util.getUserId()
    try {
      const { error } = await supabase.from('miniapp_333_notifications').insert({
        user_id: uid,
        category: 'system',
        title: `${this.data.monthLabel} 月度报表已发送`,
        content: this.buildReportText(),
        link: '/pages/report/index',
      })
      if (error) throw error
      wx.showToast({ title: '已发送至管理层', icon: 'success' })
    } catch (e) {
      wx.showToast({ title: '发送失败，请重试', icon: 'none' })
    } finally {
      this.setData({ sending: false })
    }
  },

  noop() {},

  onShareAppMessage() {
    return {
      title: `小D协同 · ${this.data.monthLabel}考勤报表`,
      path: '/pages/index/index',
    }
  },
  onShareTimeline() {
    return { title: '小D协同 · 高效考勤协同' }
  },
}))
