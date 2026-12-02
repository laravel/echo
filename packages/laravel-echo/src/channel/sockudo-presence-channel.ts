import type { PresenceChannel } from "./presence-channel";
import { SockudoPrivateChannel } from "./sockudo-private-channel";

/**
 * This class represents a Sockudo presence channel.
 */
export class SockudoPresenceChannel
    extends SockudoPrivateChannel
    implements PresenceChannel
{
    /**
     * Register a callback to be called anytime the member list changes.
     */
    here(callback: CallableFunction): this {
        this.on(
            `${this.prefix()}subscription_succeeded`,
            (data: Record<any, any>) => {
                callback(Object.keys(data.members).map((k) => data.members[k]));
            },
        );

        return this;
    }

    /**
     * Listen for someone joining the channel.
     */
    joining(callback: CallableFunction): this {
        this.on(`${this.prefix()}member_added`, (member: Record<any, any>) => {
            callback(member.info);
        });

        return this;
    }

    /**
     * Listen for someone leaving the channel.
     */
    leaving(callback: CallableFunction): this {
        this.on(
            `${this.prefix()}member_removed`,
            (member: Record<any, any>) => {
                callback(member.info);
            },
        );

        return this;
    }
}
