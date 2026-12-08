import { optimizedProductImage, productImage } from '../lib/publicMenuFormat'

/** Foto completa del plato en su ventanilla: lámpara de calor y vapor al encenderse. */
export function Photo({ imageUrl, alt, eager = false }: { imageUrl?: string | null; alt: string; eager?: boolean }) {
  return (
    <span className="pd-photo">
      <img src={optimizedProductImage(imageUrl) || productImage()} alt={alt} loading={eager ? 'eager' : 'lazy'} fetchPriority={eager ? 'high' : 'auto'} decoding="async" draggable={false} />
      <i className="pd-photo-dim" aria-hidden="true" />
      <i className="pd-photo-lamp" aria-hidden="true" />
      <span className="pd-photo-steam" aria-hidden="true"><i /><i /><i /></span>
    </span>
  )
}

/** Foto gigante del detalle del plato. */
export function PhotoHero({ imageUrl, alt }: { imageUrl?: string | null; alt: string }) {
  return (
    <div className="pd-hero-photo">
      <img className="pd-hero-photo-img" src={optimizedProductImage(imageUrl) || productImage()} alt={alt} decoding="async" draggable={false} />
      <span className="pd-hero-photo-light" aria-hidden="true" />
      <span className="pd-photo-steam" aria-hidden="true"><i /><i /><i /></span>
    </div>
  )
}
