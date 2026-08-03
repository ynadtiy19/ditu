import { injectPage, supabase, waitLogin } from '@wxshot/api'
const util = require('../../utils/util')

const WEEK = ['日', '一', '二', '三', '四', '五', '六']
const WORK_START = '09:00'
const WORK_END = '18:00'

Page(injectPage()({
  data: {
    nowTime: '--:--:--',
    dateText: '',
    weekText: '',
    shiftText: '标准班次 09:00-18:00',
    locStatus: 'loading', // loading | ok | fail
    locText: '正在获取定位...',
    lat: null,
    lng: null,
    // 打卡状态
    onRecord: null,
    offRecord: null,
    btnType: 'on', // on | off | done
    btnTitle: '上班打卡',
    photoPath: '',
    remark: '',
    submitting: false,
  },

  onLoad() {
    this.refreshClock()
  },

  async onShow() {
    this.timer = setInterval(() => this.refreshClock(), 1000)
    await Promise.race([
      waitLogin(),
      new Promise(resolve => setTimeout(resolve, 3000)),
    ])
    const userdata = wx.getStorageSync('wxshot-userinfo')
    if (!userdata) {
      wx.redirectTo({ url: '/pages/exit/index' })
      return
    }
    this.getLocation()
    this.loadToday()
  },

  onHide() {
    if (this.timer) clearInterval(this.timer)
  },
  onUnload() {
    if (this.timer) clearInterval(this.timer)
  },

  refreshClock() {
    const now = new Date()
    const t = `${util.pad(now.getHours())}:${util.pad(now.getMinutes())}:${util.pad(now.getSeconds())}`
    this.setData({
      nowTime: t,
      dateText: util.formatDate(now),
      weekText: '星期' + WEEK[now.getDay()],
    })
  },

  getLocation() {
    wx.getLocation({
      type: 'gcj02',
      success: (res) => {
        this.setData({
          locStatus: 'ok',
          locText: '已定位 · 在公司打卡范围内',
          lat: res.latitude,
          lng: res.longitude,
        })
      },
      fail: () => {
        this.setData({
          locStatus: 'fail',
          locText: '定位失败，请开启定位权限后重试',
        })
      },
    })
  },

  async loadToday() {
    const uid = util.getUserId()
    if (!uid) return
    const today = util.formatDate(new Date())
    try {
      const { data } = await supabase
        .from('miniapp_333_checkin')
        .select('id, type, check_time, location, status')
        .eq('user_id', uid)
        .eq('work_date', today)
      const rows = data || []
      const onRecord = rows.find(r => r.type === 'on') || null
      const offRecord = rows.find(r => r.type === 'off') || null
      this.applyState(onRecord, offRecord)
    } catch (e) {
      this.applyState(null, null)
    }
  },

  applyState(onRecord, offRecord) {
    let btnType = 'on'
    let btnTitle = '上班打卡'
    if (onRecord && offRecord) {
      btnType = 'done'
      btnTitle = '今日已完成'
    } else if (onRecord) {
      btnType = 'off'
      btnTitle = '下班打卡'
    }
    this.setData({
      onRecord: this.fmtRecord(onRecord),
      offRecord: this.fmtRecord(offRecord),
      btnType,
      btnTitle,
    })
  },

  fmtRecord(r) {
    if (!r) return null
    const statusMap = { normal: '正常', late: '迟到', early: '早退', missing: '缺卡' }
    return {
      time: r.check_time ? util.formatTime(r.check_time) : '--:--',
      location: r.location || '公司打卡',
      status: r.status || 'normal',
      statusText: statusMap[r.status] || '正常',
    }
  },

  // 选择拍照
  choosePhoto() {
    wx.chooseMedia({
      count: 1,
      mediaType: ['image'],
      sourceType: ['album', 'camera'],
      success: (res) => {
        this.setData({ photoPath: res.tempFiles[0].tempFilePath })
      },
    })
  },
  removePhoto() {
    this.setData({ photoPath: '' })
  },
  onRemarkInput(e) {
    this.setData({ remark: e.detail.value })
  },

  async doClock() {
    if (this.data.submitting) return
    if (this.data.btnType === 'done') {
      wx.showToast({ title: '今日已完成打卡', icon: 'none' })
      return
    }
    if (this.data.locStatus !== 'ok') {
      wx.showToast({ title: '请先完成定位', icon: 'none' })
      this.getLocation()
      return
    }

    this.setData({ submitting: true })
    const app = getApp()
    const uid = util.getUserId()
    const now = new Date()
    const today = util.formatDate(now)
    const type = this.data.btnType
    const curTime = util.formatTime(now)

    // 状态判定
    let status = 'normal'
    if (type === 'on' && curTime > WORK_START) status = 'late'
    if (type === 'off' && curTime < WORK_END) status = 'early'

    // 备注内容安全检查
    let remark = this.data.remark.trim()
    if (remark) {
      const pass = await app.checkdata(remark, 3)
      if (pass !== 1) {
        this.setData({ submitting: false })
        wx.showToast({ title: '备注含违规内容', icon: 'none' })
        return
      }
    }

    // 图片内容安全检查
    let photoUrl = ''
    if (this.data.photoPath) {
      const checked = await app.checkimage(this.data.photoPath)
      if (!checked) {
        this.setData({ submitting: false })
        return
      }
      photoUrl = checked.url
    }

    try {
      const { error } = await supabase.from('miniapp_333_checkin').upsert({
        user_id: uid,
        work_date: today,
        type,
        check_time: now.toISOString(),
        location: this.data.locText.replace('已定位 · ', ''),
        photo_url: photoUrl,
        remark,
        status,
      })
      if (error) throw error
      wx.showToast({ title: type === 'on' ? '上班打卡成功' : '下班打卡成功', icon: 'success' })
      this.setData({ photoPath: '', remark: '' })
      this.loadToday()
    } catch (e) {
      wx.showToast({ title: '打卡失败，请重试', icon: 'none' })
    } finally {
      this.setData({ submitting: false })
    }
  },

  goRules() {
    wx.navigateTo({ url: '/pages/rules/index' })
  },

  noop() {},

  onShareAppMessage() {
    return { title: '小D协同 · 考勤打卡', path: '/pages/index/index' }
  },
  onShareTimeline() {
    return { title: '小D协同 · 考勤打卡' }
  },
}))
