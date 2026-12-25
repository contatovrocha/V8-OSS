import { ExternalLink, Search, Stethoscope } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { PageHeader } from '@/components/layout/AppLayout'
import { MensagemPronta } from '@/components/ui/MensagemPronta'
import { useAction } from '@/components/ui/overlay'
import { Badge, Button, Card, EmptyState, ErrorState, Field, Input, Skeleton } from '@/components/ui/primitives'
import { backend } from '@/data/client'
import { invalidate, refresh, useRows } from '@/data/store'
import type { Cliente } from '@/data/types'
import { date } from '@/lib/format'
import { etapaDef, linkSeguro } from '@/lib/funil'

const LIMITE_MS = 160_000

export default function MedicosPage() {
  const clientes = useRows('v8_clientes')
  const agentes = useRows('v8_agentes')
  const [especialidade, setEspecialidade] = useState('Dermatologia')
  const [regiao, setRegiao] = useState('Alphaville, Barueri')
  const [pronto, setPronto] = useState<boolean | null>(null)
  const [busca, setBusca] = useState<{ inicio: number; antes: string | null } | null>(null)
  const [seg, setSeg] = useState(0)
  const [aviso, setAviso] = useState('')
  const agente = agentes.rows.find((a) => a.slug === 'medicos')
  const execucao = agente?.ultima_execucao ?? null
  const lista = clientes.rows.filter((c) => c.origem === 'medicos' && c.etapa !== 'descartado').sort((a, b) => Number(b.etapa === 'novo') - Number(a.etapa === 'novo') || b.created_at.localeCompare(a.created_at))
  const novos = lista.filter((c) => c.etapa === 'novo').length

  useEffect(() => {
    let vivo = true
    backend.rpc<{ pronto: boolean }>('buscar_medicos', { consultar: true }).then((r) => vivo && setPronto(!!r.pronto), () => vivo && setPronto(false))
    return () => { vivo = false }
  }, [])

  // A busca roda no servidor: enquanto ela não termina, a lista é relida a cada 5 segundos.
  useEffect(() => {
    if (!busca) return
    const t = setInterval(() => {
      const passou = Date.now() - busca.inicio
      setSeg(Math.round(passou / 1000))
      if (passou > LIMITE_MS) {
        setBusca(null)
        setAviso('A busca não terminou no tempo esperado. Tente um bairro ou uma especialidade só.')
      }
    }, 1000)
    const r = setInterval(() => { void refresh('v8_clientes'); void refresh('v8_agentes') }, 5000)
    return () => { clearInterval(t); clearInterval(r) }
  }, [busca])

  useEffect(() => {
    if (!busca || execucao === busca.antes) return
    setBusca(null)
    setAviso(agente?.ultimo_resumo ?? 'Busca terminada.')
    void refresh('v8_clientes')
  }, [busca, execucao, agente?.ultimo_resumo])

  const buscar = async (e: FormEvent) => {
    e.preventDefault()
    if (busca || !especialidade.trim() || !regiao.trim()) return
    setAviso('')
    setSeg(0)
    setBusca({ inicio: Date.now(), antes: execucao })
    try {
      await backend.rpc('buscar_medicos', { especialidade, regiao })
    } catch (err) {
      setBusca(null)
      setAviso(err instanceof Error ? err.message : 'Não foi possível começar a busca.')
    }
  }

  return (
    <div>
      <PageHeader title="Médicos" subtitle={novos ? `${novos} para abordar` : 'Contatos para abordar'} />
      <Card className="p-4 mb-6">
        <form onSubmit={buscar} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <Field label="Especialidade"><Input value={especialidade} maxLength={80} onChange={(e) => setEspecialidade(e.target.value)} /></Field>
          <Field label="Cidade ou bairro"><Input value={regiao} maxLength={80} onChange={(e) => setRegiao(e.target.value)} /></Field>
          <Button type="submit" variant="primary" icon={Search} loading={!!busca} disabled={!pronto}>{busca ? 'Buscando' : 'Buscar médicos'}</Button>
        </form>
        <p role="status" className="text-sm text-muted mt-3 empty:hidden">
          {busca ? `Pesquisando há ${seg} s. Pode levar até 2 minutos, e os nomes aparecem abaixo.` : aviso || (pronto === false ? 'Falta ligar a chave da pesquisa. Enquanto isso, a busca automática traz nomes novos todo dia às 7h41.' : '')}
        </p>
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
