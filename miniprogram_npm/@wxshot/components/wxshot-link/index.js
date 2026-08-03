import { adManager } from '@wxshot/api'

Component({
  properties: {
  },
  data: {
    link: [],
    top: {},
  },
  pageLifetimes: {
    show: function () {
      adManager.onDataReady(() => {
        this.setData({
          link: adManager.link,
          top: adManager.top
        })
      })
    },
  },
  methods: {
    gotopLink: function () {
      wx.vibrateShort()
      wx.openEmbeddedMiniProgram({
        appId: this.data.top.appId,
        path: this.data.top.linkPage
      });
    },
    goLink: function (e) {
      let index = e.currentTarget.id
      wx.vibrateShort()
      wx.openEmbeddedMiniProgram({
        appId: this.data.link[index].appId,
        path: this.data.link[index].linkPage
      });
    },
  }
})  
