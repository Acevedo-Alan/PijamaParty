import { useId } from 'react';
import { Link } from 'react-router';
import { BlurredImage } from '../../components/BlurredImage.tsx';
import { es } from '../../i18n/es.ts';
import type { CategoryCardData } from './useCategoryCards.ts';
import './categoryCards.css';

/** Two columns on a phone, three from 700 px and four from 960 px, inside the 1180 px width; less the card's paper. */
const PHOTO_SIZES =
  '(min-width: 1180px) 244px, (min-width: 960px) calc(25vw - 51px), (min-width: 700px) calc(33vw - 53px), calc(50vw - 44px)';

interface CategoryCardsProps {
  /** Undefined while they load: `placeholders` cards keep the place. */
  cards: readonly CategoryCardData[] | undefined;
  placeholders: number;
  /** The home page's: eight on a computer, the first six on a smaller screen. */
  featured?: boolean;
}

/**
 * The categories as embroidered labels (UC-30, T-E7-153), sisters of the product cards (T-E7-129): the photo
 * and, under it, the name and how many products it has. A card is one link named by the
 * category; the photo is decorative and the count describes the link.
 */
export function CategoryCards({ cards, placeholders, featured = false }: CategoryCardsProps) {
  const countId = useId();
  const grid = featured ? 'category-grid featured' : 'category-grid';
  if (cards === undefined) {
    return (
      <ul className={grid} aria-hidden="true" data-testid="category-placeholders">
        {Array.from({ length: placeholders }, (_, index) => (
          <li key={index} className="category-card">
            <div className="category-photo">
              <div className="ph" />
            </div>
            <span className="category-text" />
          </li>
        ))}
      </ul>
    );
  }
  return (
    <ul className={grid}>
      {cards.map(({ slug, name, count, photo }) => (
        <li key={slug}>
          <Link className="category-card" to={`/categoria/${slug}`} aria-describedby={`${countId}-${slug}`}>
            <div className="category-photo">
              {photo === null ? (
                <div className="ph category-no-photo" />
              ) : (
                <BlurredImage
                  src={photo.src}
                  srcSet={photo.srcSet}
                  sizes={PHOTO_SIZES}
                  alt=""
                  {...(photo.placeholder === undefined ? {} : { placeholder: photo.placeholder })}
                />
              )}
            </div>
            <span className="category-text">
              <span className="category-name">{name}</span>
              <span className="category-count" id={`${countId}-${slug}`} aria-hidden="true">
                {es.catalog.productCount(count)}
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
