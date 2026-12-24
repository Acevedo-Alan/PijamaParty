import { QueryClientProvider } from '@tanstack/react-query';
import { useLayoutEffect, useState } from 'react';
import { createQueryClient } from '../../api/queryClient.ts';
import { esAdmin } from '../../i18n/esAdmin.ts';
import { ContactSection } from '../help/ContactSection.tsx';
import type { StoreContact } from '../help/storeContactApi.ts';
import { STORE_CONTACT_KEY } from '../help/useStoreContact.ts';
import { SiteFooter } from '../search/SiteFooter.tsx';
import { PreviewDialog, PreviewPanel } from './PreviewPanel.tsx';
import { toPreviewContact } from './toPreviewContact.ts';
import type { SettingsDraft } from './storeSettingsApi.ts';
import '../catalog/catalog.css';

const messages = esAdmin.preview;

/**
 * The footer, with the seller data, and "Contactanos", the store's own, reading the typed data. They ask the query cache for it, so they get
 * a cache of their own with the draft in it: the store's stays as it is, and the draft goes nowhere.
 */
function ContactAndFooter({ contact }: { contact: StoreContact }) {
  const [client] = useState(() => {
    const own = createQueryClient();
    own.setQueryData(STORE_CONTACT_KEY, contact);
    return own;
  });
  useLayoutEffect(() => {
    client.setQueryData(STORE_CONTACT_KEY, contact);
  }, [client, contact]);
  return (
    <QueryClientProvider client={client}>
      <SiteFooter />
      <ContactSection />
    </QueryClientProvider>
  );
}

interface StoreDataPreviewProps {
  draft: SettingsDraft;
  unsaved: boolean;
  /** Beside the form, or over the whole screen until it is closed. */
  mode: { kind: 'panel' } | { kind: 'dialog'; onClose: () => void };
}

/** T-E8-37 (UC-50): the footer and the home page's contact block with what is typed in "Datos de la tienda". */
export function StoreDataPreview({ draft, unsaved, mode }: StoreDataPreviewProps) {
  const { contact, incomplete } = toPreviewContact(draft);
  const labels = esAdmin.storeSettingsPage.labels;
  const preview = {
    frameTitle: messages.storeFrame,
    status: (
      <p className="preview-status">
        <span>{unsaved ? messages.storeUnsaved : messages.storeSaved}</span>
      </p>
    ),
    hint: messages.storeHint,
    notes: incomplete.length === 0 ? [] : [messages.incomplete(incomplete.map((field) => labels[field]).join(', '))],
    children: <ContactAndFooter contact={contact} />,
  };
  return mode.kind === 'panel' ? (
    <PreviewPanel {...preview} />
  ) : (
    <PreviewDialog {...preview} initialSize="phone" onClose={mode.onClose} />
  );
}
