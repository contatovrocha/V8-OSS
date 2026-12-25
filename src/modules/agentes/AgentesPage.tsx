import { PageHeader } from '@/components/layout/AppLayout'
import { useAction } from '@/components/ui/overlay'
import { Badge, Card, Checkbox, ErrorState, Skeleton } from '@/components/ui/primitives'
import { backend } from '@/data/client'
import { invalidate, useRows } from '@/data/store'
import type { Agente } from '@/data/types'
import { dateTime, relative } from '@/lib/format'

function situacao(a: Agente) {
  if (a.roda_em === 'externo') return { tone: 'neutral' as const, label: 'Fora deste painel' }
  if (!a.ativo) return { tone: 'neutral' as const, label: 'Pausado' }
  if (!a.ultima_execucao) return { tone: 'accent' as const, label: 'Ainda não rodou' }
  return a.ultimo_ok ? { tone: 'success' as const, label: 'Funcionando' } : { tone: 'danger' as const, label: 'Falhou' }
}

export default function AgentesPage() {
  const agentes = useRows('v8_agentes')
  const execucoes = useRows('v8_agente_execucoes')
  const { run, busy } = useAction()
  const nome = (s: string) => agentes.rows.find((a) => a.slug === s)?.nome ?? s
  const recentes = [...execucoes.rows].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 20)
  return (
    <div className="max-w-4xl">
      <PageHeader title="Agentes" subtitle="Eles pesquisam, conferem e deixam pronto. Enviar, cobrar e publicar continua com você." />
      {agentes.error && <ErrorState message={agentes.error} onRetry={agentes.reload} />}
      {agentes.loading ? <Skeleton className="h-80" /> : (
        <Card className="divide-y divide-line mb-8">
          {[...agentes.rows].sort((a, b) => a.ordem - b.ordem).map((a) => {
            const s = situacao(a)
            return (
              <div key={a.id} className="p-4 flex flex-wrap items-start gap-3">
                <div className="min-w-0 flex-1 basis-60">
                  <h2 className="font-semibold">{a.nome}</h2>
                  <p className="text-sm text-muted">{a.descricao}</p>
                  <p className="text-xs text-faint mt-1">{a.horario}{a.ultima_execucao && ` · última vez ${relative(a.ultima_execucao)}`}</p>
                  {a.ultimo_resumo && <p className={a.ultimo_ok === false ? 'text-sm mt-1 text-danger' : 'text-sm mt-1'}>{a.ultimo_resumo}</p>}
                </div>
                <Badge tone={s.tone}>{s.label}</Badge>
                {a.roda_em !== 'externo' && <Checkbox checked={a.ativo} disabled={busy} label="Ligado" onChange={(ativo) => run(async () => { await backend.update('v8_agentes', a.id, { ativo }); await invalidate('v8_agentes') }, ativo ? `${a.nome} ligado.` : `${a.nome} pausado.`)} />}
              </div>
            )
          })}
        </Card>
      )}
      <h2 className="text-lg font-bold mb-3">O que eles fizeram</h2>
      <Card className="divide-y divide-line">
        {recentes.map((e) => <div key={e.id} className="p-3 px-4 text-sm flex flex-wrap gap-x-3"><strong>{nome(e.agente)}</strong><span className={e.ok ? 'flex-1' : 'flex-1 text-danger'}>{e.resumo}</span><span className="text-faint">{dateTime(e.created_at)}</span></div>)}
        {!recentes.length && <p className="p-4 text-sm text-muted">Nenhuma execução registrada ainda.</p>}
      </Card>
    </div>
  )
}
