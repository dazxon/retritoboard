// Textos de confirmaciones y avisos de borrado: qué se pierde, con los números
// reales. Acá (y no en los componentes) para poder testear plurales y filtros.

// total: tarjetas vivas de la columna. shown: las que se ven con el filtro o la
// búsqueda; se eliminan todas igual, así que si no coinciden hay que decirlo.
export function deleteColumnBody(total: number, shown: number) {
  if (total === 0) {
    return { main: 'No tiene tarjetas. Desaparece para todos.', filterNote: null }
  }
  const cards = total === 1 ? 'su única tarjeta' : `sus ${total} tarjetas`
  let filterNote: string | null = null
  if (shown < total) {
    filterNote =
      shown === 0
        ? `Con el filtro no ves ninguna, pero se ${total === 1 ? 'elimina' : 'eliminan'} igual.`
        : `Con el filtro ves solo ${shown}, pero se eliminan todas.`
  }
  return {
    main: `Se elimina para todos, junto con ${cards}. No se puede deshacer.`,
    filterNote,
  }
}

export function revoteBody(votes: number) {
  const lost = votes === 1 ? 'Se descarta el único voto' : `Se descartan los ${votes} votos`
  return `${lost} de la votación anterior y todos arrancan de cero. Las tarjetas quedan en el orden en que están.`
}

export function cardDeletedToast(opts: {
  own: boolean
  authorName: string
  content: string
}) {
  return {
    message: opts.own ? 'Tarjeta eliminada' : `Tarjeta de ${opts.authorName} eliminada`,
    detail: opts.content.trim() || 'GIF',
  }
}
