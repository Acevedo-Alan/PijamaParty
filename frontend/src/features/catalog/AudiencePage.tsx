import { es } from '../../i18n/es.ts';
import { PageMeta } from '../seo/PageMeta.tsx';
import type { Audience } from './audience.ts';
import { CatalogListing } from './CatalogListing.tsx';
import './catalog.css';

/**
 * T-E7-156: the products for adults at /adultos and for children at /ninos (UC-31), filtered and sorted from the URL as a
 * category is (UC-02).
 */
export function AudiencePage({ audience }: { audience: Audience }) {
  const { title, description } = es.audiencePages[audience];
  return (
    <main className="wrap catalog">
      <title>{`${title} | ${es.store.name}`}</title>
      <PageMeta description={description} />
      <CatalogListing
        key={audience}
        audience={audience}
        heading={<h1 className="section-title">{es.audiences[audience]}</h1>}
      />
    </main>
  );
}
