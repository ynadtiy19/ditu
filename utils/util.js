// 公共工具函数

// 补零
function pad(n) {
  return n < 10 ? '0' + n : '' + n
}

// 格式化日期 YYYY-MM-DD
function formatDate(date = new Date()) {
  const d = typeof date === 'string' ? new Date(date.replace(/-/g, '/')) : date
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

// 格式化时间 HH:mm
function formatTime(date = new Date()) {
  const d = typeof date === 'string' ? new Date(date.replace(/-/g, '/')) : date
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`
}

// 格式化日期时间 YYYY-MM-DD HH:mm
function formatDateTime(date = new Date()) {
  return `${formatDate(date)} ${formatTime(date)}`
}

// 当前用户 ID（对应 JWT sub）
function getUserId() {
  const info = wx.getStorageSync('wxshot-userinfo')
  return info && info.id != null ? String(info.id) : ''
}

module.exports = {
  pad,
  formatDate,
  formatTime,
  formatDateTime,
  getUserId,
}
