/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { IpcMainInvokeEvent } from "electron";

const MAX_SIZE = 25 * 1024 * 1024;

// Gif hosts like Tenor don't send CORS headers, so this has to be native
export async function fetchGif(_: IpcMainInvokeEvent, url: string) {
    if (!url.startsWith("https://")) return null;

    const res = await fetch(url);
    const type = res.headers.get("content-type") ?? "";
    if (!res.ok || !/^(image|video)\//.test(type)) return null;

    const data = new Uint8Array(await res.arrayBuffer());
    if (data.byteLength > MAX_SIZE) return null;

    return { data, type };
}
