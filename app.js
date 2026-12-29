// 引入网络请求工具
const request = require('./utils/request.js')
const { requireBinding, inWeCom } = require('./utils/wecom-binding.js')

function protectedRequest(send) {
  return async (...args) => {
    const app = getApp()
    if (inWeCom() && app.globalData.token && !await requireBinding(app)) {
      throw new Error('企业微信身份尚未绑定')
    }
    return send(...args)
  }
}

App({
  globalData: {
    token: '',
    userInfo: null,
    currentProject: null,
    currentTenant: null,
    employeeId: null,
    laborersId: null,
    projectId: null,
    dictCache: {} // 字典缓存 { dictCode: [items] }
  },

  onLaunch() {
    // 恢复本地登录态（token 由后端签发：remember=1 有效 7 天，否则 3 小时）
    const token = wx.getStorageSync('tpaas_mp_access_token')
    if (!token) return
    // 过期 token 直接清掉，避免带着无效态进入业务页
    if (request.isAccessTokenExpired && request.isAccessTokenExpired(token)) {
      this.clearLoginInfo()
      return
    }
    this.globalData.token = token
    this.globalData.userInfo = wx.getStorageSync('tpaas_mp_user_info')
    this.globalData.currentProject = wx.getStorageSync('tpaas_mp_project')
    this.globalData.currentTenant = wx.getStorageSync('tpaas_mp_tenant')
    const userInfo = this.globalData.userInfo
    this.globalData.employeeId = userInfo?.employeeId ? String(userInfo.employeeId) : null
    this.globalData.laborersId = userInfo?.laborersId ? String(userInfo.laborersId) : null
    if (this.globalData.currentProject && this.globalData.currentProject.id != null) {
      this.globalData.projectId = this.globalData.currentProject.id
    }
  },

  onShow() {
    if (!inWeCom() || !this.globalData.token) return
    if (this.wecomCheck?.verified) this.wecomCheck = null
    if (getCurrentPages().length) requireBinding(this)
  },

  requestWeCom(action, wecomLoginCode) {
    return request.mpPostAuth('/mp/user/wecom/' + action, { wecomLoginCode }, { silent: true })
  },

  // ========== 全局网络请求方法（所有页面可直接调用 getApp().xxx） ==========
  
  // GET 请求（带认证）
  mpGetAuth: protectedRequest(request.mpGetAuth),
  
  // GET 请求（无认证）
  mpGet: request.mpGet,
  
  // POST 请求（带认证）
  mpPostAuth: protectedRequest(request.mpPostAuth),
  
  // POST 请求（无认证）
  mpPost: request.mpPost,
  
  // PUT 请求（带认证）
  mpPutAuth: protectedRequest(request.mpPutAuth),
  
  // 上传文件
  mpUploadFile: protectedRequest(request.mpUploadFile),
  
  // 下载文件
  mpDownloadFile: protectedRequest(request.mpDownloadFile),

  // 全局方法 - 检查登录
  checkLogin() {
    return !!this.globalData.token
  },

  // 全局方法 - 获取用户信息
  getUserInfo() {
    return this.globalData.userInfo
  },

  // 全局方法 - 设置登录信息
  setLoginInfo(data) {
    this.globalData.token = data.token
    this.globalData.userInfo = data.userInfo
    // 从 userInfo 中提取 employeeId
    this.globalData.employeeId = data.userInfo?.employeeId ? String(data.userInfo.employeeId) : null
    wx.setStorageSync('tpaas_mp_access_token', data.token)
    wx.setStorageSync('tpaas_mp_user_info', data.userInfo)
  },

  // 全局方法 - 设置项目信息
  setProjectInfo(project) {
    this.globalData.currentProject = project
    this.globalData.projectId = project.id
    wx.setStorageSync('tpaas_mp_project', project)
  },

  // 全局方法 - 设置租户信息
  setTenantInfo(tenant) {
    this.globalData.currentTenant = tenant
    wx.setStorageSync('tpaas_mp_tenant', tenant)
  },

  // 全局方法 - 清除登录信息
  clearLoginInfo() {
    this.wecomCheck = null
    this.globalData.token = ''
    this.globalData.userInfo = null
    this.globalData.currentProject = null
    this.globalData.currentTenant = null
    this.globalData.employeeId = null
    this.globalData.laborersId = null
    this.globalData.projectId = null
    wx.removeStorageSync('tpaas_mp_access_token')
    wx.removeStorageSync('tpaas_mp_user_info')
    wx.removeStorageSync('tpaas_mp_project')
    wx.removeStorageSync('tpaas_mp_tenant')
  },

  // 全局方法 - 获取字典（带缓存）
  async getDict(dictCode) {
    // 先从缓存取
    if (this.globalData.dictCache[dictCode]) {
      return this.globalData.dictCache[dictCode]
    }

    // 缓存没有，请求所有字典
    try {
      const res = await this.mpGetAuth('/mp/sys/Dict/all')
      if (res && res.isSuccess && res.result) {
        // 缓存所有字典
        const allDicts = res.result
        for (const key in allDicts) {
          this.globalData.dictCache[key] = allDicts[key]
        }
        // 返回需要的字典
        return this.globalData.dictCache[dictCode] || []
      }
      return []
    } catch (e) {
      console.error(`获取字典${dictCode}失败`, e)
      return []
    }
  },

  // 全局方法 - 预加载字典
  async preloadDicts(dictCodes) {
    const promises = dictCodes.map(code => this.getDict(code))
    return Promise.all(promises)
  },

  // 全局方法 - 根据字典和ID获取值
  getDictLabel(dictCode, id) {
    const dict = this.globalData.dictCache[dictCode]
    if (!dict || !Array.isArray(dict)) return ''
    
    const item = dict.find(item => item.id == id)
    return item ? (item.value || item.desc || '') : ''
  }
})
