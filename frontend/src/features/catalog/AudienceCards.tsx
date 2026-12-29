import { useQuery } from '@tanstack/react-query';
import { useId, useRef, useState } from 'react';
import { Link } from 'react-router';
import { es } from '../../i18n/es.ts';
import { adultsPhotoKey, fetchAdultsPhoto } from './adultsPhotoApi.ts';
import { AUDIENCE_PATHS } from './audience.ts';
import { AUDIENCE_CARDS } from './homeContent.ts';
import { NO_FILTERS, toSearchParams, type ProductSort } from './listingCriteria.ts';
import { useAudienceCounts } from './useAudienceCounts.ts';
import { useHasProducts } from './useFilterOptions.ts';
import { useNearScreen } from './useNearScreen.ts';
import './audienceName.css';

/** 80 % of a phone's width (the row slides sideways), half of the page from 700 px (T-E7-156). */
const CARD_SIZES = '(min-width: 1180px) 580px, (min-width: 700px) 50vw, 80vw';

const AUDIENCES = AUDIENCE_CARDS.map(({ audience }) => audience);

interface AudienceCardsProps {
  /** The listing's sort, kept when an audience is chosen (UC-30). */
  sort: ProductSort;
}

/** The arrow of a card (T-E7-85): drawn, so its stroke and size fit the circle. */
function ArrowIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  );
}

/** "48 productos"; nothing with none, while it loads or when it cannot be loaded (T-E7-85). */
function countText(count: number | undefined): string {
  return count === undefined || count === 0 ? '' : es.catalog.productCount(count);
}

/**
 * The card in view in the phone's sideways row (T-E7-85): the scroll divided by one card and its gap, the last one
 * once the row reaches its end.
 */
function cardInView(row: HTMLElement): number {
  const items = row.children;
  const first = items[0] as HTMLElement | undefined;
  const second = items[1] as HTMLElement | undefined;
  if (first === undefined || second === undefined) {
    return 0;
  }
  if (row.scrollLeft + row.clientWidth >= row.scrollWidth - 2) {
    return items.length - 1;
  }
  return Math.round(row.scrollLeft / (second.offsetLeft - first.offsetLeft));
}

/**
 * The photo chosen in the back office for the adults (UC-32): null for the store's own, undefined until it is known, so
 * the card does not show one photo and then the other. Without an answer the store's own shows.
 */
function useAdultsPhoto(near: boolean) {
  const { data, isPending } = useQuery({
    queryKey: adultsPhotoKey,
    queryFn: ({ signal }) => fetchAdultsPhoto(signal),
    enabled: near,
    retry: false,
    staleTime: 5 * 60 * 1000,
  });
  return near && isPending ? undefined : (data ?? null);
}

/**
 * "Elegí para quién" (UC-30): one card per audience opens its page (T-E7-156), keeping the sort. The photos are decorative: the label names the audience, and how many products it
 * has describes the link (T-E7-85). An audience without published products has no card (T-E1-32).
 */
export function AudienceCards({ sort }: AudienceCardsProps) {
  const titleId = useId();
  const countId = useId();
  const section = useRef<HTMLElement>(null);
  const near = useNearScreen(section);
  // RNF-11: the letter of the names is not on the first screen, so it waits until they are about to show.
  const inSight = useNearScreen(section, '0px');
  const counts = useAudienceCounts(AUDIENCES, near);
  const adultsPhoto = useAdultsPhoto(near);
  // UC-32: a chosen photo whose file does not load gives way to the store's own.
  const [lostPhoto, setLostPhoto] = useState<string | null>(null);
  const [inView, setInView] = useState(0);
  const hasProducts = useHasProducts();
  // Each card with its count, which is asked for in the order of all of them.
  const cards = AUDIENCE_CARDS.map((card, index) => ({
    ...card,
    photo: card.audience !== 'ADULTS' || adultsPhoto === null || adultsPhoto?.src === lostPhoto ? card.photo : adultsPhoto,
    count: counts[index],
  })).filter(({ audience }) =>
    hasProducts(audience),
  );

  if (cards.length === 0) {
    return null;
  }

  return (
    <section className={inSight ? 'audience in-sight' : 'audience'} aria-labelledby={titleId} ref={section}>
      <h2 className="section-title" id={titleId}>
        {es.home.audienceTitle}
      </h2>
      <p className="section-sub">{es.home.audienceText}</p>
      <ul
        className="audience-grid"
        onScroll={(event) => {
          setInView(cardInView(event.currentTarget));
        }}
      >
        {cards.map(({ audience, tone, photo, count }) => {
          const text = countText(count);
          return (
            <li key={audience}>
              <Link
                className={`audience-card tone-${tone}`}
                to={{ pathname: AUDIENCE_PATHS[audience], search: toSearchParams({ filters: NO_FILTERS, sort }).toString() }}
                aria-describedby={text === '' ? undefined : `${countId}-${audience}`}
              >
                {photo !== undefined && (
                  <img src={photo.src} srcSet={photo.srcSet} sizes={CARD_SIZES} alt="" loading="lazy" decoding="async" onError={() => { setLostPhoto(photo.src); }} />
                )}
                <span className="audience-text">
                  <span className="audience-name">{es.audiences[audience]}</span>
                  {/* The link stays named by the audience; the count describes it (aria-describedby) */}
                  <span className="audience-more" id={`${countId}-${audience}`} aria-hidden="true">
                    {text}
                  </span>
                </span>
                <span className="audience-arrow" aria-hidden="true">
                  <ArrowIcon />
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      {/* Phones only: which card of the sideways row is in view. Decorative: the cards are reached by swiping or Tab */}
      <div className="audience-dots" aria-hidden="true">
        {cards.map(({ audience }, index) => (
          <span key={audience} className={index === inView ? 'active' : undefined} />
        ))}
      </div>
    </section>
  );
}
