import { useState, type RefObject } from 'react'
import { EmojiPicker as Emojis, type SkinTone } from 'frimousse'
import { Search } from 'lucide-react'
import { getRecentEmojis, isSameEmoji, quickEmojis } from '../lib/reactions'
import { FIELD_BASE } from './ui/field'
import { cx } from './ui/cx'
import { Picker } from './ui/Picker'
import { Spinner } from './ui/Spinner'

// Picker completo de emojis para reaccionar. Se carga con lazy() desde
// ReactionBar: frimousse y los datos (emojibase en español, servidos con el
// sitio, ver vite.config.ts) solo se bajan la primera vez que alguien lo abre.

type Props = {
  // Botón "+": se posiciona contra él y tocarlo no cuenta como "afuera"
  anchorRef: RefObject<HTMLElement | null>
  // Emojis con los que ya reaccioné en esta tarjeta (elegirlos de nuevo los saca)
  mine: string[]
  onSelect: (emoji: string) => void
  onClose: () => void
}

const COLUMNS = 8
const WIDTH = 320
const HEIGHT = 380
const SKIN_KEY = 'retritoboard:skin-tone'
const SKIN_TONES: SkinTone[] = ['none', 'light', 'medium-light', 'medium', 'medium-dark', 'dark']

const EMOJI_BUTTON =
  'size-9 inline-flex items-center justify-center rounded-control text-xl leading-none transition-colors'

function readSkinTone(): SkinTone {
  try {
    const v = localStorage.getItem(SKIN_KEY) as SkinTone | null
    return v && SKIN_TONES.includes(v) ? v : 'none'
  } catch {
    return 'none'
  }
}

// En touch el teclado taparía el picker: el foco va a la búsqueda solo con mouse
const finePointer = () => window.matchMedia?.('(pointer: fine)').matches ?? true

export default function EmojiPicker({ anchorRef, mine, onSelect, onClose }: Props) {
  const [skinTone, setSkinTone] = useState<SkinTone>(readSkinTone)
  const [quick] = useState(() => quickEmojis(getRecentEmojis()))

  const isMine = (emoji: string) => mine.some((m) => isSameEmoji(m, emoji))

  function changeSkinTone(next: SkinTone) {
    setSkinTone(next)
    try {
      localStorage.setItem(SKIN_KEY, next)
    } catch {
      // Sin localStorage el tono dura hasta cerrar el picker
    }
  }

  return (
    <Picker
      anchorRef={anchorRef}
      label="Elegir reacción"
      width={WIDTH}
      height={HEIGHT}
      onClose={onClose}
    >
      <Emojis.Root
        locale="es"
        emojibaseUrl={`${import.meta.env.BASE_URL}emojibase`}
        columns={COLUMNS}
        skinTone={skinTone}
        onEmojiSelect={({ emoji }) => onSelect(emoji)}
        className="flex flex-col flex-1 min-h-0 isolate"
      >
        <div className="flex items-center gap-1.5 mb-2 flex-shrink-0">
          <div className="relative flex-1">
            <Search
              className="absolute left-2.5 top-1/2 -translate-y-1/2 size-4 text-ink-subtle pointer-events-none"
              aria-hidden
            />
            <Emojis.Search
              placeholder="Buscar emoji…"
              autoFocus={finePointer()}
              aria-label="Buscar emoji"
              className={cx(FIELD_BASE, 'w-full h-9 pl-8 pr-3 text-sm bg-surface-muted text-ink')}
            />
          </div>
          <Emojis.SkinTone>
            {({ skinToneVariations }) => {
              const i = SKIN_TONES.indexOf(skinTone)
              const current = skinToneVariations.find((v) => v.skinTone === skinTone)
              return (
                <button
                  type="button"
                  onClick={() => changeSkinTone(SKIN_TONES[(i + 1) % SKIN_TONES.length])}
                  className={cx(EMOJI_BUTTON, 'hover:bg-surface-muted flex-shrink-0')}
                  aria-label="Cambiar tono de piel"
                  title="Cambiar tono de piel"
                >
                  {current?.emoji ?? '✋'}
                </button>
              )
            }}
          </Emojis.SkinTone>
        </div>

        <div className="flex-shrink-0 mb-1.5" role="group" aria-label="Rápidos">
          <div className="grid grid-cols-8">
            {quick.map((emoji) => (
              <button
                key={emoji}
                type="button"
                onClick={() => onSelect(emoji)}
                className={cx(
                  EMOJI_BUTTON,
                  'hover:bg-surface-muted active:scale-90',
                  isMine(emoji) && 'bg-primary-100 dark:bg-primary-900/50',
                )}
                aria-pressed={isMine(emoji)}
              >
                {emoji}
              </button>
            ))}
          </div>
          <div className="mt-1.5 border-t border-line" />
        </div>

        <Emojis.Viewport className="relative flex-1 min-h-0 outline-none -mx-1 px-1">
          <Emojis.Loading className="absolute inset-0 flex items-center justify-center gap-2 text-meta text-ink-subtle">
            <Spinner />
            Cargando emojis…
          </Emojis.Loading>
          <Emojis.Empty className="absolute inset-0 flex items-center justify-center text-meta text-ink-subtle text-center px-4">
            {({ search }) => <>Ningún emoji para “{search}”. Probá con otra palabra.</>}
          </Emojis.Empty>
          <Emojis.List
            className="w-full select-none pb-1"
            components={{
              CategoryHeader: ({ category, ...props }) => (
                <div {...props} className="eyebrow bg-surface pt-2 pb-1 px-0.5 text-ink-subtle">
                  {category.label}
                </div>
              ),
              Row: ({ children, ...props }) => (
                <div
                  {...props}
                  className="grid grid-cols-8"
                  // La librería la pone en flex: así ocupa todo el ancho
                  style={{ ...props.style, display: 'grid' }}
                >
                  {children}
                </div>
              ),
              Emoji: ({ emoji, ...props }) => (
                <button
                  {...props}
                  title={emoji.label}
                  className={cx(
                    EMOJI_BUTTON,
                    isMine(emoji.emoji)
                      ? 'bg-primary-100 dark:bg-primary-900/50'
                      : emoji.isActive && 'bg-surface-muted',
                  )}
                >
                  {emoji.emoji}
                </button>
              ),
            }}
          />
        </Emojis.Viewport>
      </Emojis.Root>
    </Picker>
  )
}
