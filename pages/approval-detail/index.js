import { injectPage, supabase, waitLogin } from '@wxshot/api'
const util = require('../../utils/util')

const TYPE_META = {
  leave: { name: '请假申请', icon: '/images/icons/leave.png' },
  overtime: { name: '加班报备', icon: '/images/icons/overtime.png' },
  trip: { name: '出差申请', icon: '/images/icons/business-trip.png' },
  makeup: { name: '补卡申请', icon: '/images/icons/makeup-card.png' },
}

const STATUS_META = {
  pending: { name: '待审批', cls: 'tag--warning' },
  approved: { name: '已通过', cls: 'tag--success' },
  rejected: { name: '已驳回', cls: 'tag--danger' },
}

// extra 字段中文标签
const EXTRA_LABELS = {
  leave_type: '请假类型',
  compensation: '补偿方式',
  time_range: '加班时段',
  destination: '出差地点',
  vehicle: '交通方式',
  companions: '同行人员',
  project: '关联项目',
  cost_note: '费用说明',
  makeup_type: '补卡类型',
  makeup_date: '补卡日期',
  makeup_time: '补卡时间',
}
// 不直接展示的内部字段
const EXTRA_HIDDEN = ['leave_type_id', 'makeup_type_key', 'ot_date']

function fmtRange(start, end) {
  if (!start) return ''
  const s = util.formatDateTime(start)
  if (!end || end === start) return s
  return `${s} 至 ${util.formatDateTime(end)}`
}

Page(injectPage()({
  data: {
    id: '',
    loaded: false,
    detail: null,
    extraRows: [],
    flow: [],
    acting: false,
  },

  onLoad(options) {
    this.setData({ id: options.id || '' })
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
    this.loadDetail()
  },

  async loadDetail() {
    if (!this.data.id) {
      this.setData({ loaded: true, detail: null })
      return
    }
    try {
      const { data } = await supabase
        .from('miniapp_333_applications')
        .select('*')
        .eq('id', this.data.id)
        .maybeSingle()
      if (!data) {
        this.setData({ loaded: true, detail: null })
        return
      }
      const tm = TYPE_META[data.type] || { name: '申请', icon: '/images/icons/document.png' }
      const sm = STATUS_META[data.status] || { name: data.status, cls: 'tag--info' }

      // extra 键值展开
      const extraRows = []
      const extra = data.extra || {}
      Object.keys(extra).forEach((k) => {
        if (EXTRA_HIDDEN.indexOf(k) >= 0) return
        const val = extra[k]
        if (val === '' || val == null) return
        extraRows.push({ label: EXTRA_LABELS[k] || k, value: String(val) })
      })

      // 审批流节点
      const flow = [
        {
          name: data.applicant_name || '申请人',
          role: data.dept || '本人发起',
          tagName: '发起',
          tagCls: 'tag--info',
          done: true,
        },
        {
          name: data.approver || '审批人',
          role: '审批人',
          tagName: sm.name,
          tagCls: sm.cls,
          done: data.status !== 'pending',
        },
      ]

      this.setData({
        loaded: true,
        detail: {
          id: data.id,
          typeName: tm.name,
          typeIcon: tm.icon,
          statusName: sm.name,
          statusCls: sm.cls,
          status: data.status,
          title: data.title || tm.name,
          applicant: data.applicant_name || '本人',
          dept: data.dept || '',
          rangeText: fmtRange(data.start_time, data.end_time),
          durationText: data.duration || '',
          reason: data.reason || '',
          attachment: data.attachment_url || '',
          flowNode: data.flow_node || '',
          createdText: util.formatDateTime(data.created_at),
        },
        extraRows,
        flow,
      })
    } catch (e) {
      this.setData({ loaded: true, detail: null })
    }
  },

  previewImage() {
    const url = this.data.detail && this.data.detail.attachment
    if (url) wx.previewImage({ urls: [url] })
  },

  approve() {
    this.updateStatus('approved', '已同意')
  },
  reject() {
    this.updateStatus('rejected', '已驳回')
  },
  transfer() {
    wx.showToast({ title: '已转交上级审批', icon: 'none' })
  },

  async updateStatus(status, tip) {
    if (this.data.acting) return
    this.setData({ acting: true })
    try {
      const flowNode = status === 'approved' ? '审批通过' : '审批驳回'
      const { error } = await supabase
        .from('miniapp_333_applications')
        .update({ status, flow_node: flowNode })
        .eq('id', this.data.id)
      if (error) throw error
      wx.showToast({ title: tip, icon: 'success' })
      this.loadDetail()
    } catch (e) {
      wx.showToast({ title: '操作失败，请重试', icon: 'none' })
    } finally {
      this.setData({ acting: false })
    }
  },

  noop() {},

  onShareAppMessage() {
    return { title: '小D协同 · 审批详情', path: '/pages/index/index' }
  },
  onShareTimeline() {
    return { title: '小D协同 · 高效考勤协同' }
  },
}))
