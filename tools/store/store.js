const filters = document.querySelector('.filters')
const buttons = filters.querySelectorAll('button')
const search = filters.querySelector('input')
const cards = document.querySelectorAll('article')
let filter = 'all'

function update() {
  const words = search.value.toLowerCase().trim().split(/\s+/)
  let found = 0
  for (const card of cards) {
    const detail = card.textContent.toLowerCase()
    card.hidden = (filter !== 'all' && filter !== card.dataset.kind) || !words.every(word => detail.includes(word))
    if (!card.hidden) found++
  }
  document.querySelector('#empty').hidden = found !== 0
}

for (const button of buttons) {
  button.addEventListener('click', () => {
    filter = button.dataset.filter
    for (const option of buttons) option.setAttribute('aria-pressed', String(option === button))
    update()
  })
}
search.addEventListener('input', update)
filters.hidden = false
update()
