import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { RestNotificationControl } from "@/components/RestNotificationControl";

function stubPermission(permission: NotificationPermission, answer: NotificationPermission = "granted") {
  const requestPermission = vi.fn(async () => answer);
  Object.defineProperty(window, "Notification", {
    configurable: true,
    value: { permission, requestPermission },
  });
  Object.defineProperty(navigator, "serviceWorker", { configurable: true, value: {} });
  return requestPermission;
}

beforeEach(() => {
  stubPermission("default");
});

afterEach(cleanup);

describe("RestNotificationControl", () => {
  it("propose l'alerte au premier repos et demande l'autorisation", async () => {
    const requestPermission = stubPermission("default", "granted");
    const onChange = vi.fn();
    render(<RestNotificationControl setting={null} onChange={onChange} />);

    fireEvent.click(screen.getByRole("button", { name: /^activer$/i }));

    await waitFor(() => expect(onChange).toHaveBeenCalledWith("on"));
    expect(requestPermission).toHaveBeenCalled();
  });

  it("retient un refus du navigateur", async () => {
    stubPermission("default", "denied");
    const onChange = vi.fn();
    render(<RestNotificationControl setting={null} onChange={onChange} />);

    fireEvent.click(screen.getByRole("button", { name: /^activer$/i }));

    await waitFor(() => expect(onChange).toHaveBeenCalledWith("off"));
  });

  it("se met de côté avec « Plus tard » sans rien demander", () => {
    const requestPermission = stubPermission("default");
    const onChange = vi.fn();
    render(<RestNotificationControl setting={null} onChange={onChange} />);

    fireEvent.click(screen.getByRole("button", { name: /plus tard/i }));

    expect(onChange).toHaveBeenCalledWith("off");
    expect(requestPermission).not.toHaveBeenCalled();
  });

  it("se coupe d'un tap une fois activée", () => {
    stubPermission("granted");
    const onChange = vi.fn();
    render(<RestNotificationControl setting="on" onChange={onChange} />);

    const toggle = screen.getByRole("button", { name: /alerte activée/i });
    expect(toggle.getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(toggle);

    expect(onChange).toHaveBeenCalledWith("off");
  });

  it("explique quoi faire quand le navigateur bloque", () => {
    stubPermission("denied");
    render(<RestNotificationControl setting="off" onChange={vi.fn()} />);

    fireEvent.click(screen.getByRole("button", { name: /alerte bloquée/i }));

    expect(screen.getByText(/réglages du site/i)).toBeTruthy();
  });
});
