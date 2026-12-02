import type { GiftEditorView } from '@remember-me/shared-types';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { giftView } from '../../../test/render';
import { useGiftEditor } from './useGiftEditor';

describe('useGiftEditor', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('sends the grant of the last answer back with every call, so that its session goes on', async () => {
    // The server answers every call with a new grant.
    let answers = 0;
    const fetchMock = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(async () => {
      answers += 1;
      return Response.json(giftView({ grant: `grant-${answers}` }));
    });
    vi.stubGlobal('fetch', fetchMock);
    const sessionOf = (call: number) =>
      (fetchMock.mock.calls[call]![1].headers as Record<string, string>)['x-edit-session'];

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const { result } = renderHook(() => useGiftEditor(giftView().id, 'secret-token'), {
      wrapper: ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    });
    await waitFor(() => expect(result.current.gift?.grant).toBe('grant-1'));
    expect(sessionOf(0)).toBeUndefined();

    const save = (senderName: string): Promise<GiftEditorView | null> =>
      act(() => result.current.run((api) => api.update({ senderName })));
    await save('Tom');
    expect(sessionOf(1)).toBe('grant-1');
    await save('Tomas');
    expect(sessionOf(2)).toBe('grant-2');
    // A reload of the gift carries the session on as well.
    await act(() => result.current.api.get());
    expect(sessionOf(3)).toBe('grant-3');
  });

  it('keeps a change on screen when a load that started before it answers after it', async () => {
    // The editor is opened again with the gift it had: it shows it and loads it once more.
    const id = giftView().id;
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    client.setQueryData(['gift', id, 'secret-token'], giftView());
    let answerLoad!: (response: Response) => void;
    const fetchMock = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(
      async (_url, init) =>
        init.method === 'PATCH'
          ? Response.json(giftView({ artDirection: 'MIDNIGHT_POST' }))
          : new Promise<Response>((resolve) => (answerLoad = resolve)),
    );
    vi.stubGlobal('fetch', fetchMock);
    const { result } = renderHook(() => useGiftEditor(id, 'secret-token'), {
      wrapper: ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    });
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));

    await act(() => result.current.run((api) => api.update({ artDirection: 'MIDNIGHT_POST' })));
    await waitFor(() => expect(result.current.gift?.artDirection).toBe('MIDNIGHT_POST'));
    // The load was given up, so whatever it answers has nowhere to go.
    expect(client.getQueryState(['gift', id, 'secret-token'])?.fetchStatus).toBe('idle');
    // It read the gift before the change; its answer arrives now.
    await act(async () => {
      answerLoad(Response.json(giftView()));
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    expect(result.current.gift?.artDirection).toBe('MIDNIGHT_POST');
  });

  it('loads the gift again when the change that gave a load up fails', async () => {
    const id = giftView().id;
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    client.setQueryData(['gift', id, 'secret-token'], giftView());
    let loads = 0;
    const fetchMock = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(
      async (_url, init) => {
        if (init.method === 'PATCH') return Response.json({ code: 'INTERNAL' }, { status: 500 });
        loads += 1;
        // The first load never answers; the one asked for after the failure does.
        return loads === 1
          ? new Promise<Response>(() => {})
          : Response.json(giftView({ senderName: 'From the server' }));
      },
    );
    vi.stubGlobal('fetch', fetchMock);
    const { result } = renderHook(() => useGiftEditor(id, 'secret-token'), {
      wrapper: ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    });
    await waitFor(() => expect(loads).toBe(1));

    await act(() => result.current.run((api) => api.update({ artDirection: 'MIDNIGHT_POST' })));
    await waitFor(() => expect(result.current.gift?.senderName).toBe('From the server'));
    expect(loads).toBe(2);
  });

  it('keeps a change on screen when a load started while it was on its way', async () => {
    const id = giftView().id;
    const key = ['gift', id, 'secret-token'];
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    let answerChange!: (response: Response) => void;
    let loads = 0;
    const fetchMock = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(
      async (_url, init) => {
        if (init.method === 'PATCH') {
          return new Promise<Response>((resolve) => (answerChange = resolve));
        }
        loads += 1;
        // Only the first load answers: the second one read the gift before the change.
        return loads === 1 ? Response.json(giftView()) : new Promise<Response>(() => {});
      },
    );
    vi.stubGlobal('fetch', fetchMock);
    const { result } = renderHook(() => useGiftEditor(id, 'secret-token'), {
      wrapper: ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    });
    await waitFor(() => expect(result.current.gift).toBeDefined());

    let change!: Promise<unknown>;
    act(() => {
      change = result.current.run((api) => api.update({ artDirection: 'MIDNIGHT_POST' }));
    });
    await waitFor(() => expect(answerChange).toBeDefined());
    // Another screen asks for the gift while the change is on its way.
    void client.refetchQueries({ queryKey: key });
    await waitFor(() => expect(loads).toBe(2));
    await act(async () => {
      answerChange(Response.json(giftView({ artDirection: 'MIDNIGHT_POST' })));
      await change;
    });
    await waitFor(() => expect(result.current.gift?.artDirection).toBe('MIDNIGHT_POST'));
    expect(client.getQueryState(key)?.fetchStatus).toBe('idle');
  });
});
