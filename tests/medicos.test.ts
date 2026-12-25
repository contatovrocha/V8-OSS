import { describe, expect, it } from 'vitest'
import { lerLista, paraContato } from '../supabase/functions/buscar-medicos/limpa'

const bom = { nome: 'Dra. Exemplo', especialidade: 'Dermatologia', local: 'Moema, São Paulo', crm: '123.456', uf: 'sp', rqe: '9876', whatsapp: '+55 (11) 98888-7777', instagram: 'https://www.instagram.com/exemplo', site: 'https://exemplo.com.br', motivo: 'Dá curso.', mensagem: 'Oi!', resposta: 'Te mostro?', fonte: 'https://exemplo.com.br/sobre' }

describe('resultado da busca de médicos', () => {
  it('lê a lista mesmo com texto em volta', () => {
    expect(lerLista('Aqui está:\n```json\n[{"a":1}]\n```')).toEqual([{ a: 1 }])
    expect(lerLista('não achei')).toEqual([])
  })
  it('monta o contato com a mesma chave usada pela busca diária', () => {
    expect(paraContato(bom)).toMatchObject({ chave: 'crm:crmsp123456', registro: 'CRM-SP 123456 · RQE 9876', telefone: '(11) 98888-7777', origem: 'medicos', proximo_passo: 'Se responder: Te mostro?' })
  })
  it('descarta quem não tem CRM ou site válido', () => {
    expect(paraContato({ ...bom, crm: '' })).toBeNull()
    expect(paraContato({ ...bom, site: 'javascript:alert(1)' })).toBeNull()
    expect(paraContato('x')).toBeNull()
  })
  it('ignora Instagram e telefone que não parecem reais', () => {
    expect(paraContato({ ...bom, instagram: 'https://golpe.com', whatsapp: '123' })).toMatchObject({ instagram: '', telefone: '' })
  })
})
