import { useMemo } from 'react'
import type { Method } from '../api/types'
import { pieceImages } from '../glass/chartStage'
import { tintOf, useLook } from '../lib/look'

// The small glass shape that stands for a method: round, square or triangle, so it never depends on colour alone.
export function Piece({ method }: { method: Method }) {
  const tint = tintOf(useLook())
  const src = useMemo(() => pieceImages()[method], [method, tint]) // eslint-disable-line react-hooks/exhaustive-deps
  return src ? <img className="piece" src={src} alt="" /> : null
}
