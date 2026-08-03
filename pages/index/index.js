import { injectPage, supabase, waitLogin } from '@wxshot/api'
const util = require('../../utils/util')

const WEEK = ['日', '一', '二', '三', '四', '五', '六']

Page(injectPage()({
  data: {
    userName: '同事',
    shiftText: '标准班次 09:00-18:00',
    dateText: '',
    weekText: '',
    greeting: '你好',
    onTime: '',
    offTime: '',
    todayStatusText: '未打卡',
    clockHint: '点击完成上班打卡',
    todayLogs: [],
    pendingCount: 0,
    abnormalCount: 0,
    unreadCount: 0,
    grid: [
      { type: 'leave', name: '请假', icon: '/images/icons/leave.png', cls: 'gi-blue' },
      { type: 'overtime', name: '加班', icon: '/images/icons/overtime.png', cls: 'gi-green' },
      { type: 'trip', name: '出差', icon: '/images/icons/business-trip.png', cls: 'gi-orange' },
      { type: 'makeup', name: '补卡', icon: '/images/icons/makeup-card.png', cls: 'gi-purple' },
    ],
  },

  onLoad() {
    this.initDate()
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
    this.loadData()
  },

  initDate() {
    const now = new Date()
    const h = now.getHours()
    let greeting = '你好'
    if (h < 6) greeting = '凌晨好'
    else if (h < 9) greeting = '早上好'
    else if (h < 12) greeting = '上午好'
    else if (h < 14) greeting = '中午好'
    else if (h < 18) greeting = '下午好'
    else greeting = '晚上好'
    this.setData({
      dateText: util.formatDate(now),
      weekText: '星期' + WEEK[now.getDay()],
      greeting,
    })
  },

  async loadData() {
    const uid = util.getUserId()
    if (!uid) return
    const today = util.formatDate(new Date())
    const monthStart = today.slice(0, 8) + '01'

    // 用户资料
    try {
      const { data } = await supabase
        .from('miniapp_333_profile')
        .select('name, shift')
        .eq('user_id', uid)
        .maybeSingle()
      if (data) {
        this.setData({
          userName: data.name || '同事',
          shiftText: data.shift || '标准班次 09:00-18:00',
        })
      }
    } catch (e) {}

    // 今日打卡
    try {
      const { data } = await supabase
        .from('miniapp_333_checkin')
        .select('id, type, check_time, location, status')
        .eq('user_id', uid)
        .eq('work_date', today)
        .order('check_time', { ascending: true })
      this.buildTodayLogs(data || [])
    } catch (e) {
      this.buildTodayLogs([])
    }

    // 待我审批
    try {
      const { count } = await supabase
        .from('miniapp_333_applications')
        .select('id')
        .eq('user_id', uid)
        .eq('status', 'pending')
        .range(0, 0)
      this.setData({ pendingCount: count || 0 })
    } catch (e) {}

    // 本月异常
    try {
      const { count } = await supabase
        .from('miniapp_333_checkin')
        .select('id')
        .eq('user_id', uid)
        .gte('work_date', monthStart)
        .neq('status', 'normal')
        .range(0, 0)
      this.setData({ abnormalCount: count || 0 })
    } catch (e) {}

    // 未读通知
    try {
      const { count } = await supabase
        .from('miniapp_333_notifications')
        .select('id')
        .eq('user_id', uid)
        .eq('is_read', false)
        .range(0, 0)
      this.setData({ unreadCount: count || 0 })
    } catch (e) {}
  },

  buildTodayLogs(rows) {
    let onTime = ''
    let offTime = ''
    let abnormalToday = false
    const logs = rows.map(r => {
      const isOn = r.type === 'on'
      const time = r.check_time ? util.formatTime(r.check_time) : '--:--'
      if (isOn) onTime = time
      else offTime = time
      if (r.status && r.status !== 'normal') abnormalToday = true
      return {
        id: r.id,
        label: isOn ? '上班打卡' : '下班打卡',
        location: r.location || '公司打卡',
        time,
        dotClass: r.status && r.status !== 'normal' ? 'dot-warn' : 'dot-ok',
      }
    })

    let todayStatusText = '未打卡'
    if (rows.length) todayStatusText = abnormalToday ? '有异常' : '正常'

    let clockHint = '点击完成上班打卡'
    if (onTime && offTime) clockHint = '今日打卡已完成'
    else if (onTime) clockHint = '别忘了下班打卡'

    this.setData({
      todayLogs: logs,
      onTime,
      offTime,
      todayStatusText,
      clockHint,
    })
  },

  goClock() {
    wx.navigateTo({ url: '/pages/clock/index' })
  },
  goField() {
    wx.navigateTo({ url: '/pages/field/index' })
  },
  goRecords() {
    wx.navigateTo({ url: '/pages/records/index' })
  },
  goNotice() {
    wx.navigateTo({ url: '/pages/notice/index' })
  },
  goApproval() {
    wx.switchTab({ url: '/pages/approval/index' })
  },
  goApply(e) {
    const type = e.currentTarget.dataset.type
    wx.navigateTo({ url: `/pages/${type}/index` })
  },

  noop() {},

  onShareAppMessage() {
    return {
      title: '小D协同 · 高效考勤与审批',
      path: '/pages/index/index',
    }
  },
  onShareTimeline() {
    return {
      title: '小D协同 · 高效考勤与审批',
    }
  },
}))
