import { adManager } from '@wxshot/api'

Component({
  data: {
    link: [],
    kfWx: 'e5824e',
  },

  pageLifetimes: {
    show() {
      adManager.onDataReady(() => {
        let kfWx = this.data.kfWx
        if(adManager?.kfWx){
          kfWx = adManager.kfWx
        }
        this.setData({ 
          link: adManager.link,
          kfWx: kfWx
         });
      });
    }
  },

  methods: {
    // 点击跳转小程序
    onTapApp(e) {
      const { appId, linkPage } = e.currentTarget.dataset;
      wx.vibrateShort();
      wx.openEmbeddedMiniProgram({
        appId: appId,
        path: linkPage,
      });
    },
	    // 点击联系作者
    onTapKf() {
      this.setData({ showKfModal: true });
    },

    // 关闭弹窗
    onCloseKf() {
      this.setData({ showKfModal: false, copyTip: false });
    },

    // 复制微信号
    onCopyKf() {
      wx.setClipboardData({
        data: this.data.kfWx,
        success: () => {
          this.setData({ copyTip: true });
          setTimeout(() => {
            this.setData({ copyTip: false });
          }, 1500);
        }
      });
    },
    // 弹窗蒙层点击（关闭）
    onMaskTap() {
      this.setData({ showKfModal: false, copyTip: false });
    }
  }
});
