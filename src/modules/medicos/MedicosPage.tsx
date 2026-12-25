import { ExternalLink, Search, Stethoscope } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { PageHeader } from '@/components/layout/AppLayout'
import { MensagemPronta } from '@/components/ui/MensagemPronta'
import { useAction } from '@/components/ui/overlay'
import { Badge, Button, Card, EmptyState, ErrorState, Field, Input, Skeleton } from '@/components/ui/primitives'
import { backend } from '@/data/client'
import { invalidate, refresh, useRows } from '@/data/store'
import type { Busca, Cliente } from '@/data/types'
import { date } from '@/lib/format'
import { proximaChecagem } from '@/lib/buscas'
import { etapaDef, linkSeguro } from '@/lib/funil'

const hora = (d: Date) => new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' }).format(d)

function situacao(b: Busca) {
  const alvo = `${b.especialidade} em ${b.regiao}`
  if (b.status === 'buscando') return `Pesquisando ${alvo}. Os nomes aparecem abaixo quando terminar.`
  if (b.status === 'pendente') {
    const p = proximaChecagem(new Date())
    return `Pedido recebido: ${alvo}. A pesquisa começa ${p.amanha ? 'amanhã ' : ''}por volta das ${hora(p.quando)}. Pode fechar a página.`
  }
  return b.status === 'cancelada' ? '' : `Última busca, ${alvo}: ${b.resumo}`
}

export default function MedicosPage() {
  const clientes = useRows('v8_clientes')
  const buscas = useRows('v8_buscas')
  const [especialidade, setEspecialidade] = useState('Dermatologia')
  const [regiao, setRegiao] = useState('Alphaville, Barueri')
  const { run, busy } = useAction()
  const ultima = [...buscas.rows].sort((a, b) => b.created_at.localeCompare(a.created_at))[0]
  const aberta = ultima && (ultima.status === 'pendente' || ultima.status === 'buscando') ? ultima : null
  const abertaId = aberta?.id
  const lista = clientes.rows.filter((c) => c.origem === 'medicos' && c.etapa !== 'descartado').sort((a, b) => Number(b.etapa === 'novo') - Number(a.etapa === 'novo') || b.created_at.localeCompare(a.created_at))
  const novos = lista.filter((c) => c.etapa === 'novo').length

  // Reserva para quando o aviso em tempo real cair: relê enquanto houver pedido aberto.
  useEffect(() => {
    if (!abertaId) return
    const t = setInterval(() => { void refresh('v8_buscas'); void refresh('v8_clientes') }, 30_000)
    return () => clearInterval(t)
  }, [abertaId])

  const buscar = (e: FormEvent) => {
    e.preventDefault()
    if (aberta || busy) return
    const pedido = { especialidade: especialidade.trim(), regiao: regiao.trim() }
    if (pedido.especialidade.length < 2 || pedido.regiao.length < 2) return
    void run(async () => { await backend.insert('v8_buscas', { ...pedido, status: 'pendente', novos: 0, resumo: '' }); await invalidate('v8_buscas') }, 'Pedido enviado.')
  }
  const cancelar = (b: Busca) => run(async () => { await backend.update('v8_buscas', b.id, { status: 'cancelada' }); await invalidate('v8_buscas') }, 'Pedido cancelado.')

  return (
    <div>
      <PageHeader title="Médicos" subtitle={novos ? `${novos} para abordar` : 'Contatos para abordar'} />
      <Card className="p-4 mb-6">
        <form onSubmit={buscar} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <Field label="Especialidade"><Input value={especialidade} maxLength={80} onChange={(e) => setEspecialidade(e.target.value)} /></Field>
          <Field label="Cidade ou bairro"><Input value={regiao} maxLength={80} onChange={(e) => setRegiao(e.target.value)} /></Field>
          <Button type="submit" variant="primary" icon={Search} loading={busy || aberta?.status === 'buscando'} disabled={!!aberta || !!buscas.error}>{aberta ? (aberta.status === 'buscando' ? 'Pesquisando' : 'Na fila') : 'Buscar médicos'}</Button>
        </form>
        <div className="flex flex-wrap items-center gap-x-3 mt-3 empty:hidden">
          {ultima && <p role="status" className="text-sm text-muted">{situacao(ultima)}</p>}
          {aberta && <Button size="sm" variant="ghost" disabled={busy} onClick={() => cancelar(aberta)}>Cancelar pedido</Button>}
        </div>
      </Card>
      {clientes.error && <ErrorState message={clientes.error} onRetry={clientes.reload} />}
      {clientes.loading && !clientes.rows.length ? <Skeleton className="h-80" /> : !lista.length ? (
        <Card><EmptyState icon={Stethoscope} title="Nenhum médico ainda" description="Os nomes da busca aparecem aqui, com o motivo e a mensagem pronta." /></Card>
      ) : (
        <div className="grid gap-4">{lista.map((c) => <Medico key={c.id} c={c} />)}</div>
      )}
    </div>
  )
}

function Medico({ c }: { c: Cliente }) {
  const { run, busy } = useAction()
  const site = linkSeguro(c.site)
  const ig = c.instagram ? linkSeguro(/instagram\.com/i.test(c.instagram) ? c.instagram : `instagram.com/${c.instagram.replace(/^@/, '')}`) : null
  const mudar = (etapa: Cliente['etapa'], ok: string) => run(async () => { await backend.update('v8_clientes', c.id, { etapa }); await invalidate('v8_clientes') }, ok)
  const link = 'inline-flex items-center gap-1 min-h-9 text-primary hover:underline'
  return (
    <Card className="p-4 md:p-5 grid gap-4 md:grid-cols-2">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2"><h2 className="text-lg font-bold">{c.nome}</h2><Badge tone={etapaDef(c.etapa).tone}>{etapaDef(c.etapa).label}</Badge></div>
        <p className="text-sm text-muted">{[c.especialidade, c.cidade].filter(Boolean).join(' · ')}</p>
        <p className="text-sm text-muted">{[c.registro, c.telefone, `entrou em ${date(c.created_at)}`].filter(Boolean).join(' · ')}</p>
        <p className="text-sm mt-3">{c.motivo}</p>
        {c.notas && <p className="text-sm text-muted mt-2 whitespace-pre-line break-words">{c.notas}</p>}
        <div className="flex flex-wrap gap-x-4 mt-2 text-sm">
          {ig && <a href={ig} target="_blank" rel="noreferrer" className={link}><ExternalLink className="size-3.5" />Instagram</a>}
          {site && <a href={site} target="_blank" rel="noreferrer" className={link}><ExternalLink className="size-3.5" />Site</a>}
          <Link to={`/clientes?id=${c.id}`} className={link}>Abrir ficha</Link>
        </div>
      </div>
      <div className="min-w-0 space-y-3">
        {c.mensagem && <MensagemPronta texto={c.mensagem} telefone={c.telefone} />}
        {c.proximo_passo && <p className="text-sm text-muted">{c.proximo_passo}</p>}
        {c.etapa === 'novo' && (
          <div className="flex flex-wrap gap-2">
            <Button size="sm" loading={busy} onClick={() => mudar('abordado', 'Marcado como abordado.')}>Já chamei</Button>
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => mudar('descartado', 'Descartado. A busca não traz de novo.')}>Descartar</Button>
          </div>
        )}
      </div>
    </Card>
  )
}
