// This file extends the AdapterConfig type from "@types/iobroker"

// Augment the globally declared type ioBroker.AdapterConfig
declare global {
    namespace ioBroker {
        interface AdapterConfig {
            telegramInstance: `telegram.${number}`;
            telegramReceiver: string;
            pushoverInstance: `pushover.${number}`;
            pushoverDeviceID: string;
            emailInstance: `email.${number}`;
            emailReceiver: string;
            emailSender: string;
        }
    }
}

// this is required so the above AdapterConfig is found by TypeScript / type checking
export {};