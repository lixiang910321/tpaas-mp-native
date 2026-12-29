const assert = require('node:assert/strict')
const { test } = require('node:test')
const { requireBinding } = require('../utils/wecom-binding')
const { readWorkOrderLink, prepareDetail, openAfterLogin } = require('../utils/work-order-link')
const { pages } = require('../app.json')

function setup(bound, accept) {
  const calls = []
  const dialogs = []
  let seq = 0
  global.wx = {
    qy: { login({ success, complete }) { success({ code: 'code' + ++seq }); complete() } },
    showModal(opts) { dialogs.push(opts); opts.success({ confirm: accept }) },
    reLaunch({ url }) { calls.push(url) }
  }
  const app = {
    globalData: { token: 'login' },
    clearLoginInfo() { this.globalData.token = '' },
    async requestWeCom(action, code) {
      calls.push([action, code])
      return { result: { bound: bound || action === 'bind' } }
    }
  }
  return { app, calls, dialogs }
}

test('enterprise login requires confirmation and a fresh code, sharing concurrent checks', async () => {
  const { app, calls, dialogs } = setup(false, true)
  assert.deepEqual(await Promise.all([requireBinding(app), requireBinding(app)]), [true, true])
  assert.equal(dialogs.length, 1)
  assert.equal(dialogs[0].confirmText, '立即绑定')
  assert.equal(dialogs[0].cancelText, '退出登录')
  assert.deepEqual(calls, [['status', 'code1'], ['bind', 'code2']])
})

test('declining binding logs out without entering the app', async () => {
  const { app, calls } = setup(false, false)
  assert.equal(await requireBinding(app), false)
  assert.equal(app.globalData.token, '')
  assert.deepEqual(calls, [['status', 'code1'], '/pages/login/login/login'])
})

test('existing binding needs no confirmation', async () => {
  const { app, calls, dialogs } = setup(true, false)
  assert.equal(await requireBinding(app), true)
  assert.equal(dialogs.length, 0)
  assert.deepEqual(calls, [['status', 'code1']])
})

test('normal WeChat does not query or offer binding', async () => {
  const { app, calls } = setup(false, false)
  global.wx = {}
  assert.equal(await requireBinding(app), true)
  assert.deepEqual(calls, [])
})

test('failure never proceeds without binding', async () => {
  const { app, dialogs } = setup(false, false)
  app.requestWeCom = async () => { throw Error('账号冲突') }
  assert.equal(await requireBinding(app), false)
  assert.equal(dialogs[0].confirmText, '重试')
  assert.equal(dialogs[0].cancelText, '退出登录')
  assert.equal(app.globalData.token, '')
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
