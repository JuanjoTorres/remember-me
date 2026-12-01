import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderApp } from '../../../../test/render';
import { uploadMedia } from '../api';
import { compressImage } from '../compress-image';
import { AudioInput, ImagePicker } from './MediaInputs';

vi.mock('../api', () => ({ uploadMedia: vi.fn() }));
vi.mock('../compress-image', () => ({ compressImage: vi.fn() }));

const editor = {
  withGrant: <T,>(call: (grant: string) => Promise<T>) => call('grant'),
  openUpgrade: vi.fn(),
};
const stored = (url: string) => ({ url, kind: 'AUDIO' as const, contentType: 'x', bytes: 1 });
const voice = new File([new Uint8Array(4)], 'voice.m4a', { type: 'audio/mp4' });
const photo = new File([new Uint8Array(4)], 'photo.jpg', { type: 'image/jpeg' });

beforeEach(() => {
  vi.mocked(uploadMedia).mockReset();
  vi.mocked(compressImage).mockReset();
  vi.mocked(compressImage).mockResolvedValue(photo);
});

describe('AudioInput', () => {
  it('delivers the recording once it is uploaded', async () => {
    vi.mocked(uploadMedia).mockResolvedValue(stored('https://media.test/voice.m4a'));
    const onChange = vi.fn();
    renderApp(<AudioInput editor={editor} value={null} onChange={onChange} />);
    await userEvent.upload(screen.getByLabelText('Choose audio file'), voice);
    await waitFor(() => expect(onChange).toHaveBeenCalledWith('https://media.test/voice.m4a'));
    expect(uploadMedia).toHaveBeenCalledWith('grant', 'audio', voice, 'voice.m4a');
  });

  it('says so when the upload fails, and delivers nothing', async () => {
    vi.mocked(uploadMedia).mockRejectedValue(new Error('offline'));
    const onChange = vi.fn();
    renderApp(<AudioInput editor={editor} value={null} onChange={onChange} />);
    await userEvent.upload(screen.getByLabelText('Choose audio file'), voice);
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe('ImagePicker', () => {
  it('delivers the photo once it is uploaded', async () => {
    vi.mocked(uploadMedia).mockResolvedValue(stored('https://media.test/photo.webp'));
    const onChange = vi.fn();
    renderApp(<ImagePicker editor={editor} value={null} onChange={onChange} />);
    await userEvent.upload(screen.getByLabelText('Choose a photo'), photo);
    await waitFor(() => expect(onChange).toHaveBeenCalledWith('https://media.test/photo.webp'));
    expect(uploadMedia).toHaveBeenCalledWith('grant', 'images', photo, 'photo.jpg');
  });

  it('says so when the upload fails, and delivers nothing', async () => {
    vi.mocked(uploadMedia).mockRejectedValue(new Error('offline'));
    const onChange = vi.fn();
    renderApp(<ImagePicker editor={editor} value={null} onChange={onChange} />);
    await userEvent.upload(screen.getByLabelText('Choose a photo'), photo);
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
  });
});
