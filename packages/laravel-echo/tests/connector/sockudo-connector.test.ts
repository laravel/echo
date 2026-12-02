import { describe, expect, test, vi } from "vite-plus/test";
import {
    SockudoChannel,
    SockudoEncryptedPrivateChannel,
    SockudoPresenceChannel,
    SockudoPrivateChannel,
} from "../../src/channel";
import { SockudoConnector } from "../../src/connector";
import Echo from "../../src/echo";

type Callback = (...args: any[]) => void;

class FakeChannel {
    callbacks: Record<string, Callback[]> = {};
    globals: Callback[] = [];
    trigger = vi.fn();

    constructor(
        public name: string,
        public options?: unknown,
    ) {}

    bind(event: string, callback: Callback) {
        (this.callbacks[event] ??= []).push(callback);
        return this;
    }

    unbind(event: string, callback?: Callback) {
        this.callbacks[event] = callback
            ? (this.callbacks[event] ?? []).filter((c) => c !== callback)
            : [];
        return this;
    }

    bind_global(callback: Callback) {
        this.globals.push(callback);
        return this;
    }

    unbind_global() {
        this.globals = [];
        return this;
    }

    emit(event: string, ...args: unknown[]) {
        this.globals.forEach((callback) => callback(event, ...args));
        (this.callbacks[event] ?? []).forEach((callback) => callback(...args));
    }
}

class FakeSockudo {
    static instances: FakeSockudo[] = [];
    subscriptions: Record<string, FakeChannel> = {};
    unsubscribe = vi.fn();
    connection = {
        socket_id: "1.2",
        state: "connected",
        bind: vi.fn(),
        unbind: vi.fn(),
    };

    constructor(
        public key: string,
        public options: Record<string, any>,
    ) {
        FakeSockudo.instances.push(this);
    }

    subscribe(name: string, options?: unknown) {
        return (this.subscriptions[name] = new FakeChannel(name, options));
    }

    disconnect() {}
}

function makeEcho(options: Record<string, unknown> = {}) {
    return new Echo({
        broadcaster: "sockudo",
        key: "app-key",
        wsHost: "127.0.0.1",
        Sockudo: FakeSockudo as any,
        withoutInterceptors: true,
        ...options,
    });
}

describe("SockudoConnector", () => {
    test("Echo builds a Sockudo client that speaks Protocol V2 by default", () => {
        const echo = makeEcho();
        const client = echo.connector.pusher as unknown as FakeSockudo;

        expect(echo.connector).toBeInstanceOf(SockudoConnector);
        expect(client).toBeInstanceOf(FakeSockudo);
        expect(client.key).toBe("app-key");
        expect(client.options.protocolVersion).toBe(2);
        expect(client.options.authEndpoint).toBe("/broadcasting/auth");
        expect(echo.socketId()).toBe("1.2");
        expect(echo.connectionStatus()).toBe("connected");
    });

    test("it reuses a client passed as options.client", () => {
        const client = new FakeSockudo("app-key", {});
        const echo = makeEcho({ client, Sockudo: undefined });

        expect(echo.connector.pusher).toBe(client);
    });

    test("it follows a reused client's protocol version", () => {
        const client = Object.assign(new FakeSockudo("app-key", {}), {
            protocolVersion: 7,
        });
        const echo = makeEcho({ client, Sockudo: undefined });
        const subscribed = vi.fn();

        echo.channel("news").subscribed(subscribed);
        client.subscriptions["news"].emit("pusher:subscription_succeeded");

        expect(subscribed).toHaveBeenCalledOnce();
    });

    test("it throws when no Sockudo client is available", () => {
        expect(() => makeEcho({ Sockudo: undefined })).toThrow(
            "Sockudo client not found",
        );
    });

    test("it creates Sockudo channel classes", () => {
        const echo = makeEcho();

        expect(echo.channel("news")).toBeInstanceOf(SockudoChannel);
        expect(echo.private("orders")).toBeInstanceOf(SockudoPrivateChannel);
        expect(echo.encryptedPrivate("vault")).toBeInstanceOf(
            SockudoEncryptedPrivateChannel,
        );
        expect(echo.join("room")).toBeInstanceOf(SockudoPresenceChannel);
    });

    test("it passes per-channel Protocol V2 subscription options", () => {
        const echo = makeEcho({
            subscriptionOptions: (name: string) =>
                name === "private-orders.1" ? { rewind: 10 } : undefined,
        });
        const client = echo.connector.pusher as unknown as FakeSockudo;

        echo.private("orders.1");
        echo.channel("news");

        expect(client.subscriptions["private-orders.1"].options).toEqual({
            rewind: 10,
        });
        expect(client.subscriptions["news"].options).toBeUndefined();
    });

    test("subscribed and error use the sockudo: prefix on Protocol V2", () => {
        const echo = makeEcho();
        const client = echo.connector.pusher as unknown as FakeSockudo;
        const subscribed = vi.fn();
        const error = vi.fn();

        echo.channel("news").subscribed(subscribed).error(error);
        client.subscriptions["news"].emit("sockudo:subscription_succeeded");
        client.subscriptions["news"].emit("sockudo:subscription_error", {
            status: 403,
        });

        expect(subscribed).toHaveBeenCalledOnce();
        expect(error).toHaveBeenCalledWith({ status: 403 });
    });

    test("subscribed uses the pusher: prefix on Protocol V1", () => {
        const echo = makeEcho({ protocolVersion: 1 });
        const client = echo.connector.pusher as unknown as FakeSockudo;
        const subscribed = vi.fn();

        echo.channel("news").subscribed(subscribed);
        client.subscriptions["news"].emit("pusher:subscription_succeeded");

        expect(subscribed).toHaveBeenCalledOnce();
    });

    test("listen passes Protocol V2 metadata through", () => {
        const echo = makeEcho();
        const client = echo.connector.pusher as unknown as FakeSockudo;
        const listener = vi.fn();
        const meta = { serial: 7, message_id: "m1" };

        echo.private("orders").listen("OrderShipped", listener);
        client.subscriptions["private-orders"].emit(
            "App\\Events\\OrderShipped",
            { id: 1 },
            meta,
        );

        expect(listener).toHaveBeenCalledWith({ id: 1 }, meta);
    });

    test("listenToAll skips platform events of both protocols", () => {
        const echo = makeEcho();
        const client = echo.connector.pusher as unknown as FakeSockudo;
        const listener = vi.fn();

        echo.channel("feed").listenToAll(listener);
        const channel = client.subscriptions["feed"];
        channel.emit("sockudo:subscription_succeeded", {});
        channel.emit("pusher:subscription_succeeded", {});
        channel.emit("App\\Events\\Posted", { id: 1 }, { serial: 1 });
        channel.emit("post.created", { id: 2 });

        expect(listener.mock.calls).toEqual([
            ["Posted", { id: 1 }, { serial: 1 }],
            [".post.created", { id: 2 }, undefined],
        ]);
    });

    test("presence callbacks use Sockudo member events", () => {
        const echo = makeEcho();
        const client = echo.connector.pusher as unknown as FakeSockudo;
        const here = vi.fn();
        const joining = vi.fn();
        const leaving = vi.fn();

        echo.join("room").here(here).joining(joining).leaving(leaving);
        const channel = client.subscriptions["presence-room"];
        channel.emit("sockudo:subscription_succeeded", {
            members: { "1": { name: "Ada" } },
        });
        channel.emit("sockudo:member_added", { info: { name: "Lin" } });
        channel.emit("sockudo:member_removed", { info: { name: "Lin" } });

        expect(here).toHaveBeenCalledWith([{ name: "Ada" }]);
        expect(joining).toHaveBeenCalledWith({ name: "Lin" });
        expect(leaving).toHaveBeenCalledWith({ name: "Lin" });
    });

    test("whisper triggers a client event on the subscription", () => {
        const echo = makeEcho();
        const client = echo.connector.pusher as unknown as FakeSockudo;

        echo.private("room").whisper("typing", { name: "Ada" });

        expect(
            client.subscriptions["private-room"].trigger,
        ).toHaveBeenCalledWith("client-typing", { name: "Ada" });
    });

    test("leave unsubscribes every channel variant", () => {
        const echo = makeEcho();
        const client = echo.connector.pusher as unknown as FakeSockudo;

        echo.channel("orders");
        echo.private("orders");
        echo.leave("orders");

        expect(client.unsubscribe.mock.calls.map(([name]) => name)).toEqual([
            "orders",
            "private-orders",
        ]);
    });
});
