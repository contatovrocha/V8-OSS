import clsx from 'clsx'
import { Contact, ExternalLink, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { PageHeader } from '@/components/layout/AppLayout'
import { MensagemPronta } from '@/components/ui/MensagemPronta'
import { Drawer, useAction, useConfirm } from '@/components/ui/overlay'
import { Badge, Button, Card, EmptyState, ErrorState, Field, Input, Select, Skeleton, Textarea } from '@/components/ui/primitives'
import { backend } from '@/data/client'
import { invalidate, useRows } from '@/data/store'
import type { Cliente, EtapaCliente } from '@/data/types'
import { date, money, todayISO } from '@/lib/format'
import { chaveDe, ETAPAS, etapaDef, linkSeguro } from '@/lib/funil'

export default function ClientesPage() {
  const clientes = useRows('v8_clientes')
  const [params, setParams] = useSearchParams()
  const [etapa, setEtapa] = useState<EtapaCliente | 'todos'>('todos')
  const [busca, setBusca] = useState('')
  const [novo, setNovo] = useState(false)
  const aberto = clientes.rows.find((c) => c.id === params.get('id')) ?? null
  const hoje = todayISO()
  const q = busca.trim().toLowerCase()
  const lista = clientes.rows
    .filter((c) => (etapa === 'todos' ? c.etapa !== 'descartado' : c.etapa === etapa))
    .filter((c) => !q || `${c.nome} ${c.especialidade} ${c.cidade}`.toLowerCase().includes(q))
    .sort((a, b) => ETAPAS.findIndex((e) => e.value === a.etapa) - ETAPAS.findIndex((e) => e.value === b.etapa) || b.created_at.localeCompare(a.created_at))
  const conta = (e: EtapaCliente) => clientes.rows.filter((c) => c.etapa === e).length
  const ativos = clientes.rows.filter((c) => c.etapa === 'fechado')
  const mensal = ativos.reduce((s, c) => s + Number(c.valor_mensal), 0)
  const fechar = () => { setNovo(false); setParams({}, { replace: true }) }

  return (
    <div>
      <PageHeader title="Clientes" subtitle={ativos.length ? `${ativos.length} ativo(s) · ${money(mensal)} por mês` : 'Do primeiro contato ao contrato'} actions={<Button variant="primary" icon={Plus} onClick={() => setNovo(true)}>Novo cliente</Button>} />
      {clientes.error && <ErrorState message={clientes.error} onRetry={clientes.reload} />}
      <div className="flex gap-2 overflow-x-auto pb-3 mb-2" role="group" aria-label="Filtrar por etapa">
        {[{ value: 'todos' as const, label: 'Todos', n: clientes.rows.length - conta('descartado') }, ...ETAPAS.map((e) => ({ value: e.value, label: e.label, n: conta(e.value) }))].map((e) => (
          <button key={e.value} type="button" aria-pressed={etapa === e.value} onClick={() => setEtapa(e.value)} className={clsx('shrink-0 rounded-full border px-3.5 h-10 text-sm font-semibold', etapa === e.value ? 'border-primary bg-primary/15 text-ink' : 'border-line text-muted hover:text-ink')}>
            {e.label} <span className="text-faint tabular-nums">{e.n}</span>
          </button>
        ))}
      </div>
      <Input className="mb-4 max-w-sm" type="search" placeholder="Buscar por nome, especialidade ou cidade" aria-label="Buscar cliente" value={busca} onChange={(e) => setBusca(e.target.value)} />
      {clientes.loading ? <Skeleton className="h-80" /> : !lista.length ? (
        <Card><EmptyState icon={Contact} title={clientes.rows.length ? 'Ninguém neste filtro' : 'Nenhum cliente ainda'} description={clientes.rows.length ? 'Escolha outra etapa ou limpe a busca.' : 'O agente de médicos coloca os contatos aqui. Você também pode cadastrar seus clientes ativos.'} /></Card>
      ) : (
        <Card className="divide-y divide-line">
          {lista.map((c) => (
            <button key={c.id} type="button" onClick={() => setParams({ id: c.id })} className="w-full text-left flex flex-wrap items-start gap-x-4 gap-y-2 p-4 hover:bg-surface-2 transition">
              <span className="min-w-0 flex-1 basis-60">
                <span className="block font-semibold">{c.nome}</span>
                <span className="block text-sm text-muted">{[c.especialidade, c.cidade].filter(Boolean).join(' · ') || 'Sem detalhes'}</span>
                {c.motivo && <span className="block text-sm text-muted mt-1 line-clamp-2">{c.motivo}</span>}
              </span>
              <span className="flex flex-wrap items-center gap-2">
                {c.proximo_em && <span className={clsx('text-xs', c.proximo_em <= hoje ? 'text-danger font-semibold' : 'text-muted')}>Retorno {date(c.proximo_em)}</span>}
                <Badge tone={etapaDef(c.etapa).tone}>{etapaDef(c.etapa).label}</Badge>
              </span>
            </button>
          ))}
        </Card>
      )}
      {(novo || aberto) && <ClienteDrawer key={aberto?.id ?? 'novo'} cliente={novo ? null : aberto} onClose={fechar} />}
    </div>
  )
}

const VAZIO: Partial<Cliente> = { nome: '', especialidade: '', cidade: '', registro: '', telefone: '', email: '', site: '', instagram: '', motivo: '', mensagem: '', fontes: [], etapa: 'novo', origem: 'manual', valor_mensal: 0, dia_vencimento: null, proximo_passo: '', proximo_em: null, notas: '' }

function ClienteDrawer({ cliente, onClose }: { cliente: Cliente | null; onClose: () => void }) {
  const [d, setD] = useState<Partial<Cliente>>(cliente ?? VAZIO)
  const [erros, setErros] = useState<Record<string, string>>({})
  const { run, busy } = useAction()
  const confirm = useConfirm()
  const set = <K extends keyof Cliente>(k: K, v: Cliente[K]) => setD((s) => ({ ...s, [k]: v }))
  const salvar = () => {
    const e: Record<string, string> = {}
    if (!d.nome?.trim()) e.nome = 'Informe o nome.'
    if (d.dia_vencimento != null && (!Number.isInteger(d.dia_vencimento) || d.dia_vencimento < 1 || d.dia_vencimento > 28)) e.dia = 'Use um dia de 1 a 28.'
    if (!Number.isFinite(d.valor_mensal) || d.valor_mensal! < 0) e.valor = 'Informe um valor válido.'
    setErros(e)
    if (Object.keys(e).length) return
    run(async () => {
      if (cliente) await backend.update('v8_clientes', cliente.id, d)
      else await backend.insert('v8_clientes', { ...d, chave: chaveDe(d as Cliente) ?? `manual:${crypto.randomUUID()}` })
      await invalidate('v8_clientes')
      onClose()
    }, 'Cliente salvo.')
  }
  const excluir = async () => {
    if (!cliente || !(await confirm({ title: 'Excluir cliente?', message: <>Para um contato que não interessa, prefira a etapa Descartado: assim o agente não traz <strong className="text-ink">{cliente.nome}</strong> de novo.</>, tone: 'danger', confirmLabel: 'Excluir' }))) return
    run(async () => { await backend.remove('v8_clientes', cliente.id); await invalidate('v8_clientes'); onClose() }, 'Cliente excluído.')
  }
  const txt = (k: 'especialidade' | 'cidade' | 'registro' | 'telefone' | 'email' | 'site' | 'instagram' | 'proximo_passo', label: string, type = 'text') => (
    <Field label={label}><Input type={type} value={d[k] ?? ''} onChange={(e) => set(k, e.target.value)} /></Field>
  )
  const links = [d.site && { rotulo: 'Site', url: linkSeguro(d.site) }, d.instagram && { rotulo: 'Instagram', url: linkSeguro(/instagram\.com/i.test(d.instagram) ? d.instagram : `instagram.com/${d.instagram.replace(/^@/, '')}`) }, ...(d.fontes ?? []).map((f, i) => ({ rotulo: `Fonte ${i + 1}`, url: linkSeguro(f) }))].filter((l): l is { rotulo: string; url: string } => !!l && !!l.url)
  return (
    <Drawer open onClose={onClose} title={cliente?.nome ?? 'Novo cliente'} subtitle={cliente ? `Entrou em ${date(cliente.created_at)}` : undefined}
      footer={<>{cliente && <Button variant="danger" icon={Trash2} onClick={excluir} className="mr-auto">Excluir</Button>}<Button variant="ghost" onClick={onClose}>Cancelar</Button><Button variant="primary" loading={busy} onClick={salvar}>Salvar</Button></>}>
      <div className="space-y-4">
        {cliente?.motivo && <div><h4 className="text-xs font-semibold text-muted mb-1">Por que abordar</h4><p className="text-sm">{cliente.motivo}</p></div>}
        {links.length > 0 && <div className="flex flex-wrap gap-x-4 gap-y-2 text-sm">{links.map((l) => <a key={l.rotulo} href={l.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline"><ExternalLink className="size-3.5" />{l.rotulo}</a>)}</div>}
        {d.mensagem && <MensagemPronta texto={d.mensagem} telefone={d.telefone} />}
        <Field label="Etapa"><Select value={d.etapa} onChange={(e) => set('etapa', e.target.value as EtapaCliente)}>{ETAPAS.map((e) => <option key={e.value} value={e.value}>{e.label}</option>)}</Select></Field>
        <div className="grid sm:grid-cols-2 gap-3">
          {txt('proximo_passo', 'Próximo passo')}
          <Field label="Data do retorno"><Input type="date" value={d.proximo_em ?? ''} onChange={(e) => set('proximo_em', e.target.value || null)} /></Field>
        </div>
        <Field label="Nome" required error={erros.nome}><Input value={d.nome} invalid={!!erros.nome} onChange={(e) => set('nome', e.target.value)} /></Field>
        <div className="grid sm:grid-cols-2 gap-3">
          {txt('especialidade', 'Especialidade ou ramo')}{txt('cidade', 'Cidade')}{txt('telefone', 'Telefone ou WhatsApp', 'tel')}{txt('email', 'E-mail', 'email')}{txt('site', 'Site')}{txt('instagram', 'Instagram')}{txt('registro', 'CRM')}
        </div>
        {d.etapa === 'fechado' && (
          <div className="grid sm:grid-cols-2 gap-3">
            <Field label="Valor por mês (R$)" error={erros.valor}><Input type="number" min={0} step="0.01" value={d.valor_mensal ?? 0} onChange={(e) => set('valor_mensal', e.target.valueAsNumber)} /></Field>
            <Field label="Dia do vencimento" error={erros.dia} hint="O agente de cobrança avisa 7 dias antes."><Input type="number" min={1} max={28} value={d.dia_vencimento ?? ''} onChange={(e) => set('dia_vencimento', e.target.value ? +e.target.value : null)} /></Field>
          </div>
        )}
        <Field label="Mensagem de abordagem"><Textarea value={d.mensagem} onChange={(e) => set('mensagem', e.target.value)} /></Field>
        <Field label="Anotações"><Textarea value={d.notas} onChange={(e) => set('notas', e.target.value)} /></Field>
      </div>
    </Drawer>
  )
}
