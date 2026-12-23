import { inject, Injectable, NgZone } from '@angular/core';
import { onBackButtonPress } from '@tauri-apps/api/app';
import { PluginListener } from '@tauri-apps/api/core';
import { platform } from '@tauri-apps/plugin-os';

type BackHandler = () => void;

/**
 * Lets overlays (dialogs, popovers, drawers) close themselves on the Android
 * back button instead of the app being closed.
 *
 * The Tauri back-button listener is registered only while at least one handler
 * is in the stack: registering it disables Android's default back behavior
 * (go back in the webview history or close the app), which is kept otherwise.
 * On each press, only the handler on top of the stack (the last overlay opened)
 * is called.
 */
@Injectable({
    providedIn: 'root'
})
export class BackButtonService {
    private handlers: BackHandler[] = [];
    private listener?: PluginListener;
    private registering = false;
    private zone = inject(NgZone);

    private readonly enabled = BackButtonService.isTauriAndroid();

    private static isTauriAndroid(): boolean {
        try {
            return typeof (window as any).__TAURI_INTERNALS__ !== 'undefined' && platform() === 'android';
        } catch {
            return false;
        }
    }

    /**
     * Adds a handler to be called on the next back press while it is on top of the stack.
     * @returns a function that removes the handler (call it when the overlay closes)
     */
    push(handler: BackHandler): () => void {
        if (!this.enabled) {
            return () => undefined;
        }

        this.handlers.push(handler);
        void this.syncListener();

        return () => this.remove(handler);
    }

    remove(handler: BackHandler) {
        const index = this.handlers.lastIndexOf(handler);
        if (index === -1) {
            return;
        }
        this.handlers.splice(index, 1);
        void this.syncListener();
    }

    private onBackPressed() {
        const handler = this.handlers[this.handlers.length - 1];
        // The handler closes its overlay, which removes it from the stack.
        // Runs inside Angular's zone so the UI updates (the event comes from native code).
        this.zone.run(() => handler?.());
    }

    /**
     * Registers the Tauri listener while there are handlers, and unregisters it
     * when the stack is empty. Re-checks after each async step, since handlers
     * may be pushed or removed while (un)registering.
     */
    private async syncListener() {
        if (this.registering) {
            return;
        }
        this.registering = true;
        try {
            while (this.handlers.length > 0 !== (this.listener !== undefined)) {
                if (this.handlers.length > 0) {
                    this.listener = await onBackButtonPress(() => this.onBackPressed());
                } else {
                    const listener = this.listener as PluginListener;
                    this.listener = undefined;
                    await listener.unregister();
                }
            }
        } catch (error) {
            console.error('BackButtonService: failed to update the back button listener', error);
        } finally {
            this.registering = false;
        }
    }
}
