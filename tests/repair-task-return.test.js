const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const path = require('node:path')
const { test } = require('node:test')
const vm = require('node:vm')

const source = readFileSync(path.join(__dirname,
  '../pages/tab/work-order/repair-task-detail/repair-task-detail.js'), 'utf8')

function setup(post = async () => ({ isSuccess: 1 })) {
  const calls = { posts: [], toasts: [], navigation: [], hidden: 0 }
  const app = {
    globalData: { employeeId: '402' },
    async mpPostAuth(url, body) {
      calls.posts.push({ url, body })
      return post(url, body)
    }
  }
  let page
  vm.runInNewContext(source, {
    require: require('node:module').createRequire(path.resolve(__dirname, '../pages/tab/work-order/repair-task-detail/repair-task-detail.js')),
    Page(value) { page = value },
    getApp: () => app,
    wx: {
      showToast: value => calls.toasts.push(value),
      showLoading() {},
      hideLoading() { calls.hidden += 1 },
      switchTab: value => calls.navigation.push(value)
    }
  })
  page.data = JSON.parse(JSON.stringify(page.data))
  page.setData = values => {
    Object.entries(values).forEach(([key, value]) => {
      const keys = key.split('.')
      const last = keys.pop()
      const target = keys.reduce((current, name) => current[name], page.data)
      target[last] = value
    })
  }
  page.setData({ taskId: '9223372036854775806', task: { canUnableRepair: true, status: 30 } })
  return { page, app, calls }
}

test('opening and cancelling requires permission and preserves the task', () => {
  const { page, calls } = setup()
  page.onUnableRepair()
  assert.equal(page.data.showReturnDialog, true)
  page.onReturnReasonInput({ detail: { value: 'No parts' } })
  page.onCancelReturn()
  assert.equal(page.data.showReturnDialog, false)
  assert.equal(page.data.task.status, 30)
  assert.equal(calls.posts.length, 0)
  page.data.task.canUnableRepair = false
  page.onUnableRepair()
  assert.equal(page.data.showReturnDialog, false)
})

test('blank or overlong reasons never submit', async () => {
  const { page, calls } = setup()
  for (const reason of ['', '   ', 'x'.repeat(501)]) {
    page.setData({ returnReason: reason })
    await page.onSubmitReturn()
  }
  assert.equal(calls.posts.length, 0)
  assert.equal(calls.toasts.length, 3)
})

test('submission trims the reason, keeps snowflake ids as strings and refreshes the list', async () => {
  const { page, app, calls } = setup()
  page.onUnableRepair()
  page.onReturnReasonInput({ detail: { value: '  No parts  ' } })
  await page.onSubmitReturn()
  assert.equal(calls.posts[0].url, '/mp/repairTask/unableRepair')
  assert.equal(calls.posts[0].body.repairTaskId, '9223372036854775806')
  assert.equal(calls.posts[0].body.returnReason, 'No parts')
  assert.equal(app.globalData.workOrderListNeedsRefresh, true)
  assert.equal(calls.navigation[0].url, '/pages/tab/work-order/index/index')
  assert.equal(page.data.showReturnDialog, false)
  assert.equal(page.data.task.canUnableRepair, false)
  assert.equal(page.data.returning, false)
  assert.equal(calls.hidden, 1)
})

test('repeated taps and cancellation while submitting cannot start another request', async () => {
  let resolvePost
  const { page, calls } = setup(() => new Promise(resolve => { resolvePost = resolve }))
  page.onUnableRepair()
  page.setData({ returnReason: 'No parts' })
  const pending = page.onSubmitReturn()
  await page.onSubmitReturn()
  page.onCancelReturn()
  assert.equal(calls.posts.length, 1)
  assert.equal(page.data.showReturnDialog, true)
  resolvePost({ isSuccess: 1 })
  await pending
  assert.equal(page.data.returning, false)
})

test('API and network failures preserve the reason for retry', async () => {
  for (const post of [async () => ({ isSuccess: 0, errorMsg: 'State changed' }),
    async () => { throw new Error('Connection failed') }]) {
    const { page, calls } = setup(post)
    page.onUnableRepair()
    page.setData({ returnReason: 'No parts' })
    await page.onSubmitReturn()
    assert.equal(page.data.showReturnDialog, true)
    assert.equal(page.data.returnReason, 'No parts')
    assert.equal(page.data.returning, false)
    assert.equal(calls.navigation.length, 0)
    assert.equal(calls.hidden, 1)
  }
})

test('detail loading carries server permission and current employee into page state', async () => {
  const { page, app } = setup()
  app.mpGetAuth = async () => ({ isSuccess: 1, result: {
    status: 30, canUnableRepair: true, confirmEmployeeId: '402', completionPhotoUrls: '["photo.jpg"]'
  } })
  await page.loadDetail()
  assert.equal(page.data.error, '')
  assert.equal(page.data.loading, false)
  assert.equal(page.data.task.canUnableRepair, true)
  assert.equal(page.data.isConfirmEmployee, true)
  assert.equal(page.data.task.completionPhotoUrls[0], 'photo.jpg')
})

test('applied and later tasks cannot open or submit unable repair with stale server permission', async () => {
  for (const status of [40, 50, 60]) {
    const { page, calls } = setup()
    page.setData({ task: { status, canUnableRepair: true }, returnReason: 'No parts' })
    page.onUnableRepair()
    await page.onSubmitReturn()
    assert.equal(page.data.showReturnDialog, false)
    assert.equal(calls.posts.length, 0)
  }
})

test('detail reload hides unable repair after application even with stale permission', async () => {
  const { page, app } = setup()
  app.mpGetAuth = async () => ({ isSuccess: 1, result: { status: 40, canUnableRepair: true } })
  await page.loadDetail()
  assert.equal(page.data.task.canUnableRepair, false)
})
