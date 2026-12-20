/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { definePluginSettings } from "@api/Settings";
import { OptionType } from "@utils/types";
import { FluxDispatcher } from "@webpack/common";

export interface ChannelFolder {
    // also used as the id of the fake category. Shorter than real snowflakes so it can never clash with one
    id: string;
    name: string;
    channelIds: string[];
}

export interface GuildLayout {
    enabled: boolean;
    hideOtherChannels: boolean;
    hideServerItems: boolean;
    folders: ChannelFolder[];
}

export const settings = definePluginSettings({
    guilds: {
        type: OptionType.CUSTOM,
        default: {} as Record<string, GuildLayout>
    }
});

export const REFRESH_EVENT = "VC_CHANNEL_FOLDERS_UPDATE";

export function getLayout(guildId: string): GuildLayout {
    return settings.store.guilds[guildId] ??= { enabled: true, hideOtherChannels: false, hideServerItems: false, folders: [] };
}

export function getActiveLayout(guildId: string | null | undefined) {
    if (!guildId) return null;
    const layout = settings.store.guilds[guildId];
    return layout?.enabled ? layout : null;
}

/** Rebuilds the channel list of a guild */
export function refreshChannelList(guildId: string) {
    FluxDispatcher.dispatch({ type: REFRESH_EVENT, guildId });
}

export function findFolder(folderId: string) {
    for (const [guildId, layout] of Object.entries(settings.store.guilds)) {
        const folder = layout.folders.find(f => f.id === folderId);
        if (folder) return { guildId, layout, folder };
    }
    return null;
}

export function createFolder(guildId: string, name: string, channelIds: string[] = []) {
    const layout = getLayout(guildId);
    const id = "1" + String(Math.floor(Math.random() * 1e11)).padStart(11, "0");
    layout.folders.push({ id, name, channelIds });
    refreshChannelList(guildId);
}

export function deleteFolder(guildId: string, folderId: string) {
    const layout = getLayout(guildId);
    layout.folders = layout.folders.filter(f => f.id !== folderId);
    refreshChannelList(guildId);
}

export function moveFolder(guildId: string, folderId: string, offset: number) {
    const { folders } = getLayout(guildId);
    const from = folders.findIndex(f => f.id === folderId);
    const to = from + offset;
    if (from === -1 || to < 0 || to >= folders.length) return;

    const [folder] = folders.splice(from, 1);
    folders.splice(to, 0, folder);
    refreshChannelList(guildId);
}

/** Adds a channel to a folder, removing it from any other folder since a channel can only be shown once */
export function addChannelToFolder(guildId: string, folderId: string, channelId: string) {
    for (const folder of getLayout(guildId).folders) {
        if (folder.id === folderId) {
            if (!folder.channelIds.includes(channelId)) folder.channelIds.push(channelId);
        } else {
            folder.channelIds = folder.channelIds.filter(id => id !== channelId);
        }
    }
    refreshChannelList(guildId);
}

export function removeChannelFromFolder(guildId: string, folderId: string, channelId: string) {
    const folder = getLayout(guildId).folders.find(f => f.id === folderId);
    if (!folder) return;

    folder.channelIds = folder.channelIds.filter(id => id !== channelId);
    refreshChannelList(guildId);
}

export function moveChannelInFolder(guildId: string, folderId: string, channelId: string, offset: number) {
    const folder = getLayout(guildId).folders.find(f => f.id === folderId);
    if (!folder) return;

    const { channelIds } = folder;
    const from = channelIds.indexOf(channelId);
    const to = from + offset;
    if (from === -1 || to < 0 || to >= channelIds.length) return;

    channelIds.splice(from, 1);
    channelIds.splice(to, 0, channelId);
    refreshChannelList(guildId);
}
