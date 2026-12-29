function confirmBinding(status) {
  return new Promise(resolve => {
    wx.showModal({
      title: '绑定企业微信',
      content: `使用账号手机号（${status.mobileHint}）匹配企业微信成员，接收工单通知。也可以稍后在个人中心绑定。`,
      confirmText: '立即绑定',
      cancelText: '暂不绑定',
      confirmColor: '#7467ef',
      success: res => resolve(res.confirm),
      fail: () => resolve(false)
    })
  })
}

async function offerBinding(app, status) {
  if (!status || status.bound || !status.mobileHint) return status
  const token = app.globalData.token
  if (!await confirmBinding(status) || !token || token !== app.globalData.token) return status
  wx.showLoading({ title: '绑定中', mask: true })
  try {
    const res = await app.mpPostAuth('/mp/user/wecom/bind')
    return res?.result || status
  } catch (e) {
    // 请求层已展示失败原因，用户仍可继续使用小程序。
    return status
  } finally {
    wx.hideLoading()
  }
}

module.exports = { offerBinding }
