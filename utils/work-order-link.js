const DETAIL = '/pages/tab/work-order/detail/detail'
const LOGIN = '/pages/login/login/login'
const WORK_ORDER_LIST = '/pages/tab/work-order/index/index'

function toId(value) {
  const id = String(value || '')
  return /^\d{1,19}$/.test(id) ? id : ''
}

function readWorkOrderLink(options = {}) {
  const id = toId(options.id)
  const tenantId = toId(options.tenantId)
  const projectId = toId(options.projectId)
  return id && tenantId && projectId ? { id, tenantId, projectId } : null
}

function openLoginForWorkOrder(app, link) {
  app.globalData.pendingWorkOrderLink = link
  app.clearLoginInfo()
  wx.reLaunch({ url: LOGIN })
}

function openAfterLogin(app) {
  const link = app.globalData.pendingWorkOrderLink
  app.globalData.pendingWorkOrderLink = null
  const tenantId = app.globalData.currentTenant?.id
  const projectId = app.globalData.currentProject?.id
  if (link && link.tenantId === String(tenantId) && link.projectId === String(projectId)) {
    wx.reLaunch({ url: DETAIL + '?id=' + link.id + '&tenantId=' + link.tenantId + '&projectId=' + link.projectId })
    return
  }
  wx.reLaunch({ url: WORK_ORDER_LIST })
}

function getWeComLoginCode() {
  if (typeof wx.qy?.login !== 'function') return Promise.resolve('')
  return new Promise(resolve => {
    const timeout = setTimeout(() => resolve(''), 3000)
    const finish = code => {
      clearTimeout(timeout)
      resolve(code || '')
    }
    try {
      wx.qy.login({
        success: res => finish(res.code),
        fail: () => finish('')
      })
    } catch (e) {
      finish('')
    }
  })
}

module.exports = { readWorkOrderLink, openLoginForWorkOrder, openAfterLogin, getWeComLoginCode }
