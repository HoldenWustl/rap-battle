/**
 * Lobby: create a battle, join one by code, or open one from the live lists.
 * The lists are useQuery subscriptions, so they update without refreshing.
 */
import { useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { AuthGate, AuthOverlay, useAuth, useQuery, useUser } from 'deepspace'
import { Button, Input, useToast } from '@/components/ui'
import { callAction } from '@/lib/actions'
import { MAX_TOPIC_CHARS, type BattleData } from '@/lib/battle'

export default function HomePage() {
  return (
    <AuthGate fallback={<SignedOut />}>
      <Lobby />
    </AuthGate>
  )
}

function SignedOut() {
  const [show, setShow] = useState(false)
  return (
    <div className="mx-auto flex min-h-full max-w-xl flex-col items-center justify-center gap-5 px-6 py-20 text-center">
      <h1 className="text-4xl font-bold">Rap Battle</h1>
      <p className="text-muted-foreground">Write a verse, hear it performed, and let the judge pick a winner.</p>
      <Button size="lg" onClick={() => setShow(true)}>
        Sign in
      </Button>
      {show && <AuthOverlay onClose={() => setShow(false)} />}
    </div>
  )
}

function Lobby() {
  const navigate = useNavigate()
  const { userId } = useAuth()
  const { user } = useUser()
  const { error: toastError } = useToast()
  const { records, status } = useQuery<BattleData>('battles', { orderBy: 'createdAt', orderDir: 'desc', limit: 100 })

  const [topic, setTopic] = useState('')
  const [nameDraft, setNameDraft] = useState<string | null>(null)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const name = nameDraft ?? user?.name ?? ''

  async function run(key: string, fn: () => Promise<void>) {
    setBusy(key)
    try {
      await fn()
    } catch (e) {
      toastError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(null)
    }
  }

  const create = () =>
    run('create', async () => {
      const r = await callAction<{ battleId: string }>('createBattle', { topic, displayName: name })
      navigate(`/battle/${r.battleId}`)
    })

  const join = (params: { battleId?: string; code?: string }) =>
    run(params.battleId ?? 'code', async () => {
      const r = await callAction<{ battleId: string }>('joinBattle', { ...params, displayName: name })
      navigate(`/battle/${r.battleId}`)
    })

  const open = records.filter((r) => r.data.status === 'waiting')
  const live = records.filter((r) => r.data.status === 'writing' || r.data.status === 'judging')
  const done = records.filter((r) => r.data.status === 'final').slice(0, 10)
  const mine = (b: BattleData) => b.playerA === userId || b.playerB === userId

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-10 px-6 py-10">
      <h1 className="text-3xl font-bold">Rap Battle</h1>

      <div className="grid gap-8 md:grid-cols-2">
        <section className="flex flex-col gap-3">
          <h2 className="font-semibold">New battle</h2>
          <Input value={name} maxLength={24} onChange={(e) => setNameDraft(e.target.value)} placeholder="Your name" />
          <Input
            value={topic}
            maxLength={MAX_TOPIC_CHARS}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="Topic, e.g. cats vs dogs"
          />
          <Button disabled={topic.trim().length < 3 || busy !== null} loading={busy === 'create'} onClick={create}>
            Create
          </Button>
        </section>

        <section className="flex flex-col gap-3">
          <h2 className="font-semibold">Join with a code</h2>
          <Input
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4))}
            placeholder="ABCD"
            className="font-mono uppercase tracking-widest"
          />
          <Button variant="secondary" disabled={code.length !== 4 || busy !== null} loading={busy === 'code'} onClick={() => join({ code })}>
            Join
          </Button>
        </section>
      </div>

      <List title="Open battles" empty={status === 'loading' ? 'Loading…' : 'None right now.'}>
        {open.map((b) => (
          <Row key={b.recordId} b={b.data}>
            {b.data.playerA === userId ? (
              <Button size="sm" variant="outline" onClick={() => navigate(`/battle/${b.recordId}`)}>
                Open
              </Button>
            ) : (
              <Button size="sm" disabled={busy !== null} loading={busy === b.recordId} onClick={() => join({ battleId: b.recordId })}>
                Join
              </Button>
            )}
          </Row>
        ))}
      </List>

      <List title="Happening now" empty="Nothing in progress.">
        {live.map((b) => (
          <Row key={b.recordId} b={b.data}>
            <Button size="sm" variant="outline" onClick={() => navigate(`/battle/${b.recordId}`)}>
              {mine(b.data) ? 'Open' : 'Watch'}
            </Button>
          </Row>
        ))}
      </List>

      <List title="Finished" empty="No finished battles yet.">
        {done.map((b) => (
          <Row key={b.recordId} b={b.data}>
            <Button size="sm" variant="ghost" onClick={() => navigate(`/battle/${b.recordId}`)}>
              View
            </Button>
          </Row>
        ))}
      </List>
    </div>
  )
}

function List({ title, empty, children }: { title: string; empty: string; children: ReactNode[] }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="font-semibold">{title}</h2>
      {children.length === 0 ? (
        <p className="text-sm text-muted-foreground">{empty}</p>
      ) : (
        <div className="flex flex-col divide-y divide-border border-y border-border">{children}</div>
      )}
    </section>
  )
}

function Row({ b, children }: { b: BattleData; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 py-3">
      <div className="min-w-0">
        <div className="truncate">{b.topic}</div>
        <div className="truncate text-sm text-muted-foreground">
          {b.nameB ? `${b.nameA} vs ${b.nameB}` : b.nameA}
          {b.status === 'waiting' && <span className="font-mono"> · {b.code}</span>}
        </div>
      </div>
      {children}
    </div>
  )
}
