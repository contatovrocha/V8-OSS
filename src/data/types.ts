// Entidades do V8 OS. Os nomes das tabelas e colunas espelham o schema do Supabase
// (supabase/migrations/0001_schema.sql), para que os dois backends sejam intercambiáveis.

/** Camadas de acesso: owner (dono) > admin (todos os experts) > expert (membro: só experts vinculados). */
export type Role = 'owner' | 'admin' | 'expert'

/** Função da pessoa no time. Informativa: não concede permissão. */
export type Funcao = 'expert' | 'estrategista' | 'gestor_trafego' | 'closer' | 'sdr' | 'social_seller' | 'gerente_projeto'

export interface Profile {
  id: string
  email: string
  full_name: string
  role: Role
  avatar_url?: string | null
  funcao?: Funcao | null
  /** Primeiro acesso (convite aceito). null = convite pendente. */
  activated_at?: string | null
  created_at: string
}

export interface ExpertPermissions {
  can_edit_profile: boolean
  can_upload_photo: boolean
  can_edit_movements: boolean
  can_edit_tasks: boolean
  can_manage_phases: boolean
  can_edit_finance: boolean
  visible_modules: string[]
}

export interface SocialLink {
  label: string
  url: string
}

export interface ExpertProfileContent {
  full_name: string
  professional_name: string
  title: string
  bio: string
  career_story: string
  value_proposition: string
  positioning: string
  target_audience: string
  differentiators: string[]
  authority_topics: string[]
  social_links: SocialLink[]
  website: string
  videos: SocialLink[]
  media: SocialLink[]
}

export interface Expert extends ExpertProfileContent {
  id: string
  photo_url: string | null
  draft: Partial<ExpertProfileContent> | null
  published_at: string | null
  permissions: ExpertPermissions
  is_demo: boolean
  created_at: string
  updated_at: string
}

export interface UserExpert {
  id: string
  user_id: string
  expert_id: string
  funcao?: Funcao | null
  /** Pode adicionar e remover colaboradores na equipe deste expert. */
  can_manage_team?: boolean
  added_by?: string | null
  created_at?: string
}

/** Link público somente leitura de uma seção: de um projeto (project_id) ou da seção inteira (null). */
export interface SectionShare {
  id: string
  section_id: string
  project_id: string | null
  token: string
  created_at: string
}

/** Banco de fotos para criativos e páginas: qualquer expert ou convidado. */
export interface CreativePerson {
  id: string
  name: string
  title: string
  photo_url: string
  expert_id: string | null
  created_by?: string | null
  created_at: string
}

export type EventFormat = 'online' | 'presencial'

/** Uma atualização de campanha (versão): informações do evento que alimentam página e criativos. */
export interface ProjectUpdate {
  id: string
  project_id: string
  status: 'rascunho' | 'publicado'
  event_date: string | null
  event_time: string
  format: EventFormat
  city: string
  venue: string
  platform: string
  with_price: boolean
  price: number | null
  full_price: number | null
  checkout_url: string
  promise: string
  headline: string
  subheadline: string
  cta_label: string
  spots: number | null
  extras: { bonus?: string; garantia?: string; whatsapp?: string }
  hero_person_id: string | null
  published_at: string | null
  created_by?: string | null
  created_at: string
  updated_at: string
}

export type CreativeFormat = 'feed' | 'stories'
export type CreativeLayout = 'destaque' | 'dividido' | 'convite' | 'grupo'

/** Conteúdo de um criativo: tudo o que o modelo precisa para ser desenhado de novo. */
export interface CreativeContent {
  kicker: string
  headline: string
  subheadline: string
  show_price: boolean
  price: number | null
  full_price: number | null
  date_label: string
  format_label: string
  location_label: string
  cta: string
  person_ids: string[]
}

export interface Creative {
  id: string
  project_id: string
  update_id: string | null
  format: CreativeFormat
  layout: CreativeLayout
  angle: string
  content: CreativeContent
  image_url: string | null
  status: 'rascunho' | 'aprovado' | 'ajuste'
  notes: string
  created_by?: string | null
  created_at: string
  updated_at: string
}

/** Links importantes do projeto: visíveis e editáveis somente pelo dono. */
export interface ProjectLinks {
  id: string
  project_id: string
  links: LinkItem[]
  updated_at?: string
}

export type ProjectStatus = 'ativo' | 'inativo' | 'estruturacao'

export interface LinkItem {
  label: string
  url: string
}

export interface Project {
  id: string
  expert_id: string
  name: string
  description: string
  category: string
  launch_type: string
  start_date: string | null
  end_date: string | null
  event_date: string | null
  revenue_goal: number
  sales_goal: number
  traffic_budget: number
  status: ProjectStatus
  archived: boolean
  current_phase: number | null
  cover_url: string | null
  links: LinkItem[]
  internal_notes: string
  team: string[]
  ad_account_id: string | null
  /** Endereço da página pública do evento (/e/<slug>). */
  public_slug?: string | null
  /** Token do link público dos criativos aprovados do projeto. */
  creatives_share_token?: string | null
  is_demo: boolean
  created_at: string
  updated_at: string
}

export type PhaseStatus = 'bloqueada' | 'disponivel' | 'andamento' | 'concluida'

export interface ChecklistItem {
  id: string
  label: string
  done: boolean
}

export interface ProjectPhase {
  id: string
  project_id: string
  phase_number: number
  status: PhaseStatus
  started_at: string | null
  completed_at: string | null
  completed_by: string | null
  owner: string
  checklist: ChecklistItem[]
  notes: string
  links: LinkItem[]
  updated_at: string
}

export interface PhaseHistory {
  id: string
  project_id: string
  phase_number: number
  action: string
  from_status: PhaseStatus | null
  to_status: PhaseStatus | null
  user_id: string | null
  user_name: string
  note: string
  created_at: string
}

export type MovementStatus = 'publicado' | 'rascunho' | 'desativado'

export interface Movement {
  id: string
  expert_id: string
  project_id: string | null
  name: string
  cover_url: string | null
  description: string
  category: string
  status: MovementStatus
  sort_order: number
  external_url: string
  expert_editable: boolean
  is_demo: boolean
  created_at: string
  updated_at: string
}

export interface PageType {
  id: string
  name: string
  is_custom: boolean
  created_at: string
}

export type PageStatus = 'planejada' | 'producao' | 'revisao' | 'publicada' | 'pausada'

export interface LaunchPage {
  id: string
  project_id: string
  name: string
  page_type_id: string
  published_url: string
  edit_url: string
  tool: string
  owner: string
  status: PageStatus
  published_at: string | null
  conversion_goal: number | null
  conversion_current: number | null
  notes: string
  preview_url: string | null
  archived: boolean
  is_demo: boolean
  created_at: string
  updated_at: string
}

export type AdAccountStatus = 'demo' | 'pendente' | 'conectada' | 'erro' | 'expirada'

export interface AdAccount {
  id: string
  name: string
  platform: 'meta'
  external_id: string
  status: AdAccountStatus
  currency: string
  last_sync_at: string | null
  last_sync_status: 'ok' | 'erro' | null
  last_error: string | null
  is_demo: boolean
  created_at: string
}

export interface Campaign {
  id: string
  ad_account_id: string
  project_id: string | null
  external_id: string
  name: string
  objective: string
  status: string
  is_demo: boolean
  created_at: string
}

export interface AdSet {
  id: string
  campaign_id: string
  external_id: string
  name: string
  status: string
  is_demo: boolean
  created_at: string
}

export interface Ad {
  id: string
  ad_set_id: string
  campaign_id: string
  ad_account_id: string
  project_id: string | null
  external_id: string
  name: string
  status: string
  platform: string
  placement: string
  creative_type: 'imagem' | 'video' | 'carrossel'
  thumbnail_url: string | null
  video_url: string | null
  primary_text: string
  headline: string
  description: string
  is_demo: boolean
  created_at: string
}

export interface AdMetricDaily {
  id: string
  ad_id: string
  ad_account_id: string
  date: string
  spend: number
  impressions: number
  reach: number
  link_clicks: number
  leads: number
  purchases: number
  purchase_value: number
  attribution_setting: string
  source: 'demo' | 'meta' | 'manual'
  synced_at: string
  is_demo: boolean
}

export interface Product {
  id: string
  project_id: string
  name: string
  price: number
  active: boolean
  is_demo: boolean
  created_at: string
}

export type SaleStatus = 'pendente' | 'aprovada' | 'reembolsada' | 'cancelada'

export interface Sale {
  id: string
  project_id: string
  product_id: string
  order_ref: string
  sale_date: string
  gross_amount: number
  discount: number
  fees: number
  refund_amount: number
  payment_method: string
  status: SaleStatus
  origin: string
  notes: string
  external_source: string | null
  external_id: string | null
  is_demo: boolean
  created_at: string
  updated_at: string
}

export interface ExpenseCategory {
  id: string
  name: string
  is_traffic: boolean
}

export interface Expense {
  id: string
  project_id: string
  description: string
  category: string
  expense_date: string
  amount: number
  payment_method: string
  status: 'pendente' | 'paga' | 'cancelada'
  owner: string
  receipt_url: string | null
  notes: string
  // Quando preenchido em uma despesa de tráfego, indica que o gasto já é contabilizado
  // pela sincronização dessa conta de anúncios e não deve ser somado de novo.
  ad_account_id: string | null
  is_demo: boolean
  created_at: string
  updated_at: string
}

export type TaskStatus = 'a_fazer' | 'andamento' | 'revisao' | 'concluida' | 'bloqueada'
export type TaskPriority = 'baixa' | 'media' | 'alta' | 'urgente'

export interface Task {
  id: string
  project_id: string
  phase_number: number | null
  title: string
  description: string
  assignee: string
  priority: TaskPriority
  start_date: string | null
  due_date: string | null
  status: TaskStatus
  checklist: ChecklistItem[]
  sort_order: number
  is_demo: boolean
  created_at: string
  updated_at: string
}

export interface TaskComment {
  id: string
  task_id: string
  user_id: string
  user_name: string
  body: string
  created_at: string
}

export interface TaskTemplate {
  id: string
  phase_number: number
  title: string
  description: string
  priority: TaskPriority
  checklist: string[]
  offset_days: number
  created_at: string
}

export interface FileRecord {
  id: string
  project_id: string | null
  entity_type: string
  entity_id: string | null
  name: string
  url: string
  mime: string
  size: number
  uploaded_by: string
  created_at: string
}

export interface ActivityLog {
  id: string
  project_id: string | null
  expert_id: string | null
  entity_type: string
  entity_id: string | null
  action: string
  summary: string
  user_id: string | null
  user_name: string
  is_audit: boolean
  data: Record<string, unknown> | null
  created_at: string
}

export type FieldType =
  | 'text'
  | 'textarea'
  | 'number'
  | 'currency'
  | 'date'
  | 'datetime'
  | 'select'
  | 'multiselect'
  | 'checkbox'
  | 'url'
  | 'image'
  | 'file'
  | 'status'
  | 'project'
  | 'expert'

export interface FieldConfig {
  key: string
  label: string
  type: FieldType
  required: boolean
  options: string[]
  show_in_card: boolean
  show_in_table: boolean
  filterable: boolean
}

export interface SectionConfig {
  id: string
  name: string
  slug: string
  icon: string
  description: string
  menu_position: number
  roles: Role[]
  project_id: string | null
  expert_id: string | null
  visible_to_expert: boolean
  expert_can_edit: boolean
  active: boolean
  fields: FieldConfig[]
  /** Preenchido = a seção tem link público somente leitura (galeria compartilhável). */
  share_token?: string | null
  created_at: string
  updated_at: string
}

export interface SectionRecord {
  id: string
  section_id: string
  project_id: string | null
  expert_id: string | null
  data: Record<string, unknown>
  created_by: string
  created_at: string
  updated_at: string
}

export type PhaseTransitionRule = 'next_available' | 'manual'

export interface AppSettings {
  id: string
  brand_name: string
  operation_name: string
  primary_color: string
  success_color: string
  accent_color: string
  danger_color: string
  logo_url: string | null
  timezone: string
  phase_transition_rule: PhaseTransitionRule
  top_product_metric: 'quantidade' | 'faturamento'
  disabled_modules: string[]
  updated_at: string
}

export type LaunchStageStatus = 'a_fazer' | 'andamento' | 'concluida'

/** Uma das 9 etapas do processo de lançamento de um projeto (kanban). */
export interface LaunchStage {
  id: string
  project_id: string
  stage_number: number
  status: LaunchStageStatus
  owner: string
  checklist: ChecklistItem[]
  notes: string
  links: LinkItem[]
  completed_at: string | null
  created_at: string
  updated_at: string
}

export type BrandDocStatus = 'pendente' | 'rascunho' | 'respondido'

/** Documento de Marca do Expert (V1), respondido pelo expert em um link público estilo formulário. */
export interface BrandDoc {
  id: string
  expert_id: string
  token: string
  status: BrandDocStatus
  answers: Record<string, string>
  respondent_name: string
  submitted_at: string | null
  last_saved_at: string | null
  created_by?: string | null
  created_at: string
  updated_at: string
}

// ------------------------------------------------------------------ sistema único da V8 (somente administradores)

export type EtapaCliente = 'novo' | 'abordado' | 'conversa' | 'reuniao' | 'proposta' | 'fechado' | 'descartado'

/** Cliente ou contato em prospecção da própria V8 (não confundir com os leads dos experts). */
export interface Cliente {
  id: string
  /** Identificador que evita repetir o mesmo contato (CRM, site ou Instagram). */
  chave: string
  nome: string
  especialidade: string
  cidade: string
  registro: string
  telefone: string
  email: string
  site: string
  instagram: string
  motivo: string
  mensagem: string
  fontes: string[]
  etapa: EtapaCliente
  origem: string
  valor_mensal: number
  dia_vencimento: number | null
  proximo_passo: string
  proximo_em: string | null
  notas: string
  created_at: string
  updated_at: string
}

export interface Agente {
  id: string
  slug: string
  nome: string
  descricao: string
  horario: string
  roda_em: 'banco' | 'claude' | 'externo'
  ativo: boolean
  ordem: number
  ultima_execucao: string | null
  ultimo_ok: boolean | null
  ultimo_resumo: string
  created_at: string
  updated_at: string
}

export type TipoAviso = 'decisao' | 'cobranca' | 'lembrete' | 'sugestao' | 'conteudo'

/** Recado de um agente na tela Hoje. "encerrado" = o próprio agente viu que o assunto se resolveu. */
export interface Aviso {
  id: string
  agente: string
  chave: string
  tipo: TipoAviso
  prioridade: number
  titulo: string
  texto: string
  mensagem: string
  link: string
  project_id: string | null
  status: 'aberto' | 'feito' | 'dispensado' | 'encerrado'
  created_at: string
  updated_at: string
}

export interface AgenteExecucao {
  id: string
  agente: string
  ok: boolean
  resumo: string
  created_at: string
}

/** Pedido de busca de médicos: o agente lê, pesquisa e grava os achados em v8_clientes. */
export interface Busca {
  id: string
  especialidade: string
  regiao: string
  status: 'pendente' | 'buscando' | 'concluida' | 'falhou' | 'cancelada'
  novos: number
  resumo: string
  created_at: string
  updated_at: string
}

export interface TableMap {
  profiles: Profile
  experts: Expert
  user_experts: UserExpert
  projects: Project
  project_phases: ProjectPhase
  phase_history: PhaseHistory
  movements: Movement
  page_types: PageType
  pages: LaunchPage
  ad_accounts: AdAccount
  campaigns: Campaign
  ad_sets: AdSet
  ads: Ad
  ad_metrics_daily: AdMetricDaily
  products: Product
  sales: Sale
  expense_categories: ExpenseCategory
  expenses: Expense
  tasks: Task
  task_comments: TaskComment
  task_templates: TaskTemplate
  files: FileRecord
  activity_log: ActivityLog
  section_configs: SectionConfig
  section_records: SectionRecord
  app_settings: AppSettings
  project_links: ProjectLinks
  section_shares: SectionShare
  creative_people: CreativePerson
  project_updates: ProjectUpdate
  creatives: Creative
  launch_stages: LaunchStage
  brand_docs: BrandDoc
  v8_clientes: Cliente
  v8_agentes: Agente
  v8_avisos: Aviso
  v8_agente_execucoes: AgenteExecucao
  v8_buscas: Busca
}

export type TableName = keyof TableMap
export type Row<T extends TableName> = TableMap[T]
