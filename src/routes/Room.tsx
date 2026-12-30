import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { useParams, Link } from 'react-router-dom'
import { collection, doc, onSnapshot, orderBy, query } from 'firebase/firestore'
import { useAuth } from '../lib/useAuth'
import { db } from '../lib/firebase'
import { heartbeat, joinRoom, setRevealed, setRoomName } from '../lib/rooms'
import { addColumn } from '../lib/columns'
import { roomStatus, type RoomStatus } from '../lib/connection'
import type { Card, PresentationState, Room as RoomType, RoomUser } from '../lib/types'
import { Board } from '../components/Board'
import { Participants } from '../components/Participants'
import { Timer } from '../components/Timer'
import { ThemeToggle } from '../components/ThemeToggle'
import { FilterBar } from '../components/FilterBar'
import { primeAudio } from '../lib/audio'
import { addRecentRoom } from '../lib/recentRooms'
import { Banner } from '../components/ui/Banner'
import { Button } from '../components/ui/Button'
import { FIELD } from '../components/ui/field'
import { cx } from '../components/ui/cx'
import { PANEL } from '../components/ui/surface'
import { LogoMark } from '../components/ui/Logo'
import { Spinner } from '../components/ui/Spinner'
import { Avatar } from '../components/ui/Avatar'
import { AdminBadge } from '../components/ui/AdminBadge'
import { ArrowLeft, Check, Eye, EyeOff, Link2, Plus, Presentation, Share, Vote } from 'lucide-react'
import { getActionablesColumn } from '../lib/columns'
import {
  castVote,
  clearVoting,
  closeVoting,
  openVoting,
  restoreVoting,
  sumVotes,
  tallyVotes,
  votesOf,
  type BoardVoting,
} from '../lib/voting'
import { VotingBanner, VotingButton } from '../components/Voting'
import {
  endPresentation,
  goNext,
  goPrev,
  goTo,
  isFinished,
  presentersOf,
  setPresentation,
  startState,
  toggleDone,
} from '../lib/presentation'
import { canShareLink, share } from '../lib/share'
import { usePhone, usePhoneUpright, useTouch } from '../lib/usePhone'
import { PresentationBar, PresentationSteps } from '../components/PresentationBar'
import { ReadyToggle } from '../components/ReadyToggle'
import { cardCountsByAuthor, setReady } from '../lib/readiness'
import { ConfettiBurst } from '../components/ConfettiBurst'
import { isRevealMoment } from '../lib/reveal'
import { ConfirmDialog } from '../components/ui/ConfirmDialog'
import { revoteBody } from '../lib/confirmTexts'
import { dismissToast, showToast } from '../lib/toast'

type UserWithId = RoomUser & { id: string }
type CardWithId = Card & { id: string }

const NAME_KEY = 'retritoboard:name'
const NO_UIDS = new Set<string>()

export default function Room() {
  const { roomId } = useParams<{ roomId: string }>()
  const { user, loading: authLoading } = useAuth()
  const phone = usePhone()
  const touch = useTouch()
  const phoneUpright = usePhoneUpright()
  // Las suscripciones esperan al login anonimo: en un navegador nuevo (todo el
  // que entra por primera vez con el link) arrancaban sin auth, las reglas las
  // rechazaban y la sala quedaba vacia para siempre
  const uid = user?.uid
  const [room, setRoom] = useState<RoomType | null>(null)
  const [status, setStatus] = useState<RoomStatus>('loading')
  const [offline, setOffline] = useState(false)
  const [joined, setJoined] = useState(false)
  const [myName, setMyName] = useState<string>('')
  const [name, setName] = useState(
    () => localStorage.getItem(NAME_KEY) ?? '',
  )
  const [joining, setJoining] = useState(false)
  const [copyOk, setCopyOk] = useState(false)
  const [confirmingRevote, setConfirmingRevote] = useState(false)
  const [editingRoomName, setEditingRoomName] = useState(false)
  const [roomNameDraft, setRoomNameDraft] = useState('')
  const [participants, setParticipants] = useState<UserWithId[]>([])
  const [participantsError, setParticipantsError] = useState<string | null>(
    null,
  )
  const [search, setSearch] = useState('')
  const [selectedUids, setSelectedUids] = useState<Set<string>>(new Set())
  const [cards, setCards] = useState<CardWithId[]>([])
  const [cardsError, setCardsError] = useState<string | null>(null)

  function toggleUid(uid: string) {
    setSelectedUids((prev) => {
      if (prev.has(uid)) return new Set()
      return new Set([uid])
    })
  }

  function clearFilters() {
    setSearch('')
    setSelectedUids(new Set())
  }

  // Ceremonia al revelar: confetti para todos los que están en la sala (no
  // al entrar a una ya revelada). La cascada de tarjetas la hace CardView.
  const revealedNow = room?.revealed
  const [prevRevealed, setPrevRevealed] = useState(revealedNow)
  const [celebrating, setCelebrating] = useState(false)
  if (prevRevealed !== revealedNow) {
    setPrevRevealed(revealedNow)
    if (isRevealMoment(prevRevealed, revealedNow)) setCelebrating(true)
    else if (!revealedNow) setCelebrating(false)
  }

  // Modo presentación (solo con la sala revelada): el filtro por persona lo
  // maneja el admin y es el mismo para todos
  const presentation =
    room?.revealed && room.presentation ? room.presentation : null
  const presentingUid = presentation?.current
  // En el celular la presentación esconde el buscador: que no siga filtrando
  const boardSearch = phone && presentation ? '' : search
  const boardSelectedUids = useMemo(
    () =>
      presentingUid === undefined
        ? selectedUids
        : new Set(presentingUid ? [presentingUid] : []),
    [presentingUid, selectedUids],
  )

  useEffect(() => {
    if (!roomId || !uid) return
    const unsub = onSnapshot(
      doc(db, 'rooms', roomId),
      // Con los cambios de metadata avisa también cuando se corta la conexión
      // y cuando vuelve, aunque la sala no haya cambiado
      { includeMetadataChanges: true },
      (snap) => {
        const { fromCache } = snap.metadata
        if (snap.exists()) setRoom(snap.data() as RoomType)
        setStatus(roomStatus({ exists: snap.exists(), fromCache }))
        setOffline(fromCache)
      },
      (err) => {
        console.error('Room subscribe error', err)
        setStatus('found')
      },
    )
    return unsub
  }, [roomId, uid])

  useEffect(() => {
    if (!user || !roomId) return
    const unsub = onSnapshot(
      doc(db, 'rooms', roomId, 'users', user.uid),
      (snap) => {
        // Sin conexión no se sabe: no volver a pedirle el nombre a quien ya entró
        if (!snap.exists() && snap.metadata.fromCache) return
        setJoined(snap.exists())
        if (snap.exists()) {
          const data = snap.data() as RoomUser
          setMyName(data.name)
        }
      },
    )
    return unsub
  }, [user, roomId])

  // Suscripcion a los participantes (compartida entre sidebar y filtros)
  useEffect(() => {
    if (!roomId || !uid) return
    const unsub = onSnapshot(
      collection(db, 'rooms', roomId, 'users'),
      (snap) => {
        setParticipantsError(null)
        setParticipants(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as RoomUser) })),
        )
      },
      (err) => {
        console.error('participants subscribe error', err)
        setParticipantsError(err.message)
      },
    )
    return unsub
  }, [roomId, uid])

  // Suscripcion a cards
  useEffect(() => {
    if (!roomId || !uid) return
    const q = query(collection(db, 'rooms', roomId, 'cards'), orderBy('order'))
    const unsub = onSnapshot(
      q,
      (snap) => {
        setCardsError(null)
        setCards(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Card) })))
      },
      (err) => {
        console.error('Cards subscribe error', err)
        setCardsError(err.message)
      },
    )
    return unsub
  }, [roomId, uid])

  // Persiste sala en localStorage para mostrarla en Home como sala reciente
  useEffect(() => {
    if (!joined || !roomId || !room || !user) return
    addRecentRoom({
      roomId,
      name: room.name || 'Retro',
      lastVisitAt: Date.now(),
      isAdmin: user.uid === room.createdBy,
    })
  }, [joined, roomId, room, user])

  // Aviso fijo mientras no hay conexión con la sala abierta
  const showOffline = offline && status === 'found'
  useEffect(() => {
    if (!showOffline) return
    showToast({
      id: 'offline',
      sticky: true,
      tone: 'error',
      message: 'Sin conexión',
      detail: 'No ves lo nuevo de los demás. Lo que agregues se manda cuando vuelva.',
    })
    return () => dismissToast('offline')
  }, [showOffline])

  // Heartbeat de presencia cada 30s mientras estes joined
  useEffect(() => {
    if (!joined || !user || !roomId) return
    let cancelled = false
    const tick = () => {
      if (cancelled) return
      heartbeat(roomId, user.uid).catch((e) =>
        console.error('heartbeat failed', e),
      )
    }
    const id = setInterval(tick, 30000)
    return () => {
      cancelled = true
      clearInterval(id)
    }
  }, [joined, user, roomId])

  // Al revelar, cada uno se saca su propio "Estoy listo" (las reglas no dejan
  // tocar el de otro), así la próxima vez que se oculte arrancan de cero
  const revealed = !!room?.revealed
  const meReady = !!participants.find((p) => p.id === uid)?.ready
  useEffect(() => {
    if (!revealed || !meReady || !roomId || !uid) return
    setReady(roomId, uid, false).catch((e) => console.error('setReady failed', e))
  }, [revealed, meReady, roomId, uid])

  async function handleJoin(e: FormEvent) {
    e.preventDefault()
    if (!user || !roomId || !name.trim() || joining) return
    setJoining(true)
    primeAudio() // user gesture: desbloquear audio para la alarma del timer
    try {
      localStorage.setItem(NAME_KEY, name.trim())
      await joinRoom({ roomId, uid: user.uid, name: name.trim() })
    } catch (err) {
      console.error('join failed', err)
      setJoining(false)
    }
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(window.location.href)
      setCopyOk(true)
      setTimeout(() => setCopyOk(false), 1500)
    } catch {
      showToast({
        id: 'link',
        sticky: true,
        tone: 'error',
        message: `No se pudo copiar el link. Es este: ${window.location.href}`,
      })
    }
  }

  // Con el dedo, el menú del teléfono; si no hay o falla, se copia
  const inviting = touch && canShareLink()
  async function handleInvite() {
    if (!inviting) return copyLink()
    const result = await share({ title: room?.name || 'Retro', url: window.location.href })
    if (result === 'failed') await copyLink()
  }

  async function toggleReveal() {
    if (!roomId || !room) return
    try {
      await setRevealed(roomId, !room.revealed)
    } catch (e) {
      console.error('toggle revealed failed', e)
    }
  }

  async function handleAddColumn() {
    if (!roomId || !room) return
    try {
      await addColumn(roomId, room.columns)
    } catch (e) {
      console.error('addColumn failed', e)
    }
  }

  async function saveRoomName() {
    if (!roomId) return
    const trimmed = roomNameDraft.trim()
    setEditingRoomName(false)
    if (!trimmed || trimmed === room?.name) {
      setRoomNameDraft(room?.name ?? '')
      return
    }
    try {
      await setRoomName(roomId, trimmed)
    } catch (e) {
      console.error('setRoomName failed', e)
    }
  }

  const unreachable = status === 'unreachable' || (!authLoading && !user)

  if (!unreachable && (authLoading || status === 'loading')) {
    return (
      <div className="min-h-full flex items-center justify-center gap-2.5 text-sm text-ink-muted">
        <Spinner className="text-primary-500" />
        Cargando la sala…
      </div>
    )
  }

  if (unreachable) {
    return (
      <div className="min-h-full flex items-center justify-center p-page">
        <div
          role="status"
          className={cx(PANEL, 'max-w-sm w-full p-8 text-center flex flex-col items-center gap-3')}
        >
          <span className="text-4xl" aria-hidden>📡</span>
          <h1 className="font-display text-title font-bold">No hay conexión</h1>
          <p className="text-sm text-ink-muted">
            No pudimos cargar la sala. Se abre sola apenas vuelva la señal.
          </p>
          <span className="mt-2 flex items-center gap-2 text-sm text-ink-muted">
            <Spinner className="text-primary-500" />
            Reintentando…
          </span>
        </div>
      </div>
    )
  }

  if (status === 'missing') {
    return (
      <div className="min-h-full flex items-center justify-center p-page">
        <div className={cx(PANEL, 'max-w-sm w-full p-8 text-center flex flex-col items-center gap-3')}>
          <span className="text-4xl" aria-hidden>🧭</span>
          <h1 className="font-display text-title font-bold">
            Esta sala no existe
          </h1>
          <p className="text-sm text-ink-muted">
            Puede que el link esté mal copiado o que la sala se haya borrado.
          </p>
          <Link
            to="/"
            className="mt-2 inline-flex items-center gap-1.5 h-10 px-4 rounded-control bg-primary-600 hover:bg-primary-700 text-white text-sm font-medium transition"
          >
            <ArrowLeft className="size-4" aria-hidden />
            Volver al inicio
          </Link>
        </div>
      </div>
    )
  }

  const isAdmin = !!user && user.uid === room?.createdBy

  // Votacion: los votos de cada uno estan en su users/{uid}
  const voting = room?.voting ?? null
  const liveCardIds = new Set(cards.filter((c) => !c.deleted).map((c) => c.id))
  const me = participants.find((p) => p.id === user?.uid)
  const userNames = new Map(participants.map((p) => [p.id, p.name]))
  const myByCard = voting ? votesOf(me, voting.round, liveCardIds) : {}
  const votesLeft = voting
    ? Math.max(0, voting.votesPerPerson - sumVotes(myByCard))
    : 0
  const voteTotals = voting
    ? tallyVotes(participants, voting.round, liveCardIds)
    : new Map<string, number>()

  function handleVote(cardId: string, delta: 1 | -1) {
    if (!roomId || !user || !voting) return
    castVote({
      roomId,
      uid: user.uid,
      round: voting.round,
      myRound: me?.votes?.round,
      cardId,
      delta,
    }).catch((e) => console.error('castVote failed', e))
  }

  const votesCast = [...voteTotals.values()].reduce((a, b) => a + b, 0)

  // Votar de nuevo descarta los votos anteriores: si hubo alguno, se pregunta
  function handleVoteButton() {
    if (voting?.state === 'closed' && votesCast > 0) setConfirmingRevote(true)
    else handleOpenVoting()
  }

  async function handleOpenVoting() {
    if (!roomId) return
    setConfirmingRevote(false)
    // Deshacer "Quitar votos" pisaría la votación nueva
    dismissToast('voting')
    try {
      await openVoting(roomId)
    } catch (e) {
      console.error('openVoting failed', e)
    }
  }

  async function handleCloseVoting() {
    if (!roomId || !room) return
    try {
      await closeVoting({
        roomId,
        cards,
        totals: voteTotals,
        skipColumnId: getActionablesColumn(room.columns)?.id ?? null,
      })
    } catch (e) {
      console.error('closeVoting failed', e)
    }
  }

  async function handleClearVoting() {
    if (!roomId || !voting) return
    showToast({
      id: 'voting',
      message: 'Se quitaron los votos',
      action: {
        label: 'Deshacer',
        onClick: () =>
          restoreVoting(roomId, voting).catch((e) =>
            console.error('restoreVoting failed', e),
          ),
      },
    })
    try {
      await clearVoting(roomId)
    } catch (e) {
      console.error('clearVoting failed', e)
      showToast({
        id: 'voting',
        tone: 'error',
        message: 'No se pudieron quitar los votos. Probá de nuevo.',
      })
    }
  }

  const actionablesId = room ? getActionablesColumn(room.columns)?.id ?? null : null
  const presenters = presentation
    ? presentersOf(cards, actionablesId, presentation.order)
    : []
  const presenterUids = presenters.map((p) => p.uid)

  // "Estoy listo" + tarjetas por persona: solo mientras se escribe
  const writing = !!room && !room.revealed
  const cardCounts = writing ? cardCountsByAuthor(cards, actionablesId) : null
  const myReady = !!me?.ready

  function handleToggleReady() {
    if (!roomId || !user) return
    setReady(roomId, user.uid, !myReady).catch((e) =>
      console.error('setReady failed', e),
    )
  }

  function savePresentation(next: PresentationState) {
    if (!roomId) return
    setPresentation(roomId, next).catch((e) =>
      console.error('setPresentation failed', e),
    )
  }

  function handleStartPresentation() {
    dismissToast('presentation')
    const uids = presentersOf(cards, actionablesId, []).map((p) => p.uid)
    savePresentation(startState(uids))
  }

  function handleEndPresentation() {
    if (!roomId || !presentation) return
    // La X está al lado de Siguiente: si faltaba gente, que se pueda volver a
    // la misma ronda (arrancar otra sortea el orden de nuevo)
    if (presenters.length > 0 && !isFinished(presentation, presenterUids)) {
      showToast({
        id: 'presentation',
        message: 'Saliste de la presentación',
        action: { label: 'Deshacer', onClick: () => savePresentation(presentation) },
      })
    }
    endPresentation(roomId).catch((e) => console.error('endPresentation failed', e))
  }

  const boardVoting: BoardVoting | null =
    room?.revealed && voting
      ? {
          state: voting.state,
          maxPerCard: voting.maxPerCard,
          left: votesLeft,
          myByCard,
          totals: voting.state === 'closed' ? voteTotals : null,
          onVote: handleVote,
        }
      : null

  const participantsPanel = room && user && (
    <Participants
      users={participants}
      error={participantsError}
      adminUid={room.createdBy}
      currentUid={user.uid}
      selectedUids={selectedUids}
      onToggleUid={toggleUid}
      cardCounts={cardCounts}
    />
  )

  // Los controles de la retro. En celular van con el nombre abajo del ícono
  const size = phone ? 'bar' : 'md'
  const roundInCourse =
    !!presentation && presenters.length > 0 && !isFinished(presentation, presenterUids)
  // En plena ronda, en el celular lo que hay que tener a mano es pasar de persona
  const roundControls = phone && isAdmin && roundInCourse
  const controls = joined && room && (
    <>
      <Timer roomId={roomId!} timer={room.timer} isAdmin={isAdmin} />
      {roundControls && (
        <PresentationSteps
          presenters={presenters}
          state={presentation}
          onNext={() => savePresentation(goNext(presentation, presenterUids))}
          onPrev={() => savePresentation(goPrev(presentation, presenterUids))}
          bar
        />
      )}
      {isAdmin && !roundControls && (
        <Button
          size={size}
          onClick={toggleReveal}
          variant={room.revealed ? 'secondary' : 'primary'}
        >
          {room.revealed ? <EyeOff /> : <Eye />}
          {room.revealed ? 'Ocultar' : 'Revelar'}
        </Button>
      )}
      {isAdmin && room.revealed && !presentation && (
        <Button size={size} variant="soft" onClick={handleStartPresentation}>
          <Presentation />
          Presentar
        </Button>
      )}
      {isAdmin && room.revealed && (!roundControls || voting?.state === 'open') && (
        <VotingButton
          voting={voting}
          onOpen={handleVoteButton}
          onClose={handleCloseVoting}
          bar={phone}
        />
      )}
    </>
  )

  // En iPad y compu la sala ocupa exactamente la pantalla: header arriba y el
  // tablero llena el resto con su propio scroll. Así filtrar por persona
  // cambia las tarjetas sin mover la página. En celular, parado o
  // acostado, se scrollea la página.
  return (
    <div className="min-h-full desk:h-dvh desk:flex desk:flex-col desk:overflow-hidden">
      <header data-room-header className="sticky desk:static top-0 z-30 flex-shrink-0 border-b border-line bg-canvas/85 backdrop-blur-md pt-[env(safe-area-inset-top)]">
        <div className="px-page py-2.5 phone:py-1.5 flex flex-wrap flat:flex-nowrap items-center gap-x-4 flat:gap-x-2 gap-y-2.5">
          <div className="order-1 flex items-center gap-3 min-w-0 flex-1 basis-40 flat:basis-0">
            <Link
              to="/"
              className="flex-shrink-0 rounded-control focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
              aria-label="Ir al inicio de retritoboard"
              title="Inicio"
            >
              <LogoMark className="size-8" />
            </Link>
            <span className="h-6 w-px bg-line flex-shrink-0" aria-hidden />
            <div className="flex items-center gap-2 min-w-0">
              {editingRoomName && isAdmin ? (
                <input
                  value={roomNameDraft}
                  onChange={(e) => setRoomNameDraft(e.target.value)}
                  onBlur={saveRoomName}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') saveRoomName()
                    if (e.key === 'Escape') {
                      setRoomNameDraft(room?.name ?? '')
                      setEditingRoomName(false)
                    }
                  }}
                  autoFocus
                  maxLength={80}
                  aria-label="Nombre de la retro"
                  className={cx(FIELD, 'h-9 px-2 -ml-2 min-w-0 w-72 max-w-full font-display text-lg font-bold')}
                />
              ) : (
                <h1
                  className={cx(
                    'font-display text-lg sm:text-title font-bold text-ink truncate',
                    isAdmin &&
                      'cursor-text rounded-control px-2 -mx-2 hover:bg-surface-muted transition',
                  )}
                  onClick={() => {
                    if (!isAdmin) return
                    setRoomNameDraft(room?.name ?? '')
                    setEditingRoomName(true)
                  }}
                  title={isAdmin ? 'Click para renombrar' : room?.name || 'Retro'}
                >
                  {room?.name || 'Retro'}
                </h1>
              )}
              {isAdmin && !editingRoomName && (
                <span className="hidden sm:flex phone:hidden">
                  <AdminBadge />
                </span>
              )}
            </div>
          </div>
          {/* iPad vertical: título + compartir/tema arriba, y los controles de la
              retro en su propia fila. Desde lg y en el celular acostado, todo en
              una. En el celular parado los controles van abajo (Board). */}
          {controls && !phoneUpright && (
            <div className="order-3 lg:order-2 flat:order-2 w-full lg:w-auto flat:w-auto flex items-center gap-1.5 sm:gap-2 flat:gap-1.5 flex-wrap flat:flex-nowrap">
              {controls}
            </div>
          )}
          <div className="order-2 lg:order-3 flat:order-3 flex items-center gap-2">
            <Button
              onClick={handleInvite}
              aria-label={inviting ? 'Invitar a la sala' : 'Copiar link de la sala'}
            >
              {copyOk ? (
                <Check className="text-emerald-600" />
              ) : inviting ? (
                <Share />
              ) : (
                <Link2 />
              )}
              <span className="hidden desk:inline">
                {copyOk ? 'Copiado' : inviting ? 'Invitar' : 'Copiar link'}
              </span>
            </Button>
            <ThemeToggle />
          </div>
        </div>
      </header>

      {/* pb-24: que lo último del tablero no quede tapado por el botón flotante
          de feedback, que en celular va al pie. En iPad y compu el feedback
          flota sobre la columna de participantes */}
      <div className="px-page pt-4 sm:pt-5 phone:pt-3 pb-24 phone:pb-4 desk:pb-[max(1rem,env(safe-area-inset-bottom))] desk:flex-1 desk:min-h-0 desk:overflow-y-auto desk:flex desk:flex-col">
        {joined && user && presentation && (
          <PresentationBar
            presenters={presenters}
            state={presentation}
            lastSeenByUid={
              new Map(participants.map((p) => [p.id, p.lastSeen?.toMillis() ?? null]))
            }
            currentUid={user.uid}
            isAdmin={isAdmin}
            onNext={() => savePresentation(goNext(presentation, presenterUids))}
            onPrev={() => savePresentation(goPrev(presentation, presenterUids))}
            onJump={(uid) => savePresentation(goTo(presentation, presenterUids, uid))}
            onToggleDone={(uid) =>
              savePresentation(toggleDone(presentation, presenterUids, uid))
            }
            onEnd={handleEndPresentation}
          />
        )}

        {/* Con el celular acostado, el aviso y el buscador van en una sola fila */}
        <div className="flat:flex flat:items-center flat:gap-2 flat:mb-3 empty:hidden flex-shrink-0">
          {joined && room && !room.revealed && (
            <Banner
              tone="amber"
              icon="✍️"
              className="mb-4 phone:mb-3 flat:mb-0 flat:flex-1"
              aside={
                <ReadyToggle
                  people={participants.map((p) => ({
                    isMe: p.id === user?.uid,
                    lastSeenMs: p.lastSeen?.toMillis() ?? null,
                    ready: p.ready,
                  }))}
                  myReady={myReady}
                  onToggle={handleToggleReady}
                />
              }
            >
              <strong className="font-semibold">Modo escritura.</strong>{' '}
              <span className="phone:hidden">
                Cada uno ve solo sus tarjetas hasta que el admin las revele.
              </span>
            </Banner>
          )}

          {joined && room && room.revealed && voting && !(phone && presentation && voting.state === 'closed') && (
            <VotingBanner
              voting={voting}
              left={votesLeft}
              people={participants.map((p) => ({
                isMe: p.id === user?.uid,
                lastSeenMs: p.lastSeen?.toMillis() ?? null,
                used: sumVotes(votesOf(p, voting.round, liveCardIds)),
              }))}
              isAdmin={isAdmin}
              onClear={handleClearVoting}
            />
          )}

          {joined && room && room.revealed && !voting && !presentation && (
            <Banner tone="emerald" icon="👀" className="mb-4 phone:hidden">
              <strong className="font-semibold">Modo revisión.</strong> Todas las
              tarjetas están a la vista. Discutan, reaccionen y prioricen.
            </Banner>
          )}
          {joined && room && user && !(phone && presentation) && (
            <FilterBar
              people={phone && participantsPanel}
              users={participants}
              search={boardSearch}
              onSearchChange={setSearch}
              // En la presentación el filtro por persona lo maneja la barra
              selectedUids={presentation ? NO_UIDS : selectedUids}
              onToggleUid={toggleUid}
              onClearAll={clearFilters}
              actions={
                isAdmin && (
                  <Button
                    variant="dashed"
                    onClick={handleAddColumn}
                    aria-label="Agregar columna"
                  >
                    <Plus />
                    <span className="hidden sm:inline phone:hidden">Columna</span>
                  </Button>
                )
              }
            />
          )}
        </div>

        {!joined ? (
          <div className={cx(PANEL, 'max-w-md mx-auto mt-6 sm:mt-14 shadow-raised p-6 sm:p-8')}>
            <h2 className="font-display text-title font-bold text-ink">
              ¿Cómo te llamás?
            </h2>
            <p className="mt-1.5 text-sm text-ink-muted">
              Así te ven los demás en la retro.
              {room &&
                !room.revealed &&
                ' Lo que escribas queda oculto hasta que se revelen las tarjetas.'}
            </p>
            <form onSubmit={handleJoin} className="mt-5 flex flex-col gap-3">
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 flex">
                  <Avatar
                    name={name || '?'}
                    size="sm"
                    className={cx('transition-opacity', !name.trim() && 'opacity-30')}
                  />
                </span>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Tu nombre"
                  aria-label="Tu nombre"
                  autoFocus
                  maxLength={40}
                  className={cx(FIELD, 'w-full h-11 pl-12 pr-3.5 text-body')}
                />
              </div>
              <Button
                type="submit"
                variant="primary"
                size="lg"
                disabled={!name.trim() || joining}
                className="w-full"
              >
                {joining && <Spinner />}
                {joining ? 'Entrando…' : 'Entrar'}
              </Button>
            </form>
          </div>
        ) : (
          room &&
          user && (
            <main className="desk:flex-1 desk:min-h-0 desk:flex desk:flex-col">
              <div className="flex flex-col md:flex-row gap-4 lg:gap-5 desk:flex-1 desk:min-h-0">
                <div className="flex-1 min-w-0 desk:min-h-0">
                  <Board
                    roomId={roomId!}
                    columns={room.columns}
                    cards={cards}
                    cardsError={cardsError}
                    currentUid={user.uid}
                    currentName={myName}
                    userNames={userNames}
                    isAdmin={isAdmin}
                    revealed={room.revealed}
                    search={boardSearch}
                    selectedUids={boardSelectedUids}
                    presenting={!!presentation}
                    voting={boardVoting}
                    controls={controls}
                  />
                </div>
                {/* En la presentación la barra de arriba hace de lista de gente
                    (fija, sin reordenarse) y el tablero usa todo el ancho */}
                {!phone && !presentation && participantsPanel}
              </div>
            </main>
          )
        )}
      </div>
      {celebrating && joined && (
        <ConfettiBurst onDone={() => setCelebrating(false)} />
      )}
      {confirmingRevote && voting?.state === 'closed' && (
        <ConfirmDialog
          icon={<Vote />}
          title="¿Votar de nuevo?"
          confirmLabel="Votar de nuevo"
          onConfirm={handleOpenVoting}
          onCancel={() => setConfirmingRevote(false)}
        >
          <p>{revoteBody(votesCast)}</p>
        </ConfirmDialog>
      )}
    </div>
  )
}
