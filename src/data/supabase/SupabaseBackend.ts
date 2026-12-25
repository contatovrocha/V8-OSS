import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { BackendError, type Backend, type ChangeEvent, type Filter, type NewUserInput, type PublicBrandDoc, type PublicEventPage, type PublicGallery, type RpcName, type SignUpInput } from '../backend'
import type { Profile, Row, TableName } from '../types'

const FUNCTION_RPCS: RpcName[] = ['create_user', 'meta_connect_url', 'meta_sync', 'invite_member', 'invite_link', 'buscar_medicos']
const PAGE = 1000

function wrap(e: { message: string; code?: string } | null): never | void {
  if (!e) return
  const msg = e.message || 'Erro ao comunicar com o servidor.'
  if (e.code === '42501' || /row-level security|permission denied/i.test(msg)) throw new BackendError('Seu perfil não tem permissão para esta ação.', 'forbidden')
  if (e.code === '23505') throw new BackendError('Registro duplicado.', 'duplicate')
  if (e.code === '23503') throw new BackendError('Existem registros vinculados que impedem esta operação.', 'conflict')
  throw new BackendError(msg, e.code ?? 'error')
}

/**
 * Backend de produção. A segurança é garantida no banco (RLS + funções SECURITY DEFINER);
 * a interface apenas reflete as permissões.
 */
export class SupabaseBackend implements Backend {
  readonly mode = 'supabase' as const
  readonly client: SupabaseClient

  private readonly url: string
  private readonly anonKey: string
  private readonly redirectHandled: Promise<void>

  /** Conclui o login vindo de um link (Google, confirmação, recuperação, convite) e limpa a URL. */
  private async consumeRedirect() {
    const url = new URL(window.location.href)
    const code = url.searchParams.get('code')
    const hash = new URLSearchParams(url.hash.replace(/^#\/?/, ''))
    try {
      if (code) {
        url.searchParams.delete('code')
        await this.client.auth.exchangeCodeForSession(code)
      } else if (hash.get('access_token') && hash.get('refresh_token')) {
        await this.client.auth.setSession({ access_token: hash.get('access_token')!, refresh_token: hash.get('refresh_token')! })
        // Convite e link de acesso: a pessoa define a senha em seguida.
        if (['invite', 'magiclink', 'recovery'].includes(hash.get('type') ?? '')) url.searchParams.set('reset', '1')
        url.hash = ''
      } else if (hash.get('error_code') || hash.get('error')) {
        url.searchParams.set('reset', '1') // a tela de login avisa que o link expirou
        url.hash = ''
      } else return
    } catch {
      url.searchParams.set('reset', '1')
    }
    window.history.replaceState(null, '', url.toString())
  }

  constructor(url: string, anonKey: string) {
    this.url = url
    this.anonKey = anonKey
    // PKCE: o retorno do Google, da confirmação e da recuperação chega em ?code=. Convites gerados pelo servidor
    // chegam com #access_token=. Os dois são tratados em consumeRedirect (o HashRouter usa o # para as rotas).
    this.client = createClient(url, anonKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, flowType: 'pkce' } })
    this.redirectHandled = this.consumeRedirect()
  }

  /**
   * Criação de usuário sem a Edge Function admin-create-user (ainda não publicada):
   * cadastra pelo Auth em um cliente separado, para não trocar a sessão do administrador,
   * e o administrador define papel e acessos (permitido pelas políticas RLS de admin).
   */
  private async createUserViaSignUp(input: NewUserInput): Promise<Profile> {
    const tmp = createClient(this.url, this.anonKey, { auth: { persistSession: false, autoRefreshToken: false, storageKey: 'launchos-signup' } })
    const { data, error } = await tmp.auth.signUp({ email: input.email.trim().toLowerCase(), password: input.password, options: { data: { full_name: input.full_name } } })
    if (error) throw new BackendError(/registered|exists/i.test(error.message) ? 'Já existe um usuário com este e-mail.' : error.message, 'auth')
    const id = data.user?.id
    if (!id || data.user?.identities?.length === 0) throw new BackendError('Já existe um usuário com este e-mail.', 'duplicate')
    let profile: Profile | null = null
    for (let i = 0; i < 5 && !profile; i++) {
      profile = await this.profile(id)
      if (!profile) await new Promise((r) => setTimeout(r, 400))
    }
    if (!profile) throw new BackendError('Usuário criado, mas o perfil não foi encontrado. Verifique se o setup.sql foi executado.', 'auth')
    const updated = await this.update('profiles', id, { role: input.role, full_name: input.full_name })
    if (input.role === 'expert' && input.expert_ids.length) await this.insertMany('user_experts', input.expert_ids.map((expert_id) => ({ user_id: id, expert_id })))
    return updated
  }

  private async profile(userId: string): Promise<Profile | null> {
    const { data, error } = await this.client.from('profiles').select('*').eq('id', userId).maybeSingle()
    wrap(error)
    return (data as Profile) ?? null
  }

  async currentUser() {
    await this.redirectHandled
    const { data } = await this.client.auth.getSession()
    return data.session ? this.profile(data.session.user.id) : null
  }

  async signIn(email: string, password: string) {
    const { data, error } = await this.client.auth.signInWithPassword({ email, password })
    if (error) throw new BackendError(error.message === 'Invalid login credentials' ? 'E-mail ou senha incorretos.' : error.message, 'auth')
    const p = await this.profile(data.user.id)
    if (!p) throw new BackendError('Perfil não encontrado. Peça a um administrador para concluir seu cadastro.', 'auth')
    return p
  }

  async signUp(input: SignUpInput) {
    const { data, error } = await this.client.auth.signUp({
      email: input.email.trim().toLowerCase(),
      password: input.password,
      options: { data: { full_name: input.full_name.trim(), funcao: input.funcao }, emailRedirectTo: window.location.origin + window.location.pathname },
    })
    if (error) {
      if (/registered|exists/i.test(error.message)) throw new BackendError('Já existe uma conta com este e-mail. Use "Entrar".', 'duplicate')
      if (/password/i.test(error.message)) throw new BackendError('Senha fraca: use pelo menos 6 caracteres.', 'validation')
      throw new BackendError(error.message, 'auth')
    }
    if (!data.user || data.user.identities?.length === 0) throw new BackendError('Já existe uma conta com este e-mail. Use "Entrar".', 'duplicate')
    if (!data.session) return { profile: null, confirmEmail: true }
    let profile: Profile | null = null
    for (let i = 0; i < 5 && !profile; i++) {
      profile = await this.profile(data.user.id)
      if (!profile) await new Promise((r) => setTimeout(r, 400))
    }
    if (!profile) throw new BackendError('Conta criada, mas o perfil não foi encontrado. Tente entrar novamente em instantes.', 'auth')
    return { profile, confirmEmail: false }
  }

  async signInWithGoogle() {
    const { error } = await this.client.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin + window.location.pathname, queryParams: { prompt: 'select_account' } },
    })
    if (error) {
      if (/provider is not enabled|Unsupported provider/i.test(error.message)) throw new BackendError('O login com Google ainda não foi ativado no Supabase (Authentication → Providers → Google).', 'integration_pending')
      throw new BackendError(error.message, 'auth')
    }
  }

  async requestPasswordReset(email: string) {
    // ?reset=1 marca o retorno do link para o app abrir a tela de nova senha.
    const { error } = await this.client.auth.resetPasswordForEmail(email.trim().toLowerCase(), { redirectTo: `${window.location.origin}${window.location.pathname}?reset=1` })
    if (error) throw new BackendError(/rate limit|security purposes/i.test(error.message) ? 'Muitas tentativas. Aguarde alguns minutos e tente de novo.' : error.message, 'auth')
  }

  async updatePassword(password: string) {
    const { error } = await this.client.auth.updateUser({ password })
    if (error) throw new BackendError(/should be different/i.test(error.message) ? 'A nova senha deve ser diferente da anterior.' : /password/i.test(error.message) ? 'Senha fraca: use pelo menos 6 caracteres.' : error.message, 'auth')
  }

  async publicGallery(token: string) {
    if (!/^[0-9a-f-]{36}$/i.test(token)) return null
    const { data, error } = await this.client.rpc('public_section_gallery', { token })
    if (error) throw new BackendError('Não foi possível carregar a galeria.', 'error')
    return (data as PublicGallery | null) ?? null
  }

  async publicProjectCreatives(token: string) {
    if (!/^[0-9a-f-]{36}$/i.test(token)) return null
    const { data, error } = await this.client.rpc('public_project_creatives', { token })
    if (error) throw new BackendError('Não foi possível carregar a galeria.', 'error')
    return (data as PublicGallery | null) ?? null
  }

  async publicEventPage(slug: string) {
    if (!/^[a-z0-9-]{1,80}$/.test(slug)) return null
    const { data, error } = await this.client.rpc('public_event_page', { slug })
    if (error) throw new BackendError('Não foi possível carregar a página.', 'error')
    return (data as PublicEventPage | null) ?? null
  }

  async publicBrandDoc(token: string) {
    if (!/^[0-9a-f-]{36}$/i.test(token)) return null
    const { data, error } = await this.client.rpc('public_brand_doc', { token })
    if (error) throw new BackendError('Não foi possível carregar o formulário.', 'error')
    return (data as PublicBrandDoc | null) ?? null
  }

  async submitBrandDoc(token: string, answers: Record<string, string>, respondent: string, final: boolean) {
    const { data, error } = await this.client.rpc('submit_brand_doc', { token, answers, respondent, final })
    if (error) throw new BackendError(error.message || 'Não foi possível salvar as respostas.', 'error')
    return data as 'rascunho' | 'respondido'
  }

  onPasswordRecovery(cb: () => void) {
    const { data } = this.client.auth.onAuthStateChange((e) => { if (e === 'PASSWORD_RECOVERY') cb() })
    return () => data.subscription.unsubscribe()
  }

  async signOut() {
    await this.client.auth.signOut()
  }

  onAuthChange(cb: (p: Profile | null) => void) {
    const { data } = this.client.auth.onAuthStateChange(async (_e, session) => cb(session ? await this.profile(session.user.id) : null))
    return () => data.subscription.unsubscribe()
  }

  async list<T extends TableName>(table: T, filter?: Filter<T>): Promise<Row<T>[]> {
    const out: Row<T>[] = []
    for (let from = 0; ; from += PAGE) {
      let q = this.client.from(table).select('*').range(from, from + PAGE - 1)
      for (const [k, v] of Object.entries(filter ?? {})) q = v === null ? q.is(k, null) : q.eq(k, v)
      const { data, error } = await q
      wrap(error)
      out.push(...((data ?? []) as Row<T>[]))
      if (!data || data.length < PAGE) break
    }
    return out
  }

  private clean<T>(v: T): T {
    const o = { ...(v as Record<string, unknown>) }
    for (const k of ['created_at', 'updated_at']) if (o[k] === undefined) delete o[k]
    return o as T
  }

  async insert<T extends TableName>(table: T, values: Partial<Row<T>>) {
    const { data, error } = await this.client.from(table).insert(this.clean(values) as never).select('*').single()
    wrap(error)
    return data as Row<T>
  }

  async insertMany<T extends TableName>(table: T, values: Partial<Row<T>>[]) {
    const out: Row<T>[] = []
    for (let i = 0; i < values.length; i += 500) {
      const { data, error } = await this.client.from(table).insert(values.slice(i, i + 500).map((v) => this.clean(v)) as never).select('*')
      wrap(error)
      out.push(...((data ?? []) as Row<T>[]))
    }
    return out
  }

  async update<T extends TableName>(table: T, id: string, patch: Partial<Row<T>>) {
    const p = { ...(patch as Record<string, unknown>) }
    delete p.id
    delete p.created_at
    delete p.updated_at
    const { data, error } = await this.client.from(table).update(p).eq('id', id).select('*').maybeSingle()
    wrap(error)
    if (!data) throw new BackendError('Seu perfil não tem permissão para esta ação ou o registro não existe mais.', 'forbidden')
    return data as Row<T>
  }

  async remove(table: TableName, id: string) {
    if (table === 'projects') {
      await this.rpc('delete_project', { project_id: id })
      return
    }
    const { error, count } = await this.client.from(table).delete({ count: 'exact' }).eq('id', id)
    wrap(error)
    if (count === 0) throw new BackendError('Seu perfil não tem permissão para excluir este registro.', 'forbidden')
  }

  async rpc<R = unknown>(name: RpcName, args: Record<string, unknown>): Promise<R> {
    if (FUNCTION_RPCS.includes(name)) {
      const fn = name === 'create_user' ? 'admin-create-user' : name === 'meta_connect_url' ? 'meta-oauth' : name === 'invite_member' || name === 'invite_link' ? 'invite-member' : name === 'buscar_medicos' ? 'buscar-medicos' : 'meta-sync'
      const { data, error } = await this.client.functions.invoke(fn, { body: { action: name, ...args } })
      if (error) {
        const status = (error as { context?: Response }).context?.status
        const notDeployed = status === 404 || error.name === 'FunctionsFetchError' || error.name === 'FunctionsRelayError'
        if (name === 'create_user' && notDeployed) return (await this.createUserViaSignUp(args as unknown as NewUserInput)) as R
        let msg = error.message
        try {
          const body = await (error as { context?: Response }).context?.json()
          if (body?.error) msg = body.error
        } catch { /* corpo não-JSON */ }
        throw new BackendError(msg, 'function')
      }
      return data as R
    }
    const { data, error } = await this.client.rpc(name, args)
    wrap(error)
    return data as R
  }

  async upload(file: Blob, folder: string, filename = 'arquivo') {
    const safe = filename.normalize('NFD').replace(/[^\w.-]+/g, '_').slice(-60)
    const path = `${folder}/${crypto.randomUUID()}-${safe}`
    const { error } = await this.client.storage.from('media').upload(path, file, { contentType: file.type || undefined, upsert: false })
    if (error) throw new BackendError(`Falha no envio do arquivo: ${error.message}`, 'storage')
    return this.client.storage.from('media').getPublicUrl(path).data.publicUrl
  }

  async comprovanteUrl(path: string) {
    const { data, error } = await this.client.storage.from('v8-comprovantes').createSignedUrl(path, 60)
    if (error || !data) throw new BackendError('Não foi possível abrir o comprovante.', 'storage')
    return data.signedUrl
  }

  subscribe(cb: (e: ChangeEvent) => void) {
    const ch = this.client
      .channel('launchos-changes')
      .on('postgres_changes', { event: '*', schema: 'public' }, (payload) => cb({ table: payload.table as TableName }))
      .subscribe()
    return () => {
      this.client.removeChannel(ch)
    }
  }
}
