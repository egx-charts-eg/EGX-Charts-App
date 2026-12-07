// Shaded zones and labelled levels drawn inside an oscillator pane.
// Uses the chart library's series-primitive API so the bands follow pan, zoom and resize.
import type { ISeriesApi, ISeriesPrimitive, ISeriesPrimitiveAxisView, IPrimitivePaneRenderer, IPrimitivePaneView, SeriesAttachedParameter, SeriesType, Time } from 'lightweight-charts'

export type Band = { from: number; to: number; color: string }
export type Level = { value: number; color: string; label?: string }

export class ZoneBands implements ISeriesPrimitive<Time> {
  private _series: ISeriesApi<SeriesType> | null = null
  private _views: IPrimitivePaneView[]
  private _axis: ISeriesPrimitiveAxisView[]

  constructor(bands: Band[], levels: Level[]) {
    const yOf = (v: number) => { const s = this._series; if (!s) return null; const c = s.priceToCoordinate(v); return c == null ? null : c }
    this._views = [{
      zOrder: () => 'bottom',
      renderer: (): IPrimitivePaneRenderer => ({
        draw: (target: any) => {
          target.useMediaCoordinateSpace(({ context: ctx, mediaSize }: any) => {
            const w = mediaSize.width, h = mediaSize.height
            for (const b of bands) {
              const y1 = yOf(b.from), y2 = yOf(b.to)
              if (y1 == null || y2 == null) continue
              ctx.fillStyle = b.color
              ctx.fillRect(0, Math.min(y1, y2), w, Math.abs(y2 - y1))
            }
            for (const l of levels) {
              const ly = yOf(l.value)
              if (ly == null || ly < -2 || ly > h + 2) continue
              ctx.strokeStyle = l.color
              ctx.lineWidth = 1
              ctx.setLineDash([4, 3])
              ctx.beginPath(); ctx.moveTo(0, ly); ctx.lineTo(w, ly); ctx.stroke()
              ctx.setLineDash([])
              if (l.label) {
                ctx.fillStyle = l.color
                ctx.font = '10px system-ui, -apple-system, sans-serif'
                ctx.textAlign = 'left'
                ctx.textBaseline = 'bottom'
                ctx.fillText(l.label, 4, ly - 2)
              }
            }
          })
        },
      }),
    }]
    this._axis = levels.map(l => ({
      coordinate: () => { const c = yOf(l.value); return c == null ? -1e6 : c },
      text: () => l.label || String(l.value),
      textColor: () => l.color,
      backColor: () => 'transparent',
      visible: () => true,
    }))
  }

  attached(p: SeriesAttachedParameter<Time>) { this._series = p.series as ISeriesApi<SeriesType> }
  detached() { this._series = null }
  updateAllViews() { }
  paneViews() { return this._views }
  priceAxisViews() { return this._axis }
}
