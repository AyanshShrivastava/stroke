import { EventEmitter } from "node:events";
import type { HubEvent } from "./types.js";

export class HubEventBus {
  private emitter = new EventEmitter();

  constructor() {
    this.emitter.setMaxListeners(200);
  }

  emit(event: HubEvent): void {
    this.emitter.emit("hub_event", event);
  }

  subscribe(listener: (event: HubEvent) => void): () => void {
    this.emitter.on("hub_event", listener);
    return () => {
      this.emitter.off("hub_event", listener);
    };
  }
}
