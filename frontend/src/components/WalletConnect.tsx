import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  type Connector,
  useAccount,
  useConnect,
  useDisconnect,
  useSwitchChain,
} from "wagmi";
import { DEFAULT_CHAIN, isWalletConnectEnabled } from "../config/wagmi";

type WalletErrorLike = {
  code?: number;
  name?: string;
  shortMessage?: string;
  message?: string;
  cause?: { code?: number; message?: string };
};

function hasInjectedProvider(): boolean {
  if (typeof window === "undefined") return false;
  return Boolean((window as Window & { ethereum?: unknown }).ethereum);
}

function formatConnectError(error: unknown): string {
  const err = error as WalletErrorLike | null;
  const code = err?.code ?? err?.cause?.code;
  const message = `${err?.shortMessage ?? ""} ${err?.message ?? ""}`.toLowerCase();

  if (
    code === 4001 ||
    err?.name === "UserRejectedRequestError" ||
    message.includes("user rejected") ||
    message.includes("rejected the request")
  ) {
    return "Connection request was rejected in your wallet.";
  }

  if (code === -32002 || message.includes("already pending")) {
    return "A connection request is already open. Check your wallet extension.";
  }

  if (
    err?.name === "ProviderNotFoundError" ||
    message.includes("provider not found")
  ) {
    return "No compatible browser wallet was detected.";
  }

  if (err?.shortMessage) return err.shortMessage;
  return "Could not connect. Please try again.";
}

function WalletIcon({ connector }: { connector: Connector }) {
  if (connector.icon) {
    return (
      <img
        src={connector.icon}
        alt={connector.name}
        className="h-8 w-8 shrink-0 rounded-lg bg-slate-800 object-contain p-0.5"
      />
    );
  }

  if (connector.id === "walletConnect") {
    return (
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sky-500/15 text-sky-300">
        <svg
          className="h-5 w-5"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M6.8 9.2c2.9-2.8 7.5-2.8 10.4 0l.35.34a.36.36 0 0 1 0 .52l-1.18 1.15a.19.19 0 0 1-.26 0l-.48-.46a5.2 5.2 0 0 0-7.26 0l-.5.49a.19.19 0 0 1-.27 0L6.02 10.1a.36.36 0 0 1 0-.52l.78-.38Zm12.83 2.38 1.05 1.03a.36.36 0 0 1 0 .52l-4.74 4.64a.37.37 0 0 1-.52 0l-3.36-3.29a.09.09 0 0 0-.13 0l-3.36 3.29a.37.37 0 0 1-.52 0L3.31 13.13a.36.36 0 0 1 0-.52l1.05-1.03a.37.37 0 0 1 .52 0l3.36 3.29a.09.09 0 0 0 .13 0l3.36-3.29a.37.37 0 0 1 .52 0l3.36 3.29a.09.09 0 0 0 .13 0l3.36-3.29a.37.37 0 0 1 .53 0Z"
            fill="currentColor"
          />
        </svg>
      </span>
    );
  }

  return (
    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-800 text-slate-300">
      <svg
        className="h-4.5 w-4.5"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M21 12V7a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-5Z" />
        <path d="M16 12h5v4h-5a2 2 0 0 1 0-4Z" />
      </svg>
    </span>
  );
}

function WalletConnect() {
  const { address, isConnected, chainId, connector: activeConnector } = useAccount();
  const disconnect = useDisconnect();
  const connect = useConnect();
  const switchChain = useSwitchChain();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [pendingUid, setPendingUid] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [switchError, setSwitchError] = useState<string | null>(null);

  const menuRef = useRef<HTMLDivElement>(null);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!isModalOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setIsModalOpen(false);
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [isModalOpen]);

  useEffect(() => {
    if (!isMenuOpen) return;

    function onPointerDown(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setIsMenuOpen(false);
        setSwitchError(null);
      }
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setIsMenuOpen(false);
        setSwitchError(null);
      }
    }

    document.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [isMenuOpen]);

  function openModal() {
    connect.reset();
    setPendingUid(null);
    setIsModalOpen(true);
  }

  function closeModal() {
    setIsModalOpen(false);
    setPendingUid(null);
    connect.reset();
  }

  function handleConnect(connector: Connector) {
    setPendingUid(connector.uid);
    connect.reset();

    // WalletConnect renders its own QR modal; close ours to avoid stacked overlays.
    if (connector.id === "walletConnect") {
      setIsModalOpen(false);
    }

    connect.mutate(
      { connector },
      {
        onSuccess: () => {
          setIsModalOpen(false);
          setIsMenuOpen(false);
          setSwitchError(null);
        },
        onSettled: () => {
          setPendingUid(null);
        },
      },
    );
  }

  function handleSwitchToDefaultChain() {
    setSwitchError(null);
    switchChain.mutate(
      { chainId: DEFAULT_CHAIN.id },
      {
        onError: (err) => {
          const message = (err as WalletErrorLike)?.shortMessage ?? err.message;
          setSwitchError(
            message.toLowerCase().includes("reject")
              ? "Network switch was rejected in your wallet."
              : `Please switch your wallet to ${DEFAULT_CHAIN.name}.`,
          );
        },
      },
    );
  }

  async function handleCopyAddress() {
    if (!address) return;
    try {
      await navigator.clipboard.writeText(address);
      setCopied(true);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopied(false);
      }, 1500);
    } catch {
      setCopied(false);
    }
  }

  function handleDisconnect() {
    setIsMenuOpen(false);
    setSwitchError(null);
    disconnect.mutate({});
  }

  if (isConnected && address) {
    const isWrongChain = chainId !== DEFAULT_CHAIN.id;
    const shortAddress = `${address.slice(0, 6)}...${address.slice(-4)}`;

    return (
      <div className="relative flex items-center justify-end gap-2" ref={menuRef}>
        {isWrongChain && (
          <button
            type="button"
            onClick={handleSwitchToDefaultChain}
            disabled={switchChain.isPending}
            className="shrink-0 rounded-full border border-amber-300/40 bg-amber-300/15 px-3 py-1.5 text-xs font-semibold text-amber-200 transition-colors hover:bg-amber-300/25 disabled:opacity-50"
          >
            {switchChain.isPending
              ? "Switching..."
              : `Switch to ${DEFAULT_CHAIN.name}`}
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            setIsMenuOpen((prev) => !prev);
            setSwitchError(null);
          }}
          className="flex items-center gap-2 rounded-full border border-slate-800 bg-slate-900/80 px-2.5 py-1.5 text-xs transition-colors hover:border-slate-700 hover:bg-slate-800/90"
          aria-expanded={isMenuOpen}
          aria-haspopup="menu"
        >
          {activeConnector?.icon ? (
            <img
              src={activeConnector.icon}
              alt={activeConnector.name}
              className="h-4 w-4 shrink-0 rounded-sm object-contain"
            />
          ) : (
            <span
              className={`h-2 w-2 shrink-0 rounded-full ${
                isWrongChain ? "bg-amber-300" : "bg-emerald-300"
              }`}
            />
          )}
          <span className="truncate font-mono text-slate-200">{shortAddress}</span>
          <svg
            className={`h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform ${
              isMenuOpen ? "rotate-180" : ""
            }`}
            viewBox="0 0 20 20"
            fill="currentColor"
            aria-hidden="true"
          >
            <path
              fillRule="evenodd"
              d="M5.23 7.21a.75.75 0 0 1 1.06.02L10 11.168l3.71-3.938a.75.75 0 1 1 1.08 1.04l-4.25 4.5a.75.75 0 0 1-1.08 0l-4.25-4.5a.75.75 0 0 1 .02-1.06Z"
              clipRule="evenodd"
            />
          </svg>
        </button>

        {isMenuOpen && (
          <div
            role="menu"
            className="absolute right-0 top-full z-50 mt-2 w-64 rounded-2xl border border-slate-800 bg-slate-950/95 p-3 shadow-2xl backdrop-blur"
          >
            <div className="flex items-center gap-2.5 border-b border-slate-800/80 pb-3">
              {activeConnector && <WalletIcon connector={activeConnector} />}
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-slate-100">
                  {activeConnector?.name ?? "Connected Wallet"}
                </p>
                <p className="truncate font-mono text-[11px] text-slate-400">
                  {shortAddress}
                </p>
              </div>
            </div>

            <div className="space-y-2 py-3 text-xs">
              <div className="flex items-center justify-between rounded-xl bg-slate-900/70 px-3 py-2">
                <span className="text-slate-400">Network</span>
                <span
                  className={`flex items-center gap-1.5 font-medium ${
                    isWrongChain ? "text-amber-200" : "text-emerald-300"
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      isWrongChain ? "bg-amber-300" : "bg-emerald-300"
                    }`}
                  />
                  {isWrongChain ? "Wrong network" : DEFAULT_CHAIN.name}
                </span>
              </div>

              {isWrongChain && (
                <button
                  type="button"
                  onClick={handleSwitchToDefaultChain}
                  disabled={switchChain.isPending}
                  className="w-full rounded-xl border border-amber-300/30 bg-amber-300/10 px-3 py-2 text-center font-semibold text-amber-200 transition-colors hover:bg-amber-300/20 disabled:opacity-50"
                >
                  {switchChain.isPending
                    ? "Switching network..."
                    : `Switch to ${DEFAULT_CHAIN.name}`}
                </button>
              )}

              {switchError && (
                <p className="px-1 text-[11px] text-red-300">{switchError}</p>
              )}

              <button
                type="button"
                onClick={handleCopyAddress}
                className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-slate-300 transition-colors hover:bg-slate-900 hover:text-slate-100"
              >
                <span>{copied ? "Address copied!" : "Copy address"}</span>
                <span className="font-mono text-[11px] text-slate-500">
                  {copied ? "OK" : "Copy"}
                </span>
              </button>
            </div>

            <button
              type="button"
              onClick={handleDisconnect}
              className="w-full rounded-xl border border-slate-800 bg-slate-900/60 px-3 py-2 text-xs font-semibold text-slate-300 transition-colors hover:border-red-400/30 hover:bg-red-500/10 hover:text-red-200"
            >
              Disconnect
            </button>
          </div>
        )}
      </div>
    );
  }

  const injectedAvailable = hasInjectedProvider();
  const eip6963Connectors = connect.connectors.filter(
    (c) => c.id !== "injected" && c.id !== "walletConnect",
  );
  const walletConnectConnector = connect.connectors.find(
    (c) => c.id === "walletConnect",
  );
  const injectedConnector = connect.connectors.find((c) => c.id === "injected");

  const walletOptions: Array<{
    connector: Connector;
    label: string;
    subtitle: string;
    badge?: string;
    disabled?: boolean;
  }> = [];

  for (const connector of eip6963Connectors) {
    walletOptions.push({
      connector,
      label: connector.name,
      subtitle: "Browser wallet (EIP-6963)",
      badge: "Detected",
    });
  }

  if (walletConnectConnector) {
    walletOptions.push({
      connector: walletConnectConnector,
      label: "WalletConnect",
      subtitle: "Scan QR with mobile or desktop wallet",
      badge: "Standard",
    });
  }

  if (injectedConnector && (eip6963Connectors.length === 0 || injectedAvailable)) {
    walletOptions.push({
      connector: injectedConnector,
      label:
        eip6963Connectors.length > 0 ? "Other Browser Wallet" : "Browser Wallet",
      subtitle: injectedAvailable
        ? "Injected wallet (EIP-1193)"
        : "No browser extension detected",
      disabled: !injectedAvailable,
    });
  }

  const modal =
    isModalOpen &&
    createPortal(
      <div
        className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm"
        onClick={(event) => {
          if (event.target === event.currentTarget) {
            closeModal();
          }
        }}
        role="dialog"
        aria-modal="true"
        aria-labelledby="connect-wallet-title"
      >
        <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-950 p-5 shadow-2xl">
          <div className="flex items-start justify-between gap-4 border-b border-slate-800/80 pb-4">
            <div>
              <h2
                id="connect-wallet-title"
                className="text-base font-semibold text-slate-100"
              >
                Connect Wallet
              </h2>
              <p className="mt-1 text-xs text-slate-400">
                Choose any standard EVM wallet to connect on {DEFAULT_CHAIN.name}.
              </p>
            </div>
            <button
              type="button"
              onClick={closeModal}
              className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-800 hover:text-slate-100"
              aria-label="Close wallet modal"
            >
              <svg
                className="h-4 w-4"
                viewBox="0 0 20 20"
                fill="currentColor"
                aria-hidden="true"
              >
                <path d="M6.28 5.22a.75.75 0 0 0-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 1 0 1.06 1.06L10 11.06l3.72 3.72a.75.75 0 1 0 1.06-1.06L11.06 10l3.72-3.72a.75.75 0 0 0-1.06-1.06L10 8.94 6.28 5.22Z" />
              </svg>
            </button>
          </div>

          <div className="mt-4 space-y-2">
            {walletOptions.map(({ connector, label, subtitle, badge, disabled }) => {
              const isConnectingThis = connect.isPending && pendingUid === connector.uid;

              return (
                <button
                  key={connector.uid}
                  type="button"
                  onClick={() => handleConnect(connector)}
                  disabled={disabled || connect.isPending}
                  className="flex w-full items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/70 px-3.5 py-3 text-left transition-colors hover:border-cyan-300/40 hover:bg-slate-900 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <WalletIcon connector={connector} />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-100">
                        {label}
                      </p>
                      <p className="truncate text-[11px] text-slate-400">
                        {isConnectingThis ? "Confirm in your wallet..." : subtitle}
                      </p>
                    </div>
                  </div>
                  {badge && (
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        badge === "Detected"
                          ? "border border-emerald-300/25 bg-emerald-300/10 text-emerald-300"
                          : "border border-sky-300/25 bg-sky-300/10 text-sky-300"
                      }`}
                    >
                      {badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {connect.error && (
            <p className="mt-3 rounded-xl border border-red-400/25 bg-red-500/10 px-3 py-2 text-xs text-red-200">
              {formatConnectError(connect.error)}
            </p>
          )}

          {!isWalletConnectEnabled && (
            <p className="mt-4 rounded-xl border border-slate-800/80 bg-slate-900/40 px-3 py-2.5 text-[11px] leading-relaxed text-slate-400">
              Supports all EIP-6963 &amp; EIP-1193 wallets (MetaMask, Rabby,
              Coinbase, Phantom, OKX, Trust, Brave, etc.). Set{" "}
              <code className="rounded bg-slate-800 px-1 py-0.5 text-slate-300">
                VITE_WALLETCONNECT_PROJECT_ID
              </code>{" "}
              to enable WalletConnect QR for mobile wallets.
            </p>
          )}
        </div>
      </div>,
      document.body,
    );

  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        onClick={openModal}
        disabled={connect.isPending}
        className="rounded-full bg-cyan-400 px-4 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-300 disabled:opacity-50"
      >
        {connect.isPending ? "Connecting..." : "Connect Wallet"}
      </button>
      {!isModalOpen && connect.error && (
        <p className="text-right text-[11px] text-red-300">
          {formatConnectError(connect.error)}
        </p>
      )}
      {modal}
    </div>
  );
}

export default WalletConnect;
