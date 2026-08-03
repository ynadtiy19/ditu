import { injectPage, supabase, waitLogin } from '@wxshot/api'
const util = require('../../utils/util')

function todayStr() {
  return util.formatDate(new Date())
}

Page(injectPage()({
  data: {
    // 请假类型
    types: [],
    typeIndex: 0,
    curType: null,
    // 时间
    startDate: '',
    startTime: '09:00',
    endDate: '',
    endTime: '18:00',
    durationText: '请选择起止时间',
    // 事由 / 附件
    reason: '',
    proofPath: '',
    // 审批人
    approver: '直属主管',
    applicantName: '',
    applicantDept: '',
    submitting: false,
  },

  onLoad() {
    const today = todayStr()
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
    this.loadTypes()
    this.loadProfile()
  },

  async loadTypes() {
    try {
      const { data } = await supabase
        .from('miniapp_333_leave_types')
        .select('id, name, max_days, need_proof, remark')
        .order('sort', { ascending: true })
      const types = data || []
      this.setData({
        types,
        curType: types[this.data.typeIndex] || null,
      })
    } catch (e) {
      this.setData({ types: [], curType: null })
    }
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

  selectType(e) {
    const index = e.currentTarget.dataset.index
    const next = this.data.types[index] || null
    this.setData({
      typeIndex: index,
      curType: next,
      proofPath: next && next.need_proof ? this.data.proofPath : '',
    })
  },

  onStartDate(e) {
    this.setData({ startDate: e.detail.value })
    this.computeDuration()
  },
  onStartTime(e) {
    this.setData({ startTime: e.detail.value })
    this.computeDuration()
  },
  onEndDate(e) {
    this.setData({ endDate: e.detail.value })
    this.computeDuration()
  },
  onEndTime(e) {
    this.setData({ endTime: e.detail.value })
    this.computeDuration()
  },

  computeDuration() {
    const { startDate, startTime, endDate, endTime } = this.data
    if (!startDate || !endDate) {
      this.setData({ durationText: '请选择起止时间' })
      return
    }
    const start = new Date(`${startDate.replace(/-/g, '/')} ${startTime}`)
    const end = new Date(`${endDate.replace(/-/g, '/')} ${endTime}`)
    const diff = end.getTime() - start.getTime()
    if (diff <= 0) {
      this.setData({ durationText: '结束时间需晚于开始时间' })
      return
    }
    const totalHours = diff / 3600000
    let text = ''
    if (totalHours >= 24) {
      const days = Math.floor(totalHours / 24)
      const restHours = Math.round((totalHours - days * 24) * 10) / 10
      text = restHours > 0 ? `${days} 天 ${restHours} 小时` : `${days} 天`
    } else {
      text = `${Math.round(totalHours * 10) / 10} 小时`
    }
    this.setData({ durationText: text })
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
    const { curType, durationText, startDate, startTime, endDate, endTime } = this.data
    if (!curType) {
      wx.showToast({ title: '请选择请假类型', icon: 'none' })
      return
    }
    const start = new Date(`${startDate.replace(/-/g, '/')} ${startTime}`)
    const end = new Date(`${endDate.replace(/-/g, '/')} ${endTime}`)
    if (end.getTime() - start.getTime() <= 0) {
      wx.showToast({ title: '结束时间需晚于开始时间', icon: 'none' })
      return
    }
    const reason = this.data.reason.trim()
    if (!reason) {
      wx.showToast({ title: '请填写请假事由', icon: 'none' })
      return
    }
    if (curType.need_proof && !this.data.proofPath) {
      wx.showToast({ title: '该类型需上传证明材料', icon: 'none' })
      return
    }

    this.setData({ submitting: true })
    const app = getApp()
    const uid = util.getUserId()

    // 事由内容安全检查
    const pass = await app.checkdata(reason, 3)
    if (pass !== 1) {
      this.setData({ submitting: false })
      wx.showToast({ title: '事由含违规内容', icon: 'none' })
      return
    }

    // 证明材料图片检查
    let proofUrl = ''
    if (this.data.proofPath) {
      const checked = await app.checkimage(this.data.proofPath)
      if (!checked) {
        this.setData({ submitting: false })
        return
      }
      proofUrl = checked.url
    }

    try {
      const { error } = await supabase.from('miniapp_333_applications').insert({
        user_id: uid,
        type: 'leave',
        applicant_name: this.data.applicantName,
        dept: this.data.applicantDept,
        title: `${curType.name}申请`,
        reason,
        start_time: start.toISOString(),
        end_time: end.toISOString(),
        duration: durationText,
        extra: { leave_type: curType.name, leave_type_id: curType.id },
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
    return { title: '小D协同 · 请假申请', path: '/pages/index/index' }
  },
  onShareTimeline() {
    return { title: '小D协同 · 高效考勤协同' }
  },
}))
