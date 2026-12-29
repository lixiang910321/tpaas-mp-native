function inWeCom() {
  if (typeof wx.qy?.login === 'function') return true
  try {
    return wx.getSystemInfoSync?.().environment === 'wxwork'
  } catch (e) {
    return false
  }
}

function loginCode() {
  return new Promise((resolve, reject) => {
    const fail = () => reject(new Error('无法获取企业微信身份，请重新打开小程序'))
    if (typeof wx.qy?.login !== 'function') return fail()
    const timer = setTimeout(fail, 8000)
    wx.qy.login({
      success: res => res.code ? resolve(res.code) : fail(),
      fail,
      complete: () => clearTimeout(timer)
    })
  })
}

function confirm(title, content, confirmText) {
  return new Promise(resolve => wx.showModal({
    title, content, confirmText,
    cancelText: '退出登录',
    confirmColor: '#7467ef',
    success: res => resolve(res.confirm),
    fail: () => resolve(false)
  }))
}

async function check(app, token) {
  const current = () => app.globalData.token === token
  async function verify(action) {
    const wecomLoginCode = await loginCode()
    if (!current()) return false
    const res = await app.requestWeCom(action, wecomLoginCode)
    if (typeof res?.result?.bound !== 'boolean') throw new Error('企业微信身份校验失败')
    return res.result.bound
  }

  while (current()) {
    try {
      if (await verify('status')) return current()
      if (!current()) return false
      const user = app.globalData.userInfo || {}
      const name = user.userName || user.realName || '当前账号'
      const ok = await confirm('绑定企业微信', `请将系统账号「${name}」与当前企业微信绑定，绑定后才能继续使用并接收工单通知。`, '立即绑定')
      if (!ok || !current()) break
      if (await verify('bind')) return current()
      throw new Error('绑定未完成，请重试')
    } catch (e) {
      if (!current() || !await confirm('企业微信绑定未完成', e.message || '请检查网络后重试', '重试')) break
    }
  }
  if (current()) {
    app.clearLoginInfo()
    wx.reLaunch({ url: '/pages/login/login/login' })
  }
  return false
}

// 同一次进入时，合并登录、详情跳转和页面并发请求触发的检查。
function requireBinding(app) {
  if (!inWeCom()) return Promise.resolve(true)
  const token = app.globalData.token
  if (!token) return Promise.resolve(false)
  if (app.wecomCheck?.token !== token) {
    const entry = { token, verified: false }
    entry.promise = check(app, token).then(ok => {
      entry.verified = ok
      return ok
    })
    app.wecomCheck = entry
  }
  return app.wecomCheck.promise
}

module.exports = { inWeCom, requireBinding }
