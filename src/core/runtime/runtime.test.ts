import { describe, expect, it } from 'vitest'
import { deriveFeatureFlags, resolveRuntime, storageKindFor } from './runtime'

describe('runtime resolution', () => {
  it('standalone shell always runs standalone-local, whatever the env says', () => {
    const runtime = resolveRuntime('standalone', 'hub-connected')
    expect(runtime.mode).toBe('standalone-local')
    expect(runtime.storageKind).toBe('local')
  })

  it('hub shells default to hub-local-dev', () => {
    expect(resolveRuntime('room', undefined).mode).toBe('hub-local-dev')
    expect(resolveRuntime('simple', undefined).mode).toBe('hub-local-dev')
  })

  it('hub shells honor a valid env override', () => {
    const runtime = resolveRuntime('simple', 'hub-connected')
    expect(runtime.mode).toBe('hub-connected')
    expect(runtime.storageKind).toBe('mock-cloud')
  })

  it('ignores invalid env values', () => {
    expect(resolveRuntime('room', 'warp-speed').mode).toBe('hub-local-dev')
  })

  it('maps storage kinds by mode', () => {
    expect(storageKindFor('standalone-local')).toBe('local')
    expect(storageKindFor('hub-local-dev')).toBe('local')
    expect(storageKindFor('hub-connected')).toBe('mock-cloud')
  })

  it('derives feature flags from mode and shell', () => {
    expect(deriveFeatureFlags('standalone-local', 'standalone')).toEqual({
      room: false,
      globalSearch: false,
      crossModuleLinks: false,
      sync: false,
    })
    expect(deriveFeatureFlags('hub-local-dev', 'room')).toEqual({
      room: true,
      globalSearch: true,
      crossModuleLinks: true,
      sync: false,
    })
    expect(deriveFeatureFlags('hub-connected', 'simple').sync).toBe(true)
  })
})
