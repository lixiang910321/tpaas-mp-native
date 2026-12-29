const assert = require('node:assert/strict')
const { test } = require('node:test')
const { offerBinding } = require('../utils/wecom-binding')
const { readWorkOrderLink, prepareDetail, openAfterLogin } = require('../utils/work-order-link')
const { pages } = require('../app.json')

test('skip, already bound and missing phone do not submit', async () => {
  const app = { globalData: { token: 'login' } }
  let prompts = 0
  global.wx = {
    showModal(options) {
      prompts++
      options.success({ confirm: false })
    }
  }
  for (const status of [null, { bound: true }, { bound: false }, { bound: false, mobileHint: '尾号 0000' }]) {
    assert.equal(await offerBinding(app, status), status)
  }
  assert.equal(prompts, 1)
})

test('personal center fetches state and binds only the current user', async () => {
  let page
  global.Page = value => { page = value }
  require('../pages/tab/mine/index/index')
  page.setData = fields => Object.assign(page.data, fields)
  let count = 0
  const app = {
    globalData: { token: 'login' },
    mpGetAuth: async path => {
      assert.equal(path, '/mp/user/wecom/status')
      return { result: { bound: false, mobileHint: '尾号 0000' } }
    },
    mpPostAuth: async (path, payload) => {
      assert.equal(path, '/mp/user/wecom/bind')
      assert.equal(payload, undefined)
      count++
      return { result: { bound: true } }
    }
  }
  global.getApp = () => app
  global.wx = {
    showModal: options => options.success({ confirm: true }),
    showLoading() {}, hideLoading() {}, showToast() {}
  }
  await page.loadBinding()
  await page.onWecom()
  await page.onWecom()
  assert.equal(count, 1)
  assert.equal(page.data.wecom.bound, true)
})

for (const [kind, detail] of Object.entries({order:'detail', repair:'repair-task-detail', maintenance:'maintenance-task-detail'})) {
  test(kind + ' opens original page after login', async () => {
    const options = { id: '9110000000000000001', tenantId: '9100000000000000001', projectId: '9180000000000000001' }
    const page = { workOrderLink: readWorkOrderLink(options, kind) }
    let url
    const app = { globalData: {}, checkLogin: () => false, clearLoginInfo() {} }
    global.wx = { reLaunch: v => { url = v.url } }
    global.getApp = () => app
    assert.equal(await prepareDetail(page), false)
    assert.equal(url, '/pages/login/login/login')
    app.globalData.currentTenant = { id: options.tenantId }
    app.globalData.currentProject = { id: options.projectId }
    openAfterLogin(app)
    const path = 'pages/tab/work-order/' + detail + '/' + detail
    assert.ok(pages.includes(path))
    assert.equal(url, '/' + path + '?id=' + options.id + '&tenantId=' + options.tenantId + '&projectId=' + options.projectId)
    assert.equal(app.globalData.pendingWorkOrderLink, null)
  })
}
