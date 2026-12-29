const DETAILS = {
  order: '/pages/tab/work-order/detail/detail',
  repair: '/pages/tab/work-order/repair-task-detail/repair-task-detail',
  maintenance: '/pages/tab/work-order/maintenance-task-detail/maintenance-task-detail'
}
const LOGIN = '/pages/login/login/login'
const WORK_ORDER_LIST = '/pages/tab/work-order/index/index'

function toId(value) {
  const id = String(value || '')
  return /^\d{1,19}$/.test(id) ? id : ''
}

function readWorkOrderLink(options = {}, kind = 'order') {
  const id = toId(options.id)
  const tenantId = toId(options.tenantId)
  const projectId = toId(options.projectId)
  return id && tenantId && projectId ? { id, tenantId, projectId, kind } : null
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
    wx.reLaunch({ url: DETAILS[link.kind || 'order'] + '?id=' + link.id + '&tenantId=' + link.tenantId + '&projectId=' + link.projectId })
    return
  }
  wx.reLaunch({ url: WORK_ORDER_LIST })
}

async function prepareDetail(page) {
  const link = page.workOrderLink
  if (!link) return true
  const app = getApp()
  if (!app.checkLogin() || link.tenantId !== String(app.globalData.currentTenant?.id)) {
    openLoginForWorkOrder(app, link)
    return false
  }
  if (link.projectId !== String(app.globalData.currentProject?.id)) {
    const result = await app.mpPostAuth('/mp/user/project/switch', { projectId: link.projectId }).catch(() => null)
    const login = result?.result
    const project = login?.userData?.projects?.find(p => String(p.id) === link.projectId)
    if (!login?.accessToken || !project) {
      page.setData({ loading: false, error: '无法打开消息所属项目' })
      return false
    }
    app.setLoginInfo({ token: login.accessToken, userInfo: login.userData })
    app.setProjectInfo(project)
    app.globalData.dictCache = {}
  }
  return true
}

module.exports = { readWorkOrderLink, openLoginForWorkOrder, openAfterLogin, prepareDetail }
