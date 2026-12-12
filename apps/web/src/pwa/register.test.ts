import { describe, expect, it, vi } from "vitest";
import { applyUpdate, registerServiceWorker } from "./register";

type Listener = (event: Event) => void;

interface FakeEventTarget {
  addEventListener: (type: string, listener: Listener) => void;
  dispatch: (type: string) => void;
}

function fakeEventTarget(): FakeEventTarget {
  const listeners = new Map<string, Listener[]>();
  return {
    addEventListener(type, listener) {
      const list = listeners.get(type) ?? [];
      list.push(listener);
      listeners.set(type, list);
    },
    dispatch(type) {
      for (const listener of listeners.get(type) ?? []) {
        listener(new Event(type));
      }
    },
  };
}

function fakeWorker(state: ServiceWorkerState) {
  return {
    ...fakeEventTarget(),
    state,
    postMessage: vi.fn(),
  };
}

function fakeRegistration(init: {
  installing: ReturnType<typeof fakeWorker> | null;
  waiting: ReturnType<typeof fakeWorker> | null;
}) {
  return {
    ...fakeEventTarget(),
    installing: init.installing,
    waiting: init.waiting,
  };
}

function fakeContainer(
  registration: ReturnType<typeof fakeRegistration>,
  controller: ReturnType<typeof fakeWorker> | null,
) {
  return {
    ...fakeEventTarget(),
    controller,
    ready: Promise.resolve(registration),
    register: vi.fn(() => Promise.resolve(registration)),
  };
}

function captureLoadListener() {
  let listener: (() => void) | null = null;
  const addLoadListener = vi.fn((next: () => void) => {
    listener = next;
  });
  return {
    addLoadListener,
    triggerLoad: () => {
      listener?.();
    },
  };
}

async function flushPromises(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
}

describe("registerServiceWorker", () => {
  it("does nothing without a service worker container", () => {
    const onUpdateReady = vi.fn();
    const addLoadListener = vi.fn();

    registerServiceWorker(onUpdateReady, undefined, addLoadListener);

    expect(addLoadListener).not.toHaveBeenCalled();
    expect(onUpdateReady).not.toHaveBeenCalled();
  });

  it("does not prompt on a first install without a controller", async () => {
    const worker = fakeWorker("installing");
    const registration = fakeRegistration({ installing: worker, waiting: null });
    const container = fakeContainer(registration, null);
    const { addLoadListener, triggerLoad } = captureLoadListener();
    const onUpdateReady = vi.fn();

    registerServiceWorker(
      onUpdateReady,
      container as unknown as ServiceWorkerContainer,
      addLoadListener,
    );
    triggerLoad();
    await flushPromises();

    registration.dispatch("updatefound");
    worker.state = "installed";
    worker.dispatch("statechange");

    expect(onUpdateReady).not.toHaveBeenCalled();
  });

  it("prompts when an update reaches installed and a controller exists", async () => {
    const worker = fakeWorker("installing");
    const registration = fakeRegistration({ installing: worker, waiting: null });
    const container = fakeContainer(registration, fakeWorker("activated"));
    const { addLoadListener, triggerLoad } = captureLoadListener();
    const onUpdateReady = vi.fn();

    registerServiceWorker(
      onUpdateReady,
      container as unknown as ServiceWorkerContainer,
      addLoadListener,
    );
    triggerLoad();
    await flushPromises();

    registration.dispatch("updatefound");
    worker.state = "installed";
    worker.dispatch("statechange");
    worker.dispatch("statechange");

    expect(onUpdateReady).toHaveBeenCalledTimes(1);
  });

  it("prompts right after registration when a worker is already waiting", async () => {
    const registration = fakeRegistration({
      installing: null,
      waiting: fakeWorker("installed"),
    });
    const container = fakeContainer(registration, fakeWorker("activated"));
    const { addLoadListener, triggerLoad } = captureLoadListener();
    const onUpdateReady = vi.fn();

    registerServiceWorker(
      onUpdateReady,
      container as unknown as ServiceWorkerContainer,
      addLoadListener,
    );
    triggerLoad();
    await flushPromises();

    expect(onUpdateReady).toHaveBeenCalledTimes(1);
  });
});

describe("applyUpdate", () => {
  it("posts apply-update and reloads once when the controller changes", async () => {
    const waiting = fakeWorker("installed");
    const registration = fakeRegistration({ installing: null, waiting });
    const container = fakeContainer(registration, fakeWorker("activated"));
    const reload = vi.fn();

    applyUpdate(container as unknown as ServiceWorkerContainer, reload);
    await flushPromises();

    expect(waiting.postMessage).toHaveBeenCalledWith({ type: "apply-update" });
    container.dispatch("controllerchange");
    container.dispatch("controllerchange");
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("does nothing without a service worker container", () => {
    const reload = vi.fn();

    applyUpdate(undefined, reload);

    expect(reload).not.toHaveBeenCalled();
  });
});
