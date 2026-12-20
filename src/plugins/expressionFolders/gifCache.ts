/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { clear, createStore, del, entries, set } from "@api/DataStore";
import { Logger } from "@utils/Logger";
import { PluginNative } from "@utils/types";
import { UserSettingsActionCreators } from "@webpack/common";

import { settings } from "./data";

const Native = IS_WEB ? null : VencordNative.pluginHelpers.ExpressionFolders as PluginNative<typeof import("./native")>;

const logger = new Logger("ExpressionFolders");
const store = createStore("ExpressionFoldersGifCache", "gifs");

const MAX_PARALLEL_DOWNLOADS = 3;

// gif src -> object url of the cached file
const cachedUrls = new Map<string, string>();
const queued = new Set<string>();
const queue: string[] = [];
let activeDownloads = 0;
let loadPromise: Promise<void> | undefined;

export function getCachedGifSrc(src: string) {
    return settings.store.cacheGifs ? cachedUrls.get(src) ?? src : src;
}

function getWantedSrcs() {
    const favorites: Record<string, { src: string; }> =
        UserSettingsActionCreators.FrecencyUserSettingsActionCreators.getCurrentValue()?.favoriteGifs?.gifs ?? {};

    const srcs = new Set(Object.values(favorites).map(g => g.src));
    for (const folder of settings.store.folders)
        for (const gif of folder.gifs) srcs.add(gif.src);

    return srcs;
}

async function download(src: string) {
    if (Native) {
        const res = await Native.fetchGif(src);
        return res && new Blob([res.data], { type: res.type });
    }

    const res = await fetch(src);
    return res.ok ? res.blob() : null;
}

function processQueue() {
    while (activeDownloads < MAX_PARALLEL_DOWNLOADS && queue.length) {
        const src = queue.shift()!;
        activeDownloads++;

        download(src)
            .then(async blob => {
                if (!blob?.size) return;
                await set(src, blob, store);
                cachedUrls.set(src, URL.createObjectURL(blob));
            })
            .catch(e => logger.debug("Failed to cache gif", src, e))
            .finally(() => {
                activeDownloads--;
                queued.delete(src);
                processQueue();
            });
    }
}

async function loadCache() {
    for (const [src, blob] of await entries<string, Blob>(store))
        cachedUrls.set(src, URL.createObjectURL(blob));
}

/** Downloads favorite and folder gifs that aren't cached yet and removes ones that are no longer needed */
export async function syncGifCache() {
    if (!settings.store.cacheGifs) return;

    try {
        await (loadPromise ??= loadCache());

        const wanted = getWantedSrcs();

        for (const [src, url] of cachedUrls) {
            if (wanted.has(src)) continue;
            URL.revokeObjectURL(url);
            cachedUrls.delete(src);
            del(src, store);
        }

        for (const src of wanted) {
            if (cachedUrls.has(src) || queued.has(src)) continue;
            queued.add(src);
            queue.push(src);
        }

        processQueue();
    } catch (e) {
        logger.error("Failed to sync gif cache", e);
    }
}

export async function clearGifCache() {
    queue.length = 0;
    cachedUrls.forEach(url => URL.revokeObjectURL(url));
    cachedUrls.clear();
    loadPromise = undefined;
    await clear(store);
}
