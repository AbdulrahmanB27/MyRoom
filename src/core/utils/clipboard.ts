/**
 * Copy text to the clipboard on every origin the app runs on. The async
 * Clipboard API exists only in secure contexts (https:// and localhost);
 * a phone opening the companion over the Wi-Fi at http://192.168.x.x
 * has none, so fall back to the old select-and-execCommand path there.
 * Resolves to whether anything was copied.
 */
export async function copyText(text: string): Promise<boolean> {
  if (navigator.clipboard) {
    try {
      await navigator.clipboard.writeText(text)
      return true
    } catch {
      // Permission denied or page not focused: try the fallback.
    }
  }
  const scratch = document.createElement('textarea')
  scratch.value = text
  scratch.setAttribute('readonly', '')
  scratch.style.position = 'fixed'
  scratch.style.opacity = '0'
  document.body.append(scratch)
  scratch.select()
  try {
    return document.execCommand('copy')
  } catch {
    return false
  } finally {
    scratch.remove()
  }
}
