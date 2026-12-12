import { lazy, Suspense, useCallback, useEffect, useState } from 'react'
import type { Session, SupabaseClient } from '@supabase/supabase-js'
import type { Database, ProfileRow } from './lib/database.types'
import { isSupabaseConfigured, supabase } from './lib/supabase'
import { AuthScreen } from './platform/AuthScreen'
import { LandingPage } from './platform/LandingPage'
import { getCopy, type Locale } from './platform/copy'
import './App.css'

const CandidatePortal = lazy(() => import('./platform/Portals').then((module) => ({ default: module.CandidatePortal })))
const EmployerPortal = lazy(() => import('./platform/Portals').then((module) => ({ default: module.EmployerPortal })))

const appBasePath = import.meta.env.BASE_URL
const appBasePrefix = appBasePath === '/' ? '' : appBasePath.replace(/\/$/, '')

function getAppPathname(pathname: string) {
  if (!appBasePrefix) return pathname
  if (pathname === appBasePrefix || pathname === appBasePath) return '/'
  return pathname.startsWith(`${appBasePrefix}/`) ? pathname.slice(appBasePrefix.length) : pathname
}

function getBrowserPathname(pathname: string) {
  if (!appBasePrefix) return pathname
  return pathname === '/' ? appBasePath : `${appBasePrefix}${pathname}`
}

function BackendSetup({ locale, onLocaleChange, onBackToLanding }: { locale: Locale; onLocaleChange: () => void; onBackToLanding?: () => void }) {
  const t = getCopy(locale)
  return (
    <main className="setup-page" lang={locale}>
      <header className="setup-topbar">
        <a className="platform-brand" href={appBasePath} aria-label={t.brand}>
          <span className="platform-brand-mark">H</span><span>{t.brand}</span>
        </a>
        {onBackToLanding && <button className="auth-back-button" type="button" onClick={onBackToLanding}>{t.landingReturn}</button>}
        <button className="locale-button" type="button" onClick={onLocaleChange}>{t.language}</button>
      </header>
      <section className="setup-card">
        <div className="setup-icon">↗</div>
        <span className="story-kicker">{t.tagline}</span>
        <h1>{t.setupTitle}</h1>
        <p>{t.setupDescription}</p>
        <ol>
          <li>Copy <code>.env.example</code> to <code>.env.local</code>.</li>
          <li>Set <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_PUBLISHABLE_KEY</code>.</li>
          <li>Run the SQL migration in <code>supabase/migrations</code>.</li>
        </ol>
        <a className="setup-link" href={`${appBasePath}README.md`}>{t.setupDocs}</a>
      </section>
    </main>
  )
}

function App() {
  const [locale, setLocale] = useState<Locale>('en')
  const [session, setSession] = useState<Session | null>(null)
  const [profileState, setProfileState] = useState<{ userId: string; profile: ProfileRow | null; error: string } | null>(null)
  const [authLoading, setAuthLoading] = useState(Boolean(supabase))
  const [authError, setAuthError] = useState('')
  const [pathname, setPathname] = useState(() => getAppPathname(window.location.pathname))
  const profileResult = session?.user.id === profileState?.userId ? profileState : null
  const profile = profileResult?.profile ?? null
  const profileLoading = Boolean(session && !profileResult)
  const profileError = profileResult?.error ?? ''
  const t = getCopy(locale)
  const client: SupabaseClient<Database> | null = supabase
  const genericError = getCopy('en').errorGeneric
  const rolePath = profile?.role === 'candidate' ? '/candidate' : profile?.role === 'employer' ? '/employer' : null
  const isEmployerCandidateProfilePath = /^\/employer\/candidate\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(pathname)
  const isPublicProfilePath = /^\/profile\/(?:candidate|company|company-owner)\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(pathname)
  const validPaths = ['/', '/login', '/register', '/candidate', '/employer']
  const resolvedPathname = session && rolePath
    ? isPublicProfilePath || (profile?.role === 'employer' && isEmployerCandidateProfilePath) ? pathname : rolePath
    : !session && (pathname === '/candidate' || pathname.startsWith('/employer') || pathname.startsWith('/profile'))
      ? '/login'
      : validPaths.includes(pathname) ? pathname : '/'
  const navigate = useCallback((path: string, replace = false) => {
    const browserPathname = getBrowserPathname(path)
    if (window.location.pathname !== browserPathname) {
      if (replace) window.history.replaceState(null, '', browserPathname)
      else window.history.pushState(null, '', browserPathname)
    }
    setPathname(path)
  }, [])

  useEffect(() => {
    const handlePopState = () => setPathname(getAppPathname(window.location.pathname))
    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [])

  useEffect(() => {
    if (!client) return

    let active = true
    const { data: { subscription } } = client.auth.onAuthStateChange((event, nextSession) => {
      if (active) {
        setSession(nextSession)
        if (event === 'SIGNED_OUT') navigate('/')
        if (nextSession) setAuthError('')
      }
    })

    const loadSession = async () => {
      try {
        const { data, error } = await client.auth.getSession()
        if (!active) return
        if (error) setAuthError(error.message)
        setSession(data.session)
        setAuthLoading(false)
      } catch (error: unknown) {
        if (!active) return
        setAuthError(error instanceof Error ? error.message : genericError)
        setAuthLoading(false)
      }
    }
    void loadSession()

    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [client, genericError, navigate])

  useEffect(() => {
    const browserPathname = getBrowserPathname(resolvedPathname)
    if (window.location.pathname !== browserPathname) {
      window.history.replaceState(null, '', browserPathname)
    }
  }, [resolvedPathname])

  useEffect(() => {
    const pageTitle = resolvedPathname === '/login'
      ? t.signIn
      : resolvedPathname === '/register'
        ? t.register
        : resolvedPathname === '/candidate'
          ? t.candidate
            : resolvedPathname === '/employer' || resolvedPathname.startsWith('/employer/candidate/')
            ? t.employer
              : resolvedPathname.startsWith('/profile/candidate/')
                ? t.applicantProfile
                : resolvedPathname.startsWith('/profile/')
                  ? t.company
                  : t.tagline
    document.title = `${pageTitle} | ${t.brand}`
  }, [resolvedPathname, t.applicantProfile, t.brand, t.candidate, t.company, t.employer, t.register, t.signIn, t.tagline])

  useEffect(() => {
    if (!client || !session) return

    let active = true
    const loadProfile = async () => {
      try {
        const { data, error } = await client.from('profiles').select('*').eq('id', session.user.id).maybeSingle()
        if (!active) return
        if (error) {
          setProfileState({ userId: session.user.id, profile: null, error: error.message })
        } else if (!data) {
          setProfileState({ userId: session.user.id, profile: null, error: t.loadFailed })
        } else {
          setProfileState({ userId: session.user.id, profile: data, error: '' })
        }
      } catch (error: unknown) {
        if (!active) return
        setProfileState({ userId: session.user.id, profile: null, error: error instanceof Error ? error.message : genericError })
      }
    }
    void loadProfile()

    return () => {
      active = false
    }
  }, [client, session, genericError, t.loadFailed])

  const changeLocale = () => setLocale((current) => current === 'en' ? 'hi' : 'en')
  const profileSaved = (nextProfile: ProfileRow) => {
    setProfileState({ userId: nextProfile.id, profile: nextProfile, error: '' })
  }

  if (authLoading || (session && profileLoading)) {
    return <main className="loading-page" lang={locale}><div className="loading-mark">H</div><p>{t.loading}</p></main>
  }

  if (!session) {
    if (resolvedPathname === '/login' || resolvedPathname === '/register') {
      if (!isSupabaseConfigured || !client) {
        return <BackendSetup locale={locale} onLocaleChange={changeLocale} onBackToLanding={() => navigate('/')} />
      }

      return (
        <AuthScreen
          client={client}
          locale={locale}
          onLocaleChange={changeLocale}
          initialError={authError}
          initialMode={resolvedPathname === '/register' ? 'register' : 'login'}
          onBackToLanding={() => navigate('/')}
          onModeChange={(mode) => navigate(mode === 'register' ? '/register' : '/login')}
        />
      )
    }

    return (
      <LandingPage
        locale={locale}
        onLocaleChange={changeLocale}
        onSignIn={() => navigate('/login')}
        onGetStarted={() => navigate('/register')}
      />
    )
  }

  if (!client) {
    return <BackendSetup locale={locale} onLocaleChange={changeLocale} />
  }

  if (!profile) {
    return (
      <main className="profile-error-page" lang={locale}>
        <div className="profile-error-card">
          <div className="loading-mark">!</div>
          <h1>{t.loadFailed}</h1>
          {profileError && <p role="alert">{profileError}</p>}
          <button className="primary-action" type="button" onClick={() => { void client.auth.signOut() }}>{t.signOut}</button>
        </div>
      </main>
    )
  }

  const signOut = async () => {
    const { error } = await client.auth.signOut()
    if (error) throw new Error(error.message)
  }

  const sharedProps = {
    client,
    userId: session.user.id,
    profile,
    locale,
    onLocaleChange: changeLocale,
    onSignOut: signOut,
    onProfileSaved: profileSaved,
    currentPath: resolvedPathname,
    onNavigateTo: navigate,
  }

  return (
    <Suspense fallback={<div className="loading-page">{t.loading}</div>}>
      {profile.role === 'candidate'
        ? <CandidatePortal {...sharedProps} />
        : <EmployerPortal {...sharedProps} />}
    </Suspense>
  )
}

export default App
