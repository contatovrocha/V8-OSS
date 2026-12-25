// Confere o que a pesquisa devolveu antes de gravar: o texto vem da internet e pode estar errado ou malicioso.
export interface Contato {
  chave: string
  nome: string
  especialidade: string
  cidade: string
  registro: string
  telefone: string
  site: string
  instagram: string
  motivo: string
  mensagem: string
  fontes: string[]
  origem: string
  proximo_passo: string
  notas: string
}

const txt = (v: unknown, n: number) => (typeof v === 'string' || typeof v === 'number' ? String(v).trim().slice(0, n) : '')
const http = (v: string) => {
  try {
    const u = new URL(v)
    return /^https?:$/.test(u.protocol) && u.hostname.includes('.') ? u.href : ''
  } catch {
    return ''
  }
}

/** Tira a lista JSON da resposta, mesmo com texto ou crases em volta. */
export function lerLista(resposta: string): unknown[] {
  const a = resposta.indexOf('[')
  const z = resposta.lastIndexOf(']')
  if (a < 0 || z < a) return []
  try {
    const v = JSON.parse(resposta.slice(a, z + 1))
    return Array.isArray(v) ? v : []
  } catch {
    return []
  }
}

/** Sem CRM, site, motivo ou mensagem, o contato não entra. */
export function paraContato(v: unknown): Contato | null {
  if (!v || typeof v !== 'object') return null
  const o = v as Record<string, unknown>
  const crm = txt(o.crm, 20).replace(/\D/g, '')
  const uf = txt(o.uf, 2).toUpperCase()
  const nome = txt(o.nome, 90)
  const site = http(txt(o.site, 300))
  const motivo = txt(o.motivo, 400)
  const mensagem = txt(o.mensagem, 220)
  if (!/^\d{3,7}$/.test(crm) || !/^[A-Z]{2}$/.test(uf) || !nome || !site || !motivo || !mensagem) return null
  let tel = txt(o.whatsapp, 25).replace(/\D/g, '')
  if (/^55\d{10,11}$/.test(tel)) tel = tel.slice(2)
  const ig = http(txt(o.instagram, 200))
  const rqe = txt(o.rqe, 20).replace(/\D/g, '')
  const fonte = http(txt(o.fonte, 300))
  const conferir = txt(o.conferir, 250)
  const resposta = txt(o.resposta, 160)
  return {
    chave: `crm:crm${uf.toLowerCase()}${crm}`,
    nome,
    especialidade: txt(o.especialidade, 60),
    cidade: txt(o.local, 90),
    registro: `CRM-${uf} ${crm}${rqe ? ` · RQE ${rqe}` : ''}`,
    telefone: /^\d{10,11}$/.test(tel) ? `(${tel.slice(0, 2)}) ${tel.slice(2, -4)}-${tel.slice(-4)}` : '',
    site,
    instagram: /^https?:\/\/(www\.)?instagram\.com\//.test(ig) ? ig : '',
    motivo,
    mensagem,
    fontes: [...new Set([fonte, site].filter(Boolean))],
    origem: 'medicos',
    proximo_passo: resposta ? `Se responder: ${resposta}` : '',
    notas: `Para conferir: achado pelo botão de busca. Abra o site e confirme CRM e contato antes de enviar.${conferir ? ` ${conferir}` : ''}`,
  }
}
