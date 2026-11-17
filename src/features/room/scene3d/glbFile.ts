/**
 * What a .glb says about itself before anything in it is loaded: its JSON
 * chunk. Enough to turn a file away for what it would need that a room
 * can't give it — parts kept in other files, a decoder MyRoom doesn't
 * carry — without running a loader on it. No three.js here.
 */
export interface GlbJson {
  asset?: { version?: string }
  extensionsUsed?: string[]
  extensionsRequired?: string[]
  buffers?: { uri?: string }[]
  images?: { uri?: string; name?: string }[]
}

const MAGIC = 0x46546c67 // 'glTF'
const JSON_CHUNK = 0x4e4f534a // 'JSON'

/** Compressions whose decoders are megabytes of their own: a room is exported without them. */
const UNPACKED: Record<string, string> = {
  KHR_draco_mesh_compression: 'Draco mesh compression',
  EXT_meshopt_compression: 'Meshopt compression',
  KHR_texture_basisu: 'KTX2 (Basis) textures',
}

/** The file's JSON chunk — or, as a string, why it isn't a .glb that can be read. */
export function readGlbJson(bytes: ArrayBuffer): GlbJson | string {
  const view = new DataView(bytes)
  if (bytes.byteLength < 20 || view.getUint32(0, true) !== MAGIC) return 'It is not a glTF Binary file, whatever its name says.'
  if (view.getUint32(4, true) !== 2) return 'It is glTF 1.0: export it as glTF 2.0.'
  const length = view.getUint32(12, true)
  if (view.getUint32(16, true) !== JSON_CHUNK || 20 + length > bytes.byteLength) return 'The file is damaged, or was cut short.'
  try {
    const json: unknown = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 20, length)))
    return typeof json === 'object' && json !== null ? (json as GlbJson) : 'The file is damaged.'
  } catch {
    return 'The file is damaged.'
  }
}

/** Why a .glb can't be a room as one file, each a sentence — none when it can. */
export function glbProblems(json: GlbJson): string[] {
  const problems: string[] = []
  const extensions = new Set([...(json.extensionsRequired ?? []), ...(json.extensionsUsed ?? [])])
  for (const [extension, name] of Object.entries(UNPACKED)) {
    if (extensions.has(extension)) problems.push(`It uses ${name}: export it without compression.`)
  }
  const outside = [...(json.buffers ?? []), ...(json.images ?? [])]
    .map((part) => part.uri)
    .filter((uri): uri is string => typeof uri === 'string' && !uri.startsWith('data:'))
  if (outside.length > 0) {
    const first = outside[0].length > 40 ? `${outside[0].slice(0, 40)}…` : outside[0]
    problems.push(
      `It refers to ${outside.length === 1 ? 'a file' : `${outside.length} files`} outside itself (“${first}”): a room is one file, its textures packed into it.`,
    )
  }
  return problems
}
