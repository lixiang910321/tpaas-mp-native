const { offerBinding } = require('../../../../utils/wecom-binding.js')

Page({
  data: {
    userInfo: null,
    currentProject: null,
    currentTenant: null,
    wecom: null,
    binding: false,
    statusError: false
  },

  onShow() {
    // 每次显示时刷新，切换项目后能立即看到变化
    this._loadInfo()
    this.loadBinding()
  },

  async loadBinding() {
    const app = getApp()
    const token = app.globalData.token
    if (!token || this.data.binding) return
    this.setData({ statusError: false, wecom: null })
    try {
      const res = await app.mpGetAuth('/mp/user/wecom/status')
      if (app.globalData.token === token) this.setData({ wecom: res?.result || null })
    } catch (e) {
      if (app.globalData.token === token) this.setData({ statusError: true })
    }
  },

  async onWecom() {
    if (this.data.statusError) return this.loadBinding()
    const status = this.data.wecom
    if (!status || status.bound || this.data.binding) return
    if (!status.mobileHint) {
      wx.showModal({ title: '缺少手机号', content: '请联系管理员补充账号手机号后再绑定。', showCancel: false })
      return
    }
    this.setData({ binding: true })
    try {
      const result = await offerBinding(getApp(), status)
      this.setData({ wecom: result })
      if (result?.bound) wx.showToast({ title: '绑定成功' })
    } finally {
      this.setData({ binding: false })
    }
  },

  _loadInfo() {
    const app = getApp()
    const userInfo = app.globalData.userInfo
    const currentProject = app.globalData.currentProject
    const currentTenant = app.globalData.currentTenant
    this.setData({ userInfo, currentProject, currentTenant })
  },

  // 切换项目
  onSwitchProject() {
    wx.navigateTo({ url: '/pages/login/switch-project/switch-project' })
  },

  // 我的任务
  onMyTasks() {
    wx.navigateTo({ url: '/pages/tab/mine/my-tasks/my-tasks' })
  },

  // 退出登录
  onLogout() {
    wx.showModal({
      title: '退出登录',
      content: '确定要退出登录吗？',
      confirmText: '退出',
      confirmColor: '#ff4d4f',
      success: (res) => {
        if (res.confirm) {
          const app = getApp()
          app.clearLoginInfo()
          wx.reLaunch({ url: '/pages/login/login/login' })
        }
      }
    })
  }
})

