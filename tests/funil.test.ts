import { describe, expect, it } from 'vitest'
import type { Aviso, Cliente } from '@/data/types'
import { avisosAbertos, chaveDe, linkSeguro, retornosDoDia, whatsapp } from '@/lib/funil'

const c = (p: Partial<Cliente>) => ({ etapa: 'conversa', proximo_em: null, ...p }) as Cliente

describe('funil de clientes', () => {
  it('mostra retornos vencidos e de hoje, sem os descartados', () => {
    const r = retornosDoDia([c({ id: 'a', proximo_em: '2026-12-25' }), c({ id: 'b', proximo_em: '2026-12-20' }), c({ id: 'c', proximo_em: '2026-12-26' }), c({ id: 'd', proximo_em: '2026-12-01', etapa: 'descartado' }), c({ id: 'e' })], '2026-12-25')
    expect(r.map((x) => x.id)).toEqual(['b', 'a'])
  })
  it('gera a mesma chave para o mesmo contato', () => {
    const k = (p: Partial<Cliente>) => chaveDe({ registro: '', site: '', instagram: '', ...p })
    expect(k({ registro: 'CRM-SP 123.456' })).toBe(k({ registro: 'crm sp 123456' }))
    expect(k({ site: 'https://www.clinica.com.br/' })).toBe('site:clinica.com.br')
    expect(k({ instagram: 'https://instagram.com/Dra.Fulana/' })).toBe(k({ instagram: '@dra.fulana' }))
    expect(k({})).toBeNull()
  })
  it('recusa link que não é da web', () => {
    expect(linkSeguro('javascript:alert(1)')).toBeNull()
    expect(linkSeguro('clinica.com.br')).toBe('https://clinica.com.br/')
  })
  it('monta o WhatsApp com o código do Brasil', () => {
    expect(whatsapp('(11) 98888-7777', 'Oi & tudo')).toBe('https://wa.me/5511988887777?text=Oi%20%26%20tudo')
    expect(whatsapp('', 'x')).toBeNull()
  })
  it('ordena os avisos por prioridade e esconde os resolvidos', () => {
    const a = (id: string, prioridade: number, status = 'aberto') => ({ id, prioridade, status, created_at: id }) as Aviso
    expect(avisosAbertos([a('1', 2), a('2', 1), a('3', 1, 'feito')]).map((x) => x.id)).toEqual(['2', '1'])
  })
})
