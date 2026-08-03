import { injectPage, supabase, waitLogin } from '@wxshot/api'
const util = require('../../utils/util')

const WEEK = ['日', '一', '二', '三', '四', '五', '六']

Page(injectPage()({
  data: {
    nowTime: '--:--:--',
    dateText: '',
    weekText: '',
    // 定位
    locStatus: 'loading', // loading | ok | fail
    locText: '正在获取定位...',
    lat: 0,
    lng: 0,
    markers: [],
    // 表单
    clientName: '',
    photoPath: '',
    visitNote: '',
    submitting: false,
    // 记录
    records: [],
    loaded: false,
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
    this.loadRecords()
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
    this.setData({ locStatus: 'loading', locText: '正在获取定位...' })
    wx.getLocation({
      type: 'gcj02',
      success: (res) => {
        this.setData({
          locStatus: 'ok',
          locText: '已定位 · 经纬度 ' + res.longitude.toFixed(4) + ', ' + res.latitude.toFixed(4),
          lat: res.latitude,
          lng: res.longitude,
          markers: [{
            id: 1,
            latitude: res.latitude,
            longitude: res.longitude,
            width: 36,
            height: 36,
          }],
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

  relocate() {
    this.getLocation()
  },

  onClientInput(e) {
    this.setData({ clientName: e.detail.value })
  },
  onNoteInput(e) {
    this.setData({ visitNote: e.detail.value })
  },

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

  async loadRecords() {
    const uid = util.getUserId()
    if (!uid) {
      this.setData({ loaded: true })
      return
    }
    try {
      const { data } = await supabase
        .from('miniapp_333_field')
        .select('id, client_name, location, visit_note, check_time')
        .eq('user_id', uid)
        .order('check_time', { ascending: false })
        .limit(10)
      const records = (data || []).map(r => ({
        id: r.id,
        clientName: r.client_name || '外勤签到',
        location: r.location || '',
        visitNote: r.visit_note || '',
        timeText: util.formatDateTime(r.check_time),
      }))
      this.setData({ records, loaded: true })
    } catch (e) {
      this.setData({ records: [], loaded: true })
    }
  },

  async doCheckin() {
    if (this.data.submitting) return
    if (this.data.locStatus !== 'ok') {
      wx.showToast({ title: '请先完成定位', icon: 'none' })
      this.getLocation()
      return
    }
    const clientName = this.data.clientName.trim()
    if (!clientName) {
      wx.showToast({ title: '请填写客户/拜访地点', icon: 'none' })
      return
    }

    this.setData({ submitting: true })
    const app = getApp()
    const uid = util.getUserId()
    const now = new Date()

    // 客户名称内容安全检查
    const namedPass = await app.checkdata(clientName, 3)
    if (namedPass !== 1) {
      this.setData({ submitting: false })
      wx.showToast({ title: '内容含违规信息', icon: 'none' })
      return
    }

    // 拜访说明内容安全检查
    const visitNote = this.data.visitNote.trim()
    if (visitNote) {
      const pass = await app.checkdata(visitNote, 3)
      if (pass !== 1) {
        this.setData({ submitting: false })
        wx.showToast({ title: '拜访说明含违规内容', icon: 'none' })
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
      const { error } = await supabase.from('miniapp_333_field').insert({
        user_id: uid,
        client_name: clientName,
        location: this.data.locText.replace('已定位 · ', ''),
        lat: this.data.lat,
        lng: this.data.lng,
        photo_url: photoUrl,
        visit_note: visitNote,
        check_time: now.toISOString(),
      })
      if (error) throw error
      wx.showToast({ title: '外勤签到成功', icon: 'success' })
      this.setData({ clientName: '', photoPath: '', visitNote: '' })
      this.loadRecords()
    } catch (e) {
      wx.showToast({ title: '签到失败，请重试', icon: 'none' })
    } finally {
      this.setData({ submitting: false })
    }
  },

  noop() {},

  onShareAppMessage() {
    return { title: '小D协同 · 外勤签到', path: '/pages/index/index' }
  },
  onShareTimeline() {
    return { title: '小D协同 · 外勤签到' }
  },
}))
