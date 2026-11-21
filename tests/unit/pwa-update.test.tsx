import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { PwaProvider } from "@/components/pwa/pwa-provider";

function worker(state: ServiceWorkerState) {
  return Object.assign(new EventTarget(), { state });
}

async function mountProvider(
  active: ReturnType<typeof worker> | null,
  waiting: ReturnType<typeof worker> | null,
) {
  const registration = Object.assign(new EventTarget(), {
    active,
    waiting,
    installing: null as ReturnType<typeof worker> | null,
  });
  const container = Object.assign(new EventTarget(), {
    controller: active,
    register: vi.fn().mockResolvedValue(registration),
  });
  Object.defineProperty(navigator, "serviceWorker", {
    configurable: true,
    value: container,
  });
  await act(async () => {
    render(<PwaProvider />);
  });
  return { container, registration };
}

const original = Object.getOwnPropertyDescriptor(navigator, "serviceWorker");
beforeEach(() => {
  vi.stubEnv("NODE_ENV", "production");
});
afterEach(() => {
  vi.unstubAllEnvs();
  if (original) Object.defineProperty(navigator, "serviceWorker", original);
  else Reflect.deleteProperty(navigator, "serviceWorker");
});

it("keeps the update prompt hidden during first installation and activation", async () => {
  const first = worker("installed");
  const { container, registration } = await mountProvider(null, first);
  expect(screen.queryByRole("button", { name: "Reload app" })).toBeNull();
  act(() => {
    registration.active = first;
    registration.waiting = null;
    container.controller = first;
    first.state = "activated";
    container.dispatchEvent(new Event("controllerchange"));
  });
  expect(screen.queryByRole("button", { name: "Reload app" })).toBeNull();
});

it("offers a waiting replacement and clears the prompt when another tab activates it", async () => {
  const { container, registration } = await mountProvider(
    worker("activated"),
    null,
  );
  const next = worker("installing");
  act(() => {
    registration.installing = next;
    registration.dispatchEvent(new Event("updatefound"));
  });
  expect(screen.queryByRole("button", { name: "Reload app" })).toBeNull();
  act(() => {
    registration.installing = null;
    registration.waiting = next;
    next.state = "installed";
    next.dispatchEvent(new Event("statechange"));
  });
  expect(screen.getByRole("button", { name: "Reload app" })).toBeVisible();
  act(() => {
    registration.active = next;
    registration.waiting = null;
    container.controller = next;
    next.state = "activated";
    container.dispatchEvent(new Event("controllerchange"));
  });
  expect(screen.queryByRole("button", { name: "Reload app" })).toBeNull();
});
