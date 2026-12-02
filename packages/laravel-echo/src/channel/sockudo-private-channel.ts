import { SockudoChannel } from "./sockudo-channel";

/**
 * This class represents a Sockudo private channel.
 */
export class SockudoPrivateChannel extends SockudoChannel {
    /**
     * Send a whisper event to other clients in the channel.
     */
    whisper(eventName: string, data: Record<any, any>): this {
        this.subscription.trigger(`client-${eventName}`, data);

        return this;
    }
}
