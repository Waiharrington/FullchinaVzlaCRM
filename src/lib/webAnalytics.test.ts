import { describe, expect, it } from 'vitest'
import { describeDevice, describeSource } from './webAnalytics'
import { buildFunnel } from './webAnalyticsReport'

describe('analítica de /pedir', () => {
  it('identifica el dispositivo y el navegador', () => {
    expect(describeDevice('Mozilla/5.0 (Linux; Android 14; SM-A546E) AppleWebKit/537.36 SamsungBrowser/25.0 Chrome/121.0 Mobile Safari/537.36'))
      .toEqual({ device: 'Teléfono', os: 'Android', browser: 'Samsung Internet' })
    expect(describeDevice('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Mobile/15E148 Instagram 300.0').browser).toBe('Instagram')
    expect(describeDevice('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0 Safari/537.36').device).toBe('Computadora')
  })

  it('identifica de dónde llega la visita', () => {
    expect(describeSource('?utm_source=instagram&utm_campaign=promo', '', 'sitio.com')).toEqual({ source: 'instagram', campaign: 'promo' })
    expect(describeSource('', 'https://l.instagram.com/x', 'sitio.com').source).toBe('instagram.com')
    expect(describeSource('', 'https://www.sitio.com/', 'sitio.com').source).toBe('Directo')
  })

  it('acumula el embudo y cuenta dónde se detiene cada visita', () => {
    const funnel = buildFunnel([{ stage: 0, visits: 6 }, { stage: 2, visits: 3 }, { stage: 7, visits: 1 }])
    expect(funnel[0]).toMatchObject({ visits: 10, stoppedHere: 6, percent: 100 })
    expect(funnel[2]).toMatchObject({ visits: 4, stoppedHere: 3, percent: 40 })
    expect(funnel[7]).toMatchObject({ visits: 1, percent: 10 })
  })
})
