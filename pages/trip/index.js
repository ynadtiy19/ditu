import { injectPage, supabase, waitLogin } from '@wxshot/api'
const util = require('../../utils/util')

const VEHICLES = ['高铁', '飞机', '自驾', '其他']

Page(injectPage()({
  data: {
    // 出差地点与时间
    destination: '',
    startDate: '',
    endDate: '',
    durationText: '请选择出差时间',
    // 交通方式
    vehicles: VEHICLES,
    vehicleIndex: 0,
    // 事由 / 同行 / 项目 / 费用
    reason: '',
    companions: '',
    project: '',
    costNote: '',
    // 审批人
    approver: '直属主管',
    applicantName: '',
    applicantDept: '',
    submitting: false,
  },

  onLoad() {
    const today = util.formatDate(new Date())
    this.setData({ startDate: today, endDate: today })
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

  onDestInput(e) {
    this.setData({ destination: e.detail.value })
  },
  onStartDate(e) {
    this.setData({ startDate: e.detail.value })
    this.computeDuration()
  },
  onEndDate(e) {
    this.setData({ endDate: e.detail.value })
    this.computeDuration()
  },

  computeDuration() {
    const { startDate, endDate } = this.data
    if (!startDate || !endDate) {
      this.setData({ durationText: '请选择出差时间' })
      return
    }
    const start = new Date(`${startDate.replace(/-/g, '/')} 00:00`)
    const end = new Date(`${endDate.replace(/-/g, '/')} 00:00`)
    const diffDays = Math.round((end.getTime() - start.getTime()) / 86400000)
    if (diffDays < 0) {
      this.setData({ durationText: '结束日期需不早于开始日期' })
      return
    }
    this.setData({ durationText: `${diffDays + 1} 天` })
  },

  selectVehicle(e) {
    this.setData({ vehicleIndex: e.currentTarget.dataset.index })
  },

  onReasonInput(e) {
    this.setData({ reason: e.detail.value })
  },
  onCompanionsInput(e) {
    this.setData({ companions: e.detail.value })
  },
  onProjectInput(e) {
    this.setData({ project: e.detail.value })
  },
  onCostInput(e) {
    this.setData({ costNote: e.detail.value })
  },

  async submit() {
    if (this.data.submitting) return
    const { destination, startDate, endDate, durationText, vehicles, vehicleIndex } = this.data
    const dest = destination.trim()
    if (!dest) {
      wx.showToast({ title: '请填写出差地点', icon: 'none' })
      return
    }
    const start = new Date(`${startDate.replace(/-/g, '/')} 00:00`)
    const end = new Date(`${endDate.replace(/-/g, '/')} 00:00`)
    if (end.getTime() - start.getTime() < 0) {
      wx.showToast({ title: '结束日期需不早于开始日期', icon: 'none' })
      return
    }
    const reason = this.data.reason.trim()
    if (!reason) {
      wx.showToast({ title: '请填写出差事由', icon: 'none' })
      return
    }

    this.setData({ submitting: true })
    const app = getApp()
    const uid = util.getUserId()

    // 文本内容安全检查：地点 + 事由 + 同行 + 项目 + 费用
    const texts = [dest, reason, this.data.companions.trim(), this.data.project.trim(), this.data.costNote.trim()]
    for (const t of texts) {
      if (!t) continue
      const pass = await app.checkdata(t, 3)
      if (pass !== 1) {
        this.setData({ submitting: false })
        wx.showToast({ title: '内容含违规信息', icon: 'none' })
        return
      }
    }

    const vehicle = vehicles[vehicleIndex]

    try {
      const { error } = await supabase.from('miniapp_333_applications').insert({
        user_id: uid,
        type: 'trip',
        applicant_name: this.data.applicantName,
        dept: this.data.applicantDept,
        title: `${dest}出差`,
        reason,
        start_time: start.toISOString(),
        end_time: end.toISOString(),
        duration: durationText,
        extra: {
          destination: dest,
          vehicle,
          companions: this.data.companions.trim(),
          project: this.data.project.trim(),
          cost_note: this.data.costNote.trim(),
        },
        approver: this.data.approver,
        status: 'pending',
        flow_node: '待直属主管审批',
      })
      if (error) throw error
      wx.showToast({ title: '提交成功', icon: 'success' })
      this.setData({ reason: '', companions: '', project: '', costNote: '' })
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
    return { title: '小D协同 · 出差申请', path: '/pages/index/index' }
  },
  onShareTimeline() {
    return { title: '小D协同 · 高效考勤协同' }
  },
}))
