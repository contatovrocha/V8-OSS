import type { Cliente, EtapaCliente, Aviso } from '@/data/types'

export const ETAPAS: { value: EtapaCliente; label: string; tone: 'neutral' | 'primary' | 'accent' | 'warning' | 'success' | 'danger' }[] = [
  { value: 'novo', label: 'Novo', tone: 'accent' },
  { value: 'abordado', label: 'Abordado', tone: 'primary' },
  { value: 'conversa', label: 'Em conversa', tone: 'primary' },
  { value: 'reuniao', label: 'Reunião', tone: 'warning' },
  { value: 'proposta', label: 'Proposta', tone: 'warning' },
  { value: 'fechado', label: 'Cliente ativo', tone: 'success' },
  { value: 'descartado', label: 'Descartado', tone: 'neutral' },
]

export const etapaDef = (e: EtapaCliente) => ETAPAS.find((x) => x.value === e)!

/** Contatos com retorno marcado para hoje ou antes, do mais antigo para o mais novo. */
export const retornosDoDia = (rows: Cliente[], hoje: string) =>
  rows
    .filter((c) => c.proximo_em && c.proximo_em <= hoje && c.etapa !== 'descartado')
    .sort((a, b) => a.proximo_em!.localeCompare(b.proximo_em!))

/** Avisos abertos, do mais urgente para o menos; empate fica com o mais antigo. */
export const avisosAbertos = (rows: Aviso[]) =>
  rows.filter((a) => a.status === 'aberto').sort((a, b) => a.prioridade - b.prioridade || a.created_at.localeCompare(b.created_at))

/** Normaliza CRM, site ou Instagram para servir de chave única. */
export function chaveDe(c: Pick<Cliente, 'registro' | 'site' | 'instagram'>): string | null {
  const limpa = (s: string) => s.trim().toLowerCase()
  if (c.registro.trim()) return 'crm:' + limpa(c.registro).replace(/[^a-z0-9]/g, '')
  if (c.site.trim()) return 'site:' + limpa(c.site).replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/+$/, '')
  if (c.instagram.trim()) return 'ig:' + limpa(c.instagram).replace(/^https?:\/\/(www\.)?instagram\.com\//, '').replace(/^@/, '').replace(/\/.*$/, '')
  return null
}

/** Só aceita endereços http(s): o texto vem de fontes públicas. */
export function linkSeguro(v: string): string | null {
  const s = v.trim()
  if (!s) return null
  try {
    const u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`)
    return /^https?:$/.test(u.protocol) && u.hostname.includes('.') ? u.toString() : null
  } catch {
    return null
  }
}

/** Link do WhatsApp com a mensagem preenchida. A pessoa ainda precisa apertar enviar. */
export function whatsapp(telefone: string, mensagem: string): string | null {
  let n = telefone.replace(/\D/g, '')
  if (n.length === 10 || n.length === 11) n = '55' + n
  return n.length >= 12 && n.length <= 13 ? `https://wa.me/${n}?text=${encodeURIComponent(mensagem)}` : null
}
