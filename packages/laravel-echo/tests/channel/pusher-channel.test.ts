import type Pusher from "pusher-js";
import { describe, expect, test, vi } from "vite-plus/test";
import { PusherChannel } from "../../src/channel";
import { Connector } from "../../src/connector";

describe("PusherChannel", () => {
    test("listens to all events without a namespace", () => {
        let trigger: (event: string, data: unknown) => void = () => {};
        const pusher = {
            subscribe: () => ({
                bind_global: (callback: any) => (trigger = callback),
            }),
        } as unknown as Pusher;

        const channel = new PusherChannel(pusher, "orders", {
            broadcaster: "pusher",
            ...Connector._defaultOptions,
            namespace: "",
        });

        const callback = vi.fn();
        channel.listenToAll(callback);
        trigger("OrderShipped", { id: 1 });

        expect(callback).toHaveBeenCalledWith(".OrderShipped", { id: 1 });
    });
});
