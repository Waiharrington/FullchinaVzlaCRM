import { describe, expect, it } from 'vitest'
import { getInstallGuide } from './installGuide'

describe('getInstallGuide', () => {
  it('da los pasos de iPhone sin preguntar nada', () => {
    const guide = getInstallGuide('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Version/18.0 Safari/604.1')
    expect(guide.steps.map(step => step.text)).toContain('Elige «Agregar a Inicio»')
    expect(guide.canCopyLink).toBe(false)
  })

  it('manda al navegador cuando se abre dentro de Instagram', () => {
    const guide = getInstallGuide('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Instagram 350.0')
    expect(guide.title).toBe('Abre tu navegador')
    expect(guide.canCopyLink).toBe(true)
  })

  it('da los pasos de Android', () => {
    const guide = getInstallGuide('Mozilla/5.0 (Linux; Android 14) Chrome/130.0 Mobile Safari/537.36', 5)
    expect(guide.steps[0].text).toBe('Toca el menú del navegador')
  })
})
