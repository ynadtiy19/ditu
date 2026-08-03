import { injectPage, supabase, waitLogin } from '@wxshot/api'
const util = require('../../utils/util')

const DEFAULT_AVATAR = '/images/icons/user.png'

Page(injectPage()({
  data: {
    name: '同事',
    dept: '',
    position: '',
    company: '',
    shift: '标准班次 09:00-18:00',
    avatar: DEFAULT_AVATAR,
    stat: { apply: 0, pending: 0, unread: 0 },
    // 编辑弹窗
    showEdit: false,
    saving: false,
    form: { name: '', dept: '', position: '', shift: '' },
    // 常见问题弹窗
    showFaq: false,
    faqs: [],
  },

  onLoad() {},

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
    this.loadStats()
  },

  async loadProfile() {
    const uid = util.getUserId()
    if (!uid) return
    try {
      const { data } = await supabase
        .from('miniapp_333_profile')
        .select('name, avatar, company, dept, position, shift')
        .eq('user_id', uid)
        .maybeSingle()
      if (data) {
        this.setData({
          name: data.name || '同事',
          dept: data.dept || '',
          position: data.position || '',
          company: data.company || '小D协同',
          shift: data.shift || '标准班次 09:00-18:00',
          avatar: data.avatar || DEFAULT_AVATAR,
        })
      }
    } catch (e) {}
  },

  async loadStats() {
    const uid = util.getUserId()
    if (!uid) return

    try {
      const { count } = await supabase
        .from('miniapp_333_applications')
        .select('id')
        .eq('user_id', uid)
        .range(0, 0)
      this.setData({ 'stat.apply': count || 0 })
    } catch (e) {}

    try {
      const { count } = await supabase
        .from('miniapp_333_applications')
        .select('id')
        .eq('user_id', uid)
        .eq('status', 'pending')
        .range(0, 0)
      this.setData({ 'stat.pending': count || 0 })
    } catch (e) {}

    try {
      const { count } = await supabase
        .from('miniapp_333_notifications')
        .select('id')
        .eq('user_id', uid)
        .eq('is_read', false)
        .range(0, 0)
      this.setData({ 'stat.unread': count || 0 })
    } catch (e) {}
  },

  // 导航
  goApproval() {
    wx.switchTab({ url: '/pages/approval/index' })
  },
  goRules() {
    wx.navigateTo({ url: '/pages/rules/index' })
  },
  goNotice() {
    wx.navigateTo({ url: '/pages/notice/index' })
  },

  // 编辑资料弹窗
  openEdit() {
    const { name, dept, position, shift } = this.data
    this.setData({
      showEdit: true,
      form: {
        name: name === '同事' ? '' : name,
        dept,
        position,
        shift,
      },
    })
  },
  closeEdit() {
    this.setData({ showEdit: false })
  },
  onInput(e) {
    const key = e.currentTarget.dataset.k
    this.setData({ [`form.${key}`]: e.detail.value })
  },

  async saveProfile() {
    if (this.data.saving) return
    const form = this.data.form
    const name = (form.name || '').trim()
    if (!name) {
      wx.showToast({ title: '请输入姓名', icon: 'none' })
      return
    }
    this.setData({ saving: true })

    const text = [name, form.dept, form.position].filter(Boolean).join(' ')
    try {
      const pass = await getApp().checkdata(text, 3)
      if (pass !== 1) {
        wx.showToast({ title: '内容含敏感词，请修改', icon: 'none' })
        this.setData({ saving: false })
        return
      }
    } catch (e) {}

    const uid = util.getUserId()
    try {
      const { error } = await supabase.from('miniapp_333_profile').upsert({
        user_id: uid,
        name,
        dept: form.dept || null,
        position: form.position || null,
        shift: form.shift || null,
      }, { onConflict: 'user_id' })
      if (error) throw error
      this.setData({
        name,
        dept: form.dept || '',
        position: form.position || '',
        shift: form.shift || '标准班次 09:00-18:00',
        showEdit: false,
        saving: false,
      })
      wx.showToast({ title: '已保存', icon: 'success' })
    } catch (e) {
      this.setData({ saving: false })
      wx.showToast({ title: '保存失败，请重试', icon: 'none' })
    }
  },

  // 常见问题弹窗
  async openFaq() {
    this.setData({ showFaq: true })
    if (this.data.faqs.length) return
    try {
      const { data } = await supabase
        .from('miniapp_333_faq')
        .select('id, question, answer')
        .order('sort', { ascending: true })
      this.setData({ faqs: data || [] })
    } catch (e) {}
  },
  closeFaq() {
    this.setData({ showFaq: false })
  },

  // 帮助与反馈
  contact() {
    wx.showModal({
      title: '帮助与反馈',
      content: '如需帮助，可拨打客服热线 400-186-3330（工作日 9:00-18:00），或在常见问题中查看解答。',
      confirmText: '拨打电话',
      cancelText: '关闭',
      success: (res) => {
        if (res.confirm) {
          wx.makePhoneCall({ phoneNumber: '4001863330' })
        }
      },
    })
  },

  // 退出登录
  confirmLogout() {
    wx.showModal({
      title: '退出登录',
      content: '确定要退出当前账号吗？',
      confirmText: '退出',
      confirmColor: '#f5483b',
      success: (res) => {
        if (res.confirm) {
          wx.removeStorageSync('wxshot-userinfo')
          wx.redirectTo({ url: '/pages/exit/index' })
        }
      },
    })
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
