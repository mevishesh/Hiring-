import { useEffect, useState, type FormEvent } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database, UserRole } from '../lib/database.types'
import type { Locale } from './copy'
import { getCopy } from './copy'

type AuthScreenProps = {
  client: SupabaseClient<Database>
  locale: Locale
  onLocaleChange: () => void
  initialError?: string
  initialMode?: 'login' | 'register'
  onBackToLanding?: () => void
  onModeChange?: (mode: 'login' | 'register') => void
}

export function AuthScreen({ client, locale, onLocaleChange, initialError = '', initialMode = 'login', onBackToLanding, onModeChange }: AuthScreenProps) {
  const t = getCopy(locale)
  const [mode, setMode] = useState<'login' | 'register'>(initialMode)
  const [role, setRole] = useState<UserRole>('candidate')
  const [name, setName] = useState('')
  const [companyName, setCompanyName] = useState('')
  const [website, setWebsite] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [notice, setNotice] = useState('')
  const [errorMessage, setErrorMessage] = useState(initialError)
  const [loading, setLoading] = useState(false)
  const [passwordResetSent, setPasswordResetSent] = useState(false)

  useEffect(() => {
    const handlePopState = () => {
      setMode(window.location.pathname.endsWith('/register') ? 'register' : 'login')
      setNotice('')
      setErrorMessage('')
      setPasswordResetSent(false)
    }

    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [])

  const changeMode = (nextMode: 'login' | 'register') => {
    setMode(nextMode)
    onModeChange?.(nextMode)
  }

  const registerAccount = async () => {
    setNotice('')
    setErrorMessage('')
    setPasswordResetSent(false)

    if (!email.trim() || !password || (mode === 'register' && !name.trim())) {
      setErrorMessage(t.errorRequired)
      return
    }

    if (mode === 'register' && role === 'employer' && !companyName.trim()) {
      setErrorMessage(t.errorRequired)
      return
    }

    let companyWebsite = website.trim()
    if (role === 'employer' && companyWebsite) {
      if (!/^https?:\/\//i.test(companyWebsite)) companyWebsite = `https://${companyWebsite}`
      try {
        new URL(companyWebsite)
      } catch {
        setErrorMessage(t.websiteInvalid)
        return
      }
    }

    setLoading(true)
    try {
      const metadata = {
        role,
        full_name: name.trim(),
        company_name: role === 'employer' ? companyName.trim() : '',
        company_website: role === 'employer' ? companyWebsite : '',
      }
      const { error } = await client.auth.signUp({
        email: email.trim(),
        password,
        options: { data: metadata },
      })

      if (error) {
        setErrorMessage(error.message)
      } else {
        setNotice(t.checkEmail)
      }
    } catch (error: unknown) {
      setErrorMessage(error instanceof Error ? error.message : t.errorGeneric)
    } finally {
      setLoading(false)
    }
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setNotice('')
    setErrorMessage('')
    setPasswordResetSent(false)

    if (mode === 'register') {
      await registerAccount()
      return
    }

    if (!email.trim() || !password) {
      setErrorMessage(t.errorRequired)
      return
    }

    setLoading(true)
    try {
      const { error } = await client.auth.signInWithPassword({
        email: email.trim(),
        password,
      })
      if (error) setErrorMessage(error.message)
    } catch (error: unknown) {
      setErrorMessage(error instanceof Error ? error.message : t.errorGeneric)
    } finally {
      setLoading(false)
    }
  }

  const handlePasswordReset = async () => {
    setNotice('')
    setErrorMessage('')
    if (!email.trim()) {
      setErrorMessage(t.errorRequired)
      return
    }

    setLoading(true)
    try {
      const { error } = await client.auth.resetPasswordForEmail(email.trim())
      if (error) setErrorMessage(error.message)
      else {
        setNotice(t.checkEmail)
        setPasswordResetSent(true)
      }
    } catch (error: unknown) {
      setErrorMessage(error instanceof Error ? error.message : t.errorGeneric)
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="auth-page" lang={locale}>
      <header className="auth-topbar">
        <a
          className="platform-brand"
          href={import.meta.env.BASE_URL}
          aria-label={t.brand}
          onClick={(event) => {
            if (onBackToLanding) {
              event.preventDefault()
              onBackToLanding()
            }
          }}
        >
          <span className="platform-brand-mark">H</span>
          <span>{t.brand}</span>
        </a>
        {onBackToLanding && <button className="auth-back-button" type="button" onClick={onBackToLanding}>{t.landingReturn}</button>}
        <button className="locale-button" type="button" onClick={onLocaleChange}>
          {t.language}
        </button>
      </header>

      <div className="auth-layout">
        <section className="auth-story">
          <span className="story-kicker">{t.tagline}</span>
          <h1>{mode === 'login' ? t.loginHeading : t.registerHeading}</h1>
          <p>{t.authDescription}</p>
          <div className="story-proof">
            <span className="story-proof-mark">✓</span>
            <span>{t.privacyNote}</span>
          </div>
          <div className="story-dots" aria-hidden="true"><i /><i /><i /></div>
        </section>

        <section className="auth-card">
          <div className="auth-card-heading">
            <div className="auth-tabs" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'login'}
                className={mode === 'login' ? 'auth-tab active' : 'auth-tab'}
                onClick={() => { changeMode('login'); setNotice(''); setErrorMessage(''); setPasswordResetSent(false) }}
              >
                {t.signIn}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'register'}
                className={mode === 'register' ? 'auth-tab active' : 'auth-tab'}
                onClick={() => { changeMode('register'); setNotice(''); setErrorMessage(''); setPasswordResetSent(false) }}
              >
                {t.register}
              </button>
            </div>
            <h2>{mode === 'login' ? t.signIn : t.createAccount}</h2>
          </div>

          <form className="auth-form" onSubmit={handleSubmit}>
            {mode === 'register' && (
              <fieldset className="role-choice">
                <legend>{t.createAccount}</legend>
                <label className={role === 'candidate' ? 'role-option selected' : 'role-option'}>
                  <input
                    type="radio"
                    name="account-role"
                    value="candidate"
                    checked={role === 'candidate'}
                    onChange={() => setRole('candidate')}
                  />
                  <span className="role-option-icon">◎</span>
                  <span>{t.candidateRole}</span>
                </label>
                <label className={role === 'employer' ? 'role-option selected' : 'role-option'}>
                  <input
                    type="radio"
                    name="account-role"
                    value="employer"
                    checked={role === 'employer'}
                    onChange={() => setRole('employer')}
                  />
                  <span className="role-option-icon">▱</span>
                  <span>{t.employerRole}</span>
                </label>
              </fieldset>
            )}

            {mode === 'register' && (
              <label className="field-label">
                {t.name}
                <input value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" required />
              </label>
            )}

            {mode === 'register' && role === 'employer' && (
              <>
                <label className="field-label">
                  {t.companyName}
                  <input value={companyName} onChange={(event) => setCompanyName(event.target.value)} autoComplete="organization" required />
                </label>
                <label className="field-label">
                  {t.website}
                  <input value={website} onChange={(event) => setWebsite(event.target.value)} autoComplete="url" inputMode="url" placeholder="company.in" />
                </label>
              </>
            )}

            <label className="field-label">
              {t.email}
              <input value={email} onChange={(event) => setEmail(event.target.value)} type="email" autoComplete="email" required />
            </label>

            {!passwordResetSent && (
              <label className="field-label">
                {t.password}
                <input value={password} onChange={(event) => setPassword(event.target.value)} type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} minLength={8} required />
              </label>
            )}

            {errorMessage && <div className="form-message error-message" role="alert">{errorMessage}</div>}
            {notice && <div className="form-message success-message" role="status">{notice}</div>}

            {passwordResetSent ? (
              <button className="primary-action" type="button" onClick={() => { setNotice(''); setPasswordResetSent(false); changeMode('login') }}>{t.signInInstead}</button>
            ) : (
              <button className="primary-action" type="submit" disabled={loading}>
                {loading ? t.loading : mode === 'login' ? t.signIn : t.createAccount}
              </button>
            )}
          </form>

          {mode === 'login' && !notice && (
            <button className="text-action" type="button" onClick={handlePasswordReset} disabled={loading}>
              {t.forgotPassword}
            </button>
          )}
          <p className="auth-switch">
            {mode === 'login' ? t.newAccount : t.existingAccount}{' '}
            <button type="button" onClick={() => { changeMode(mode === 'login' ? 'register' : 'login'); setNotice(''); setErrorMessage(''); setPasswordResetSent(false) }}>
              {mode === 'login' ? t.createOne : t.signInInstead}
            </button>
          </p>
        </section>
      </div>
      <footer className="auth-footer"><span>{t.brand} · {t.tagline}</span><span>English · हिन्दी</span></footer>
    </main>
  )
}
