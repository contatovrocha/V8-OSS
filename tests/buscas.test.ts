import { describe, expect, it } from 'vitest'
import { proximaChecagem } from '@/lib/buscas'

const em = (iso: string) => { const r = proximaChecagem(new Date(iso)); return [r.quando.toISOString(), r.amanha] }

describe('próxima leitura da fila de buscas', () => {
  it('usa a mesma hora ou a seguinte', () => {
    expect(em('2026-12-25T14:05:00-03:00')).toEqual(['2026-12-25T17:13:00.000Z', false])
    expect(em('2026-12-25T14:20:00-03:00')).toEqual(['2026-12-25T18:13:00.000Z', false])
  })
  it('à noite fica para as 8h13 do dia seguinte', () => {
    expect(em('2026-12-25T21:30:00-03:00')).toEqual(['2026-12-26T11:13:00.000Z', true])
    expect(em('2026-12-25T23:40:00-03:00')).toEqual(['2026-12-26T11:13:00.000Z', true])
  })
  it('de madrugada fica para as 8h13 do mesmo dia', () => {
    expect(em('2026-12-26T03:00:00-03:00')).toEqual(['2026-12-26T11:13:00.000Z', false])
  })
})
