/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { definePluginSettings } from "@api/Settings";
import { makeRange, OptionType } from "@utils/types";

import { clearGifCache, syncGifCache } from "./gifCache";

export type FolderType = "gif" | "emoji";

export interface GifItem {
    url: string;
    src: string;
    width: number;
    height: number;
    format: number;
}

export interface EmojiItem {
    // missing for unicode emojis
    id?: string;
    name: string;
    animated?: boolean;
}

export interface Folder {
    id: string;
    name: string;
    type: FolderType;
    gifs: GifItem[];
    emojis: EmojiItem[];
}

export const MIN_GIF_COLUMNS = 3;
export const MAX_GIF_COLUMNS = 12;

export const settings = definePluginSettings({
    cacheGifs: {
        type: OptionType.BOOLEAN,
        description: "Сохранять избранные гифки и гифки из папок на диск, чтобы они открывались мгновенно. Выключение очищает кеш",
        default: true,
        onChange: (enabled: boolean) => enabled ? syncGifCache() : clearGifCache()
    },
    compactGifs: {
        type: OptionType.BOOLEAN,
        description: "Ровная сетка: все гифки в папках и в избранном одного размера, квадратами",
        default: false
    },
    compactGifColumns: {
        type: OptionType.SLIDER,
        description: "Сколько гифок в одном ряду в ровной сетке",
        markers: makeRange(MIN_GIF_COLUMNS, MAX_GIF_COLUMNS, 1),
        default: 6,
        stickToMarkers: true
    },
    hideGiftButton: {
        type: OptionType.BOOLEAN,
        description: "Скрыть кнопку подарка в строке сообщения",
        default: false
    },
    hideStickerButton: {
        type: OptionType.BOOLEAN,
        description: "Скрыть кнопку стикеров в строке сообщения",
        default: false
    },
    hideAppsButton: {
        type: OptionType.BOOLEAN,
        description: "Скрыть кнопку приложений в строке сообщения",
        default: false
    },
    hideStickerTab: {
        type: OptionType.BOOLEAN,
        description: "Скрыть вкладку «Стикеры» в окне выбора гифок и эмодзи",
        default: false
    },
    folders: {
        type: OptionType.CUSTOM,
        default: [] as Folder[]
    }
});

const VIEW_PREFIX = "vc-folder-";

export const getFolderView = (folderId: string) => VIEW_PREFIX + folderId;

export function getFolderIdFromView(view: string | null | undefined) {
    return view?.startsWith(VIEW_PREFIX) ? view.slice(VIEW_PREFIX.length) : null;
}

export function createFolder(name: string, type: FolderType) {
    const { folders } = settings.store;
    folders.push({ id: crypto.randomUUID(), name, type, gifs: [], emojis: [] });
    return folders[folders.length - 1];
}

export function deleteFolder(folder: Folder) {
    const { folders } = settings.store;
    const index = folders.findIndex(f => f.id === folder.id);
    if (index !== -1) folders.splice(index, 1);
}

export function moveFolder(folder: Folder, offset: number) {
    const { folders } = settings.store;
    const from = folders.findIndex(f => f.id === folder.id);
    const to = from + offset;
    if (from === -1 || to < 0 || to >= folders.length) return;

    const [moved] = folders.splice(from, 1);
    folders.splice(to, 0, moved);
}

const isSameEmoji = (a: EmojiItem, b: EmojiItem) => a.id ? a.id === b.id : !b.id && a.name === b.name;

export const hasEmoji = (folder: Folder, emoji: EmojiItem) => folder.emojis.some(e => isSameEmoji(e, emoji));

export function toggleEmoji(folder: Folder, emoji: EmojiItem) {
    const index = folder.emojis.findIndex(e => isSameEmoji(e, emoji));
    if (index === -1) folder.emojis.push(emoji);
    else folder.emojis.splice(index, 1);
}

export function removeGif(folder: Folder, gif: GifItem) {
    const index = folder.gifs.findIndex(g => g.url === gif.url);
    if (index !== -1) folder.gifs.splice(index, 1);
}
