import type Pusher from "pusher-js";
import type { EchoOptionsWithDefaults } from "../connector";
import type { BroadcastDriver } from "../echo";
import { PusherChannel } from "./pusher-channel";

/**
 * The per-subscription Protocol V2 options Sockudo accepts, such as `rewind`,
 * `filter`, `events`, `delta`, and `annotationSubscribe`.
 */
export type SockudoSubscriptionOptions = Record<string, unknown>;

/**
 * Subscription options for every channel, keyed by channel name or resolved per name.
 */
export type SockudoSubscriptionOptionsResolver =
    | Record<string, SockudoSubscriptionOptions>
    | ((channel: string) => SockudoSubscriptionOptions | undefined);

/**
 * The platform event prefix for the connection's protocol version.
 */
export function sockudoEventPrefix(
    options: EchoOptionsWithDefaults<BroadcastDriver>,
): string {
    return options.protocolVersion === 2 ? "sockudo:" : "pusher:";
}

/**
 * This class represents a Sockudo channel.
 *
 * Sockudo's client mirrors the Pusher client, so the channel reuses the Pusher
 * channel and only adjusts the platform event names, which Sockudo's Protocol
 * V2 prefixes with `sockudo:` instead of `pusher:`.
 */
export class SockudoChannel extends PusherChannel<"sockudo"> {
    constructor(
        sockudo: Pusher,
        name: string,
        options: EchoOptionsWithDefaults<"sockudo">,
    ) {
        super(sockudo, name, options);
    }

    /**
     * Subscribe to a Sockudo channel with its Protocol V2 subscription options.
     */
    subscribe(): void {
        const resolver = this.options.subscriptionOptions as
            | SockudoSubscriptionOptionsResolver
            | undefined;
        const subscriptionOptions =
            typeof resolver === "function"
                ? resolver(this.name)
                : resolver?.[this.name];

        this.subscription = subscriptionOptions
            ? (
                  this.pusher.subscribe as (
                      name: string,
                      options: SockudoSubscriptionOptions,
                  ) => PusherChannel<"sockudo">["subscription"]
              )(this.name, subscriptionOptions)
            : this.pusher.subscribe(this.name);
    }

    /**
     * Listen for all events on the channel instance.
     */
    listenToAll(callback: CallableFunction): this {
        this.subscription.bind_global(
            (event: string, data: unknown, metadata?: unknown) => {
                if (
                    event.startsWith("pusher:") ||
                    event.startsWith("sockudo:")
                ) {
                    return;
                }

                let namespace = String(this.options.namespace ?? "").replace(
                    /\./g,
                    "\\",
                );

                let formattedEvent =
                    namespace && event.startsWith(namespace)
                        ? event.substring(namespace.length + 1)
                        : "." + event;

                callback(formattedEvent, data, metadata);
            },
        );

        return this;
    }

    /**
     * Register a callback to be called anytime a subscription succeeds.
     */
    subscribed(callback: CallableFunction): this {
        this.on(`${this.prefix()}subscription_succeeded`, () => {
            callback();
        });

        return this;
    }

    /**
     * Register a callback to be called anytime a subscription error occurs.
     */
    error(callback: CallableFunction): this {
        this.on(
            `${this.prefix()}subscription_error`,
            (status: Record<string, any>) => {
                callback(status);
            },
        );

        return this;
    }

    /**
     * Get the platform event prefix for the connection's protocol version.
     */
    protected prefix(): string {
        return sockudoEventPrefix(this.options);
    }
}
