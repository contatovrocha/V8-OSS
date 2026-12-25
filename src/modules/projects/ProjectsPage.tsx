import clsx from 'clsx'
import { Archive, ArchiveRestore, CalendarPlus, Check, Copy, FolderKanban, ListPlus, MoreVertical, Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useApp } from '@/app/AppContext'
import { PROJECT_STATUS } from '@/app/labels'
import { useAuth } from '@/auth/AuthContext'
import { PageHeader } from '@/components/layout/AppLayout'
import { Modal, useAction } from '@/components/ui/overlay'
import { Badge, Button, Card, Checkbox, EmptyState, ErrorState, Field, Input, Select, Skeleton } from '@/components/ui/primitives'
import { backend } from '@/data/client'
import { invalidate, useRows } from '@/data/store'
import type { Expert, Project, ProjectPhase, ProjectStatus } from '@/data/types'
import { addDays, date, todayISO } from '@/lib/format'
import { PHASES, phaseDef } from '@/lib/phases'
import { GRUPOS, quando, situacaoProjeto, type SituacaoProjeto } from '@/lib/projetos'
import { ProjectForm } from './ProjectForm'
import { useProjectActions } from './useProjectActions'

export function StatusSelect({ project, disabled }: { project: Project; disabled?: boolean }) {
  const { setStatus } = useProjectActions()
  const st = PROJECT_STATUS[project.status]
  if (disabled) return <Badge tone={st.tone} dot>{st.label}</Badge>
  return (
    <Select
      aria-label="Status do projeto"
      className={clsx('!h-7 !w-auto !text-xs !rounded-full font-semibold !pr-7', st.tone === 'success' && '!text-success !border-success/30', st.tone === 'accent' && '!text-accent !border-accent/30')}
      value={project.status}
      onClick={(e) => e.stopPropagation()}
      onChange={(e) => setStatus(project, e.target.value as ProjectStatus)}
    >
      {Object.entries(PROJECT_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
    </Select>
  )
}

export function ProjectMenu({ project, onEdit }: { project: Project; onEdit: () => void }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const a = useProjectActions()
  useEffect(() => {
    const h = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false)
    document.addEventListener('mousedown', h)
    return () => document.removeEventListener('mousedown', h)
  }, [])
  const item = 'w-full flex items-center gap-2 px-3 py-2 text-sm hover:bg-surface-3 text-left'
  return (
    <div className="relative" ref={ref} onClick={(e) => e.stopPropagation()}>
      <button className="size-8 grid place-items-center rounded-full text-muted hover:text-ink hover:bg-surface-3" onClick={() => setOpen((o) => !o)} aria-label="Ações do projeto"><MoreVertical className="size-4" /></button>
      {open && (
        <div className="absolute right-0 z-30 mt-1 w-48 card !bg-surface-2 py-1 overflow-hidden animate-fade-up" onClick={() => setOpen(false)}>
          <button className={item} onClick={onEdit}><Pencil className="size-4" />Editar</button>
          <button className={item} onClick={() => a.duplicate(project)}><Copy className="size-4" />Duplicar</button>
          {project.archived ? (
            <button className={item} onClick={() => a.archive(project, false)}><ArchiveRestore className="size-4" />Restaurar</button>
          ) : (
            <button className={item} onClick={() => a.archive(project, true)}><Archive className="size-4" />Arquivar</button>
          )}
          <button className={clsx(item, 'text-danger')} onClick={() => a.remove(project)}><Trash2 className="size-4" />Excluir</button>
        </div>
      )}
    </div>
  )
}

type Item = { project: Project; s: SituacaoProjeto }

/** Gestão de projetos: cada linha diz o que vem agora, e o que falta se resolve nela mesma. */
export default function ProjectsPage() {
  const app = useApp()
  const { isAdmin } = useAuth()
  const projects = useRows('projects')
  const phases = useRows('project_phases')
  const stages = useRows('launch_stages')
  const tasks = useRows('tasks')
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const [q, setQ] = useState('')
  const [showArchived, setShowArchived] = useState(false)
  const [editing, setEditing] = useState<Project | null | 'new'>(params.get('novo') ? 'new' : null)
  const [dating, setDating] = useState<Item | null>(null)
  const [tasking, setTasking] = useState<Project | null>(null)
  const hoje = todayISO()

  const items = useMemo<Item[]>(() => {
    const dados = { tarefas: tasks.rows, etapas: stages.rows, fases: phases.rows }
    return app.projects.filter((p) => p.archived === showArchived).map((project) => ({ project, s: situacaoProjeto(project, dados, hoje) }))
  }, [app.projects, showArchived, tasks.rows, stages.rows, phases.rows, hoje])

  const expertOf = (p: Project) => app.experts.find((e) => e.id === p.expert_id)
  const term = q.trim().toLowerCase()
  const visible = items
    .filter(({ project: p }) => !term || `${p.name} ${p.category} ${expertOf(p)?.full_name ?? ''}`.toLowerCase().includes(term))
    .sort((a, b) => (a.s.prazo ?? '9999').localeCompare(b.s.prazo ?? '9999') || a.project.name.localeCompare(b.project.name, 'pt-BR'))
  const groups = showArchived
    ? [{ value: 'arquivados', label: 'Arquivados', list: visible }]
    : GRUPOS.map((g) => ({ ...g, list: visible.filter((i) => i.s.grupo === g.value) }))
  const count = (g: SituacaoProjeto['grupo']) => items.filter((i) => i.s.grupo === g).length
  const resumo = [
    `${items.length} ${items.length === 1 ? 'projeto' : 'projetos'}`,
    count('atencao') && `${count('atencao')} para resolver agora`,
    count('sem_data') && `${count('sem_data')} sem data`,
  ].filter(Boolean).join(' · ')

  const loading = [projects, phases, stages, tasks].some((r) => r.loading && !r.rows.length)
  const error = projects.error ?? phases.error ?? stages.error ?? tasks.error
  const close = () => {
    setEditing(null)
    if (params.get('novo')) setParams({})
  }

  return (
    <div className="max-w-6xl">
      <PageHeader
        title="Projetos"
        subtitle={loading ? 'Carregando' : showArchived ? 'Projetos fora da operação' : resumo}
        actions={isAdmin && <Button variant="primary" icon={Plus} onClick={() => setEditing('new')}>Novo projeto</Button>}
      />
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3 mb-6">
        <div className="relative w-full sm:w-72">
          <Search className="size-4 absolute left-3 top-1/2 -translate-y-1/2 text-faint" />
          <Input className="pl-9" aria-label="Buscar projeto ou expert" placeholder="Buscar projeto ou expert" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        {isAdmin && (
          <Select className="!w-auto max-w-full" value={app.expertId} onChange={(e) => app.setExpertId(e.target.value)} aria-label="Filtrar por expert">
            <option value="all">Todos os experts</option>
            {app.experts.map((e) => <option key={e.id} value={e.id}>{e.full_name}</option>)}
          </Select>
        )}
        <Checkbox checked={showArchived} onChange={setShowArchived} label="Ver arquivados" />
      </div>

      {error && <div className="mb-5"><ErrorState message={error} onRetry={() => { projects.reload(); phases.reload(); stages.reload(); tasks.reload() }} /></div>}
      {loading ? (
        <div className="space-y-3">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-24" />)}</div>
      ) : visible.length === 0 ? (
        !error && <Card><EmptyState icon={FolderKanban} title={term ? 'Nenhum projeto com essa busca' : showArchived ? 'Nenhum projeto arquivado' : 'Nenhum projeto ainda'} description={term ? 'Confira a escrita ou limpe a busca.' : undefined} action={term ? <Button onClick={() => setQ('')}>Limpar busca</Button> : isAdmin && !showArchived && <Button variant="primary" icon={Plus} onClick={() => setEditing('new')}>Novo projeto</Button>} /></Card>
      ) : (
        <div className="space-y-8">
          {groups.filter((g) => g.list.length).map((g) => (
            <section key={g.value} aria-label={g.label}>
              <h2 className="text-lg font-bold mb-3">{g.label} <span className="text-muted font-semibold tabular-nums">{g.list.length}</span></h2>
              <Card className="divide-y divide-line">
                {g.list.map((i) => (
                  <ProjectRow
                    key={i.project.id}
                    item={i}
                    expert={expertOf(i.project)}
                    phases={phases.rows.filter((f) => f.project_id === i.project.id)}
                    onEdit={() => setEditing(i.project)}
                    onDate={() => setDating(i)}
                    onTask={() => setTasking(i.project)}
                  />
                ))}
              </Card>
            </section>
          ))}
        </div>
      )}
      {editing && <ProjectForm project={editing === 'new' ? null : editing} onClose={close} onSaved={(p) => editing === 'new' && navigate(`/projetos/${p.id}`)} />}
      {dating && <DateDialog item={dating} onClose={() => setDating(null)} />}
      {tasking && <TaskDialog project={tasking} onClose={() => setTasking(null)} />}
    </div>
  )
}

function ProjectRow({ item: { project: p, s }, expert, phases, onEdit, onDate, onTask }: { item: Item; expert?: Expert; phases: ProjectPhase[]; onEdit: () => void; onDate: () => void; onTask: () => void }) {
  const { isAdmin } = useAuth()
  const { archive } = useProjectActions()
  const { run, busy } = useAction()
  const manage = isAdmin && !p.archived
  const late = s.dias !== null && s.dias < 0 && s.grupo !== 'parado'
  const t = s.proximo.tarefa
  const finish = () => run(async () => {
    await backend.update('tasks', t!.id, { status: 'concluida' })
    await invalidate('tasks', 'activity_log')
  }, 'Tarefa concluída.')

  return (
    <article className="relative grid grid-cols-[64px_minmax(0,1fr)_40px] lg:grid-cols-[72px_minmax(0,1fr)_minmax(0,1.1fr)_150px_40px] xl:grid-cols-[72px_minmax(0,1.1fr)_minmax(0,1.2fr)_240px_40px] gap-x-4 lg:gap-x-6 gap-y-4 p-4 items-start lg:items-center transition hover:bg-surface-2/60">
      <Portrait expert={expert} />
      <div className="min-w-0 self-center">
        <h3 className="font-bold text-[17px] leading-snug break-words"><Link to={`/projetos/${p.id}`} className="after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-primary">{p.name}</Link></h3>
        <p className="text-sm text-muted mt-0.5">{expert?.full_name ?? 'Sem expert'}</p>
        {p.is_demo && <Badge tone="warning" className="mt-1.5">Exemplo</Badge>}
      </div>

      <div className="min-w-0 col-span-3 lg:col-span-1 lg:order-none order-1">
        <div className="flex items-start gap-3">
          {t && manage && (
            <button type="button" disabled={busy} onClick={finish} aria-label={`Concluir tarefa: ${t.title}`} title="Concluir tarefa" className="group relative mt-0.5 size-5 shrink-0 rounded-full border-2 border-line-strong grid place-items-center hover:border-success focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-50 before:absolute before:-inset-2.5">
              <Check className="size-3 text-success opacity-0 group-hover:opacity-100" />
            </button>
          )}
          <div className="min-w-0">
            <p className="text-sm font-semibold break-words">{s.proximo.texto}</p>
            {t && (
              <p className="text-xs text-muted mt-0.5">
                {t.due_date ? <span className={clsx(s.atrasadas > 0 && 'text-danger font-semibold')}>{s.atrasadas > 0 ? `Venceu em ${date(t.due_date)}` : `Até ${date(t.due_date)}`}</span> : 'Sem prazo'}
                {s.abertas > 1 && <> · <Link to={`/projetos/${p.id}?aba=tarefas`} className="relative underline underline-offset-2 hover:text-ink">mais {s.abertas - 1}</Link></>}
              </p>
            )}
          </div>
        </div>
        <Phases phases={phases} />
      </div>

      <div className="col-span-3 lg:col-span-1 order-2 lg:order-none flex flex-wrap lg:flex-col items-center lg:items-start justify-between gap-2">
        {s.prazo && (
          <div>
            <div className={clsx('text-sm font-bold', late && 'text-danger')}>{s.dias !== null && quando(s.dias)}</div>
            <div className="text-xs text-muted tabular-nums">{date(s.prazo)}</div>
          </div>
        )}
        {manage && (
          <div className="relative flex flex-wrap gap-2">
            {late ? (
              <>
                <Button size="sm" onClick={onDate}>Nova data</Button>
                <Button size="sm" variant="ghost" onClick={() => archive(p, true)}>Arquivar</Button>
              </>
            ) : (
              <>
                {!s.prazo && <Button size="sm" icon={CalendarPlus} onClick={onDate}>Marcar data</Button>}
                <Button size="sm" variant={s.prazo ? 'secondary' : 'ghost'} icon={ListPlus} onClick={onTask}>Tarefa</Button>
              </>
            )}
          </div>
        )}
      </div>
      <div className="col-start-3 row-start-1 lg:col-start-auto lg:row-start-auto justify-self-end">{isAdmin && <ProjectMenu project={p} onEdit={onEdit} />}</div>
    </article>
  )
}

function Portrait({ expert }: { expert?: Expert }) {
  const cls = 'w-16 lg:w-[72px] h-20 rounded-xl bg-surface-3'
  const initials = (expert?.full_name ?? '?').split(' ').filter(Boolean).slice(0, 2).map((x) => x[0]).join('').toUpperCase()
  return expert?.photo_url
    ? <img src={expert.photo_url} alt="" loading="lazy" className={clsx(cls, 'object-cover object-top')} />
    : <div aria-hidden className={clsx(cls, 'grid place-items-center text-lg font-extrabold text-muted')}>{initials}</div>
}

/** As 8 fases da V8 em segmentos: cheio é concluída, contorno é a fase em andamento. */
function Phases({ phases }: { phases: ProjectPhase[] }) {
  const statusOf = (n: number) => phases.find((f) => f.phase_number === n)?.status
  const done = phases.filter((f) => f.status === 'concluida').length
  const current = phaseDef(phases.find((f) => f.status === 'andamento')?.phase_number)
  const label = `${done} de 8 fases${current ? `, agora na ${current.code}` : ''}`
  return (
    <div className="flex items-center gap-3 mt-2.5">
      <div className="flex gap-1 w-32 shrink-0" aria-hidden>
        {PHASES.map((d) => {
          const st = statusOf(d.number)
          return <span key={d.number} title={`${d.code}, ${d.name}`} className={clsx('h-1.5 flex-1 rounded-full', st === 'concluida' ? 'bg-accent' : st === 'andamento' ? 'ring-1 ring-inset ring-accent' : 'bg-surface-3')} />
        })}
      </div>
      <span className="text-xs text-muted">{label}</span>
    </div>
  )
}

function DateDialog({ item: { project: p, s }, onClose }: { item: Item; onClose: () => void }) {
  const { run, busy } = useAction()
  const [value, setValue] = useState('')
  // Sem evento, mas com conclusão prevista, é a conclusão que muda.
  const field = !p.event_date && p.end_date ? 'end_date' : 'event_date'
  const early = !!value && !!p.start_date && value < p.start_date
  const save = () => run(async () => {
    await backend.update('projects', p.id, { [field]: value })
    await invalidate('projects', 'activity_log')
    onClose()
  }, `${p.name}: ${date(value)}.`)
  return (
    <Modal open size="sm" onClose={onClose} title={s.prazo ? 'Nova data' : 'Marcar data'} subtitle={p.name} footer={<><Button variant="ghost" onClick={onClose}>Cancelar</Button><Button variant="primary" disabled={!value || early} loading={busy} onClick={save}>Salvar data</Button></>}>
      <Field label={field === 'event_date' ? 'Data do evento' : 'Conclusão prevista'} error={early ? `O projeto começa em ${date(p.start_date)}. Escolha uma data depois disso.` : null}>
        <Input autoFocus type="date" min={todayISO()} value={value} onChange={(e) => setValue(e.target.value)} />
      </Field>
    </Modal>
  )
}

function TaskDialog({ project: p, onClose }: { project: Project; onClose: () => void }) {
  const { run, busy } = useAction()
  const [title, setTitle] = useState('')
  const [due, setDue] = useState(addDays(todayISO(), 3))
  const [who, setWho] = useState('')
  const save = () => run(async () => {
    await backend.insert('tasks', { project_id: p.id, phase_number: null, title: title.trim(), description: '', assignee: who.trim(), priority: 'media', start_date: todayISO(), due_date: due || null, status: 'a_fazer', checklist: [], sort_order: 0, is_demo: false })
    await invalidate('tasks', 'activity_log')
    onClose()
  }, 'Tarefa criada.')
  return (
    <Modal open size="sm" onClose={onClose} title="Nova tarefa" subtitle={p.name} footer={<><Button variant="ghost" onClick={onClose}>Cancelar</Button><Button variant="primary" type="submit" form="nova-tarefa" disabled={!title.trim()} loading={busy}>Criar tarefa</Button></>}>
      <form id="nova-tarefa" className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (title.trim() && !busy) save() }}>
        <Field label="O que precisa ser feito"><Input autoFocus value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
        <Field label="Prazo"><Input type="date" value={due} onChange={(e) => setDue(e.target.value)} /></Field>
        <Field label="Responsável (opcional)"><Input value={who} onChange={(e) => setWho(e.target.value)} /></Field>
      </form>
    </Modal>
  )
}
