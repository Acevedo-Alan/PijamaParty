import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { Button } from '../../components/ui/Button.tsx';
import { esAdmin } from '../../i18n/esAdmin.ts';
import { adultsPhotoKey, fetchAdultsPhoto } from '../catalog/adultsPhotoApi.ts';
import { AUDIENCE_CARDS } from '../catalog/homeContent.ts';
import { Feedback, type Notice } from './Feedback.tsx';
import { restoreAdultsPhoto, uploadAdultsPhoto } from './homeBannerApi.ts';
import { SinglePhotoUpload } from './SinglePhotoUpload.tsx';
import './adultsPhoto.css';

const messages = esAdmin.adultsPhoto;
const STORE_PHOTO = AUDIENCE_CARDS.find(({ audience }) => audience === 'ADULTS')?.photo;

/** UC-32 (T-E7-156): the photo of the "Adultos" card of the home page, which can go back to the store's own. */
export function AdultsPhotoEditor() {
  const id = useId();
  const queryClient = useQueryClient();
  const found = useQuery({ queryKey: adultsPhotoKey, queryFn: ({ signal }) => fetchAdultsPhoto(signal) });
  const [notice, setNotice] = useState<Notice | null>(null);
  const [busy, setBusy] = useState(false);
  const chosen = found.data ?? null;
  const photo = found.isPending ? undefined : (chosen ?? STORE_PHOTO);

  async function restore() {
    setNotice(null);
    setBusy(true);
    try {
      await restoreAdultsPhoto();
      queryClient.setQueryData(adultsPhotoKey, null);
      setNotice({ kind: 'ok', text: messages.restored });
    } catch {
      setNotice({ kind: 'error', text: esAdmin.actionError });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="admin-section" aria-labelledby={id}>
      <h2 id={id}>{messages.title}</h2>
      {photo !== undefined && (
        <img className="adults-photo" src={photo.src} srcSet={photo.srcSet} sizes="200px" alt={messages.alt} />
      )}
      <SinglePhotoUpload
        label={messages.replace}
        hint={messages.hint}
        send={uploadAdultsPhoto}
        onUploaded={() => {
          void queryClient.invalidateQueries({ queryKey: adultsPhotoKey });
        }}
        onNotice={setNotice}
      />
      {chosen !== null && (
        <div className="admin-actions">
          <Button disabled={busy} onClick={() => void restore()}>
            {messages.restore}
          </Button>
        </div>
      )}
      <Feedback notice={notice} />
    </section>
  );
}
