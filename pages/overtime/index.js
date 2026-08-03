import { injectPage, supabase, waitLogin } from '@wxshot/api'
const util = require('../../utils/util')

const COMPENSATIONS = ['调休', '加班费', '暂不申报']

Page(injectPage()({
  data: {
    // 加班日期与时段
    otDate: '',
    startTime: '18:00',
    endTime: '21:00',
    durationText: '请选择加班时段',
    // 补偿方式
    compensations: COMPENSATIONS,
    compIndex: 0,
    // 原因 / 附件
    reason: '',
    proofPath: '',
    // 审批人
    approver: '直属主管',
    applicantName: '',
    applicantDept: '',
    submitting: false,
  },

  onLoad() {
    this.setData({ otDate: util.formatDate(new Date()) })
    this.computeDuration()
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
        this.setData({
          applicantName: data.name || '',
          applicantDept: data.dept || '',
        })
      }
    } catch (e) {}
  },

  onOtDate(e) {
    this.setData({ otDate: e.detail.value })
    this.computeDuration()
  },
  onStartTime(e) {
    this.setData({ startTime: e.detail.value })
    this.computeDuration()
  },
  onEndTime(e) {
    this.setData({ endTime: e.detail.value })
    this.computeDuration()
  },

  computeDuration() {
    const { otDate, startTime, endTime } = this.data
    if (!otDate) {
      this.setData({ durationText: '请选择加班时段' })
      return
    }
    const start = new Date(`${otDate.replace(/-/g, '/')} ${startTime}`)
    let end = new Date(`${otDate.replace(/-/g, '/')} ${endTime}`)
    // 结束时间早于开始时间，视为跨天到次日
    if (end.getTime() <= start.getTime()) {
      end = new Date(end.getTime() + 24 * 3600000)
    }
    const totalHours = (end.getTime() - start.getTime()) / 3600000
    const rounded = Math.round(totalHours * 10) / 10
    this.setData({ durationText: `${rounded} 小时` })
  },

  selectComp(e) {
    this.setData({ compIndex: e.currentTarget.dataset.index })
  },

  onReasonInput(e) {
    this.setData({ reason: e.detail.value })
  },

  chooseProof() {
    wx.chooseMedia({
      count: 1,
      mediaType: ['image'],
      sourceType: ['album', 'camera'],
      success: (res) => {
        this.setData({ proofPath: res.tempFiles[0].tempFilePath })
      },
    })
  },
  removeProof() {
    this.setData({ proofPath: '' })
  },

  async submit() {
    if (this.data.submitting) return
    const { otDate, startTime, endTime, durationText, compensations, compIndex } = this.data
    if (!otDate) {
      wx.showToast({ title: '请选择加班日期', icon: 'none' })
      return
    }
    const reason = this.data.reason.trim()
    if (!reason) {
      wx.showToast({ title: '请填写加班原因', icon: 'none' })
      return
    }

    this.setData({ submitting: true })
    const app = getApp()
    const uid = util.getUserId()

    // 原因内容安全检查
    const pass = await app.checkdata(reason, 3)
    if (pass !== 1) {
      this.setData({ submitting: false })
      wx.showToast({ title: '原因含违规内容', icon: 'none' })
      return
    }

    // 补充材料图片检查
    let proofUrl = ''
    if (this.data.proofPath) {
      const checked = await app.checkimage(this.data.proofPath)
      if (!checked) {
        this.setData({ submitting: false })
        return
      }
      proofUrl = checked.url
    }

    const start = new Date(`${otDate.replace(/-/g, '/')} ${startTime}`)
    let end = new Date(`${otDate.replace(/-/g, '/')} ${endTime}`)
    if (end.getTime() <= start.getTime()) {
      end = new Date(end.getTime() + 24 * 3600000)
    }
    const compensation = compensations[compIndex]

    try {
      const { error } = await supabase.from('miniapp_333_applications').insert({
        user_id: uid,
        type: 'overtime',
        applicant_name: this.data.applicantName,
        dept: this.data.applicantDept,
        title: '加班报备',
        reason,
        start_time: start.toISOString(),
        end_time: end.toISOString(),
        duration: durationText,
        extra: { compensation, ot_date: otDate, time_range: `${startTime}-${endTime}` },
        attachment_url: proofUrl,
        approver: this.data.approver,
        status: 'pending',
        flow_node: '待直属主管审批',
      })
      if (error) throw error
      wx.showToast({ title: '提交成功', icon: 'success' })
      this.setData({ reason: '', proofPath: '' })
      setTimeout(() => {
        wx.navigateBack({ fail: () => wx.switchTab({ url: '/pages/approval/index' }) })
      }, 800)
    } catch (e) {
      wx.showToast({ title: '提交失败，请重试', icon: 'none' })
    } finally {
      this.setData({ submitting: false })
    }
  },

  noop() {},

  onShareAppMessage() {
    return { title: '小D协同 · 加班报备', path: '/pages/index/index' }
  },
  onShareTimeline() {
    return { title: '小D协同 · 高效考勤协同' }
  },
}))
