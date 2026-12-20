/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { GifItem } from "./data";

// matches Discord's GIFType enum
const GIF_FORMAT_VIDEO = 2;

export function GifPreview({ gif }: { gif: GifItem; }) {
    const style = { aspectRatio: gif.width && gif.height ? `${gif.width} / ${gif.height}` : undefined };

    return gif.format === GIF_FORMAT_VIDEO
        ? <video src={gif.src} style={style} autoPlay loop muted playsInline />
        : <img src={gif.src} style={style} loading="lazy" alt="" />;
}
