import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderApp } from '../../../../test/render';
import { uploadMedia } from '../api';
import { prepareImage } from '../compress-image';
import { measureVoice } from '../voice-curve';
import { AudioInput, ImagePicker } from './MediaInputs';

vi.mock('../api', () => ({ uploadMedia: vi.fn() }));
vi.mock('../compress-image', () => ({ prepareImage: vi.fn() }));
vi.mock('../voice-curve', () => ({ measureVoice: vi.fn() }));

const editor = {
  withGrant: <T,>(call: (grant: string) => Promise<T>) => call('grant'),
  openUpgrade: vi.fn(),
};
const stored = (url: string) => ({ url, kind: 'AUDIO' as const, contentType: 'x', bytes: 1 });
const voice = new File([new Uint8Array(4)], 'voice.m4a', { type: 'audio/mp4' });
const photo = new File([new Uint8Array(4)], 'photo.jpg', { type: 'image/jpeg' });
const curve = { rate: 20, levels: '0149z' };

/** A promise the test settles when it chooses. */
function deferred<T>() {
  let resolve: (value: T) => void = () => undefined;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

beforeEach(() => {
  vi.mocked(uploadMedia).mockReset();
  vi.mocked(prepareImage).mockReset();
  vi.mocked(measureVoice).mockReset();
});

describe('AudioInput', () => {
  it('delivers the recording as soon as it is uploaded, and its curve when it is measured', async () => {
    const measuring = deferred<typeof curve | null>();
    vi.mocked(measureVoice).mockReturnValue(measuring.promise);
    vi.mocked(uploadMedia).mockResolvedValue(stored('https://media.test/voice.m4a'));
    const onChange = vi.fn();
    const onCurve = vi.fn();
    renderApp(<AudioInput editor={editor} value={null} onChange={onChange} onCurve={onCurve} />);

    await userEvent.upload(screen.getByLabelText('Choose audio file'), voice);
    // The upload did not wait for the measurement, which is still running.
    await waitFor(() => expect(onChange).toHaveBeenCalledWith('https://media.test/voice.m4a'));
    // A picked file: its length is not known beforehand.
    expect(measureVoice).toHaveBeenCalledWith(voice, undefined);
    expect(onCurve).not.toHaveBeenCalled();

    measuring.resolve(curve);
    await waitFor(() =>
      expect(onCurve).toHaveBeenCalledWith('https://media.test/voice.m4a', curve),
    );
  });

  it('starts measuring before the upload ends, not after', async () => {
    const uploading = deferred<ReturnType<typeof stored>>();
    vi.mocked(uploadMedia).mockReturnValue(uploading.promise);
    vi.mocked(measureVoice).mockResolvedValue(curve);
    renderApp(<AudioInput editor={editor} value={null} onChange={vi.fn()} />);
    await userEvent.upload(screen.getByLabelText('Choose audio file'), voice);
    await waitFor(() => expect(uploadMedia).toHaveBeenCalled());
    expect(measureVoice).toHaveBeenCalledTimes(1);
    uploading.resolve(stored('https://media.test/voice.m4a'));
  });

  it('delivers a recording that could not be measured, without a curve', async () => {
    vi.mocked(measureVoice).mockResolvedValue(null);
    vi.mocked(uploadMedia).mockResolvedValue(stored('https://media.test/voice.m4a'));
    const onChange = vi.fn();
    const onCurve = vi.fn();
    renderApp(<AudioInput editor={editor} value={null} onChange={onChange} onCurve={onCurve} />);
    await userEvent.upload(screen.getByLabelText('Choose audio file'), voice);
    await waitFor(() => expect(onChange).toHaveBeenCalled());
    // Long enough for anything that was going to follow the upload to have happened.
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(onCurve).not.toHaveBeenCalled();
  });

  it('drops a curve that arrives after the form was closed', async () => {
    const measuring = deferred<typeof curve | null>();
    vi.mocked(measureVoice).mockReturnValue(measuring.promise);
    vi.mocked(uploadMedia).mockResolvedValue(stored('https://media.test/voice.m4a'));
    const onChange = vi.fn();
    const onCurve = vi.fn();
    const { unmount } = renderApp(
      <AudioInput editor={editor} value={null} onChange={onChange} onCurve={onCurve} />,
    );
    await userEvent.upload(screen.getByLabelText('Choose audio file'), voice);
    await waitFor(() => expect(onChange).toHaveBeenCalled());
    unmount();
    measuring.resolve(curve);
    await measuring.promise;
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(onCurve).not.toHaveBeenCalled();
  });

  it('measures nothing when the upload fails', async () => {
    vi.mocked(measureVoice).mockResolvedValue(curve);
    vi.mocked(uploadMedia).mockRejectedValue(new Error('offline'));
    const onChange = vi.fn();
    const onCurve = vi.fn();
    renderApp(<AudioInput editor={editor} value={null} onChange={onChange} onCurve={onCurve} />);
    await userEvent.upload(screen.getByLabelText('Choose audio file'), voice);
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
    expect(onCurve).not.toHaveBeenCalled();
  });
});

describe('ImagePicker', () => {
  it('delivers the photo and the size it was stored with', async () => {
    vi.mocked(prepareImage).mockResolvedValue({ blob: photo, size: { width: 1200, height: 1600 } });
    vi.mocked(uploadMedia).mockResolvedValue(stored('https://media.test/photo.webp'));
    const onChange = vi.fn();
    const onMeta = vi.fn();
    renderApp(<ImagePicker editor={editor} value={null} onChange={onChange} onMeta={onMeta} />);
    await userEvent.upload(screen.getByLabelText('Choose a photo'), photo);
    await waitFor(() => expect(onChange).toHaveBeenCalledWith('https://media.test/photo.webp'));
    expect(onMeta).toHaveBeenCalledWith('https://media.test/photo.webp', {
      width: 1200,
      height: 1600,
      subject: null,
    });
  });

  it('delivers a photo the browser could not decode, without measurements', async () => {
    vi.mocked(prepareImage).mockResolvedValue({ blob: photo, size: null });
    vi.mocked(uploadMedia).mockResolvedValue(stored('https://media.test/photo.webp'));
    const onChange = vi.fn();
    const onMeta = vi.fn();
    renderApp(<ImagePicker editor={editor} value={null} onChange={onChange} onMeta={onMeta} />);
    await userEvent.upload(screen.getByLabelText('Choose a photo'), photo);
    await waitFor(() => expect(onChange).toHaveBeenCalled());
    expect(onMeta).not.toHaveBeenCalled();
  });
});
