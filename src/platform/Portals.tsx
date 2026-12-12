import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import type {
  Database,
  ActivityPostCategory,
  JobRow,
  Json,
  OrganizationRow,
  PortfolioItemRow,
  PortfolioKind,
  ProfileRow,
  PublicCandidateDirectoryRow,
  SocialCommentRow,
  SocialFeedRow,
  SubmissionRow,
  UserRole,
} from '../lib/database.types'
import type { Locale } from './copy'
import { getCopy } from './copy'

type PortalProps = {
  client: SupabaseClient<Database>
  userId: string
  profile: ProfileRow
  locale: Locale
  onLocaleChange: () => void
  onSignOut: () => Promise<void>
  onProfileSaved: (profile: ProfileRow) => void
  currentPath: string
  onNavigateTo: (path: string) => void
}

type NavItem = { key: string; label: string }

function PortalShell({
  userId,
  profile,
  locale,
  onLocaleChange,
  onSignOut,
  onNavigateTo,
  navItems,
  activeKey,
  onNavigate,
  topSearch,
  children,
}: PortalProps & {
  navItems: NavItem[]
  activeKey: string
  onNavigate: (key: string) => void
  topSearch?: {
    value: string
    placeholder: string
    onChange: (value: string) => void
  }
  children: React.ReactNode
}) {
  const t = getCopy(locale)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [signOutError, setSignOutError] = useState('')

  const handleSignOut = async () => {
    setSignOutError('')
    try {
      await onSignOut()
    } catch (error: unknown) {
      setSignOutError(error instanceof Error ? error.message : t.errorGeneric)
    }
  }

  return (
    <div className={profile.role === 'employer' ? 'portal-frame portal-frame-employer' : 'portal-frame'} lang={locale}>
      {mobileOpen && <button className="portal-backdrop" aria-label="Close navigation" onClick={() => setMobileOpen(false)} />}
      <aside className={`portal-sidebar ${mobileOpen ? 'portal-sidebar-open' : ''}`}>
        <a className="platform-brand" href={import.meta.env.BASE_URL} aria-label={t.brand}>
          <span className="platform-brand-mark">H</span><span>{t.brand}</span>
        </a>
        <div className="portal-workspace-label">{profile.role === 'candidate' ? t.candidate : t.employer} {t.overview}</div>
        <nav className="portal-nav" aria-label={t.navigation}>
          {navItems.map((item, index) => (
            <button
              className={activeKey === item.key ? 'portal-nav-item active' : 'portal-nav-item'}
              key={item.key}
              onClick={() => { onNavigate(item.key); setMobileOpen(false) }}
            >
              <span className={`portal-nav-symbol symbol-${index}`} aria-hidden="true">{['◈', '▤', '◇', '↗'][index % 4]}</span>
              <span>{item.label}</span>
            </button>
          ))}
        </nav>
        <div className="portal-sidebar-bottom">
          <div className="portal-privacy-note">
            <span className="privacy-shield">✓</span>
            <span>{t.privacyNote}</span>
          </div>
          <div className="portal-user-card">
            <span className="portal-user-avatar">{profile.full_name.slice(0, 1).toUpperCase() || 'K'}</span>
            <span className="portal-user-meta"><button className="portal-user-profile-link" type="button" onClick={() => onNavigateTo(profilePathForRole(profile.role, userId))}>{profile.full_name || t.candidate}</button><small>{profile.role === 'candidate' ? t.candidate : t.employer}</small></span>
            <button className="signout-button" onClick={() => void handleSignOut()}>{t.signOut}</button>
          </div>
        </div>
      </aside>

      <main className="portal-main">
        <header className="portal-topbar">
          <button className="portal-menu-button" onClick={() => setMobileOpen(true)} aria-label={t.navigation}>☰</button>
          <div className="portal-breadcrumb"><span>{t.brand}</span><b>/</b><strong>{navItems.find((item) => item.key === activeKey)?.label}</strong></div>
          {topSearch && (
            <label className="portal-global-search">
              <span aria-hidden="true">⌕</span>
              <input
                type="search"
                aria-label={t.search}
                placeholder={topSearch.placeholder}
                value={topSearch.value}
                onChange={(event) => topSearch.onChange(event.target.value)}
              />
            </label>
          )}
          <div className="portal-top-actions">
            <span className="portal-role-pill">{profile.role === 'candidate' ? t.candidate : t.employer}</span>
            <button className="locale-button" type="button" onClick={onLocaleChange}>{t.language}</button>
          </div>
        </header>
        <div className="portal-content">
          {signOutError && <div className="portal-alert error" role="alert">{signOutError}</div>}
          {children}
          <footer className="portal-footer"><span>{t.brand} · {t.tagline}</span><span>{t.privacyNote}</span></footer>
        </div>
      </main>
    </div>
  )
}

function Message({ text, kind = 'success' }: { text: string; kind?: 'success' | 'error' }) {
  if (!text) return null
  return <div className={`portal-alert ${kind}`} role={kind === 'error' ? 'alert' : 'status'}>{text}</div>
}

function safeHttpUrl(value: string) {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.toString() : null
  } catch {
    return null
  }
}

function formatSalaryRange(job: JobRow, locale: Locale, labels: { salaryPerYear: string; salaryPerMonth: string; salaryNotListed: string }) {
  if (job.salary_min === null || job.salary_max === null || job.salary_period === null) return labels.salaryNotListed

  const formatAmount = (amount: number) => new Intl.NumberFormat(locale === 'hi' ? 'hi-IN' : 'en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount)
  const period = job.salary_period === 'year' ? labels.salaryPerYear : labels.salaryPerMonth
  return `${formatAmount(job.salary_min)} – ${formatAmount(job.salary_max)} ${period}`
}

function portfolioMimeType(file: File) {
  const extension = file.name.split('.').pop()?.toLowerCase()
  if (extension === 'pdf') return 'application/pdf'
  if (extension === 'png') return 'image/png'
  if (extension === 'jpg' || extension === 'jpeg') return 'image/jpeg'
  if (extension === 'zip') return 'application/zip'
  return null
}

function socialMediaType(file: File) {
  const extension = file.name.split('.').pop()?.toLowerCase()
  const types: Record<string, { contentType: string; extension: string }> = {
    jpg: { contentType: 'image/jpeg', extension: 'jpg' },
    jpeg: { contentType: 'image/jpeg', extension: 'jpeg' },
    png: { contentType: 'image/png', extension: 'png' },
    webp: { contentType: 'image/webp', extension: 'webp' },
    mp4: { contentType: 'video/mp4', extension: 'mp4' },
    webm: { contentType: 'video/webm', extension: 'webm' },
    mov: { contentType: 'video/quicktime', extension: 'mov' },
  }
  return extension ? types[extension] ?? null : null
}

function PortfolioDownload({
  client,
  filePath,
  fileName,
  locale,
}: {
  client: SupabaseClient<Database>
  filePath: string
  fileName: string | null
  locale: Locale
}) {
  const t = getCopy(locale)
  const [signedUrl, setSignedUrl] = useState('')
  const [errorMessage, setErrorMessage] = useState('')

  const getLink = async () => {
    setErrorMessage('')
    try {
      const { data, error } = await client.storage.from('portfolio-items').createSignedUrl(filePath, 60)
      if (error) setErrorMessage(error.message)
      else setSignedUrl(data.signedUrl)
    } catch (error: unknown) {
      setErrorMessage(error instanceof Error ? error.message : t.errorGeneric)
    }
  }

  return (
    <span className="portfolio-download">
      {signedUrl
        ? <a href={signedUrl} target="_blank" rel="noreferrer">{fileName ?? t.downloadWork} ↗</a>
        : <button type="button" className="text-action" onClick={() => void getLink()}>{t.downloadWork}</button>}
      {errorMessage && <span className="portfolio-download-error" role="alert">{errorMessage}</span>}
    </span>
  )
}

function postCategoryLabel(category: ActivityPostCategory, t: ReturnType<typeof getCopy>) {
  if (category === 'achievement') return t.achievement
  if (category === 'project') return t.project
  if (category === 'skill') return t.skillPost
  return t.updatePost
}

function SocialPostMedia({
  client,
  path,
  mediaType,
  fileName,
  locale,
}: {
  client: SupabaseClient<Database>
  path: string
  mediaType: string
  fileName: string | null
  locale: Locale
}) {
  const t = getCopy(locale)
  const [url, setUrl] = useState('')
  const [loading, setLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState('')

  const createMediaUrl = useCallback(async () => {
    const { data, error } = await client.storage.from('activity-post-media').createSignedUrl(path, 3600)
    if (error) throw new Error(error.message)
    return data.signedUrl
  }, [client, path])

  useEffect(() => {
    let active = true
    void createMediaUrl()
      .then((signedUrl) => { if (active) setUrl(signedUrl) })
      .catch((error: unknown) => { if (active) setErrorMessage(error instanceof Error ? error.message : t.errorGeneric) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [createMediaUrl, t.errorGeneric])

  const retryMedia = async () => {
    setLoading(true)
    setErrorMessage('')
    try {
      setUrl(await createMediaUrl())
    } catch (error: unknown) {
      setErrorMessage(error instanceof Error ? error.message : t.errorGeneric)
    } finally {
      setLoading(false)
    }
  }

  if (errorMessage) {
    return (
      <div className="social-media-error" role="alert">
        <span>{errorMessage}</span>
        <button className="text-action" type="button" onClick={() => void retryMedia()}>{t.retry}</button>
      </div>
    )
  }
  if (!url) {
    return <p className="social-media-loading">{loading ? t.postMediaLoading : t.viewMedia}</p>
  }

  return mediaType.startsWith('image/')
    ? <img className="social-post-media" src={url} alt={fileName ?? ''} loading="lazy" onError={() => setErrorMessage(t.postMediaError)} />
    : <video className="social-post-media" controls playsInline preload="metadata" onError={() => setErrorMessage(t.postMediaError)}>
      <source src={url} type={mediaType} />
      {fileName}
    </video>
}

function profilePathForRole(role: UserRole, id: string) {
  return role === 'candidate' ? `/profile/candidate/${id}` : `/profile/company-owner/${id}`
}

async function fetchSocialFeed(client: SupabaseClient<Database>, authorId?: string) {
  const query = client.from('social_feed').select('*')
  const filteredQuery = authorId ? query.eq('author_id', authorId) : query
  const { data: feedRows, error: feedError } = await filteredQuery
    .order('created_at', { ascending: false })
    .limit(30)
  if (feedError) throw new Error(feedError.message)

  const posts = feedRows ?? []
  if (posts.length === 0) return { posts, comments: [] as SocialCommentRow[] }

  const { data, error } = await client
    .from('social_post_comments')
    .select('*')
    .in('post_id', posts.map((post) => post.id))
    .order('created_at', { ascending: true })
    .limit(150)
  if (error) throw new Error(error.message)
  return { posts, comments: data ?? [] }
}

function SocialFeed({
  client,
  userId,
  profile,
  locale,
  canCreate,
  authorId,
  onNavigateTo,
}: {
  client: SupabaseClient<Database>
  userId: string
  profile: ProfileRow
  locale: Locale
  canCreate: boolean
  authorId?: string
  onNavigateTo: (path: string) => void
}) {
  const t = getCopy(locale)
  const [posts, setPosts] = useState<SocialFeedRow[]>([])
  const [comments, setComments] = useState<SocialCommentRow[]>([])
  const [category, setCategory] = useState<ActivityPostCategory>('project')
  const [content, setContent] = useState('')
  const [link, setLink] = useState('')
  const [mediaFile, setMediaFile] = useState<File | null>(null)
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({})
  const mediaInputRef = useRef<HTMLInputElement>(null)
  const [loading, setLoading] = useState(true)
  const [publishing, setPublishing] = useState(false)
  const [busyPostId, setBusyPostId] = useState('')
  const [errorMessage, setErrorMessage] = useState('')
  const [notice, setNotice] = useState('')

  const loadFeed = useCallback(async () => {
    try {
      const { posts: postRows, comments: commentRows } = await fetchSocialFeed(client, authorId)
      setPosts(postRows)
      setComments(commentRows)
    } catch (error: unknown) {
      setErrorMessage(error instanceof Error ? error.message : t.errorGeneric)
    } finally {
      setLoading(false)
    }
  }, [authorId, client, t.errorGeneric])

  useEffect(() => {
    let active = true
    const loadInitialFeed = async () => {
      try {
        const { posts: postRows, comments: commentRows } = await fetchSocialFeed(client, authorId)
        if (!active) return
        setPosts(postRows)
        setComments(commentRows)
      } catch (error: unknown) {
        if (active) setErrorMessage(error instanceof Error ? error.message : t.errorGeneric)
      } finally {
        if (active) setLoading(false)
      }
    }

    void loadInitialFeed()
    return () => { active = false }
  }, [authorId, client, t.errorGeneric])

  const publish = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (content.trim().length < 3) {
      setErrorMessage(t.errorRequired)
      return
    }
    if (link.trim() && !safeHttpUrl(link.trim())) {
      setErrorMessage(t.linkInvalid)
      return
    }
    const media = mediaFile ? socialMediaType(mediaFile) : null
    if (mediaFile && (!media || mediaFile.size === 0 || mediaFile.size > 15 * 1024 * 1024)) {
      setErrorMessage(t.postMediaInvalid)
      return
    }

    setPublishing(true)
    setErrorMessage('')
    setNotice('')
    let mediaPath: string | null = null
    try {
      if (mediaFile && media) {
        mediaPath = `${userId}/${crypto.randomUUID()}.${media.extension}`
        const { error: uploadError } = await client.storage.from('activity-post-media').upload(mediaPath, mediaFile, {
          contentType: media.contentType,
          upsert: false,
        })
        if (uploadError) throw new Error(uploadError.message)
      }

      const { error } = await client.from('activity_posts').insert({
        author_id: userId,
        category,
        content: content.trim(),
        link: link.trim(),
        media_path: mediaPath,
        media_type: media?.contentType ?? null,
        media_name: mediaFile?.name ?? null,
      })
      if (error) {
        if (mediaPath) {
          const { error: cleanupError } = await client.storage.from('activity-post-media').remove([mediaPath])
          throw new Error(cleanupError ? `${error.message}; ${cleanupError.message}` : error.message)
        }
        throw new Error(error.message)
      }
      setContent('')
      setLink('')
      setMediaFile(null)
      if (mediaInputRef.current) mediaInputRef.current.value = ''
      setNotice(t.postCreated)
      await loadFeed()
    } catch (error: unknown) {
      setErrorMessage(error instanceof Error ? error.message : t.errorGeneric)
    } finally {
      setPublishing(false)
    }
  }

  const toggleLike = async (post: SocialFeedRow) => {
    setBusyPostId(post.id)
    setErrorMessage('')
    try {
      const result = post.viewer_liked
        ? await client.from('activity_post_likes').delete().eq('post_id', post.id).eq('user_id', userId)
        : await client.from('activity_post_likes').insert({ post_id: post.id, user_id: userId })
      if (result.error) throw new Error(result.error.message)
      await loadFeed()
    } catch (error: unknown) {
      setErrorMessage(error instanceof Error ? error.message : t.errorGeneric)
    } finally {
      setBusyPostId('')
    }
  }

  const addComment = async (event: FormEvent<HTMLFormElement>, postId: string) => {
    event.preventDefault()
    const comment = commentDrafts[postId]?.trim() ?? ''
    if (!comment) return
    setBusyPostId(postId)
    setErrorMessage('')
    try {
      const { error } = await client.from('activity_post_comments').insert({
        post_id: postId,
        author_id: userId,
        content: comment,
      })
      if (error) throw new Error(error.message)
      setCommentDrafts((current) => ({ ...current, [postId]: '' }))
      await loadFeed()
    } catch (error: unknown) {
      setErrorMessage(error instanceof Error ? error.message : t.errorGeneric)
    } finally {
      setBusyPostId('')
    }
  }

  const removePost = async (postId: string) => {
    setErrorMessage('')
    try {
      const post = posts.find((item) => item.id === postId)
      const { error } = await client.from('activity_posts').delete().eq('id', postId).eq('author_id', userId)
      if (error) throw new Error(error.message)
      if (post?.media_path) {
        const { error: mediaError } = await client.storage.from('activity-post-media').remove([post.media_path])
        if (mediaError) setErrorMessage(mediaError.message)
      }
      await loadFeed()
    } catch (error: unknown) {
      setErrorMessage(error instanceof Error ? error.message : t.errorGeneric)
    }
  }

  return (
    <section className="portal-section social-feed-section">
      <div className="section-title-row">
        <div><h2>{t.community}</h2><p>{t.communityIntro}</p></div>
      </div>
      <Message text={errorMessage} kind="error" />
      <Message text={notice} />
      {canCreate && (
        <form className="social-compose-card" onSubmit={publish}>
          <div className="social-compose-heading">
            <span className="profile-initial">{profile.full_name.slice(0, 1).toUpperCase() || 'K'}</span>
            <div><strong>{t.sharePost}</strong><small>{t.postVisibility}</small></div>
          </div>
          <label className="field-label">
            {t.itemType}
            <select value={category} onChange={(event) => {
              const value = event.target.value
              if (value === 'achievement' || value === 'project' || value === 'skill' || value === 'update') setCategory(value)
            }}>
              <option value="achievement">{t.achievement}</option>
              <option value="project">{t.project}</option>
              <option value="skill">{t.skillPost}</option>
              <option value="update">{t.updatePost}</option>
            </select>
          </label>
          <label className="field-label">
            {t.description}
            <textarea value={content} onChange={(event) => setContent(event.target.value)} rows={4} maxLength={2000} required placeholder={t.postPlaceholder} />
          </label>
          <label className="field-label">
            {t.link}
            <input value={link} onChange={(event) => setLink(event.target.value)} type="url" placeholder="https://" />
          </label>
          <label className="secondary-action file-action social-media-upload">
            {mediaFile?.name ?? t.postMediaUpload}
            <input
              ref={mediaInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime"
              onChange={(event) => setMediaFile(event.target.files?.[0] ?? null)}
            />
          </label>
          {mediaFile && <button className="text-action social-media-remove" type="button" onClick={() => { setMediaFile(null); if (mediaInputRef.current) mediaInputRef.current.value = '' }}>{t.removeMedia}</button>}
          <div className="social-compose-footer"><span>{content.length}/2000</span><button className="primary-action compact" type="submit" disabled={publishing}>{publishing ? t.loading : t.publishPost}</button></div>
        </form>
      )}
      {loading ? <div className="empty-panel">{t.loading}</div> : posts.length === 0 ? <div className="empty-panel">{t.feedEmpty}</div> : (
        <div className="social-post-list">
          {posts.map((post) => {
            const postComments = comments.filter((comment) => comment.post_id === post.id)
            const postLink = safeHttpUrl(post.link)
            const date = new Date(post.created_at).toLocaleString(locale === 'hi' ? 'hi-IN' : 'en-IN', { dateStyle: 'medium', timeStyle: 'short' })
            return (
              <article className="social-post-card" key={post.id}>
                <header className="social-post-header">
                  <span className="profile-initial">{post.author_name.slice(0, 1).toUpperCase() || 'K'}</span>
                  <div className="social-post-author"><button className="social-profile-link" type="button" onClick={() => onNavigateTo(profilePathForRole(post.author_role, post.author_id))}>{post.author_name}</button><small>{post.author_headline || (post.author_role === 'candidate' ? t.candidate : t.employer)} · {date}</small></div>
                  <span className={`social-post-category category-${post.category}`}>{postCategoryLabel(post.category, t)}</span>
                  {post.author_id === userId && <button className="social-delete-button" type="button" onClick={() => void removePost(post.id)}>{t.delete}</button>}
                </header>
                <p className="social-post-content">{post.content}</p>
                {postLink && <a className="social-post-link" href={postLink} target="_blank" rel="noreferrer">{postLink} ↗</a>}
                {post.media_path && post.media_type && <SocialPostMedia client={client} path={post.media_path} mediaType={post.media_type} fileName={post.media_name} locale={locale} />}
                <div className="social-post-actions">
                  <button type="button" className={post.viewer_liked ? 'social-action liked' : 'social-action'} onClick={() => void toggleLike(post)} disabled={busyPostId === post.id}>
                    {post.viewer_liked ? t.unlike : t.like} · {post.like_count}
                  </button>
                  <span>{t.comments} · {post.comment_count}</span>
                </div>
                <div className="social-comments">
                  {postComments.length === 0 ? <p className="social-no-comments">{t.noComments}</p> : postComments.map((comment) => (
                    <div className="social-comment" key={comment.id}>
                      <button className="social-profile-link" type="button" onClick={() => onNavigateTo(profilePathForRole(comment.author_role, comment.author_id))}>{comment.author_name}</button><span>{comment.content}</span>
                    </div>
                  ))}
                  <form className="social-comment-form" onSubmit={(event) => void addComment(event, post.id)}>
                    <input
                      value={commentDrafts[post.id] ?? ''}
                      onChange={(event) => setCommentDrafts((current) => ({ ...current, [post.id]: event.target.value }))}
                      maxLength={1000}
                      placeholder={t.commentPlaceholder}
                      aria-label={t.commentPlaceholder}
                      required
                    />
                    <button className="text-action" type="submit" disabled={busyPostId === post.id}>{t.addComment}</button>
                  </form>
                </div>
              </article>
            )
          })}
        </div>
      )}
    </section>
  )
}

function CompanyDirectory({
  organizations,
  jobs,
  submissions,
  locale,
  onOpenChallenge,
  onOpenCompany,
}: {
  organizations: Array<Pick<OrganizationRow, 'id' | 'name' | 'website'>>
  jobs: JobRow[]
  submissions: SubmissionRow[]
  locale: Locale
  onOpenChallenge: (jobId: string) => void
  onOpenCompany: (companyId: string) => void
}) {
  const t = getCopy(locale)
  const [selectedCompanyId, setSelectedCompanyId] = useState(organizations[0]?.id ?? '')
  const selectedCompany = organizations.find((organization) => organization.id === selectedCompanyId) ?? organizations[0]
  const companyJobs = jobs.filter((job) => job.organization_id === selectedCompany?.id)

  return (
    <section className="portal-section">
      <div className="section-title-row"><div><h2>{t.companyDirectory}</h2><p>{t.companyProfile}</p></div><span className="result-count">{organizations.length}</span></div>
      {organizations.length === 0 ? <div className="empty-panel">{t.noCompanies}</div> : (
        <div className="company-directory-layout">
          <div className="company-directory-list" aria-label={t.companyDirectory}>
            {organizations.map((organization) => (
              <div
                key={organization.id}
                className={organization.id === selectedCompany?.id ? 'company-directory-option selected' : 'company-directory-option'}
              >
                <button className="company-directory-select" type="button" onClick={() => setSelectedCompanyId(organization.id)} aria-label={`${t.viewCompany}: ${organization.name}`}>
                  <span className="company-avatar">{organization.name.slice(0, 1).toUpperCase()}</span>
                </button>
                <span>
                  <button className="company-name-link" type="button" onClick={() => onOpenCompany(organization.id)}>{organization.name}</button>
                  <small>{jobs.filter((job) => job.organization_id === organization.id).length} {t.jobs}</small>
                </span>
              </div>
            ))}
          </div>
          {selectedCompany && (
            <article className="company-profile-card">
              <div className="company-profile-heading">
                <span className="company-avatar large-company-avatar">{selectedCompany.name.slice(0, 1).toUpperCase()}</span>
                <div><span className="portal-kicker">{t.verified}</span><button className="company-name-link company-name-link-large" type="button" onClick={() => onOpenCompany(selectedCompany.id)}>{selectedCompany.name}</button></div>
              </div>
              {safeHttpUrl(selectedCompany.website) && <a className="company-profile-website" href={safeHttpUrl(selectedCompany.website) ?? undefined} target="_blank" rel="noreferrer">{selectedCompany.website} ↗</a>}
              <h3>{t.companyRoles}</h3>
              {companyJobs.length === 0 ? <p className="muted-copy">{t.noCompanyRoles}</p> : (
                <div className="company-profile-roles">
                  {companyJobs.map((job) => {
                    const applied = submissions.some((submission) => submission.job_id === job.id)
                    return (
                      <article className="company-profile-role" key={job.id}>
                        <div><h4>{job.title}</h4><span>{job.location || t.location} · {job.employment_type} · {formatSalaryRange(job, locale, t)}</span></div>
                        <p>{job.description}</p>
                        <div className="challenge-preview"><span>{t.challenge}: {job.challenge_title}</span><p>{job.challenge_prompt}</p></div>
                        {applied
                          ? <div className="submission-confirmation"><strong>{t.submitted}</strong></div>
                          : <button className="secondary-action" type="button" onClick={() => onOpenChallenge(job.id)}>{t.solveChallenge} →</button>}
                      </article>
                    )
                  })}
                </div>
              )}
            </article>
          )}
        </div>
      )}
    </section>
  )
}

type NetworkPerson = {
  id: string
  displayName: string
  isBlind: boolean
  city: string
  headline: string
  bio: string
  skills: string[]
}

function NetworkSearch({
  client,
  role,
  locale,
  onOpenChallenge,
  onNavigateTo,
  query: controlledQuery,
  onQueryChange,
}: {
  client: SupabaseClient<Database>
  role: UserRole
  locale: Locale
  onOpenChallenge?: (jobId: string) => void
  onNavigateTo: (path: string) => void
  query?: string
  onQueryChange?: (query: string) => void
}) {
  const t = getCopy(locale)
  const [localQuery, setLocalQuery] = useState('')
  const query = controlledQuery ?? localQuery
  const updateQuery = onQueryChange ?? setLocalQuery
  const [companies, setCompanies] = useState<Array<Pick<OrganizationRow, 'id' | 'name' | 'website'>>>([])
  const [jobs, setJobs] = useState<JobRow[]>([])
  const [people, setPeople] = useState<NetworkPerson[]>([])
  const [loading, setLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState('')

  useEffect(() => {
    let active = true
    const loadDirectory = async () => {
      try {
        const [companyResult, jobResult] = await Promise.all([
          client.from('organizations').select('id,name,website').not('verified_at', 'is', null).order('name'),
          client.from('jobs').select('*').eq('status', 'published').order('created_at', { ascending: false }),
        ])
        if (companyResult.error) throw new Error(companyResult.error.message)
        if (jobResult.error) throw new Error(jobResult.error.message)

        let personRows: NetworkPerson[]
        if (role === 'candidate') {
          const result = await client.from('public_candidate_directory').select('*').order('full_name')
          if (result.error) throw new Error(result.error.message)
          personRows = (result.data ?? []).map((person: PublicCandidateDirectoryRow) => ({
            id: person.id,
            displayName: person.full_name,
            isBlind: false,
            city: person.city,
            headline: person.headline,
            bio: person.bio,
            skills: person.skills,
          }))
        } else {
          const result = await client.from('candidate_directory').select('*').order('blind_code')
          if (result.error) throw new Error(result.error.message)
          const candidates = result.data ?? []
          if (candidates.some((person) => typeof person.full_name !== 'string')) {
            throw new Error(t.candidateDirectoryMigrationRequired)
          }
          personRows = candidates.map((person) => ({
            id: person.id,
            displayName: person.full_name,
            isBlind: false,
            city: person.city,
            headline: person.headline,
            bio: person.bio,
            skills: person.skills,
          }))
        }

        if (!active) return
        setCompanies(companyResult.data ?? [])
        setJobs(jobResult.data ?? [])
        setPeople(personRows)
      } catch (error: unknown) {
        if (active) setErrorMessage(error instanceof Error ? error.message : t.errorGeneric)
      } finally {
        if (active) setLoading(false)
      }
    }

    void loadDirectory()
    return () => { active = false }
  }, [client, role, t.candidateDirectoryMigrationRequired, t.errorGeneric])

  const normalizedQuery = query.trim().toLowerCase()
  const matchingPeople = people.filter((person) => (
    [person.displayName, person.city, person.headline, person.bio, ...person.skills]
      .join(' ')
      .toLowerCase()
      .includes(normalizedQuery)
  ))
  const matchingCompanies = companies.filter((company) => {
    const companyJobs = jobs.filter((job) => job.organization_id === company.id)
    return [company.name, company.website, ...companyJobs.map((job) => `${job.title} ${job.location} ${job.description} ${job.challenge_title}`)]
      .join(' ')
      .toLowerCase()
      .includes(normalizedQuery)
  })

  return (
    <section className="portal-section network-search-section">
      <div className="section-title-row"><div><h2>{t.networkSearch}</h2><p>{t.searchDescription}</p></div></div>
      <label className="candidate-search network-search-input">
        <span aria-hidden="true">⌕</span>
        <input value={query} onChange={(event) => updateQuery(event.target.value)} placeholder={t.searchPlaceholder} />
      </label>
      <Message text={errorMessage} kind="error" />
      {loading ? <div className="empty-panel">{t.loading}</div> : (
        <div className="network-search-results">
          <section>
            <div className="section-title-row"><div><h3>{t.companies}</h3></div><span className="result-count">{matchingCompanies.length}</span></div>
            {matchingCompanies.length === 0 ? <div className="empty-panel">{t.noCompanyMatch}</div> : (
              <div className="network-result-grid">
                {matchingCompanies.map((company) => {
                  const companyJobs = jobs.filter((job) => job.organization_id === company.id)
                  return (
                    <article className="network-result-card" key={company.id}>
                      <div className="company-profile-heading">
                        <span className="company-avatar">{company.name.slice(0, 1).toUpperCase()}</span>
                        <div><span className="portal-kicker">{t.verified}</span><button className="company-name-link" type="button" onClick={() => onNavigateTo(`/profile/company/${company.id}`)}>{company.name}</button></div>
                      </div>
                      {safeHttpUrl(company.website) && <a className="company-profile-website" href={safeHttpUrl(company.website) ?? undefined} target="_blank" rel="noreferrer">{company.website} ↗</a>}
                      <div className="network-result-roles">
                        {companyJobs.length === 0 ? <span className="muted-copy">{t.noCompanyRoles}</span> : companyJobs.slice(0, 3).map((job) => (
                          <div key={job.id}>
                            <strong>{job.title}</strong><small>{job.location || t.location} · {job.employment_type} · {formatSalaryRange(job, locale, t)}</small>
                            {onOpenChallenge && <button className="text-action" type="button" onClick={() => onOpenChallenge(job.id)}>{t.openChallenge} →</button>}
                          </div>
                        ))}
                      </div>
                    </article>
                  )
                })}
              </div>
            )}
          </section>
          <section>
            <div className="section-title-row"><div><h3>{t.people}</h3></div><span className="result-count">{matchingPeople.length}</span></div>
            {matchingPeople.length === 0 ? <div className="empty-panel">{t.noPeopleMatch}</div> : (
              <div className="network-result-grid">
                {matchingPeople.map((person) => (
                  <article className="network-result-card" key={person.id}>
                    <div className="directory-person-heading">
                      <span className="profile-initial">{person.isBlind ? 'K' : person.displayName.slice(0, 1).toUpperCase()}</span>
                      <div><button className="candidate-name-link" type="button" onClick={() => onNavigateTo(`/profile/candidate/${person.id}`)}>{person.displayName}</button><p>{person.headline}{person.city ? ` · ${person.city}` : ''}</p></div>
                    </div>
                    {person.bio && <p className="directory-bio">{person.bio}</p>}
                    {person.skills.length > 0 && <div className="skill-chip-list">{person.skills.map((skill) => <span key={skill}>{skill}</span>)}</div>}
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </section>
  )
}

export function CandidatePortal(props: PortalProps) {
  const { client, userId, profile, locale, onProfileSaved, currentPath, onNavigateTo } = props
  const t = getCopy(locale)
  const candidateProfileId = currentPath.match(/^\/profile\/candidate\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i)?.[1] ?? null
  const companyProfileMatch = currentPath.match(/^\/profile\/company(?:-owner)?\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i)
  const companyProfileId = companyProfileMatch?.[1] ?? null
  const companyProfileByOwner = currentPath.includes('/company-owner/')
  const [active, setActive] = useState(candidateProfileId ? 'search' : companyProfileId ? 'companies' : 'community')
  const [jobs, setJobs] = useState<JobRow[]>([])
  const [organizations, setOrganizations] = useState<Array<Pick<OrganizationRow, 'id' | 'name' | 'website'>>>([])
  const [submissions, setSubmissions] = useState<SubmissionRow[]>([])
  const [items, setItems] = useState<PortfolioItemRow[]>([])
  const [loading, setLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState('')
  const [notice, setNotice] = useState('')
  const [selectedJobId, setSelectedJobId] = useState('')
  const [responseText, setResponseText] = useState('')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    let activeEffect = true
    const loadWorkspace = async () => {
      setLoading(true)
      setErrorMessage('')
      try {
        const [jobResult, submissionResult, portfolioResult, organizationResult] = await Promise.all([
          client.from('jobs').select('*').eq('status', 'published').order('created_at', { ascending: false }),
          client.from('challenge_submissions').select('*').order('submitted_at', { ascending: false }),
          client.from('portfolio_items').select('*').eq('profile_id', userId).order('created_at', { ascending: false }),
          client.from('organizations').select('id,name,website').not('verified_at', 'is', null).order('name'),
        ])

        if (jobResult.error) throw new Error(jobResult.error.message)
        if (submissionResult.error) throw new Error(submissionResult.error.message)
        if (portfolioResult.error) throw new Error(portfolioResult.error.message)
        if (organizationResult.error) throw new Error(organizationResult.error.message)

        if (!activeEffect) return
        setJobs(jobResult.data ?? [])
        setOrganizations(organizationResult.data ?? [])
        setSubmissions(submissionResult.data ?? [])
        setItems(portfolioResult.data ?? [])
        setLoading(false)
      } catch (error: unknown) {
        if (!activeEffect) return
        setErrorMessage(error instanceof Error ? error.message : t.errorGeneric)
        setLoading(false)
      }
    }

    void loadWorkspace()
    return () => { activeEffect = false }
  }, [client, userId, t.errorGeneric])

  const companyNames = useMemo(
    () => new Map(organizations.map((organization) => [organization.id, organization.name])),
    [organizations],
  )
  const selectedJob = jobs.find((job) => job.id === selectedJobId) ?? null
  const existingSubmission = selectedJob
    ? submissions.find((submission) => submission.job_id === selectedJob.id)
    : undefined

  const reloadSubmissions = async () => {
    try {
      const { data, error } = await client
        .from('challenge_submissions')
        .select('*')
        .order('submitted_at', { ascending: false })
      if (error) {
        setErrorMessage(error.message)
        return
      }
      setSubmissions(data ?? [])
    } catch (error: unknown) {
      setErrorMessage(error instanceof Error ? error.message : t.errorGeneric)
    }
  }

  const submitChallenge = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!selectedJob || responseText.trim().length < 30) {
      setErrorMessage(t.responseHint)
      return
    }
    setSubmitting(true)
    setErrorMessage('')
    setNotice('')
    try {
      const { data, error } = await client.rpc('submit_challenge', {
        p_job_id: selectedJob.id,
        p_response_text: responseText.trim(),
      })
      if (error) throw new Error(error.message)
      setResponseText('')
      setSelectedJobId('')
      setNotice(`${t.submittedAs}: ${data}`)
      await reloadSubmissions()
    } catch (error: unknown) {
      setErrorMessage(error instanceof Error ? error.message : t.errorGeneric)
    } finally {
      setSubmitting(false)
    }
  }

  const addPortfolioItem = async (item: Omit<PortfolioItemRow, 'id' | 'created_at'>) => {
    try {
      const { data, error } = await client.from('portfolio_items').insert(item).select('*').single()
      if (error) return error.message
      setItems((current) => [data, ...current])
      return ''
    } catch (error: unknown) {
      return error instanceof Error ? error.message : t.errorGeneric
    }
  }

  const removePortfolioItem = async (id: string) => {
    try {
      const item = items.find((existing) => existing.id === id)
      const { error } = await client.from('portfolio_items').delete().eq('id', id)
      if (error) {
        setErrorMessage(error.message)
      } else {
        setItems((current) => current.filter((existing) => existing.id !== id))
        if (item?.file_path) {
          const { error: fileError } = await client.storage.from('portfolio-items').remove([item.file_path])
          if (fileError) setErrorMessage(fileError.message)
        }
      }
    } catch (error: unknown) {
      setErrorMessage(error instanceof Error ? error.message : t.errorGeneric)
    }
  }

  const navItems = [
    { key: 'search', label: t.search },
    { key: 'community', label: t.community },
    { key: 'companies', label: t.companies },
    { key: 'discover', label: t.discover },
    { key: 'profile', label: t.profile },
    { key: 'applications', label: t.submissions },
  ]

  return (
    <PortalShell {...props} navItems={navItems} activeKey={active} onNavigate={(key) => { setActive(key); onNavigateTo('/candidate') }}>
      <div className="portal-page-heading">
        <div>
          <span className="portal-kicker">{t.candidate} · {t.tagline}</span>
          <h1>{candidateProfileId ? t.applicantProfile : companyProfileId ? t.companyProfile : `${t.hello}, ${profile.full_name.split(' ')[0] || t.candidate}`}</h1>
          <p>{candidateProfileId ? t.applicantProfile : companyProfileId ? t.companyProfile : active === 'profile' ? t.profileIntro : active === 'applications' ? t.submissions : active === 'companies' ? t.companyDirectory : active === 'community' ? t.communityIntro : active === 'search' ? t.searchDescription : t.availableRoles}</p>
        </div>
        <span className="account-status account-candidate">{t.candidate}</span>
      </div>

      <Message text={errorMessage} kind="error" />
      <Message text={notice} />

      {candidateProfileId && (
        <PublicCandidateProfilePage
          client={client}
          userId={userId}
          viewerRole="candidate"
          viewerProfile={profile}
          profileId={candidateProfileId}
          locale={locale}
          onNavigateTo={onNavigateTo}
          onBack={() => onNavigateTo('/candidate')}
        />
      )}

      {companyProfileId && (
        <CompanyProfilePage
          client={client}
          companyId={companyProfileByOwner ? undefined : companyProfileId}
          companyOwnerId={companyProfileByOwner ? companyProfileId : undefined}
          locale={locale}
          onOpenJob={(jobId) => { setSelectedJobId(jobId); setActive('discover'); onNavigateTo('/candidate') }}
          onBack={() => onNavigateTo('/candidate')}
        />
      )}

      {!candidateProfileId && !companyProfileId && active === 'community' && (
        <SocialFeed client={client} userId={userId} profile={profile} locale={locale} canCreate onNavigateTo={onNavigateTo} />
      )}

      {!candidateProfileId && !companyProfileId && active === 'search' && (
        <NetworkSearch
          client={client}
          role="candidate"
          locale={locale}
          onNavigateTo={onNavigateTo}
          onOpenChallenge={(jobId) => {
            setSelectedJobId(jobId)
            setActive('discover')
            setErrorMessage('')
          }}
        />
      )}

      {!candidateProfileId && !companyProfileId && active === 'companies' && (
        <CompanyDirectory
          organizations={organizations}
          jobs={jobs}
          submissions={submissions}
          locale={locale}
          onOpenCompany={(companyId) => onNavigateTo(`/profile/company/${companyId}`)}
          onOpenChallenge={(jobId) => {
            setSelectedJobId(jobId)
            setActive('discover')
            setErrorMessage('')
          }}
        />
      )}

      {!candidateProfileId && !companyProfileId && active === 'profile' && (
        <div className="profile-layout">
          <ProfileEditor client={client} profile={profile} locale={locale} onSaved={onProfileSaved} />
          <div className="profile-side-column">
            <ResumePanel client={client} profile={profile} locale={locale} onSaved={onProfileSaved} />
            <PortfolioPanel
              client={client}
              profileId={userId}
              items={items}
              locale={locale}
              onAdd={addPortfolioItem}
              onRemove={removePortfolioItem}
            />
          </div>
        </div>
      )}

      {!candidateProfileId && !companyProfileId && active === 'discover' && (
        <section className="portal-section">
          <div className="section-title-row"><div><h2>{t.availableRoles}</h2><p>{t.challengeDetails}</p></div><span className="result-count">{jobs.length}</span></div>
          {loading ? <div className="empty-panel">{t.loading}</div> : jobs.length === 0 ? <div className="empty-panel">{t.noRoles}</div> : (
            <div className="opportunity-grid">
              {jobs.map((job) => {
                const applied = submissions.find((submission) => submission.job_id === job.id)
                return (
                  <article className="opportunity-card" key={job.id}>
                    <div className="opportunity-company"><span className="company-avatar">{(companyNames.get(job.organization_id) ?? 'C').slice(0, 1)}</span><button className="company-name-link" type="button" onClick={() => onNavigateTo(`/profile/company/${job.organization_id}`)}>{companyNames.get(job.organization_id) ?? t.verified}</button><span className="verified-mark" title={t.verified}>✓</span></div>
                    <h3>{job.title}</h3>
                    <p className="opportunity-meta">{job.location || t.location} <span>·</span> {job.employment_type} <span>·</span> {formatSalaryRange(job, locale, t)}</p>
                    <p className="opportunity-description">{job.description}</p>
                    <div className="challenge-preview"><span>{t.challenge}</span><strong>{job.challenge_title}</strong></div>
                    {applied ? (
                      <div className="submission-confirmation"><span className="submission-check">✓</span><span><strong>{t.submitted}</strong><small>{t.submittedAs}: {applied.blind_code}</small></span></div>
                    ) : (
                      <button className="secondary-action full-width" onClick={() => { setSelectedJobId(job.id); setErrorMessage('') }}>{t.openChallenge}<span>→</span></button>
                    )}
                  </article>
                )
              })}
            </div>
          )}
          {selectedJob && !existingSubmission && (
            <div className="challenge-panel">
              <div className="challenge-panel-heading"><span className="portal-kicker">{selectedJob.title}</span><button className="close-button" onClick={() => setSelectedJobId('')} aria-label={t.cancel}>×</button></div>
              <h2>{selectedJob.challenge_title}</h2>
              <p>{selectedJob.challenge_prompt}</p>
              <form onSubmit={submitChallenge}>
                <label className="field-label">{t.response}<textarea value={responseText} onChange={(event) => setResponseText(event.target.value)} minLength={30} required placeholder={t.responseHint} rows={6} /></label>
                <div className="challenge-actions"><span>{t.blindDescription}</span><button className="primary-action compact" type="submit" disabled={submitting}>{submitting ? t.loading : t.submit}</button></div>
              </form>
            </div>
          )}
        </section>
      )}

      {!candidateProfileId && !companyProfileId && active === 'applications' && (
        <section className="portal-section">
          <div className="section-title-row"><div><h2>{t.submissions}</h2><p>{t.blindDescription}</p></div><span className="result-count">{submissions.length}</span></div>
          {loading ? <div className="empty-panel">{t.loading}</div> : submissions.length === 0 ? <div className="empty-panel">{t.noSubmissions}</div> : (
            <div className="application-list">
              {submissions.map((submission) => {
                const job = jobs.find((item) => item.id === submission.job_id)
                const status = !submission.reviewed_at ? t.inReview : submission.shortlisted ? t.shortlisted : t.notShortlisted
                return (
                  <article className="application-row" key={submission.id}>
                    <span className="application-mark">K</span>
                    <div className="application-details"><h3>{job?.title ?? t.challenge}</h3><span>{job && <button className="company-name-link" type="button" onClick={() => onNavigateTo(`/profile/company/${job.organization_id}`)}>{companyNames.get(job.organization_id) ?? ''}</button>} · {submission.blind_code}</span></div>
                    <div className="application-status"><span>{t.applicationStatus}</span><strong className={submission.shortlisted ? 'status-positive' : ''}>{status}</strong></div>
                    {submission.score !== null && <span className="application-score">{submission.score}<small>/100</small></span>}
                    {submission.review_note && <p className="candidate-feedback">{submission.review_note}</p>}
                  </article>
                )
              })}
            </div>
          )}
        </section>
      )}

    </PortalShell>
  )
}

function ProfileEditor({
  client,
  profile,
  locale,
  onSaved,
}: {
  client: SupabaseClient<Database>
  profile: ProfileRow
  locale: Locale
  onSaved: (profile: ProfileRow) => void
}) {
  const t = getCopy(locale)
  const [fullName, setFullName] = useState(profile.full_name)
  const [headline, setHeadline] = useState(profile.headline)
  const [city, setCity] = useState(profile.city)
  const [education, setEducation] = useState(profile.education)
  const [bio, setBio] = useState(profile.bio)
  const [skills, setSkills] = useState(profile.skills.join(', '))
  const [isPublic, setIsPublic] = useState(profile.is_public)
  const [message, setMessage] = useState('')
  const [errorMessage, setErrorMessage] = useState('')
  const [saving, setSaving] = useState(false)

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSaving(true)
    setMessage('')
    setErrorMessage('')
    try {
      const { data, error } = await client
        .from('profiles')
        .update({
          full_name: fullName.trim(),
          headline: headline.trim(),
          city: city.trim(),
          education: education.trim(),
          bio: bio.trim(),
          skills: skills.split(',').map((skill) => skill.trim()).filter(Boolean),
          is_public: isPublic,
        })
        .eq('id', profile.id)
        .select('*')
        .single()
      if (error) throw new Error(error.message)
      onSaved(data)
      setMessage(t.saved)
    } catch (error: unknown) {
      setErrorMessage(error instanceof Error ? error.message : t.errorGeneric)
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="portal-card profile-editor-card">
      <div className="card-heading"><div><span className="portal-kicker">{t.candidate}</span><h2>{t.profile}</h2><p>{t.profileIntro}</p></div><span className="profile-initial">{fullName.slice(0, 1).toUpperCase() || 'K'}</span></div>
      <Message text={errorMessage} kind="error" /><Message text={message} />
      <form className="profile-form" onSubmit={save}>
        <label className="field-label">{t.name}<input value={fullName} onChange={(event) => setFullName(event.target.value)} required /></label>
        <label className="field-label">{t.headline}<input value={headline} onChange={(event) => setHeadline(event.target.value)} maxLength={120} /></label>
        <label className="field-label">{t.city}<input value={city} onChange={(event) => setCity(event.target.value)} /></label>
        <label className="field-label">{t.education}<input value={education} onChange={(event) => setEducation(event.target.value)} /></label>
        <label className="field-label field-span">{t.skills}<input value={skills} onChange={(event) => setSkills(event.target.value)} placeholder="Communication, Excel, Python" /></label>
        <label className="field-label field-span">{t.bio}<textarea value={bio} onChange={(event) => setBio(event.target.value)} rows={4} maxLength={1200} /></label>
        <label className="visibility-toggle field-span"><input type="checkbox" checked={isPublic} onChange={(event) => setIsPublic(event.target.checked)} /><span>{t.publicProfile}</span></label>
        <div className="field-span form-end-row"><span>{t.privacyNote}</span><button className="primary-action compact" type="submit" disabled={saving}>{saving ? t.loading : t.saveProfile}</button></div>
      </form>
    </section>
  )
}

function ResumePanel({
  client,
  profile,
  locale,
  onSaved,
}: {
  client: SupabaseClient<Database>
  profile: ProfileRow
  locale: Locale
  onSaved: (profile: ProfileRow) => void
}) {
  const t = getCopy(locale)
  const [errorMessage, setErrorMessage] = useState('')
  const [loading, setLoading] = useState(false)
  const [signedUrl, setSignedUrl] = useState('')

  const uploadResume = async (file: File | undefined) => {
    setErrorMessage('')
    setSignedUrl('')
    if (!file) return
    if (file.type !== 'application/pdf' || file.size > 5 * 1024 * 1024) {
      setErrorMessage(t.validationPdf)
      return
    }

    setLoading(true)
    const path = `${profile.id}/${crypto.randomUUID()}.pdf`
    try {
      const { error: uploadError } = await client.storage.from('resumes').upload(path, file, {
        contentType: 'application/pdf',
        upsert: false,
      })
      if (uploadError) throw new Error(uploadError.message)

      const { data, error } = await client
        .from('profiles')
        .update({ resume_path: path, resume_filename: file.name })
        .eq('id', profile.id)
        .select('*')
        .single()
      if (error) {
        const { error: cleanupError } = await client.storage.from('resumes').remove([path])
        throw new Error(cleanupError ? `${error.message}; ${cleanupError.message}` : error.message)
      }
      onSaved(data)
      if (profile.resume_path) {
        const { error: removeError } = await client.storage.from('resumes').remove([profile.resume_path])
        if (removeError) setErrorMessage(removeError.message)
      }
    } catch (error: unknown) {
      setErrorMessage(error instanceof Error ? error.message : t.errorGeneric)
    } finally {
      setLoading(false)
    }
  }

  const getResumeLink = async () => {
    if (!profile.resume_path) return
    setErrorMessage('')
    try {
      const { data, error } = await client.storage.from('resumes').createSignedUrl(profile.resume_path, 60)
      if (error) setErrorMessage(error.message)
      else setSignedUrl(data.signedUrl)
    } catch (error: unknown) {
      setErrorMessage(error instanceof Error ? error.message : t.errorGeneric)
    }
  }

  return (
    <section className="portal-card resume-card">
      <div className="card-heading compact-heading"><div><span className="portal-kicker">{t.profile}</span><h2>{t.resume}</h2></div><span className="resume-file-icon">PDF</span></div>
      <p className="muted-copy">{t.resumeHint}</p>
      {profile.resume_filename && <p className="resume-filename">▤ {profile.resume_filename}</p>}
      {errorMessage && <Message text={errorMessage} kind="error" />}
      <div className="resume-actions">
        <label className="secondary-action file-action">
          {loading ? t.loading : t.uploadResume}
          <input type="file" accept="application/pdf,.pdf" disabled={loading} onChange={(event) => { void uploadResume(event.target.files?.[0]); event.currentTarget.value = '' }} />
        </label>
        {profile.resume_path && <button className="text-action" type="button" onClick={() => void getResumeLink()}>{t.downloadResume}</button>}
      </div>
      {signedUrl && <a className="signed-resume-link" href={signedUrl} target="_blank" rel="noreferrer">{t.downloadResume} ↗</a>}
    </section>
  )
}

function PortfolioPanel({
  client,
  profileId,
  items,
  locale,
  onAdd,
  onRemove,
}: {
  client: SupabaseClient<Database>
  profileId: string
  items: PortfolioItemRow[]
  locale: Locale
  onAdd: (item: Omit<PortfolioItemRow, 'id' | 'created_at'>) => Promise<string>
  onRemove: (id: string) => Promise<void>
}) {
  const t = getCopy(locale)
  const [adding, setAdding] = useState(false)
  const [kind, setKind] = useState<PortfolioKind>('project')
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [url, setUrl] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [errorMessage, setErrorMessage] = useState('')
  const [saving, setSaving] = useState(false)

  const addItem = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (url.trim() && !safeHttpUrl(url.trim())) {
      setErrorMessage(t.linkInvalid)
      return
    }
    const mimeType = file ? portfolioMimeType(file) : null
    if (file && (!mimeType || file.size > 10 * 1024 * 1024)) {
      setErrorMessage(t.validationWork)
      return
    }
    setSaving(true)
    setErrorMessage('')
    let filePath: string | null = null
    try {
      if (file && mimeType) {
        const extension = file.name.split('.').pop()?.toLowerCase() ?? 'bin'
        filePath = `${profileId}/${crypto.randomUUID()}.${extension}`
        const { error: uploadError } = await client.storage.from('portfolio-items').upload(filePath, file, {
          contentType: mimeType,
          upsert: false,
        })
        if (uploadError) throw new Error(uploadError.message)
      }

      const error = await onAdd({
        profile_id: profileId,
        kind,
        title: title.trim(),
        description: description.trim(),
        url: url.trim(),
        file_path: filePath,
        file_name: file?.name ?? null,
      })
      if (error) {
        if (filePath) {
          const { error: cleanupError } = await client.storage.from('portfolio-items').remove([filePath])
          setErrorMessage(cleanupError ? `${error}; ${cleanupError.message}` : error)
        } else {
          setErrorMessage(error)
        }
      } else {
        setTitle('')
        setDescription('')
        setUrl('')
        setFile(null)
        setAdding(false)
      }
    } catch (error: unknown) {
      setErrorMessage(error instanceof Error ? error.message : t.errorGeneric)
    } finally {
      setSaving(false)
    }
  }

  const kindLabel = (itemKind: PortfolioKind) => itemKind === 'achievement' ? t.achievement : itemKind === 'idea' ? t.idea : t.project

  return (
    <section className="portal-card portfolio-card">
      <div className="card-heading compact-heading"><div><span className="portal-kicker">{t.profile}</span><h2>{t.portfolio}</h2><p>{t.portfolioDescription}</p></div><button className="small-add-button" onClick={() => setAdding(!adding)}>{adding ? '×' : '+'}</button></div>
      {errorMessage && <Message text={errorMessage} kind="error" />}
      {adding && (
        <form className="portfolio-add-form" onSubmit={addItem}>
          <label className="field-label">{t.itemType}<select value={kind} onChange={(event) => { const value = event.target.value; if (value === 'achievement' || value === 'project' || value === 'idea') setKind(value) }}><option value="project">{t.project}</option><option value="achievement">{t.achievement}</option><option value="idea">{t.idea}</option></select></label>
          <label className="field-label">{t.title}<input value={title} onChange={(event) => setTitle(event.target.value)} required maxLength={120} /></label>
          <label className="field-label">{t.description}<textarea value={description} onChange={(event) => setDescription(event.target.value)} rows={3} /></label>
          <label className="field-label">{t.link}<input value={url} onChange={(event) => setUrl(event.target.value)} type="url" /></label>
          <label className="secondary-action file-action portfolio-file-action">
            {file?.name ?? t.uploadWork}
            <input type="file" accept=".pdf,.png,.jpg,.jpeg,.zip" onChange={(event) => { setFile(event.target.files?.[0] ?? null); event.currentTarget.value = '' }} />
          </label>
          <div className="form-end-row"><button type="button" className="text-action" onClick={() => setAdding(false)}>{t.cancel}</button><button className="primary-action compact" type="submit" disabled={saving}>{saving ? t.loading : t.add}</button></div>
        </form>
      )}
      {items.length === 0 && !adding ? <div className="portfolio-empty">{t.noPortfolio}</div> : (
        <div className="portfolio-list">
          {items.map((item) => (
            <article className="portfolio-item" key={item.id}>
              <div className={`portfolio-kind kind-${item.kind}`}>{kindLabel(item.kind).slice(0, 1)}</div>
              <div className="portfolio-item-copy"><span>{kindLabel(item.kind)}</span><h3>{item.title}</h3>{item.description && <p>{item.description}</p>}{safeHttpUrl(item.url) && <a href={safeHttpUrl(item.url) ?? undefined} target="_blank" rel="noreferrer">{t.link} ↗</a>}{item.file_path && <PortfolioDownload client={client} filePath={item.file_path} fileName={item.file_name} locale={locale} />}</div>
              <button className="remove-item" onClick={() => void onRemove(item.id)} aria-label={`${t.removeItem}: ${item.title}`}>×</button>
            </article>
          ))}
        </div>
      )}
    </section>
  )
}

type RubricDimension = { name: string; weight: number }
const defaultRubricDimensions: RubricDimension[] = [
  { name: 'Customer empathy', weight: 30 },
  { name: 'Clear communication', weight: 25 },
  { name: 'Problem solving', weight: 25 },
  { name: 'Judgment', weight: 20 },
]
const defaultRubric: Json = defaultRubricDimensions.map(({ name, weight }) => ({ name, weight }))

function parseRubric(value: Json): RubricDimension[] {
  if (!Array.isArray(value)) return defaultRubricDimensions
  const result: RubricDimension[] = []
  for (const item of value) {
    if (item && typeof item === 'object' && !Array.isArray(item)) {
      const name = item.name
      const weight = item.weight
      if (typeof name === 'string' && typeof weight === 'number' && weight > 0) result.push({ name, weight })
    }
  }
  return result.length > 0 ? result : defaultRubricDimensions
}

function parseNumberMap(value: Json): Record<string, number> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {}
  const result: Record<string, number> = {}
  for (const [key, item] of Object.entries(value)) {
    if (typeof item === 'number') result[key] = Math.max(0, Math.min(100, item))
  }
  return result
}

type AiScoreResult = {
  ai_score: number
  ai_rubric_scores: Record<string, number>
  ai_feedback: string
}

function parseAiScoreResult(value: unknown): AiScoreResult | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const result = value as Record<string, unknown>
  const rawScores = result.ai_rubric_scores
  if (!rawScores || typeof rawScores !== 'object' || Array.isArray(rawScores)) return null
  if (typeof result.ai_score !== 'number' || !Number.isInteger(result.ai_score) || result.ai_score < 0 || result.ai_score > 100) return null
  if (typeof result.ai_feedback !== 'string') return null

  const scores: Record<string, number> = {}
  for (const [name, score] of Object.entries(rawScores)) {
    if (typeof score !== 'number' || !Number.isInteger(score) || score < 0 || score > 100) return null
    scores[name] = score
  }
  return { ai_score: result.ai_score, ai_rubric_scores: scores, ai_feedback: result.ai_feedback }
}

type RevealedPortfolioItem = Pick<PortfolioItemRow, 'id' | 'kind' | 'title' | 'description' | 'url' | 'file_path' | 'file_name'>
type RevealedProfile = Pick<ProfileRow, 'full_name' | 'city' | 'headline' | 'bio' | 'education' | 'skills' | 'resume_path' | 'resume_filename'>
type RevealedCandidate = { profile: RevealedProfile; portfolio: RevealedPortfolioItem[] }

function parseRevealedCandidate(value: Json): RevealedCandidate | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const rawProfile = value.profile
  const rawPortfolio = value.portfolio
  if (!rawProfile || typeof rawProfile !== 'object' || Array.isArray(rawProfile)) return null

  const profile: RevealedProfile = {
    full_name: typeof rawProfile.full_name === 'string' ? rawProfile.full_name : '',
    city: typeof rawProfile.city === 'string' ? rawProfile.city : '',
    headline: typeof rawProfile.headline === 'string' ? rawProfile.headline : '',
    bio: typeof rawProfile.bio === 'string' ? rawProfile.bio : '',
    education: typeof rawProfile.education === 'string' ? rawProfile.education : '',
    skills: Array.isArray(rawProfile.skills) ? rawProfile.skills.filter((skill): skill is string => typeof skill === 'string') : [],
    resume_path: typeof rawProfile.resume_path === 'string' ? rawProfile.resume_path : null,
    resume_filename: typeof rawProfile.resume_filename === 'string' ? rawProfile.resume_filename : null,
  }

  const portfolio: RevealedPortfolioItem[] = []
  if (Array.isArray(rawPortfolio)) {
    for (const item of rawPortfolio) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) continue
      const kind = item.kind
      if (typeof item.id !== 'string' || typeof item.title !== 'string' || (kind !== 'achievement' && kind !== 'project' && kind !== 'idea')) continue
      portfolio.push({
        id: item.id,
        kind,
        title: item.title,
        description: typeof item.description === 'string' ? item.description : '',
        url: typeof item.url === 'string' ? item.url : '',
        file_path: typeof item.file_path === 'string' ? item.file_path : null,
        file_name: typeof item.file_name === 'string' ? item.file_name : null,
      })
    }
  }
  return { profile, portfolio }
}

function CandidateReviewCard({
  client,
  submission,
  job,
  locale,
  onSubmissionUpdated,
  onOpenProfile,
}: {
  client: SupabaseClient<Database>
  submission: SubmissionRow
  job: JobRow
  locale: Locale
  onSubmissionUpdated: () => Promise<void>
  onOpenProfile: (submissionId: string) => void
}) {
  const t = getCopy(locale)
  const rubric = useMemo(() => parseRubric(job.challenge_rubric), [job.challenge_rubric])
  const [scores, setScores] = useState<Record<string, number>>(() => {
    const savedScores = parseNumberMap(submission.rubric_scores)
    return Object.keys(savedScores).length > 0 ? savedScores : parseNumberMap(submission.ai_rubric_scores)
  })
  const [note, setNote] = useState(submission.review_note)
  const [shortlisted, setShortlisted] = useState(submission.shortlisted)
  const [aiScore, setAiScore] = useState<number | null>(submission.ai_score)
  const [aiRubricScores, setAiRubricScores] = useState<Record<string, number>>(() => parseNumberMap(submission.ai_rubric_scores))
  const [aiFeedback, setAiFeedback] = useState(submission.ai_feedback)
  const [revealed, setRevealed] = useState<RevealedCandidate | null>(null)
  const [resumeUrl, setResumeUrl] = useState('')
  const [errorMessage, setErrorMessage] = useState('')
  const [notice, setNotice] = useState('')
  const [saving, setSaving] = useState(false)
  const [scoringWithAi, setScoringWithAi] = useState(false)

  const totalWeight = rubric.reduce((total, item) => total + item.weight, 0)
  const score = Math.round(rubric.reduce((total, item) => total + (scores[item.name] ?? 0) * item.weight, 0) / totalWeight)
  const isReviewed = submission.reviewed_at !== null

  const generateAiScore = async () => {
    setErrorMessage('')
    setNotice('')
    setScoringWithAi(true)
    try {
      const { data, error } = await client.functions.invoke('score-submission', {
        body: { submission_id: submission.id },
      })
      if (error) {
        let message = error.message
        if (error.context instanceof Response) {
          try {
            const body: unknown = await error.context.clone().json()
            if (body && typeof body === 'object' && !Array.isArray(body) && 'error' in body && typeof body.error === 'string') {
              message = body.error
            }
          } catch {
            message = error.message
          }
        }
        throw new Error(message)
      }
      const result = parseAiScoreResult(data)
      if (!result || rubric.some((dimension) => result.ai_rubric_scores[dimension.name] === undefined)) {
        throw new Error(t.errorGeneric)
      }
      setAiScore(result.ai_score)
      setAiRubricScores(result.ai_rubric_scores)
      setAiFeedback(result.ai_feedback)
      setScores(result.ai_rubric_scores)
      setNotice(t.aiScoreSaved)
      await onSubmissionUpdated()
    } catch (error: unknown) {
      setErrorMessage(error instanceof Error ? error.message : t.errorGeneric)
    } finally {
      setScoringWithAi(false)
    }
  }

  const saveReview = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setErrorMessage('')
    setNotice('')
    if (!isReviewed && aiScore === null) {
      setErrorMessage(t.aiScoreFirst)
      return
    }
    if (rubric.some((item) => scores[item.name] === undefined || !Number.isFinite(scores[item.name]) || scores[item.name] < 0 || scores[item.name] > 100)) {
      setErrorMessage(t.scoreRange)
      return
    }
    if (note.trim().length < 10) {
      setErrorMessage(t.reviewerNoteHint)
      return
    }
    setSaving(true)
    try {
      const { error } = await client.rpc('review_submission', {
        p_submission_id: submission.id,
        p_score: score,
        p_rubric_scores: scores,
        p_review_note: note.trim(),
        p_shortlisted: shortlisted,
      })
      if (error) throw new Error(error.message)
      setNotice(t.scoreSaved)
      await onSubmissionUpdated()
    } catch (error: unknown) {
      setErrorMessage(error instanceof Error ? error.message : t.errorGeneric)
    } finally {
      setSaving(false)
    }
  }

  const revealIdentity = async () => {
    setErrorMessage('')
    setNotice('')
    if (!isReviewed) {
      setErrorMessage(t.scoreFirst)
      return
    }
    setSaving(true)
    try {
      const { data, error } = await client.rpc('reveal_submission_identity', { p_submission_id: submission.id })
      if (error) throw new Error(error.message)
      const candidate = parseRevealedCandidate(data)
      if (!candidate) throw new Error(t.errorGeneric)
      setRevealed(candidate)
      if (candidate.profile.resume_path) {
        const { data: signed, error: resumeError } = await client.storage.from('resumes').createSignedUrl(candidate.profile.resume_path, 300)
        if (resumeError) setErrorMessage(resumeError.message)
        else setResumeUrl(signed.signedUrl)
      }
    } catch (error: unknown) {
      setErrorMessage(error instanceof Error ? error.message : t.errorGeneric)
    } finally {
      setSaving(false)
    }
  }

  const kindLabel = (kind: PortfolioKind) => kind === 'achievement' ? t.achievement : kind === 'idea' ? t.idea : t.project

  return (
    <article className="submission-review-card">
      <header className="submission-card-header">
        <div><span className="blind-code">{submission.blind_code}</span><span className="blind-badge">{t.blindReview}</span></div>
        {isReviewed && <span className={submission.shortlisted ? 'review-status shortlisted' : 'review-status'}>{submission.shortlisted ? t.shortlisted : t.reviewed}</span>}
      </header>
      <div className="submission-answer"><span className="portal-kicker">{t.answer}</span><p>{submission.response_text}</p></div>
      <section className="ai-score-panel">
        <div className="ai-score-heading">
          <div><h3>{t.aiScore}</h3><p>{t.aiScoreNotice}</p></div>
          {aiScore !== null && <strong>{aiScore}<small>/100</small></strong>}
        </div>
        {aiFeedback && <p className="ai-score-feedback"><span>{t.aiFeedback}</span>{aiFeedback}</p>}
        {Object.keys(aiRubricScores).length > 0 && (
          <div className="ai-score-dimensions">
            {rubric.map((dimension) => <span key={dimension.name}>{dimension.name}: <strong>{aiRubricScores[dimension.name] ?? '—'}/100</strong></span>)}
          </div>
        )}
        {!isReviewed && aiScore === null && (
          <button className="secondary-action" type="button" onClick={() => void generateAiScore()} disabled={saving || scoringWithAi}>
            {scoringWithAi ? t.loading : t.generateAiScore}
          </button>
        )}
      </section>
      <form className="review-score-form" onSubmit={saveReview}>
        <div className="review-form-heading"><div><h3>{t.rubric}</h3><span>{t.scoreRange}</span></div><strong>{score}<small>/100</small></strong></div>
        <div className="rubric-score-list">
          {rubric.map((dimension) => (
            <label className="rubric-score-row" key={dimension.name}>
              <span>{dimension.name}<small>{dimension.weight}%</small></span>
              <input type="number" min="0" max="100" value={scores[dimension.name] ?? ''} onChange={(event) => {
                const value = event.target.value
                setScores((current) => {
                  if (value === '') {
                    const next = { ...current }
                    delete next[dimension.name]
                    return next
                  }
                  const score = Number(value)
                  return Number.isFinite(score) ? { ...current, [dimension.name]: score } : current
                })
              }} required />
            </label>
          ))}
        </div>
        <label className="field-label">{t.reviewerNote}<textarea value={note} onChange={(event) => setNote(event.target.value)} rows={3} required minLength={10} placeholder={t.reviewerNoteHint} /></label>
        <label className="visibility-toggle shortlist-toggle"><input type="checkbox" checked={shortlisted} onChange={(event) => setShortlisted(event.target.checked)} /><span>{t.shortlistCandidate}</span></label>
        <Message text={errorMessage} kind="error" /><Message text={notice} />
        <div className="review-form-actions">
          <button className="primary-action compact" type="submit" disabled={saving}>{saving ? t.loading : t.saveReview}</button>
          <button className="secondary-action" type="button" onClick={() => void revealIdentity()} disabled={saving || !isReviewed}>{revealed ? t.revealed : t.revealIdentity}</button>
        </div>
      </form>
      {revealed && (
        <section className="revealed-profile">
          <div className="revealed-profile-heading"><span className="profile-initial">{revealed.profile.full_name.slice(0, 1) || 'K'}</span><div><span className="portal-kicker">{t.applicantProfile}</span><button className="revealed-profile-link" type="button" onClick={() => onOpenProfile(submission.id)}>{revealed.profile.full_name}</button><p>{revealed.profile.headline}{revealed.profile.city ? ` · ${revealed.profile.city}` : ''}</p></div></div>
          {revealed.profile.education && <p className="revealed-education">{revealed.profile.education}</p>}
          {revealed.profile.bio && <p className="revealed-bio">{revealed.profile.bio}</p>}
          {revealed.profile.skills.length > 0 && <div className="skill-chip-list">{revealed.profile.skills.map((skill) => <span key={skill}>{skill}</span>)}</div>}
          {revealed.portfolio.length > 0 && <div className="revealed-portfolio">{revealed.portfolio.map((item) => { const url = safeHttpUrl(item.url); return <div key={item.id}><span>{kindLabel(item.kind)}</span><strong>{item.title}</strong>{item.description && <p>{item.description}</p>}{url && <a href={url} target="_blank" rel="noreferrer">{url} ↗</a>}{item.file_path && <PortfolioDownload client={client} filePath={item.file_path} fileName={item.file_name} locale={locale} />}</div> })}</div>}
          {revealed.profile.resume_path && resumeUrl
            ? <a className="signed-resume-link" href={resumeUrl} target="_blank" rel="noreferrer">{revealed.profile.resume_filename ?? t.resume} ↗</a>
            : revealed.profile.resume_path ? <p className="muted-copy">{t.loading}</p> : <p className="muted-copy">{t.resumeUnavailable}</p>}
        </section>
      )}
    </article>
  )
}

function EmployerCandidateProfilePage({
  client,
  submissionId,
  locale,
  onBack,
}: {
  client: SupabaseClient<Database>
  submissionId: string
  locale: Locale
  onBack: () => void
}) {
  const t = getCopy(locale)
  const [candidate, setCandidate] = useState<RevealedCandidate | null>(null)
  const [resumeUrl, setResumeUrl] = useState('')
  const [loading, setLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState('')

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' })
    let active = true
    const loadCandidate = async () => {
      setLoading(true)
      setErrorMessage('')
      try {
        const { data, error } = await client.rpc('reveal_submission_identity', { p_submission_id: submissionId })
        if (error) throw new Error(error.message)
        const result = parseRevealedCandidate(data)
        if (!result) throw new Error(t.errorGeneric)
        if (!active) return
        setCandidate(result)

        if (result.profile.resume_path) {
          const { data: signed, error: resumeError } = await client.storage.from('resumes').createSignedUrl(result.profile.resume_path, 300)
          if (resumeError) throw new Error(resumeError.message)
          if (active) setResumeUrl(signed.signedUrl)
        }
      } catch (error: unknown) {
        if (active) setErrorMessage(error instanceof Error ? error.message : t.errorGeneric)
      } finally {
        if (active) setLoading(false)
      }
    }

    void loadCandidate()
    return () => { active = false }
  }, [client, submissionId, t.errorGeneric])

  const kindLabel = (kind: PortfolioKind) => kind === 'achievement' ? t.achievement : kind === 'idea' ? t.idea : t.project

  return (
    <section className="portal-section candidate-profile-page">
      <div className="section-title-row">
        <div><span className="portal-kicker">{t.applicantProfile}</span><h2>{candidate?.profile.full_name ?? t.applicantProfile}</h2></div>
        <button className="secondary-action" type="button" onClick={onBack}>{t.backToSubmissions}</button>
      </div>
      <Message text={errorMessage} kind="error" />
      {loading ? <div className="empty-panel">{t.loading}</div> : candidate && (
        <section className="revealed-profile">
          <div className="revealed-profile-heading">
            <span className="profile-initial">{candidate.profile.full_name.slice(0, 1) || 'K'}</span>
            <div><span className="portal-kicker">{t.applicantProfile}</span><h3>{candidate.profile.full_name}</h3><p>{candidate.profile.headline}{candidate.profile.city ? ` · ${candidate.profile.city}` : ''}</p></div>
          </div>
          {candidate.profile.education && <p className="revealed-education">{candidate.profile.education}</p>}
          {candidate.profile.bio && <p className="revealed-bio">{candidate.profile.bio}</p>}
          {candidate.profile.skills.length > 0 && <div className="skill-chip-list">{candidate.profile.skills.map((skill) => <span key={skill}>{skill}</span>)}</div>}
          {candidate.portfolio.length > 0
            ? <div className="revealed-portfolio">{candidate.portfolio.map((item) => { const url = safeHttpUrl(item.url); return <div key={item.id}><span>{kindLabel(item.kind)}</span><strong>{item.title}</strong>{item.description && <p>{item.description}</p>}{url && <a href={url} target="_blank" rel="noreferrer">{url} ↗</a>}{item.file_path && <PortfolioDownload client={client} filePath={item.file_path} fileName={item.file_name} locale={locale} />}</div> })}</div>
            : <p className="muted-copy">{t.noPortfolio}</p>}
          {candidate.profile.resume_path && resumeUrl
            ? <a className="signed-resume-link" href={resumeUrl} target="_blank" rel="noreferrer">{candidate.profile.resume_filename ?? t.resume} ↗</a>
            : <p className="muted-copy">{t.resumeUnavailable}</p>}
        </section>
      )}
    </section>
  )
}

type CandidateProfileInfo = Pick<ProfileRow, 'id' | 'full_name' | 'city' | 'headline' | 'bio' | 'education' | 'skills' | 'resume_path' | 'resume_filename'>

function PublicCandidateProfilePage({
  client,
  userId,
  viewerRole,
  viewerProfile,
  profileId,
  locale,
  onNavigateTo,
  onBack,
}: {
  client: SupabaseClient<Database>
  userId: string
  viewerRole: UserRole
  viewerProfile: ProfileRow
  profileId: string
  locale: Locale
  onNavigateTo: (path: string) => void
  onBack: () => void
}) {
  const t = getCopy(locale)
  const [candidate, setCandidate] = useState<CandidateProfileInfo | null>(null)
  const [portfolio, setPortfolio] = useState<PortfolioItemRow[]>([])
  const [resumeUrl, setResumeUrl] = useState('')
  const [loading, setLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState('')

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' })
    let active = true
    const loadCandidate = async () => {
      setLoading(true)
      setErrorMessage('')
      try {
        let profileData: CandidateProfileInfo | null = null
        if (viewerRole === 'candidate') {
          const ownProfile = await client.from('profiles').select('*').eq('id', profileId).maybeSingle()
          if (ownProfile.error) throw new Error(ownProfile.error.message)
          if (ownProfile.data) profileData = ownProfile.data
          if (!profileData) {
            const publicProfile = await client.from('public_candidate_directory').select('*').eq('id', profileId).maybeSingle()
            if (publicProfile.error) throw new Error(publicProfile.error.message)
            if (publicProfile.data) profileData = { ...publicProfile.data, resume_path: null, resume_filename: null }
          }
        } else {
          const publicProfile = await client.from('candidate_directory').select('*').eq('id', profileId).maybeSingle()
          if (publicProfile.error) throw new Error(publicProfile.error.message)
          if (publicProfile.data) {
            const { id, full_name, city, headline, bio, education, skills, resume_path, resume_filename } = publicProfile.data
            profileData = { id, full_name, city, headline, bio, education, skills, resume_path, resume_filename }
          }
        }
        if (!profileData) throw new Error(t.profileUnavailable)

        const portfolioResult = await client
          .from('portfolio_items')
          .select('*')
          .eq('profile_id', profileId)
          .order('created_at', { ascending: false })
        if (portfolioResult.error) throw new Error(portfolioResult.error.message)
        if (!active) return
        setCandidate(profileData)
        setPortfolio(portfolioResult.data ?? [])

        if (profileData.resume_path) {
          const { data: signed, error: resumeError } = await client.storage.from('resumes').createSignedUrl(profileData.resume_path, 300)
          if (resumeError) throw new Error(resumeError.message)
          if (active) setResumeUrl(signed.signedUrl)
        }
      } catch (error: unknown) {
        if (active) setErrorMessage(error instanceof Error ? error.message : t.errorGeneric)
      } finally {
        if (active) setLoading(false)
      }
    }

    void loadCandidate()
    return () => { active = false }
  }, [client, profileId, t.errorGeneric, t.profileUnavailable, viewerRole])

  const kindLabel = (kind: PortfolioKind) => kind === 'achievement' ? t.achievement : kind === 'idea' ? t.idea : t.project

  return (
    <section className="portal-section candidate-profile-page">
      <div className="section-title-row">
        <div><span className="portal-kicker">{t.applicantProfile}</span><h2>{candidate?.full_name ?? t.applicantProfile}</h2></div>
        <button className="secondary-action" type="button" onClick={onBack}>{t.backToSubmissions}</button>
      </div>
      <Message text={errorMessage} kind="error" />
      {loading ? <div className="empty-panel">{t.loading}</div> : candidate && (
        <>
          <section className="revealed-profile">
            <div className="revealed-profile-heading">
              <span className="profile-initial">{candidate.full_name.slice(0, 1) || 'K'}</span>
              <div><span className="portal-kicker">{t.applicantProfile}</span><h3>{candidate.full_name}</h3><p>{candidate.headline}{candidate.city ? ` · ${candidate.city}` : ''}</p></div>
            </div>
            {candidate.education && <p className="revealed-education">{candidate.education}</p>}
            {candidate.bio && <p className="revealed-bio">{candidate.bio}</p>}
            {candidate.skills.length > 0 && <div className="skill-chip-list">{candidate.skills.map((skill) => <span key={skill}>{skill}</span>)}</div>}
            {portfolio.length > 0
              ? <div className="revealed-portfolio">{portfolio.map((item) => { const url = safeHttpUrl(item.url); return <div key={item.id}><span>{kindLabel(item.kind)}</span><strong>{item.title}</strong>{item.description && <p>{item.description}</p>}{url && <a href={url} target="_blank" rel="noreferrer">{url} ↗</a>}{item.file_path && <PortfolioDownload client={client} filePath={item.file_path} fileName={item.file_name} locale={locale} />}</div> })}</div>
              : <p className="muted-copy">{t.noPortfolio}</p>}
            {candidate.resume_path && resumeUrl
              ? <a className="signed-resume-link" href={resumeUrl} target="_blank" rel="noreferrer">{candidate.resume_filename ?? t.resume} ↗</a>
              : candidate.resume_path ? <p className="muted-copy">{t.resumeUnavailable}</p> : null}
          </section>
          <SocialFeed client={client} userId={userId} profile={viewerProfile} locale={locale} canCreate={false} authorId={profileId} onNavigateTo={onNavigateTo} />
        </>
      )}
    </section>
  )
}

function CompanyProfilePage({
  client,
  locale,
  companyId,
  companyOwnerId,
  onOpenJob,
  onBack,
}: {
  client: SupabaseClient<Database>
  locale: Locale
  companyId?: string
  companyOwnerId?: string
  onOpenJob: (jobId: string) => void
  onBack: () => void
}) {
  const t = getCopy(locale)
  const [organization, setOrganization] = useState<OrganizationRow | null>(null)
  const [jobs, setJobs] = useState<JobRow[]>([])
  const [loading, setLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState('')

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' })
    let active = true
    const loadCompany = async () => {
      setLoading(true)
      setErrorMessage('')
      try {
        const organizationResult = companyOwnerId
          ? await client.from('organizations').select('*').eq('owner_id', companyOwnerId).maybeSingle()
          : await client.from('organizations').select('*').eq('id', companyId ?? '').maybeSingle()
        if (organizationResult.error) throw new Error(organizationResult.error.message)
        if (!organizationResult.data) throw new Error(t.companyUnavailable)
        const jobResult = await client
          .from('jobs')
          .select('*')
          .eq('organization_id', organizationResult.data.id)
          .eq('status', 'published')
          .order('created_at', { ascending: false })
        if (jobResult.error) throw new Error(jobResult.error.message)
        if (!active) return
        setOrganization(organizationResult.data)
        setJobs(jobResult.data ?? [])
      } catch (error: unknown) {
        if (active) setErrorMessage(error instanceof Error ? error.message : t.errorGeneric)
      } finally {
        if (active) setLoading(false)
      }
    }

    void loadCompany()
    return () => { active = false }
  }, [client, companyId, companyOwnerId, t.companyUnavailable, t.errorGeneric])

  return (
    <section className="portal-section company-profile-page">
      <div className="section-title-row">
        <div><span className="portal-kicker">{t.companyProfile}</span><h2>{organization?.name ?? t.company}</h2></div>
        <button className="secondary-action" type="button" onClick={onBack}>{t.backToSubmissions}</button>
      </div>
      <Message text={errorMessage} kind="error" />
      {loading ? <div className="empty-panel">{t.loading}</div> : organization && (
        <article className="company-profile-card">
          <div className="company-profile-heading">
            <span className="company-avatar large-company-avatar">{organization.name.slice(0, 1).toUpperCase()}</span>
            <div><span className="portal-kicker">{t.verified}</span><h2>{organization.name}</h2></div>
          </div>
          {safeHttpUrl(organization.website) && <a className="company-profile-website" href={safeHttpUrl(organization.website) ?? undefined} target="_blank" rel="noreferrer">{organization.website} ↗</a>}
          <h3>{t.companyRoles}</h3>
          {jobs.length === 0 ? <p className="muted-copy">{t.noCompanyRoles}</p> : (
            <div className="company-profile-roles">
              {jobs.map((job) => (
                <article className="company-profile-role" key={job.id}>
                  <div>
                    <button className="company-role-link" type="button" onClick={() => onOpenJob(job.id)}>{job.title}</button>
                    <span>{job.location || t.location} · {job.employment_type} · {formatSalaryRange(job, locale, t)}</span>
                  </div>
                  <p>{job.description}</p>
                  <div className="challenge-preview"><span>{t.challenge}: {job.challenge_title}</span><p>{job.challenge_prompt}</p></div>
                  <button className="secondary-action" type="button" onClick={() => onOpenJob(job.id)}>{t.openChallenge} →</button>
                </article>
              ))}
            </div>
          )}
        </article>
      )}
    </section>
  )
}

export function EmployerPortal(props: PortalProps) {
  const { client, userId, locale, currentPath, onNavigateTo } = props
  const t = getCopy(locale)
  const candidateProfileSubmissionId = currentPath.match(/^\/employer\/candidate\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i)?.[1] ?? null
  const publicCandidateProfileId = currentPath.match(/^\/profile\/candidate\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i)?.[1] ?? null
  const companyProfileMatch = currentPath.match(/^\/profile\/company(?:-owner)?\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i)
  const companyProfileId = companyProfileMatch?.[1] ?? null
  const companyProfileByOwner = currentPath.includes('/company-owner/')
  const isProfileRoute = Boolean(candidateProfileSubmissionId || publicCandidateProfileId || companyProfileId)
  const [active, setActive] = useState(candidateProfileSubmissionId ? 'review' : publicCandidateProfileId ? 'candidates' : companyProfileId ? 'search' : 'roles')
  const [organization, setOrganization] = useState<OrganizationRow | null>(null)
  const [jobs, setJobs] = useState<JobRow[]>([])
  const [submissions, setSubmissions] = useState<SubmissionRow[]>([])
  const [selectedJobId, setSelectedJobId] = useState('')
  const [loading, setLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState('')
  const [notice, setNotice] = useState('')
  const [showJobForm, setShowJobForm] = useState(false)
  const [people, setPeople] = useState<Array<Database['public']['Views']['candidate_directory']['Row']>>([])
  const [directoryItems, setDirectoryItems] = useState<PortfolioItemRow[]>([])
  const [search, setSearch] = useState('')
  const [networkSearchQuery, setNetworkSearchQuery] = useState('')

  useEffect(() => {
    let activeEffect = true
    const loadWorkspace = async () => {
      setLoading(true)
      setErrorMessage('')
      try {
        const orgResult = await client.from('organizations').select('*').eq('owner_id', userId).maybeSingle()
        if (orgResult.error) throw new Error(orgResult.error.message)
        const org = orgResult.data
        if (!activeEffect) return
        setOrganization(org)

        if (!org) {
          setJobs([])
          setSubmissions([])
          setLoading(false)
          return
        }

        const jobResult = await client.from('jobs').select('*').eq('organization_id', org.id).order('created_at', { ascending: false })
        if (jobResult.error) throw new Error(jobResult.error.message)
        const roleRows = jobResult.data ?? []
        let submissionRows: SubmissionRow[] = []
        if (roleRows.length > 0) {
          const submissionResult = await client.from('challenge_submissions').select('*').in('job_id', roleRows.map((job) => job.id)).order('submitted_at', { ascending: false })
          if (submissionResult.error) throw new Error(submissionResult.error.message)
          submissionRows = submissionResult.data ?? []
        }

        if (!activeEffect) return
        setJobs(roleRows)
        setSubmissions(submissionRows)
        setSelectedJobId((current) => roleRows.some((job) => job.id === current) ? current : roleRows[0]?.id ?? '')
        setLoading(false)
      } catch (error: unknown) {
        if (!activeEffect) return
        setErrorMessage(error instanceof Error ? error.message : t.errorGeneric)
        setLoading(false)
      }
    }

    void loadWorkspace()
    return () => { activeEffect = false }
  }, [client, userId, t.errorGeneric])

  useEffect(() => {
    if (active !== 'candidates' || !organization?.verified_at) return
    let activeEffect = true
    const loadCandidates = async () => {
      setErrorMessage('')
      try {
        const peopleResult = await client.from('candidate_directory').select('*').order('blind_code')
        if (peopleResult.error) throw new Error(peopleResult.error.message)
        const candidateRows = peopleResult.data ?? []
        if (candidateRows.some((person) => typeof person.full_name !== 'string')) {
          throw new Error(t.candidateDirectoryMigrationRequired)
        }
        let portfolioRows: PortfolioItemRow[] = []
        if (candidateRows.length > 0) {
          const portfolioResult = await client.from('portfolio_items').select('*').in('profile_id', candidateRows.map((person) => person.id)).order('created_at', { ascending: false })
          if (portfolioResult.error) throw new Error(portfolioResult.error.message)
          portfolioRows = portfolioResult.data ?? []
        }
        if (!activeEffect) return
        setPeople(candidateRows)
        setDirectoryItems(portfolioRows)
      } catch (error: unknown) {
        if (activeEffect) setErrorMessage(error instanceof Error ? error.message : t.errorGeneric)
      }
    }
    void loadCandidates()
    return () => { activeEffect = false }
  }, [active, client, organization?.verified_at, t.candidateDirectoryMigrationRequired, t.errorGeneric])

  const reloadSubmissions = async () => {
    const roleIds = jobs.map((job) => job.id)
    if (roleIds.length === 0) return
    try {
      const { data, error } = await client.from('challenge_submissions').select('*').in('job_id', roleIds).order('submitted_at', { ascending: false })
      if (error) setErrorMessage(error.message)
      else setSubmissions(data ?? [])
    } catch (error: unknown) {
      setErrorMessage(error instanceof Error ? error.message : t.errorGeneric)
    }
  }

  const selectedJob = jobs.find((job) => job.id === selectedJobId) ?? null
  const selectedSubmissions = selectedJob ? submissions.filter((submission) => submission.job_id === selectedJob.id) : []

  const createRole = async (values: {
    title: string
    location: string
    employmentType: string
    salaryMin: number
    salaryMax: number
    salaryPeriod: 'year' | 'month'
    description: string
    challengeTitle: string
    challengePrompt: string
  }) => {
    if (!organization) return t.errorGeneric
    try {
      const { data, error } = await client.from('jobs').insert({
        organization_id: organization.id,
        created_by: userId,
        title: values.title,
        location: values.location,
        employment_type: values.employmentType,
        salary_min: values.salaryMin,
        salary_max: values.salaryMax,
        salary_period: values.salaryPeriod,
        description: values.description,
        challenge_title: values.challengeTitle,
        challenge_prompt: values.challengePrompt,
        challenge_rubric: defaultRubric,
        status: 'published',
      }).select('*').single()
      if (error) return error.message
      setJobs((current) => [data, ...current])
      setSelectedJobId(data.id)
      setActive('roles')
      setShowJobForm(false)
      setNotice(t.roleCreated)
      return ''
    } catch (error: unknown) {
      return error instanceof Error ? error.message : t.errorGeneric
    }
  }

  const navItems = [
    { key: 'search', label: t.search },
    { key: 'candidates', label: t.talent },
    { key: 'roles', label: t.jobs },
    { key: 'review', label: t.review },
    { key: 'company', label: t.company },
    ...(organization?.verified_at ? [{ key: 'community', label: t.community }] : []),
  ]

  const filteredPeople = people.filter((person) => {
    const candidateItems = directoryItems.filter((item) => item.profile_id === person.id)
    const searchable = [person.full_name, person.headline, person.city, person.bio, ...person.skills, ...candidateItems.map((item) => `${item.title} ${item.description}`)].join(' ').toLowerCase()
    return searchable.includes(search.toLowerCase())
  })

  return (
    <PortalShell
      {...props}
      navItems={navItems}
      activeKey={active}
      onNavigate={(key) => { setActive(key); setNotice(''); onNavigateTo('/employer') }}
      topSearch={{
        value: networkSearchQuery,
        placeholder: t.searchPlaceholder,
        onChange: (value) => {
          setNetworkSearchQuery(value)
          setActive('search')
        },
      }}
    >
      <div className="portal-page-heading">
        <div>
          <span className="portal-kicker">{t.employer} · {organization?.name ?? t.company}</span>
          <h1>{isProfileRoute ? candidateProfileSubmissionId || publicCandidateProfileId ? t.applicantProfile : t.companyProfile : active === 'search' ? t.networkSearch : active === 'candidates' ? t.discover : active === 'review' ? t.review : active === 'company' ? t.company : active === 'community' ? t.community : t.jobs}</h1>
          <p>{isProfileRoute ? candidateProfileSubmissionId || publicCandidateProfileId ? t.applicantProfile : t.companyProfile : active === 'search' ? t.searchDescription : active === 'community' ? t.communityIntro : t.companyIntro}</p>
        </div>
        <span className={`account-status ${organization?.verified_at ? 'account-verified' : 'account-pending'}`}>{organization?.verified_at ? t.verified : t.pendingVerification}</span>
      </div>
      <Message text={errorMessage} kind="error" />
      <Message text={notice} />

      {candidateProfileSubmissionId && (
        <EmployerCandidateProfilePage
          client={client}
          submissionId={candidateProfileSubmissionId}
          locale={locale}
          onBack={() => { setActive('review'); onNavigateTo('/employer') }}
        />
      )}

      {!organization?.verified_at && (
        <section className="verification-panel">
          <span className="verification-icon">!</span>
          <div><h2>{t.pendingVerification}</h2><p>{t.pendingDescription}</p></div>
        </section>
      )}

      {publicCandidateProfileId && (
        <PublicCandidateProfilePage
          client={client}
          userId={userId}
          viewerRole="employer"
          viewerProfile={props.profile}
          profileId={publicCandidateProfileId}
          locale={locale}
          onNavigateTo={onNavigateTo}
          onBack={() => onNavigateTo('/employer')}
        />
      )}

      {companyProfileId && (
        <CompanyProfilePage
          client={client}
          companyId={companyProfileByOwner ? undefined : companyProfileId}
          companyOwnerId={companyProfileByOwner ? companyProfileId : undefined}
          locale={locale}
          onOpenJob={(jobId) => { setSelectedJobId(jobId); setActive('roles'); onNavigateTo('/employer') }}
          onBack={() => onNavigateTo('/employer')}
        />
      )}

      {!isProfileRoute && active === 'community' && organization?.verified_at && (
        <SocialFeed client={client} userId={userId} profile={props.profile} locale={locale} canCreate={false} onNavigateTo={onNavigateTo} />
      )}

      {!isProfileRoute && active === 'search' && (
        <NetworkSearch
          client={client}
          role="employer"
          locale={locale}
          onNavigateTo={onNavigateTo}
          query={networkSearchQuery}
          onQueryChange={setNetworkSearchQuery}
        />
      )}

      {!isProfileRoute && active === 'company' && (
        <section className="portal-card company-overview">
          <span className="portal-kicker">{t.company}</span>
          <h2>{organization && <button className="company-name-link company-name-link-large" type="button" onClick={() => onNavigateTo(`/profile/company/${organization.id}`)}>{organization.name}</button>}</h2>
          {organization?.website && safeHttpUrl(organization.website) && <a href={safeHttpUrl(organization.website) ?? undefined} target="_blank" rel="noreferrer">{organization.website} ↗</a>}
          <div className="company-stats"><div><strong>{jobs.length}</strong><span>{t.jobs}</span></div><div><strong>{submissions.length}</strong><span>{t.submissions}</span></div></div>
        </section>
      )}

      {!isProfileRoute && active === 'roles' && (
        <section className="portal-section">
          <div className="section-title-row"><div><h2>{t.jobs}</h2><p>{t.challengeDetails}</p></div>{organization?.verified_at && <button className="primary-action compact" onClick={() => setShowJobForm(!showJobForm)}>{showJobForm ? t.cancel : `+ ${t.postRole}`}</button>}</div>
          {showJobForm && organization?.verified_at && <JobForm locale={locale} onCancel={() => setShowJobForm(false)} onCreate={createRole} />}
          {loading ? <div className="empty-panel">{t.loading}</div> : jobs.length === 0 ? <div className="empty-panel">{t.noCompanyJobs}</div> : (
            <div className="employer-role-layout">
              <div className="employer-role-list">
                {jobs.map((job) => {
                  const count = submissions.filter((submission) => submission.job_id === job.id).length
                  return (
                    <button className={selectedJobId === job.id ? 'employer-role-card selected' : 'employer-role-card'} key={job.id} onClick={() => setSelectedJobId(job.id)}>
                      <span className="role-card-status">{job.status === 'published' ? t.challengePublished : t.statusDraft}</span>
                      <strong>{job.title}</strong>
                      <span>{job.location || t.location} · {job.employment_type} · {formatSalaryRange(job, locale, t)}</span>
                      <small>{count} {t.applicants}</small>
                    </button>
                  )
                })}
              </div>
              {selectedJob && <div className="selected-role-detail"><span className="portal-kicker">{t.challenge}</span><h3>{selectedJob.title}</h3><p className="opportunity-meta">{selectedJob.location || t.location} · {selectedJob.employment_type} · {formatSalaryRange(selectedJob, locale, t)}</p><p>{selectedJob.description}</p><div className="challenge-preview"><span>{selectedJob.challenge_title}</span><p>{selectedJob.challenge_prompt}</p></div><button className="secondary-action" onClick={() => setActive('review')}>{t.review} ({submissions.filter((submission) => submission.job_id === selectedJob.id).length}) →</button></div>}
            </div>
          )}
        </section>
      )}

      {!isProfileRoute && active === 'review' && (
        <section className="portal-section">
          <div className="section-title-row"><div><h2>{t.review}</h2><p>{t.blindDescription}</p></div></div>
          {jobs.length > 0 && <label className="field-label role-selector">{t.jobs}<select value={selectedJobId} onChange={(event) => setSelectedJobId(event.target.value)}>{jobs.map((job) => <option key={job.id} value={job.id}>{job.title}</option>)}</select></label>}
          {loading ? <div className="empty-panel">{t.loading}</div> : !selectedJob ? <div className="empty-panel">{t.chooseRole}</div> : selectedSubmissions.length === 0 ? <div className="empty-panel">{t.noApplicationsForRole}</div> : (
            <div className="submission-review-list">
              {selectedSubmissions.map((submission) => <CandidateReviewCard key={submission.id} client={client} submission={submission} job={selectedJob} locale={locale} onSubmissionUpdated={reloadSubmissions} onOpenProfile={(submissionId) => { setActive('review'); onNavigateTo(`/employer/candidate/${submissionId}`) }} />)}
            </div>
          )}
        </section>
      )}

      {!isProfileRoute && active === 'candidates' && (
        <section className="portal-section">
          <div className="section-title-row"><div><h2>{t.talent}</h2><p>{t.profileIntro}</p></div><span className="result-count">{filteredPeople.length}</span></div>
          {organization?.verified_at ? (
            <>
              <label className="candidate-search"><span>⌕</span><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={t.name} /></label>
              {loading ? <div className="empty-panel">{t.loading}</div> : filteredPeople.length === 0 ? <div className="empty-panel">{t.noCandidates}</div> : (
                <div className="candidate-directory">
                  {filteredPeople.map((person) => {
                    const candidateItems = directoryItems.filter((item) => item.profile_id === person.id)
                    return <article className="directory-card" key={person.id}>
                      <div className="directory-person-heading"><span className="profile-initial">{person.full_name.slice(0, 1).toUpperCase() || 'K'}</span><div><button className="candidate-name-link" type="button" onClick={() => onNavigateTo(`/profile/candidate/${person.id}`)}>{person.full_name}</button><p>{person.headline}{person.city ? ` · ${person.city}` : ''}</p></div></div>
                      {person.bio && <p className="directory-bio">{person.bio}</p>}
                      {person.skills.length > 0 && <div className="skill-chip-list">{person.skills.map((skill) => <span key={skill}>{skill}</span>)}</div>}
                      {candidateItems.length > 0 && <div className="directory-portfolio">{candidateItems.slice(0, 3).map((item) => <div key={item.id}><span>{item.kind}</span><strong>{item.title}</strong><p>{item.description}</p>{safeHttpUrl(item.url) && <a href={safeHttpUrl(item.url) ?? undefined} target="_blank" rel="noreferrer">{t.link} ↗</a>}{item.file_path && <PortfolioDownload client={client} filePath={item.file_path} fileName={item.file_name} locale={locale} />}</div>)}</div>}
                    </article>
                  })}
                </div>
              )}
            </>
          ) : <div className="empty-panel">{t.pendingDescription}</div>}
        </section>
      )}
    </PortalShell>
  )
}

function JobForm({
  locale,
  onCancel,
  onCreate,
}: {
  locale: Locale
  onCancel: () => void
  onCreate: (values: { title: string; location: string; employmentType: string; salaryMin: number; salaryMax: number; salaryPeriod: 'year' | 'month'; description: string; challengeTitle: string; challengePrompt: string }) => Promise<string>
}) {
  const t = getCopy(locale)
  const [title, setTitle] = useState('')
  const [location, setLocation] = useState('')
  const [employmentType, setEmploymentType] = useState('Full-time')
  const [salaryMin, setSalaryMin] = useState('')
  const [salaryMax, setSalaryMax] = useState('')
  const [salaryPeriod, setSalaryPeriod] = useState<'year' | 'month'>('year')
  const [description, setDescription] = useState('')
  const [challengeTitle, setChallengeTitle] = useState('')
  const [challengePrompt, setChallengePrompt] = useState('')
  const [errorMessage, setErrorMessage] = useState('')
  const [saving, setSaving] = useState(false)

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSaving(true)
    setErrorMessage('')
    try {
      const minimum = Number(salaryMin)
      const maximum = Number(salaryMax)
      if (!salaryMin.trim() || !salaryMax.trim() || maximum < minimum) {
        setErrorMessage(t.salaryRangeInvalid)
        return
      }

      const error = await onCreate({
        title: title.trim(),
        location: location.trim(),
        employmentType,
        salaryMin: minimum,
        salaryMax: maximum,
        salaryPeriod,
        description: description.trim(),
        challengeTitle: challengeTitle.trim(),
        challengePrompt: challengePrompt.trim(),
      })
      if (error) setErrorMessage(error)
    } catch (error: unknown) {
      setErrorMessage(error instanceof Error ? error.message : t.errorGeneric)
    } finally {
      setSaving(false)
    }
  }

  return (
    <form className="job-create-card" onSubmit={submit}>
      <div className="card-heading"><div><span className="portal-kicker">{t.jobs}</span><h2>{t.createRole}</h2></div><button type="button" className="close-button" onClick={onCancel} aria-label={t.cancel}>×</button></div>
      {errorMessage && <Message text={errorMessage} kind="error" />}
      <div className="profile-form">
        <label className="field-label">{t.roleTitle}<input value={title} onChange={(event) => setTitle(event.target.value)} required /></label>
        <label className="field-label">{t.roleLocation}<input value={location} onChange={(event) => setLocation(event.target.value)} required /></label>
        <label className="field-label">{t.roleType}<select value={employmentType} onChange={(event) => setEmploymentType(event.target.value)}><option>Full-time</option><option>Part-time</option><option>Internship</option><option>Contract</option></select></label>
        <label className="field-label">{t.salaryMin}<input type="number" min="0" step="1" value={salaryMin} onChange={(event) => setSalaryMin(event.target.value)} required /></label>
        <label className="field-label">{t.salaryMax}<input type="number" min="0" step="1" value={salaryMax} onChange={(event) => setSalaryMax(event.target.value)} required /></label>
        <label className="field-label">{t.salaryPeriod}<select value={salaryPeriod} onChange={(event) => setSalaryPeriod(event.target.value as 'year' | 'month')}><option value="year">{t.salaryPerYear}</option><option value="month">{t.salaryPerMonth}</option></select></label>
        <label className="field-label field-span">{t.roleDescription}<textarea value={description} onChange={(event) => setDescription(event.target.value)} rows={3} required minLength={20} /></label>
        <label className="field-label">{t.challengeTitle}<input value={challengeTitle} onChange={(event) => setChallengeTitle(event.target.value)} required /></label>
        <label className="field-label field-span">{t.challengePrompt}<textarea value={challengePrompt} onChange={(event) => setChallengePrompt(event.target.value)} rows={4} required minLength={30} /></label>
      </div>
      <div className="job-form-bottom"><span>{t.rubric}: empathy · communication · problem solving · judgment</span><div><button className="text-action" type="button" onClick={onCancel}>{t.cancel}</button><button className="primary-action compact" type="submit" disabled={saving}>{saving ? t.loading : t.publishRole}</button></div></div>
    </form>
  )
}
