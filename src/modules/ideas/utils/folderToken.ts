/**
 * '#Folder name' in a line typed into a capture field: the folder it names
 * and the line without it. Only an existing folder's name counts — in any
 * case, the longest that fits — after a space or at the start, and followed
 * by a space, a closing mark ('#home.') or the end, so '#3' or a '#' inside
 * a word stays as typed. A line that would be left with nothing but the
 * token keeps its text and files nothing.
 */
export function splitFolderToken(text: string, folders: { id: string; name: string }[]): { text: string; folderId?: string } {
  const line = text.trim()
  const named = folders
    .map((folder) => ({ id: folder.id, name: folder.name.trim() }))
    .filter((folder) => folder.name)
    .sort((a, b) => b.name.length - a.name.length)
  for (let at = line.indexOf('#'); at !== -1; at = line.indexOf('#', at + 1)) {
    if (at > 0 && !/\s/.test(line[at - 1])) continue
    for (const folder of named) {
      // Compared on the line's own characters, so a letter that lowercases longer ('İ') shifts nothing.
      const end = at + 1 + folder.name.length
      if (line.slice(at + 1, end).toLocaleLowerCase() !== folder.name.toLocaleLowerCase()) continue
      if (end < line.length && !/[\s.,;:!?)]/.test(line[end])) continue
      const before = line.slice(0, at).trimEnd()
      const after = line.slice(end).trimStart()
      const rest = before && after ? `${before}${/^[.,;:!?)]/.test(after) ? '' : ' '}${after}` : before || after
      return /[^\s.,;:!?)]/.test(rest) ? { text: rest, folderId: folder.id } : { text: line }
    }
  }
  return { text: line }
}
