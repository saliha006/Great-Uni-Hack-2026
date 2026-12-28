import { BookOpenText, ChartBar, House, Question } from '@phosphor-icons/react'
import { useEffect, useRef, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { lastSaveOk, useLocal } from '../lib/local'
import { Settings } from './Settings'

const TABS = [
  { to: '/', label: 'Today', Icon: House, also: [] },
  { to: '/progress', label: 'Progress', Icon: ChartBar, also: ['/insights'] },
  { to: '/questions', label: 'Questions', Icon: Question, also: [] },
  { to: '/tools', label: 'Tools', Icon: BookOpenText, also: [] },
]

// `bare` pages (a session) have no tabs: there is one thing to do there.
export function PageShell({ children, title, bare = false }: { children: ReactNode; title: string; bare?: boolean }) {
  const open = useLocal((s) => s.questions.filter((q) => !q.resolved).length)
  const saved = useLocal(() => lastSaveOk)
  const { pathname } = useLocation()
  const main = useRef<HTMLElement>(null)
  useEffect(() => {
    document.title = title === 'Today' ? 'Attune' : `${title} | Attune`
  }, [title])
  // A new page starts at its top, also for a screen reader.
  const first = useRef(true)
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    window.scrollTo({ top: 0, behavior: 'instant' })
    main.current?.focus({ preventScroll: true })
  }, [pathname])

  const warning = !saved && (
    <p className="notice" role="alert">
      Your browser is blocking storage, so nothing here is being saved.
    </p>
  )
  if (bare)
    return (
      <main id="main" ref={main} tabIndex={-1}>
        {warning}
        {children}
      </main>
    )
  return (
    <div className="app">
      <a
        className="skip"
        href="#main"
        onClick={(e) => {
          e.preventDefault()
          main.current?.focus()
        }}
      >
        Skip to content
      </a>
      <header className="head">
        <Link to="/" className="brand">
          Attune
        </Link>
        <Settings />
      </header>
      <nav aria-label="Main" className="tabs">
        {TABS.map(({ to, label, Icon, also }) => {
          const here = pathname === to || also.some((p) => pathname.startsWith(p))
          return (
            <Link key={to} to={to} aria-current={here ? 'page' : undefined}>
              <Icon size={28} weight={here ? 'fill' : 'regular'} aria-hidden="true" />
              <span>{label}</span>
              {to === '/questions' && open > 0 && (
                <b className="count">
                  {open}
                  <span className="sr-only"> open</span>
                </b>
              )}
            </Link>
          )
        })}
      </nav>
      <main id="main" ref={main} tabIndex={-1}>
        {warning}
        {children}
      </main>
    </div>
  )
}
