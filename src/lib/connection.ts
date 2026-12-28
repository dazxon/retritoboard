// Qué se sabe de la sala según lo que contestó Firestore. Sin conexión, a los
// segundos contesta igual, desde una copia local que puede estar vacía: que ahí
// no haya sala no quiere decir que no exista.
export type RoomStatus = 'loading' | 'found' | 'missing' | 'unreachable'

export function roomStatus(snap: { exists: boolean; fromCache: boolean }): RoomStatus {
  if (snap.exists) return 'found'
  return snap.fromCache ? 'unreachable' : 'missing'
}
