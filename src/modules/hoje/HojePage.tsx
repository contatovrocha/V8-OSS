import { ArrowRight, Check, ListChecks, ListPlus, MessageSquareText, RefreshCw, X } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { PageHeader } from '@/components/layout/AppLayout'
import { MensagemPronta } from '@/components/ui/MensagemPronta'
import { useAction } from '@/components/ui/overlay'
import { Badge, Button, Card, EmptyState, ErrorState, IconButton, Skeleton, type Tone } from '@/components/ui/primitives'
import { backend } from '@/data/client'
import { invalidate, useRows } from '@/data/store'
import type { Aviso, TipoAviso } from '@/data/types'
import { addDays, date, relative, todayISO } from '@/lib/format'
import { avisosAbertos, retornosDoDia } from '@/lib/funil'

const TIPO: Record<TipoAviso, { label: string; tone: Tone }> = {
  decisao: { label: 'Decidir', tone: 'accent' },
  cobranca: { label: 'Cobrar', tone: 'danger' },
  lembrete: { label: 'Lembrar', tone: 'primary' },
  sugestao: { label: 'Sugestão', tone: 'success' },
  conteudo: { label: 'Conteúdo', tone: 'success' },
}

export default function HojePage() {
  const avisos = useRows('v8_avisos')
  const clientes = useRows('v8_clientes')
  const agentes = useRows('v8_agentes')
  const { run, busy } = useAction()
  const hoje = todayISO()
  const abertos = avisosAbertos(avisos.rows)
  const depende = abertos.filter((a) => a.tipo !== 'sugestao' && a.tipo !== 'conteudo')
  const ideias = abertos.filter((a) => a.tipo === 'sugestao' || a.tipo === 'conteudo')
  const novos = clientes.rows.filter((c) => c.etapa === 'novo')
  const retornos = retornosDoDia(clientes.rows, hoje)
  const ultima = agentes.rows.filter((a) => a.roda_em === 'banco' && a.ultima_execucao).map((a) => a.ultima_execucao!).sort().at(-1)
  const falhas = agentes.rows.filter((a) => a.ativo && a.ultimo_ok === false)
  const nomeAgente = (slug: string) => agentes.rows.find((a) => a.slug === slug)?.nome ?? slug
  const conferir = () => run(async () => { await backend.rpc('v8_conferir_agora', {}); await invalidate('v8_avisos', 'v8_agentes') }, 'Tudo conferido.')
  const erro = avisos.error ?? clientes.error
  const total = depende.length + retornos.length + (novos.length ? 1 : 0)

  return (
    <div className="max-w-4xl">
      <PageHeader
        title="Hoje"
        subtitle={<>{total ? `${total} ${total === 1 ? 'assunto depende' : 'assuntos dependem'} de você` : 'Nada depende de você agora'}{ultima && ` · conferido ${relative(ultima)}`}</>}
        actions={<Button icon={RefreshCw} loading={busy} onClick={conferir}>Conferir agora</Button>}
      />
      {erro && <ErrorState message={erro} onRetry={() => { avisos.reload(); clientes.reload() }} />}
      {falhas.length > 0 && <p className="mb-4 text-sm text-danger">A última conferência falhou: {falhas.map((f) => f.nome).join(', ')}. <Link to="/agentes" className="underline">Ver o motivo</Link></p>}
      {avisos.loading || clientes.loading ? <Skeleton className="h-80" /> : (
        <div className="space-y-8">
          {!erro && !total && <Card><EmptyState icon={ListChecks} title="Tudo em dia" description="Os agentes conferem de novo amanhã às 7h20." /></Card>}
          {total > 0 && (
            <Card className="divide-y divide-line">
              {novos.length > 0 && (
                <Linha tone="accent" etiqueta="Abordar" titulo={`${novos.length} ${novos.length === 1 ? 'contato novo' : 'contatos novos'} para abordar`} texto={novos.slice(0, 3).map((c) => c.nome).join(', ') + (novos.length > 3 ? ` e mais ${novos.length - 3}.` : '.')} link="/clientes" />
              )}
              {retornos.map((c) => (
                <Linha key={c.id} tone="warning" etiqueta="Retornar" titulo={`${c.nome}: ${c.proximo_passo || 'dar retorno'}`} texto={c.proximo_em === hoje ? 'Marcado para hoje.' : `Estava marcado para ${date(c.proximo_em)}.`} link={`/clientes?id=${c.id}`} />
              ))}
              {depende.map((a) => <ItemAviso key={a.id} aviso={a} origem={nomeAgente(a.agente)} />)}
            </Card>
          )}
          {ideias.length > 0 && (
            <section>
              <h2 className="text-lg font-bold mb-3">Ideias dos agentes</h2>
              <Card className="divide-y divide-line">{ideias.map((a) => <ItemAviso key={a.id} aviso={a} origem={nomeAgente(a.agente)} />)}</Card>
            </section>
          )}
        </div>
      )}
    </div>
  )
}

function Linha({ tone, etiqueta, titulo, texto, link }: { tone: Tone; etiqueta: string; titulo: string; texto: string; link: string }) {
  return (
    <Link to={link} className="flex items-start gap-3 p-4 hover:bg-surface-2 transition">
      <span className="min-w-0 flex-1"><Badge tone={tone} className="mb-1.5">{etiqueta}</Badge><span className="block font-semibold">{titulo}</span><span className="block text-sm text-muted">{texto}</span></span>
      <ArrowRight className="size-4 text-faint mt-1 shrink-0" />
    </Link>
  )
}

function ItemAviso({ aviso: a, origem }: { aviso: Aviso; origem: string }) {
  const [aberta, setAberta] = useState(false)
  const { run, busy } = useAction()
  const mudar = (status: Aviso['status'], ok: string) => run(async () => { await backend.update('v8_avisos', a.id, { status }); await invalidate('v8_avisos') }, ok)
  const virarTarefa = () => run(async () => {
    await backend.insert('tasks', { project_id: a.project_id!, phase_number: null, title: a.titulo, description: a.texto, assignee: '', priority: a.prioridade === 1 ? 'alta' : 'media', start_date: todayISO(), due_date: addDays(todayISO(), 3), status: 'a_fazer', checklist: [], sort_order: 0, is_demo: false })
    await backend.update('v8_avisos', a.id, { status: 'feito' })
    await invalidate('tasks', 'v8_avisos', 'activity_log')
  }, 'Tarefa criada, com prazo de 3 dias.')
  return (
    <div className="p-4">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <Badge tone={TIPO[a.tipo].tone} className="mb-1.5">{TIPO[a.tipo].label}</Badge>
          <h3 className="font-semibold">{a.titulo}</h3>
          <p className="text-sm text-muted whitespace-pre-line break-words">{a.texto}</p>
          <p className="text-xs text-faint mt-1">{origem} · {relative(a.created_at)}</p>
        </div>
        <IconButton icon={Check} label="Marcar como resolvido" className="!size-10" disabled={busy} onClick={() => mudar('feito', 'Resolvido.')} />
        <IconButton icon={X} label="Dispensar" className="!size-10" disabled={busy} onClick={() => mudar('dispensado', 'Dispensado. Este aviso não volta.')} />
      </div>
      <div className="flex flex-wrap gap-2 mt-3">
        {a.mensagem && <Button size="sm" icon={MessageSquareText} aria-expanded={aberta} onClick={() => setAberta(!aberta)}>{aberta ? 'Fechar mensagem' : 'Ver mensagem pronta'}</Button>}
        {a.link.startsWith('/') && <Link to={a.link} className="inline-flex items-center gap-1.5 rounded-full h-8 px-3 text-xs font-semibold text-muted hover:text-ink hover:bg-surface-3">Abrir<ArrowRight className="size-3.5" /></Link>}
        {/^https:\/\//.test(a.link) && <a href={a.link} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-full h-8 px-3 text-xs font-semibold text-muted hover:text-ink hover:bg-surface-3">Abrir<ArrowRight className="size-3.5" /></a>}
        {a.project_id && <Button size="sm" variant="ghost" icon={ListPlus} disabled={busy} onClick={virarTarefa}>Virar tarefa</Button>}
      </div>
      {aberta && <div className="mt-3"><MensagemPronta texto={a.mensagem} /></div>}
    </div>
  )
}
