import { injectPage, supabase, waitLogin } from '@wxshot/api'
const util = require('../../utils/util')

const MAKEUP_TYPES = [
  { key: 'on', name: '上班卡', defaultTime: '09:00' },
  { key: 'off', name: '下班卡', defaultTime: '18:00' },
  { key: 'field', name: '外勤卡', defaultTime: '14:00' },
]

Page(injectPage()({
  data: {
    // 补卡日期与类型
    makeupDate: '',
    types: MAKEUP_TYPES,
    typeIndex: 0,
    // 补卡时间
    makeupTime: '09:00',
    // 原因 / 证明
    reason: '',
    proofPath: '',
    // 审批人
    approver: '直属主管',
    applicantName: '',
    applicantDept: '',
    submitting: false,
  },

  onLoad() {
    this.setData({
      makeupDate: util.formatDate(new Date()),
      makeupTime: MAKEUP_TYPES[0].defaultTime,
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

  onMakeupDate(e) {
    this.setData({ makeupDate: e.detail.value })
  },
  onMakeupTime(e) {
    this.setData({ makeupTime: e.detail.value })
  },

  selectType(e) {
    const index = e.currentTarget.dataset.index
    this.setData({
      typeIndex: index,
      makeupTime: this.data.types[index].defaultTime,
    })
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
    const { makeupDate, makeupTime, types, typeIndex } = this.data
    if (!makeupDate) {
      wx.showToast({ title: '请选择补卡日期', icon: 'none' })
      return
    }
    const reason = this.data.reason.trim()
    if (!reason) {
      wx.showToast({ title: '请填写补卡原因', icon: 'none' })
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

    const curType = types[typeIndex]
    const makeupAt = new Date(`${makeupDate.replace(/-/g, '/')} ${makeupTime}`)

    try {
      const { error } = await supabase.from('miniapp_333_applications').insert({
        user_id: uid,
        type: 'makeup',
        applicant_name: this.data.applicantName,
        dept: this.data.applicantDept,
        title: `${curType.name}补卡`,
        reason,
        start_time: makeupAt.toISOString(),
        end_time: makeupAt.toISOString(),
        duration: `${makeupDate} ${makeupTime}`,
        extra: {
          makeup_type: curType.name,
          makeup_type_key: curType.key,
          makeup_date: makeupDate,
          makeup_time: makeupTime,
        },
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
    return { title: '小D协同 · 补卡申请', path: '/pages/index/index' }
  },
  onShareTimeline() {
    return { title: '小D协同 · 高效考勤协同' }
  },
}))
