import type Pusher from "pusher-js";
import {
    SockudoChannel,
    SockudoEncryptedPrivateChannel,
    SockudoPresenceChannel,
    SockudoPrivateChannel,
    type SockudoSubscriptionOptionsResolver,
} from "../channel";
import { PusherConnector, type PusherOptions } from "./pusher-connector";

type SockudoConstructor = new (key: string, options: any) => Pusher;

export type SockudoOptions = Omit<PusherOptions<"sockudo">, "Pusher"> & {
    /**
     * The Sockudo client class, such as the default export of `@sockudo/client`.
     */
    Sockudo?: SockudoConstructor;

    /**
     * The Sockudo protocol version. Defaults to 2; 1 keeps Pusher-compatible frames.
     */
    protocolVersion?: number;

    /**
     * Protocol V2 subscription options (rewind, filters, delta) per channel name.
     */
    subscriptionOptions?: SockudoSubscriptionOptionsResolver;
};

/**
 * This class creates a connector to a Sockudo server.
 *
 * Sockudo's `@sockudo/client` keeps the Pusher client's API, so the connector
 * reuses the Pusher connector and adds Protocol V2: connection recovery,
 * rewind, tag filters, delta compression, and versioned messages.
 */
export class SockudoConnector extends PusherConnector<"sockudo"> {
    declare options: SockudoOptions & PusherOptions<"sockudo">;

    /**
     * Create a fresh Sockudo connection.
     */
    connect(): void {
        this.options.protocolVersion ??= 2;

        if (typeof this.options.client !== "undefined") {
            this.pusher = this.options.client as Pusher;

            // A reused client already negotiated its protocol; event names must follow it.
            this.options.protocolVersion =
                (this.pusher as Pusher & { protocolVersion?: number })
                    .protocolVersion ?? this.options.protocolVersion;
        } else if (this.options.Sockudo) {
            this.pusher = new this.options.Sockudo(
                this.options.key,
                this.options,
            );
        } else if (
            typeof window !== "undefined" &&
            typeof window.Sockudo !== "undefined"
        ) {
            this.pusher = new window.Sockudo(this.options.key, this.options);
        } else {
            throw new Error(
                "Sockudo client not found. Should be globally available or passed via options.Sockudo or options.client",
            );
        }
    }

    /**
     * Get a channel instance by name.
     */
    channel(name: string): SockudoChannel {
        if (!this.channels[name]) {
            this.channels[name] = new SockudoChannel(
                this.pusher,
                name,
                this.options,
            );
        }

        return this.channels[name] as SockudoChannel;
    }

    /**
     * Get a private channel instance by name.
     */
    privateChannel(name: string): SockudoPrivateChannel {
        if (!this.channels["private-" + name]) {
            this.channels["private-" + name] = new SockudoPrivateChannel(
                this.pusher,
                "private-" + name,
                this.options,
            );
        }

        return this.channels["private-" + name] as SockudoPrivateChannel;
    }

    /**
     * Get a private encrypted channel instance by name.
     */
    encryptedPrivateChannel(name: string): SockudoEncryptedPrivateChannel {
        if (!this.channels["private-encrypted-" + name]) {
            this.channels["private-encrypted-" + name] =
                new SockudoEncryptedPrivateChannel(
                    this.pusher,
                    "private-encrypted-" + name,
                    this.options,
                );
        }

        return this.channels[
            "private-encrypted-" + name
        ] as SockudoEncryptedPrivateChannel;
    }

    /**
     * Get a presence channel instance by name.
     */
    presenceChannel(name: string): SockudoPresenceChannel {
        if (!this.channels["presence-" + name]) {
            this.channels["presence-" + name] = new SockudoPresenceChannel(
                this.pusher,
                "presence-" + name,
                this.options,
            );
        }

        return this.channels["presence-" + name] as SockudoPresenceChannel;
    }
}
