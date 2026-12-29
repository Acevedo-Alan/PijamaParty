import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useId, useState, type SubmitEvent } from 'react';
import { StatusBadge } from '../../components/ui/StatusBadge.tsx';
import { Button } from '../../components/ui/Button.tsx';
import { Field, FieldInput, FieldLabel, FieldTextarea } from '../../components/ui/Field.tsx';
import { esAdmin } from '../../i18n/esAdmin.ts';
import { shownTone } from './statusTone.ts';
import { ScreenTitle } from './ScreenTitle.tsx';
import { CharacterBannerView, homeBannerKey } from '../catalog/CharacterBanner.tsx';
import '../catalog/catalog.css';
import { AdultsPhotoEditor } from './AdultsPhotoEditor.tsx';
import { Feedback, type Notice } from './Feedback.tsx';
import {
  fetchBanner,
  hideBanner,
  publishBanner,
  saveBannerTexts,
  uploadBannerPhoto,
  type AdminBanner,
  type BannerField,
  type BannerTexts,
} from './homeBannerApi.ts';
import { SinglePhotoUpload } from './SinglePhotoUpload.tsx';

const messages = esAdmin.homeBanner;
const EMPTY: BannerTexts = { title: '', body: '', linkText: '', linkPath: '' };

const bannerKey = ['admin', 'homeBanner'] as const;

/** The limits of UC-32, so the form never takes more than the server does. */
const MAX_LENGTH: Record<BannerField, number> = { title: 60, body: 200, linkText: 30, linkPath: 200 };

interface EditorProps {
  banner: AdminBanner;
  onChanged: (banner: AdminBanner) => void;
}

/** UC-32 steps 2 to 4: the texts, the photo, the preview as on the home page, and publishing or hiding it. */
function BannerEditor({ banner, onChanged }: EditorProps) {
  const id = useId();
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<BannerTexts>(() => banner.texts ?? EMPTY);
  const [invalid, setInvalid] = useState<BannerField[]>([]);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [busy, setBusy] = useState(false);

  function changed(next: AdminBanner) {
    onChanged(next);
    // The storefront reads it again on its next load (UC-32).
    void queryClient.invalidateQueries({ queryKey: homeBannerKey });
  }

  async function run(action: () => Promise<Notice>) {
    setNotice(null);
    setBusy(true);
    try {
      setNotice(await action());
    } catch {
      setNotice({ kind: 'error', text: esAdmin.actionError });
    } finally {
      setBusy(false);
    }
  }

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    void run(async () => {
      const answer = await saveBannerTexts(draft);
      if (answer.status === 'invalid') {
        setInvalid(answer.fields);
        return { kind: 'error', text: messages.invalid };
      }
      setInvalid([]);
      setDraft(answer.banner.texts ?? EMPTY);
      changed(answer.banner);
      return { kind: 'ok', text: esAdmin.saved };
    });
  }

  function togglePublished() {
    void run(async () => {
      if (banner.published) {
        changed(await hideBanner());
        return { kind: 'ok', text: messages.hidden };
      }
      const answer = await publishBanner();
      if (answer.status === 'incomplete') {
        return { kind: 'error', text: messages.incomplete(answer.missing.map((part) => messages.parts[part])) };
      }
      changed(answer.banner);
      return { kind: 'ok', text: messages.publishedNotice };
    });
  }

  const isInvalid = (field: BannerField) => invalid.includes(field);
  const field = (name: BannerField, label: string, hint?: string) => {
    const props = {
      name,
      value: draft[name],
      maxLength: MAX_LENGTH[name],
      autoComplete: 'off',
      onChange: (event: { target: { value: string } }) => {
        setDraft({ ...draft, [name]: event.target.value });
      },
    };
    return (
      <Field hint={hint} error={isInvalid(name) ? messages.invalidFields[name] : undefined}>
        <FieldLabel>{label}</FieldLabel>
        {name === 'body' ? <FieldTextarea rows={3} {...props} /> : <FieldInput {...props} />}
      </Field>
    );
  };

  return (
    <>
      <p>
        <StatusBadge tone={shownTone(banner.published)}>{banner.published ? messages.published : messages.hiddenState}</StatusBadge>
      </p>
      <form className="admin-form" onSubmit={submit}>
        {field('title', messages.title)}
        {field('body', messages.body)}
        {field('linkText', messages.linkText)}
        {field('linkPath', messages.linkPath, messages.linkPathHint)}
        <div className="admin-actions">
          <Button variant="primary" type="submit" disabled={busy}>
            {esAdmin.save}
          </Button>
        </div>
      </form>
      <section className="admin-section" aria-labelledby={`${id}-photo`}>
        <h2 id={`${id}-photo`}>{messages.photoTitle}</h2>
        {banner.image === null && <p>{messages.noPhoto}</p>}
        <SinglePhotoUpload
          label={banner.image === null ? messages.addPhoto : messages.replacePhoto}
          hint={messages.photoHint}
          send={uploadBannerPhoto}
          onUploaded={(answer) => {
            changed(answer.banner);
          }}
          onNotice={setNotice}
        />
      </section>
      <section className="admin-section" aria-labelledby={`${id}-preview`}>
        <h2 id={`${id}-preview`}>{messages.previewTitle}</h2>
        <CharacterBannerView
          preview
          banner={{
            title: draft.title.trim() === '' ? messages.previewNoTitle : draft.title,
            body: draft.body.trim(),
            linkText: draft.linkText.trim() === '' ? messages.previewNoLink : draft.linkText,
            linkPath: draft.linkPath,
            image: banner.image,
          }}
        />
      </section>
      <Feedback notice={notice} />
      <div className="admin-actions">
        <button
          type="button"
          className={banner.published ? 'btn btn-secondary' : 'btn'}
          disabled={busy}
          onClick={togglePublished}
        >
          {banner.published ? messages.hide : messages.publish}
        </button>
      </div>
      <p className="field-hint">{messages.publishHint}</p>
    </>
  );
}

/** UC-32 at /admin/portada: the character banner and the photo of the "Adultos" card of the home page. */
export function HomeBannerPage() {
  const queryClient = useQueryClient();
  const found = useQuery({ queryKey: bannerKey, queryFn: ({ signal }) => fetchBanner(signal) });

  return (
    <>
      <title>{`${messages.pageTitle} · ${esAdmin.title}`}</title>
      <ScreenTitle screen="home">{messages.pageTitle}</ScreenTitle>
      <p className="field-hint">{messages.intro}</p>
      {found.isPending && <p role="status">{esAdmin.loading}</p>}
      {found.isError && (
        <div role="alert">
          <p>{esAdmin.loadError}</p>
          <Button onClick={() => void found.refetch()}>
            {esAdmin.retry}
          </Button>
        </div>
      )}
      {found.data !== undefined && (
        <BannerEditor
          banner={found.data}
          onChanged={(banner) => {
            queryClient.setQueryData(bannerKey, banner);
          }}
        />
      )}
      <AdultsPhotoEditor />
    </>
  );
}
