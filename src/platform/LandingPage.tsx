import { useState, type FormEvent } from 'react'
import type { Locale } from './copy'
import { getCopy } from './copy'

const currentYear = new Date().getFullYear()

type LandingPageProps = {
  locale: Locale
  onLocaleChange: () => void
  onSignIn: () => void
  onGetStarted: () => void
}

export function LandingPage({ locale, onLocaleChange, onSignIn, onGetStarted }: LandingPageProps) {
  const t = getCopy(locale)
  const [menuOpen, setMenuOpen] = useState(false)
  const contactEmail = import.meta.env.VITE_CONTACT_EMAIL?.trim()

  const features = [
    { icon: '✳', title: t.landingFeatureProfile, description: t.landingFeatureProfileText },
    { icon: '↗', title: t.landingFeatureChallenges, description: t.landingFeatureChallengesText },
    { icon: '◉', title: t.landingFeatureBlind, description: t.landingFeatureBlindText },
    { icon: '⌕', title: t.landingFeatureNetwork, description: t.landingFeatureNetworkText },
  ]

  const perspectives = [
    { label: t.landingStoryCandidate, text: t.landingStoryCandidateText },
    { label: t.landingStoryEmployer, text: t.landingStoryEmployerText },
    { label: t.landingStoryCommunity, text: t.landingStoryCommunityText },
  ]

  const closeMenu = () => setMenuOpen(false)

  const prepareContactEmail = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!contactEmail) return

    const formData = new FormData(event.currentTarget)
    const subject = encodeURIComponent('Message from Hired! website')
    const body = encodeURIComponent(
      `Name: ${formData.get('name')}\nReply email: ${formData.get('email')}\n\n${formData.get('message')}`,
    )
    window.location.href = `mailto:${contactEmail}?subject=${subject}&body=${body}`
  }

  return (
    <main className="landing-page" lang={locale} id="top">
      <header className="landing-header">
        <a className="platform-brand" href="#top" aria-label={t.brand} onClick={closeMenu}>
          <span className="platform-brand-mark">H</span><span>{t.brand}</span>
        </a>
        <button
          className="landing-menu-toggle"
          type="button"
          aria-label={t.navigation}
          aria-expanded={menuOpen}
          aria-controls="landing-navigation"
          onClick={() => setMenuOpen((open) => !open)}
        >
          {menuOpen ? '×' : '☰'}
        </button>
        <nav className={menuOpen ? 'landing-navigation landing-navigation-open' : 'landing-navigation'} id="landing-navigation" aria-label={t.navigation}>
          <a href="#features" onClick={closeMenu}>{t.landingFeatures}</a>
          <a href="#why-hired" onClick={closeMenu}>{t.landingWhy}</a>
          <a href="#perspectives" onClick={closeMenu}>{t.landingStories}</a>
          <a href="#contact" onClick={closeMenu}>{t.landingContact}</a>
          <button className="locale-button" type="button" onClick={onLocaleChange}>{t.language}</button>
          <button className="landing-login" type="button" onClick={() => { closeMenu(); onSignIn() }}>{t.landingSignIn}</button>
        </nav>
      </header>

      <section className="landing-hero">
        <div className="landing-hero-copy">
          <span className="landing-eyebrow"><span />{t.landingHeroEyebrow}</span>
          <h1>{t.landingHeroTitle}</h1>
          <p>{t.landingHeroDescription}</p>
          <div className="landing-hero-actions">
            <button className="landing-primary-button" type="button" onClick={onGetStarted}>{t.landingPrimaryAction}<span aria-hidden="true"> →</span></button>
            <a className="landing-secondary-button" href="#features">{t.landingSecondaryAction}</a>
          </div>
          <div className="landing-hero-note"><span aria-hidden="true">✓</span>{t.privacyNote}</div>
        </div>
        <div className="landing-hero-art" aria-label={t.landingPreviewLabel}>
          <div className="landing-orbit landing-orbit-one" />
          <div className="landing-orbit landing-orbit-two" />
          <article className="landing-preview-card">
            <div className="landing-preview-top">
              <span className="landing-preview-avatar">H</span>
              <div><span className="landing-preview-label">{t.landingPreviewRole}</span><strong>{t.landingPreviewLabel}</strong></div>
              <span className="landing-preview-check" aria-hidden="true">✓</span>
            </div>
            <div className="landing-preview-content">
              <div><span className="landing-preview-label">{t.landingPreviewSkill}</span><div className="landing-preview-chips"><i /><i /><i /></div></div>
              <div className="landing-preview-task"><span className="landing-task-icon">↗</span><div><strong>{t.landingPreviewChallenge}</strong><span>{t.landingPreviewReview}</span></div></div>
            </div>
            <div className="landing-preview-privacy"><span aria-hidden="true">◉</span>{t.landingPreviewStatus}</div>
          </article>
          <div className="landing-float-note"><span>✳</span>{t.tagline}</div>
        </div>
      </section>

      <section className="landing-features landing-section" id="features">
        <div className="landing-section-heading">
          <span className="landing-section-eyebrow">{t.landingFeatureEyebrow}</span>
          <h2>{t.landingFeatureTitle}</h2>
          <p>{t.landingFeatureDescription}</p>
        </div>
        <div className="landing-feature-grid">
          {features.map((feature) => (
            <article className="landing-feature-card" key={feature.title}>
              <span className="landing-feature-icon" aria-hidden="true">{feature.icon}</span>
              <h3>{feature.title}</h3>
              <p>{feature.description}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="landing-why landing-section" id="why-hired">
        <div className="landing-why-copy">
          <span className="landing-section-eyebrow">{t.landingWhyEyebrow}</span>
          <h2>{t.landingWhyTitle}</h2>
          <p>{t.landingWhyDescription}</p>
          <div className="landing-why-points">
            <article><span aria-hidden="true">01</span><div><h3>{t.landingWhyCandidate}</h3><p>{t.landingWhyCandidateText}</p></div></article>
            <article><span aria-hidden="true">02</span><div><h3>{t.landingWhyEmployer}</h3><p>{t.landingWhyEmployerText}</p></div></article>
          </div>
        </div>
        <aside className="landing-privacy-card">
          <span className="landing-privacy-icon" aria-hidden="true">◉</span>
          <span className="landing-section-eyebrow">{t.tagline}</span>
          <h3>{t.landingWhyPrivacy}</h3>
          <p>{t.landingWhyPrivacyText}</p>
          <div className="landing-privacy-flow"><span>{t.landingPreviewChallenge}</span><i aria-hidden="true">→</i><span>{t.landingPreviewReview}</span></div>
        </aside>
      </section>

      <section className="landing-perspectives landing-section" id="perspectives">
        <div className="landing-section-heading">
          <span className="landing-section-eyebrow">{t.landingStoriesEyebrow}</span>
          <h2>{t.landingStoriesTitle}</h2>
          <p>{t.landingStoriesDescription}</p>
        </div>
        <div className="landing-perspective-grid">
          {perspectives.map((perspective) => (
            <article className="landing-perspective-card" key={perspective.label}>
              <span className="landing-quote-mark" aria-hidden="true">“</span>
              <p>{perspective.text}</p>
              <span className="landing-perspective-label">{perspective.label}</span>
            </article>
          ))}
        </div>
      </section>

      <section className="landing-contact landing-section" id="contact">
        <div className="landing-contact-copy">
          <span className="landing-section-eyebrow">{t.landingContactEyebrow}</span>
          <h2>{t.landingContactTitle}</h2>
          <p>{t.landingContactDescription}</p>
        </div>
        {contactEmail ? (
          <form className="landing-contact-form" onSubmit={prepareContactEmail}>
            <label>{t.landingContactName}<input name="name" autoComplete="name" required /></label>
            <label>{t.landingContactEmail}<input name="email" type="email" autoComplete="email" required /></label>
            <label>{t.landingContactMessage}<textarea name="message" rows={3} required /></label>
            <button className="landing-primary-button" type="submit">{t.landingContactSend}<span aria-hidden="true"> →</span></button>
          </form>
        ) : (
          <div className="landing-contact-unavailable">
            <p>{t.landingContactNotConfigured}</p>
            <button className="landing-primary-button" type="button" onClick={onGetStarted}>{t.landingGetStarted}<span aria-hidden="true"> →</span></button>
          </div>
        )}
      </section>

      <footer className="landing-footer">
        <a className="platform-brand" href="#top" aria-label={t.brand}>
          <span className="platform-brand-mark">H</span><span>{t.brand}</span>
        </a>
        <span>{t.landingFooterNote}</span>
        <div><a href="#features">{t.landingFeatures}</a><a href="#contact">{t.landingContact}</a></div>
        <small>© {currentYear} {t.brand}</small>
      </footer>
    </main>
  )
}
