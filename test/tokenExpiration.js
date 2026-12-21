/* eslint-env mocha */
'use strict';

const { expect } = require(`chai`);
const { EventEmitter } = require(`events`);

// adapter-core cannot be loaded without an installed js-controller, hence it is replaced
const CORE_PATH = require.resolve(`@iobroker/adapter-core`);
const MAIN_PATH = require.resolve(`../main`);

const LOGIN_RESPONSE = { name: `Test`, uuid: `user-uuid`, access_token: `token`, refresh_token: `refresh` };

/**
 * Starts the adapter with a mocked Bring! API which rejects the token on polling
 *
 * @param {Record<string, unknown>} errorResponse error returned by the API
 * @return {Promise<number>} number of logins until the first poll has been handled
 */
async function countLogins(errorResponse) {
    const originalCore = require.cache[CORE_PATH];
    const originalFetch = global.fetch;
    const originalSetTimeout = global.setTimeout;

    let logins = 0;
    const adapter = Object.assign(new EventEmitter(), {
        config: { mail: ``, password: `` },
        log: { debug: () => {}, info: () => {}, warn: () => {}, error: () => {} },
        getForeignObjectAsync: () => Promise.resolve(null),
        subscribeStates: () => {},
        setState: async () => {},
        setStateChanged: () => {}
    });

    try {
        require.cache[CORE_PATH] = {
            exports: {
                Adapter: function () {
                    return adapter;
                }
            }
        };

        global.fetch = url => {
            if (url.endsWith(`/bringauth`)) {
                logins++;
                return Promise.resolve(new Response(JSON.stringify(LOGIN_RESPONSE)));
            }
            if (url.includes(`/bringusersettings/`)) {
                return Promise.resolve(new Response(JSON.stringify({ userlistsettings: [] })));
            }
            return Promise.resolve(new Response(JSON.stringify(errorResponse), { status: 401 }));
        };

        // the adapter schedules the next poll as soon as the current one has been handled
        const polled = new Promise(resolve => {
            global.setTimeout = (cb, ms, ...args) => (ms === 90_000 ? resolve() : originalSetTimeout(cb, ms, ...args));
        });

        require(MAIN_PATH)();
        adapter.emit(`ready`);
        await polled;

        return logins;
    } finally {
        delete require.cache[MAIN_PATH];
        delete require.cache[CORE_PATH];
        if (originalCore) {
            require.cache[CORE_PATH] = originalCore;
        }
        global.fetch = originalFetch;
        global.setTimeout = originalSetTimeout;
    }
}

describe(`Token expiration`, () => {
    it(`should log in again if the API responds with errorcode 201`, async () => {
        // response of the real API to an expired or invalid token, sent with HTTP status 401
        const errorResponse = {
            message: `Invalid access token`,
            error: `invalid_token`,
            error_description: `The access token is invalid or expired`,
            errorcode: 201
        };
        expect(await countLogins(errorResponse)).to.equal(2);
    });

    it(`should log in again if the API responds with status 401`, async () => {
        expect(await countLogins({ status: 401, error: `Unauthorized` })).to.equal(2);
    });

    it(`should not log in again on other errors`, async () => {
        expect(await countLogins({ status: 500, error: `Internal Server Error` })).to.equal(1);
    });
});
