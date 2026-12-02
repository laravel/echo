/// <reference types="vite-plus/client" />
/// <reference types="svelte" />

interface ImportMetaEnv {
    readonly VITE_PUSHER_APP_CLUSTER: string;
    readonly VITE_PUSHER_APP_KEY: string;
    readonly VITE_PUSHER_HOST: string;
    readonly VITE_PUSHER_PORT: number;

    readonly VITE_REVERB_HOST: string;
    readonly VITE_REVERB_APP_KEY: string;
    readonly VITE_REVERB_PORT: number;
    readonly VITE_REVERB_SCHEME: string;

    readonly VITE_SOCKUDO_HOST: string;
    readonly VITE_SOCKUDO_APP_KEY: string;
    readonly VITE_SOCKUDO_PORT: number;
    readonly VITE_SOCKUDO_SCHEME: string;

    readonly VITE_SOCKET_IO_HOST: string;

    readonly VITE_MERCURE_HUB_URL: string;

    readonly VITE_ABLY_PUBLIC_KEY: string;
}

interface ImportMeta {
    readonly env: ImportMetaEnv;
}
