Page({
  data: {
    linkList: []
  },

  onLoad() {
    const linkList = wx.getStorageSync('wxshot-linkdata') || []
    this.setData({ linkList })
  },

  exit() {
    wx.exitMiniProgram()
  },

  onTapLink(e) {
    const { appId, linkPage } = e.currentTarget.dataset
    wx.vibrateShort()
    wx.openEmbeddedMiniProgram({
      appId,
      path: linkPage
    })
  }
})
