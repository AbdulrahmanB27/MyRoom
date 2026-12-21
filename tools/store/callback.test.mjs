import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { runInNewContext } from 'node:vm'

const source = readFileSync(new URL('./callback.js', import.meta.url), 'utf8')
const metadata = JSON.parse(readFileSync(new URL('./oauth-client-metadata.json', import.meta.url), 'utf8'))

function callback(pathname, search, embedded = false) {
  const actions = []
  const window = {}
  window.top = embedded ? {} : window
  runInNewContext(source, {
    window, URL, URLSearchParams,
    location: { pathname, search, replace: href => actions.push(href) },
    history: { replaceState: (_, __, path) => actions.push(path) },
  })
  return actions
}

test('provider metadata uses a public, fixed MyRoom callback', () => {
  assert.equal(metadata.client_id, 'https://abdulrahmanb27.github.io/MyRoom/oauth-client-metadata.json')
  assert.equal(metadata.token_endpoint_auth_method, 'none')
  assert.deepEqual(metadata.redirect_uris, ['https://abdulrahmanb27.github.io/MyRoom/todoist-callback/'])
})

test('callback strips search params and forwards only the code and state to the matching local port', () => {
  for (const [provider, port] of [['todoist', 13181], ['roblox', 13182]]) {
    const path = '/MyRoom/' + provider + '-callback/'
    assert.deepEqual(callback(path, '?code=one%2Btwo&state=random&redirect_uri=https://example.com&other=omit'), [
      path, 'http://127.0.0.1:' + port + '/?state=random&code=one%2Btwo',
    ])
    assert.deepEqual(callback(path, '?state=id&error=access_denied'), [path, 'http://127.0.0.1:' + port + '/?state=id&error=access_denied'])
  }
})

test('callback rejects ambiguous, embedded and out-of-scope requests', () => {
  const path = '/MyRoom/todoist-callback/'
  for (const value of ['?code=x', '?state=x', '?state=x&code=a&code=b', '?state=x&code=a&error=b']) {
    assert.deepEqual(callback(path, value), [path])
  }
  assert.deepEqual(callback(path, '?code=x&state=y', true), [path])
  assert.deepEqual(callback('/other/', '?code=x&state=y'), ['/other/'])
})
