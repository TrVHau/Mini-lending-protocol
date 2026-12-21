import { http, createConfig, type CreateConnectorFn } from "wagmi";
import { sepolia } from "wagmi/chains";
import { injected, walletConnect } from "wagmi/connectors";

export const DEFAULT_CHAIN = sepolia;

const sepoliaRpcUrl =
  import.meta.env.VITE_SEPOLIA_RPC_URL ?? "https://1rpc.io/sepolia";

const walletConnectProjectId = import.meta.env.VITE_WALLETCONNECT_PROJECT_ID?.trim();

export const isWalletConnectEnabled = Boolean(walletConnectProjectId);

const connectors: CreateConnectorFn[] = [
  injected({ shimDisconnect: true }),
];

if (walletConnectProjectId) {
  const origin =
    typeof window !== "undefined" ? window.location.origin : "http://localhost:5173";

  connectors.push(
    walletConnect({
      projectId: walletConnectProjectId,
      showQrModal: true,
      metadata: {
        name: "Mini Lending Protocol",
        description: "On-chain money market",
        url: origin,
        icons: [`${origin}/favicon1.png`],
      },
    }),
  );
}

export const config = createConfig({
  chains: [sepolia],
  multiInjectedProviderDiscovery: true,
  connectors,
  transports: {
    // [hardhat.id]: http("http://127.0.0.1:8545"),
    [sepolia.id]: http(sepoliaRpcUrl),
  },
});
