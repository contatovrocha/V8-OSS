import { Check, Copy, ExternalLink, FileSearch, FileSignature, Receipt, Undo2 } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { PageHeader } from '@/components/layout/AppLayout'
import { MensagemPronta } from '@/components/ui/MensagemPronta'
import { useAction, useConfirm, useToast } from '@/components/ui/overlay'
import { Badge, Button, Card, EmptyState, ErrorState, Input, Skeleton, type Tone } from '@/components/ui/primitives'
import { KpiTile } from '@/components/ui/stats'
import { backend } from '@/data/client'
import { invalidate, useRows } from '@/data/store'
import { date, money, todayISO } from '@/lib/format'

interface Fatura { id: string; cliente: string; periodo: string | null; valor: number; nota: string | null; status: string; vencimento: string | null; criado_em: string; pago_em: string | null; token: string; comprovante?: string | null }
interface Contrato { id: string; titulo: string; status: string; criado_em: string; concluido_em: string | null; signatarios: { nome: string; status: string }[] }
interface Painel { faturas: Fatura[]; contratos: Contrato[] }

const STATUS: Record<string, { label: string; tone: Tone }> = {
  rascunho: { label: 'Rascunho', tone: 'neutral' },
  aberta: { label: 'Em aberto', tone: 'accent' },
  em_conferencia: { label: 'Comprovante em conferência', tone: 'warning' },
  comprovante_ok: { label: 'Comprovante confirmado', tone: 'warning' },
  paga: { label: 'Paga', tone: 'success' },
  cancelada: { label: 'Cancelada', tone: 'neutral' },
}
const PENDENTE = ['aberta', 'em_conferencia', 'comprovante_ok']
const linkDe = (f: Fatura) => `https://aceleracao.v8.ia.br/pagar/?t=${f.token}`

export default function CobrancaPage() {
  const [painel, setPainel] = useState<Painel | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const avisos = useRows('v8_avisos')
  const carregar = useCallback(async () => {
    try {
      setPainel(await backend.rpc<Painel>('v8_painel_cobranca', {}))
      setErro(null)
    } catch (e) {
      setErro((e as Error).message)
    }
  }, [])
  useEffect(() => { carregar() }, [carregar])
  const hoje = todayISO()
  const pendentes = painel?.faturas.filter((f) => PENDENTE.includes(f.status)) ?? []
  const vencidas = pendentes.filter((f) => f.vencimento && f.vencimento < hoje)
  const pagasMes = painel?.faturas.filter((f) => f.pago_em && f.pago_em.slice(0, 7) === hoje.slice(0, 7)) ?? []
  const soma = (l: Fatura[]) => money(l.reduce((s, f) => s + Number(f.valor), 0))
  return (
    <div>
      <PageHeader title="Cobrança" subtitle="Faturas do V8 Pagamentos e contratos do V8 Assinaturas" />
      {erro && <ErrorState message={erro} onRetry={carregar} />}
      {!painel && !erro && <Skeleton className="h-80" />}
      {painel && (
        <div className="space-y-8">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <KpiTile title="A receber" value={soma(pendentes)} description={`${pendentes.length} fatura(s)`} />
            <KpiTile title="Vencido" value={soma(vencidas)} tone={vencidas.length ? 'danger' : undefined} description={`${vencidas.length} fatura(s)`} />
            <KpiTile title="Recebido no mês" value={soma(pagasMes)} tone="success" description={`${pagasMes.length} fatura(s)`} />
          </div>
          <section>
            <h2 className="text-lg font-bold mb-3">Faturas</h2>
            <Card className="divide-y divide-line">
              {!painel.faturas.length && <EmptyState icon={Receipt} title="Nenhuma fatura" description="As faturas criadas no V8 Pagamentos aparecem aqui." />}
              {painel.faturas.map((f) => <LinhaFatura key={f.id} f={f} hoje={hoje} mensagem={avisos.rows.find((a) => a.status === 'aberto' && a.chave.startsWith(`fatura:${f.id}:`))?.mensagem} onMudou={carregar} />)}
            </Card>
          </section>
          <section>
            <h2 className="text-lg font-bold mb-3">Contratos</h2>
            <Card className="divide-y divide-line">
              {!painel.contratos.length && <EmptyState icon={FileSignature} title="Nenhum contrato" description="Os contratos enviados pelo V8 Assinaturas aparecem aqui." />}
              {painel.contratos.map((c) => {
                const faltam = c.signatarios.filter((s) => s.status !== 'assinado').map((s) => s.nome)
                const pendente = c.status === 'pendente'
                return (
                  <div key={c.id} className="p-4 flex flex-wrap items-start gap-3">
                    <div className="min-w-0 flex-1 basis-60"><div className="font-semibold">{c.titulo}</div><div className="text-sm text-muted">{pendente ? `Falta assinar: ${faltam.join(', ')}` : c.concluido_em ? `Concluído em ${date(c.concluido_em)}` : `Enviado em ${date(c.criado_em)}`}</div></div>
                    <Badge tone={pendente ? 'accent' : c.concluido_em ? 'success' : 'neutral'}>{pendente ? 'Esperando assinatura' : c.concluido_em ? 'Assinado' : 'Cancelado'}</Badge>
                    <a href="https://aceleracao.v8.ia.br/assinar/app/" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-sm text-primary hover:underline"><ExternalLink className="size-3.5" />V8 Assinaturas</a>
                  </div>
                )
              })}
            </Card>
          </section>
        </div>
      )}
    </div>
  )
}

function LinhaFatura({ f, hoje, mensagem, onMudou }: { f: Fatura; hoje: string; mensagem?: string; onMudou: () => Promise<void> }) {
  const { run, busy } = useAction()
  const confirm = useConfirm()
  const toast = useToast()
  const pendente = PENDENTE.includes(f.status)
  const vencida = pendente && !!f.vencimento && f.vencimento < hoje
  const atualizar = (vencimento: string | null, paga: boolean, ok: string) => run(async () => {
    await backend.rpc('v8_fatura_atualizar', { p_id: f.id, p_vencimento: vencimento, p_paga: paga })
    await Promise.all([onMudou(), invalidate('v8_avisos')])
  }, ok)
  const pagar = async () => {
    if (await confirm({ title: 'Marcar como paga?', message: <>Confirme só depois de ver <strong className="text-ink">{money(Number(f.valor))}</strong> na conta. O link do cliente passa a mostrar Pago.</>, confirmLabel: 'Marcar como paga' })) atualizar(f.vencimento, true, 'Pagamento confirmado.')
  }
  // A aba abre no clique, antes da resposta: depois dela o navegador bloquearia.
  const verComprovante = () => {
    const aba = window.open('', '_blank')
    run(async () => {
      try {
        const url = await backend.comprovanteUrl(f.comprovante!)
        if (aba) { aba.opener = null; aba.location.href = url } else window.location.href = url
      } catch (e) {
        aba?.close()
        throw e
      }
    })
  }
  const copiar = async () => {
    try { await navigator.clipboard.writeText(linkDe(f)); toast('success', 'Link copiado.') } catch { toast('error', 'Não foi possível copiar o link.') }
  }
  return (
    <div className="p-4">
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1 basis-60"><div className="font-semibold">{f.cliente}</div><div className="text-sm text-muted">{[f.nota && `Nota ${f.nota}`, f.periodo, f.pago_em && `Paga em ${date(f.pago_em)}`].filter(Boolean).join(' · ')}</div></div>
        <div className="font-bold tabular-nums">{money(Number(f.valor))}</div>
        <Badge tone={vencida ? 'danger' : STATUS[f.status]?.tone}>{vencida && f.status === 'aberta' ? 'Vencida' : STATUS[f.status]?.label ?? f.status}</Badge>
      </div>
      <div className="flex flex-wrap items-center gap-2 mt-3">
        {pendente && <label className="flex items-center gap-2 text-xs font-semibold text-muted">Vencimento<Input type="date" className="!w-auto !h-9" defaultValue={f.vencimento ?? ''} disabled={busy} onBlur={(e) => { const v = e.target.value || null; if (v !== f.vencimento) atualizar(v, false, 'Vencimento salvo.') }} /></label>}
        {f.comprovante && <Button size="sm" icon={FileSearch} disabled={busy} onClick={verComprovante}>Ver comprovante</Button>}
        {pendente && <Button size="sm" variant="success" icon={Check} disabled={busy} onClick={pagar}>Marcar como paga</Button>}
        {/* Sem a migração 0014 o banco não sabe o status anterior: desfazer reabriria o Pix de quem já mandou comprovante. */}
        {f.status === 'paga' && f.comprovante !== undefined && <Button size="sm" variant="ghost" icon={Undo2} disabled={busy} onClick={() => atualizar(f.vencimento, false, 'Pagamento desfeito.')}>Desfazer pagamento</Button>}
        {f.status !== 'rascunho' && f.status !== 'cancelada' && <><Button size="sm" icon={Copy} onClick={copiar}>Copiar link</Button><a href={linkDe(f)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-sm text-primary hover:underline"><ExternalLink className="size-3.5" />Abrir</a></>}
      </div>
      {mensagem && f.status === 'aberta' && <div className="mt-3"><MensagemPronta texto={mensagem} /></div>}
    </div>
  )
}
