import { useEffect, useState } from 'react'
import { onAuthStateChanged, signInAnonymously, type User } from 'firebase/auth'
import { auth } from './firebase'

const RETRY_MS = 5000

export function useAuth() {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let retry: ReturnType<typeof setTimeout> | undefined
    // Sin conexión se reintenta solo: si no, la sala no se abría aunque volviera
    const signIn = () =>
      signInAnonymously(auth).catch((e) => {
        console.error('Anonymous sign-in failed', e)
        setLoading(false)
        if (e?.code === 'auth/network-request-failed') retry = setTimeout(signIn, RETRY_MS)
      })
    const unsub = onAuthStateChanged(auth, (u) => {
      if (u) {
        setUser(u)
        setLoading(false)
      } else {
        signIn()
      }
    })
    return () => {
      clearTimeout(retry)
      unsub()
    }
  }, [])

  return { user, loading }
}
