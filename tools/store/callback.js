// No analytics, external scripts, credentials or provider API calls on this page.
// The desktop listener checks the random state and exchanges the code using PKCE.
{
  const destinations = new Map([
    ['/MyRoom/todoist-callback/', 'http://127.0.0.1:13181/'],
    ['/MyRoom/roblox-callback/', 'http://127.0.0.1:13182/'],
  ])
  const target = destinations.get(location.pathname)
  const params = new URLSearchParams(location.search)
  history.replaceState(null, '', location.pathname)
  const exactlyOne = field => {
    const values = params.getAll(field)
    return values.length === 1 && values[0] && values[0].length <= 4096 ? values[0] : null
  }
  const state = exactlyOne('state')
  const code = exactlyOne('code')
  const error = exactlyOne('error')
  if (window.top === window && target && state && (code || error) && !(params.has('code') && params.has('error'))) {
    const url = new URL(target)
    url.searchParams.set('state', state)
    if (code) url.searchParams.set('code', code)
    else url.searchParams.set('error', 'access_denied')
    location.replace(url.href)
  }
}
