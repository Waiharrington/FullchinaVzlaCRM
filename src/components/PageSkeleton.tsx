import { SKELETON_SCREENS, type SkeletonBlock, type SkeletonScreen, type SkeletonScreenId } from './pageSkeletonScreens'
import './PageSkeleton.css'

interface PageSkeletonProps {
  screen?: SkeletonScreenId
  /** Sin encabezado, para pantallas que ya lo muestran mientras cargan. */
  bodyOnly?: boolean
}

const times = (count: number) => Array.from({ length: count }, (_, index) => index)
const bar = (className = '') => <i className={`fc-skeleton sk-bar ${className}`} />

function Block({ block }: { block: SkeletonBlock }) {
  switch (block.type) {
    case 'banner':
      return <div className="sk-banner"><div className="sk-banner-photo fc-skeleton" />{bar('lg')}{bar('md')}</div>
    case 'week':
      return <div className="sk-week">{times(7).map(i => <i key={i} className="fc-skeleton" />)}</div>
    case 'tickets':
      return <div className="sk-tickets">{times(4).map(i => <div key={i} className="sk-ticket sk-paper">{bar('dot')}<span>{bar('sm')}{bar('lg')}</span></div>)}</div>
    case 'tiles':
      return <div className="sk-tiles">{times(block.count).map(i => <div key={i} className="sk-tile">{bar('plate')}{bar('sm')}</div>)}</div>
    case 'stats':
      return <div className="sk-stats" data-count={block.count}>{times(block.count).map(i => <div key={i} className={`sk-stat${block.tone === 'paper' ? ' sk-paper' : ''}`}>{bar('sm')}{bar('lg')}</div>)}</div>
    case 'tabs':
      return <div className="sk-tabs">{times(block.count).map(i => <i key={i} className="fc-skeleton" />)}</div>
    case 'search':
      return <div className="sk-search-row"><div className="sk-searchbox sk-paper">{bar('dot')}{bar('md')}</div>{times(block.filters).map(i => <i key={i} className="fc-skeleton sk-filter-pill" />)}</div>
    case 'photos':
      return <div className="sk-photos">{times(block.count).map(i => <div key={i} className="sk-photo sk-paper"><div className="sk-photo-img fc-skeleton" />{bar('md')}{bar('sm')}</div>)}</div>
    case 'cards':
      return <div className={`sk-cardgrid sk-cardgrid--${block.shape}`}>{times(block.count).map(i => (
        <div key={i} className={`sk-item sk-item--${block.shape}${block.shape === 'stock' || block.shape === 'report' ? '' : ' sk-paper'}`}>
          {bar('lead')}<span>{bar('md')}{bar('sm')}</span>{(block.shape === 'person' || block.shape === 'stock') && <b>{bar('dot')}{bar('dot')}{bar('dot')}</b>}
        </div>
      ))}</div>
    case 'rows':
      return <div className={`sk-list sk-list--${block.shape}`}>{times(block.count).map(i => <div key={i} className="sk-line sk-paper">{bar('lead')}<span>{bar('md')}{bar('sm')}</span>{bar('amount')}</div>)}</div>
    case 'kanban':
      return <div className="sk-kanban">{times(block.columns).map(i => <div key={i} className="sk-column"><div className="sk-column-head">{bar('md')}{bar('dot')}</div>{times(3 - (i % 2)).map(j => <div key={j} className="sk-order sk-paper">{bar('sm')}{bar('lg')}{bar('md')}</div>)}</div>)}</div>
    case 'map':
      return <div className="sk-map">{times(block.tables).map(i => <i key={i} className="sk-paper"><b className="fc-skeleton" /></i>)}</div>
    case 'chart':
      return <div className="sk-chart">{bar('md')}<div>{[38, 62, 48, 80, 56, 92, 70].map((height, i) => <i key={i} className="fc-skeleton" style={{ height: `${height}%` }} />)}</div></div>
    case 'hero':
      return <div className="sk-hero sk-paper">{bar('sm')}{bar('xl')}{bar('md')}</div>
    case 'form':
      return <div className="sk-form sk-paper">{times(block.fields).map(i => <div key={i}>{bar('sm')}{bar('field')}</div>)}{bar('button')}</div>
  }
}

export function PageSkeleton({ screen = 'general', bodyOnly = false }: PageSkeletonProps) {
  const spec: SkeletonScreen = SKELETON_SCREENS[screen]
  const ownHeader = !bodyOnly && spec.blocks[0]?.type !== 'banner'

  return (
    <div className={`${bodyOnly ? 'skeleton-body' : 'page skeleton-page'} sk-screen sk-screen--${screen}`} role="status" aria-label={`Cargando ${spec.title}`}>
      <div className="sk-content" aria-hidden="true">
        {ownHeader && (
          // El nombre va como atributo para no duplicar el título real en la página.
          <div className="sk-head">
            <div data-title={spec.title}>{bar('md')}</div>
            {spec.art && <img src={spec.art} alt="" />}
          </div>
        )}
        {spec.blocks.map((block, index) => <Block key={index} block={block} />)}
      </div>
    </div>
  )
}
