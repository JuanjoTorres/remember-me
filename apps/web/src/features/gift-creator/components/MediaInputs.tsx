'use client';

import { type ImageMeta, MEDIA_LIMITS, type VoiceCurve } from '@remember-me/shared-types';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { isApiError } from '@/features/shared/api/client';
import { Button } from '@/features/shared/ui/Button';
import { uploadMedia } from '../api';
import { prepareImage } from '../compress-image';
import type { GiftEditor } from '../useGiftEditor';
import { measureVoice } from '../voice-curve';

interface MediaInputProps {
  editor: Pick<GiftEditor, 'withGrant' | 'openUpgrade'>;
  value: string | null;
  onChange: (url: string | null) => void;
  /** Told while a file is uploading (or recording), so that the form is not saved half-way. */
  onBusy?: (busy: boolean) => void;
}

function useUpload(editor: MediaInputProps['editor'], onBusy?: (busy: boolean) => void) {
  const t = useTranslations('creator');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function upload(
    kind: 'images' | 'audio',
    file: Blob,
    name: string,
  ): Promise<string | null> {
    setBusy(true);
    onBusy?.(true);
    setError(null);
    try {
      return (await editor.withGrant((grant) => uploadMedia(grant, kind, file, name))).url;
    } catch (cause) {
      if (isApiError(cause, 'PREMIUM_REQUIRED')) editor.openUpgrade('AUDIO_UPLOAD');
      else if (isApiError(cause, 'UNSUPPORTED_MEDIA'))
        setError(t(kind === 'images' ? 'imageUnsupported' : 'audioUnsupported'));
      else if (isApiError(cause, 'PAYLOAD_TOO_LARGE')) setError(t('fileTooLarge'));
      else setError(t('uploadError'));
      return null;
    } finally {
      setBusy(false);
      onBusy?.(false);
    }
  }
  return { busy, error, setError, upload };
}

interface ImagePickerProps extends MediaInputProps {
  /** What was measured in the photo that `onChange` just delivered. */
  onMeta?: (url: string, meta: ImageMeta) => void;
}

/** Photo picker: compresses in the browser, uploads, and shows the stored image. */
export function ImagePicker({ editor, value, onChange, onMeta, onBusy }: ImagePickerProps) {
  const t = useTranslations('creator');
  const input = useRef<HTMLInputElement>(null);
  const { busy, error, upload } = useUpload(editor, onBusy);

  async function onFile(file: File | undefined) {
    if (!file) return;
    const { blob, size } = await prepareImage(file);
    const url = await upload('images', blob, 'photo.jpg');
    if (!url) return;
    onChange(url);
    // Nobody looks for faces yet: the size is known for free, the subject is not.
    if (size) onMeta?.(url, { ...size, subject: null });
  }

  return (
    <div>
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="sr-only"
        aria-label={t('choosePhoto')}
        onChange={(event) => {
          void onFile(event.target.files?.[0]);
          event.target.value = '';
        }}
      />
      {value ? (
        <div className="relative overflow-hidden rounded-2xl">
          {/* eslint-disable-next-line @next/next/no-img-element -- user media from object storage */}
          <img src={value} alt="" className="aspect-[4/3] w-full object-cover" />
          <div className="absolute right-2 bottom-2 flex gap-2">
            <Button
              variant="secondary"
              className="min-h-9 px-3 text-sm"
              busy={busy}
              onClick={() => input.current?.click()}
            >
              {t('changePhoto')}
            </Button>
            <Button
              variant="secondary"
              className="min-h-9 px-3 text-sm"
              onClick={() => onChange(null)}
            >
              {t('removePhoto')}
            </Button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          disabled={busy}
          onClick={() => input.current?.click()}
          className="border-ink/20 text-ink-soft flex aspect-[4/3] w-full flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed bg-white text-sm font-medium"
        >
          <span aria-hidden className="text-2xl">
            ＋
          </span>
          {busy ? t('uploading') : t('choosePhoto')}
        </button>
      )}
      {error && (
        <p role="alert" className="text-ember-deep mt-2 text-sm">
          {error}
        </p>
      )}
    </div>
  );
}

const RECORDING_TYPE = 'audio/mp4';
const MAX_RECORDING_MS = 120_000;

function canRecord(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.MediaRecorder !== 'undefined' &&
    window.MediaRecorder.isTypeSupported(RECORDING_TYPE) &&
    Boolean(navigator.mediaDevices?.getUserMedia)
  );
}

interface AudioInputProps extends MediaInputProps {
  /**
   * The loudness curve of the recording that `onChange` delivered. It may arrive after the upload
   * has finished, or never: measuring must not hold the upload back.
   */
  onCurve?: (url: string, curve: VoiceCurve) => void;
}

/** Voice note: record in the browser (where it can produce M4A) or pick an M4A/MP3 file. */
export function AudioInput({ editor, value, onChange, onCurve, onBusy }: AudioInputProps) {
  const t = useTranslations('creator');
  const input = useRef<HTMLInputElement>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const [recording, setRecording] = useState(false);
  const { busy, error, setError, upload } = useUpload(editor, onBusy);
  const discarded = useRef(false);

  useEffect(() => {
    // Reset on (re)mount: in development React mounts, unmounts and mounts again.
    discarded.current = false;
    return () => {
      // Leaving the form while recording: release the microphone and throw the take away.
      discarded.current = true;
      if (recorder.current?.state === 'recording') recorder.current.stop();
    };
  }, []);

  async function store(file: Blob, name: string, knownSeconds?: number) {
    if (file.size > MEDIA_LIMITS.audioMaxBytes) return setError(t('fileTooLarge'));
    // Measured next to the upload, from the file that is still in memory. It cannot fail.
    const measuring = measureVoice(file, knownSeconds);
    const url = await upload('audio', file, name);
    if (!url) return;
    onChange(url);
    const curve = await measuring;
    if (curve && !discarded.current) onCurve?.(url, curve);
  }

  async function startRecording() {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (discarded.current) {
        // The form was closed while the permission prompt was open.
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      const chunks: Blob[] = [];
      const active = new MediaRecorder(stream, { mimeType: RECORDING_TYPE });
      const limit = setTimeout(() => active.stop(), MAX_RECORDING_MS);
      active.ondataavailable = (event) => chunks.push(event.data);
      active.onstop = () => {
        clearTimeout(limit);
        stream.getTracks().forEach((track) => track.stop());
        if (discarded.current) return;
        setRecording(false);
        onBusy?.(false);
        // A take cannot be longer than the limit that stops the recorder.
        void store(
          new Blob(chunks, { type: RECORDING_TYPE }),
          'voice.m4a',
          MAX_RECORDING_MS / 1000,
        );
      };
      recorder.current = active;
      active.start();
      setRecording(true);
      onBusy?.(true);
    } catch {
      setError(t('microphoneError'));
    }
  }

  return (
    <div>
      <input
        ref={input}
        type="file"
        accept="audio/mp4,audio/x-m4a,audio/mpeg,.m4a,.mp3"
        className="sr-only"
        aria-label={t('chooseAudio')}
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void store(file, file.name);
          event.target.value = '';
        }}
      />
      {value && <audio controls src={value} className="mb-3 w-full" />}
      <div className="flex flex-wrap gap-2">
        {canRecord() &&
          (recording ? (
            <Button
              variant="danger"
              className="border-ember border"
              onClick={() => recorder.current?.stop()}
            >
              ■ {t('stopRecording')}
            </Button>
          ) : (
            <Button variant="secondary" busy={busy} onClick={startRecording}>
              ● {t(value ? 'recordAgain' : 'record')}
            </Button>
          ))}
        {!recording && (
          <Button variant="secondary" busy={busy} onClick={() => input.current?.click()}>
            {t('chooseAudio')}
          </Button>
        )}
      </div>
      <p className="text-ink-soft mt-2 text-sm">{t('audioHint')}</p>
      {error && (
        <p role="alert" className="text-ember-deep mt-2 text-sm">
          {error}
        </p>
      )}
    </div>
  );
}
