import { Navigate, Route, Routes } from 'react-router-dom'
import { presenterToolsEnabled } from './api/client'
import { PageShell } from './components/PageShell'
import { Tour } from './components/Tour'
import { ButtonLink } from './components/ui'
import { isDemoWorkspace } from './lib/workspace'
import { Dev } from './pages/Dev'
import { Onboarding } from './pages/Onboarding'
import { Progress } from './pages/Progress'
import { Questions } from './pages/Questions'
import { SessionPage } from './pages/Session'
import { Today } from './pages/Today'
import { Tools } from './pages/Tools'

export function App() {
  return (
    <>
      {isDemoWorkspace && <Tour />}
      <Routes>
        <Route path="/" element={<Today />} />
        <Route path="/study" element={<Navigate to="/" replace />} />
        <Route path="/onboarding" element={<Onboarding />} />
        <Route path="/session/:id" element={<SessionPage />} />
        <Route path="/progress" element={<Progress />} />
        <Route path="/insights/:subjectId" element={<Progress />} />
        <Route path="/questions" element={<Questions />} />
        <Route path="/tools" element={<Tools />} />
        {presenterToolsEnabled && <Route path="/dev" element={<Dev />} />}
        <Route
          path="*"
          element={
            <PageShell title="Page not found">
              <div className="page">
                <h1>That page doesn't exist</h1>
                <div>
                  <ButtonLink to="/">Go to Today</ButtonLink>
                </div>
              </div>
            </PageShell>
          }
        />
      </Routes>
    </>
  )
}
