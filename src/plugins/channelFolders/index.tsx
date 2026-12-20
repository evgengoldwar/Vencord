/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import "./styles.css";

import { NavContextMenuPatchCallback } from "@api/ContextMenu";
import ErrorBoundary from "@components/ErrorBoundary";
import { FolderIcon } from "@components/Icons";
import { Devs } from "@utils/constants";
import definePlugin from "@utils/types";
import { Channel, Guild } from "@vencord/discord-types";
import { findByCodeLazy } from "@webpack";
import { Clickable, Menu, Tooltip } from "@webpack/common";
import type { ReactNode } from "react";

import { addChannelToFolder, createFolder, deleteFolder, findFolder, getActiveLayout, removeChannelFromFolder, settings } from "./data";
import { cl, openLayoutModal } from "./LayoutModal";

const createChannelRecordFromServer = findByCodeLazy(".GUILD_TEXT]", "fromServer)");

interface ChannelLike {
    id: string;
    record: Channel;
}

const HeaderButton = ErrorBoundary.wrap(({ guildId }: { guildId: string; }) => {
    const { guilds } = settings.use(["guilds"]);
    const active = guilds[guildId]?.enabled && guilds[guildId].folders.length > 0;

    return (
        <Tooltip text="Папки каналов">
            {props => (
                <Clickable
                    {...props}
                    className={cl("header-button", { "header-button-active": active })}
                    onClick={e => {
                        e.stopPropagation();
                        openLayoutModal(guildId);
                    }}
                >
                    <FolderIcon width={18} height={18} />
                </Clickable>
            )}
        </Tooltip>
    );
}, { noop: true });

const ChannelContextMenu: NavContextMenuPatchCallback = (children, { channel }: { channel?: Channel; }) => {
    if (!channel?.guild_id) return;
    const guildId = channel.guild_id;

    const ownFolder = findFolder(channel.id);
    if (ownFolder) {
        // fake categories can't use any of Discord's options
        children.splice(0, children.length,
            <Menu.MenuGroup key="vc-channel-folders">
                <Menu.MenuItem id="vc-channel-folders-settings" label="Настроить папки…" action={() => openLayoutModal(guildId)} />
                <Menu.MenuItem id="vc-channel-folders-delete" label="Удалить папку" color="danger" action={() => deleteFolder(guildId, channel.id)} />
            </Menu.MenuGroup>
        );
        return;
    }

    if (channel.isCategory() || channel.isThread()) return;

    const folders = settings.store.guilds[guildId]?.folders ?? [];

    children.push(
        <Menu.MenuGroup key="vc-channel-folders">
            <Menu.MenuItem id="vc-channel-folders" label="Папки каналов">
                {folders.map(folder => {
                    const inFolder = folder.channelIds.includes(channel.id);
                    return (
                        <Menu.MenuCheckboxItem
                            key={folder.id}
                            id={`vc-channel-folders-${folder.id}`}
                            label={folder.name || "Без названия"}
                            checked={inFolder}
                            action={() => inFolder
                                ? removeChannelFromFolder(guildId, folder.id, channel.id)
                                : addChannelToFolder(guildId, folder.id, channel.id)
                            }
                        />
                    );
                })}
                {folders.length > 0 && <Menu.MenuSeparator />}
                <Menu.MenuItem
                    id="vc-channel-folders-new"
                    label="Новая папка с этим каналом"
                    action={() => createFolder(guildId, `Папка ${folders.length + 1}`, [channel.id])}
                />
                <Menu.MenuItem id="vc-channel-folders-settings" label="Настроить папки…" action={() => openLayoutModal(guildId)} />
            </Menu.MenuItem>
        </Menu.MenuGroup>
    );
};

const GuildContextMenu: NavContextMenuPatchCallback = (children, { guild }: { guild?: Guild; }) => {
    if (!guild) return;

    children.push(
        <Menu.MenuGroup key="vc-channel-folders">
            <Menu.MenuItem
                id="vc-channel-folders-settings"
                label="Папки каналов…"
                leadingAccessory={{ type: "icon", icon: FolderIcon }}
                action={() => openLayoutModal(guild.id)}
            />
        </Menu.MenuGroup>
    );
};

export default definePlugin({
    name: "ChannelFolders",
    description: "Свои папки каналов на каждом сервере: собери нужные текстовые и голосовые каналы в папки и спрячь всё остальное",
    authors: [Devs.evgengoldwar],
    settings,

    patches: [
        {
            find: "somehow a null got into categories",
            replacement: [
                {
                    // Replace the categories with the user's folders before Discord builds the list
                    match: /(?<=:(\i)\.push\(\i\)\}\})(?=for\(let (\i) in this\.categories=\{\},(\i)\)this\.categories\[\2\]=new \i\(this,(\i)\[\2\])/,
                    replace: "$self.applyChannelLayout(this.id,$4,$3,$1);"
                },
                {
                    match: /getCategory\((\i)\)\{(?=return null!=\1\.parent_id)/,
                    replace: "$&let vcCategory=this.categories[$self.getFolderIdForChannel(this.id,$1.id)];if(vcCategory!=null)return vcCategory;"
                },
                {
                    match: /(this\.rows=\[this\.channelNoticeSection,.{0,200}?\]\.map\()(\i)=>\2\.getRows\(\)\)/,
                    replace: "$1$2=>$self.getSectionRows(this,$2))"
                },
                {
                    // Collapsed folders always hide every channel, even unread or selected ones
                    match: /computeState\(\i\)\{(?=let\{selectedChannel:\i,selectedVoiceChannelId:\i,activeJoinedRelevantThreads:\i,activeJoinedUnreadThreads:)/,
                    replace: "$&if($self.isCollapsedFolderChannel(this))return{renderLevel:3,threadIds:[]};"
                },
                // Channels in folders are always shown, even if they are favorited, not opted in or muted
                {
                    match: /if\((?=\i\(\i,this\.record\)\)return\{renderLevel:1)/,
                    replace: "$&!$self.isFolderChannel(this)&&"
                },
                {
                    match: /!(\i)\.optInEnabled\|\|\1\.optedInChannels\.has\(this\.id\)/,
                    replace: "!$1.optInEnabled||$self.isFolderChannel(this)||$1.optedInChannels.has(this.id)"
                },
                {
                    match: /(\i)\.hideMutedChannels&&\1\.mutedChannelIds\.has\(this\.id\)\?\{renderLevel:2/,
                    replace: "!$self.isFolderChannel(this)&&$&"
                },
                {
                    match: /(sortBy\()(\i)=>\{let\{record:(\i)\}=\2;return \3\.isGuildVocal\(\)\?\3\.position\+1e4:\3\.position\}/,
                    replace: "$1$2=>$self.getChannelSortKey(this,$2.record)"
                }
            ]
        },
        {
            find: 'displayName="ChannelListStore"',
            replacement: [
                {
                    match: /BULK_CLEAR_RECENTS:(\i),/,
                    replace: "$&VC_CHANNEL_FOLDERS_UPDATE:$1,"
                },
                {
                    // Collapsing a fake category would otherwise clear the whole store since the channel doesn't exist
                    match: /(let\{id:(\i)\}=\i,(\i)=\i\.\i\.getChannel\(\2\);return null==\3\?\i\.clearGuildId\()\2\)/,
                    replace: "$1$self.getGuildIdForFolder($2)??$2)"
                }
            ]
        },
        {
            find: "renderGuildHeaderDropdownButton=",
            replacement: {
                match: /(renderGuildHeaderDropdownButton=\i=>\{let \i=.{0,80}?;return)(\(0,\i\.jsxs?\)\(\i,\{ref:this\.guildHeaderDropdownButtonRef.{0,60}?\}\))/,
                replace: "$1 $self.renderHeaderButton(this.props.guild,$2)"
            }
        }
    ],

    contextMenus: {
        "channel-context": ChannelContextMenu,
        "guild-context": GuildContextMenu,
        "guild-header-popout": GuildContextMenu
    },

    applyChannelLayout(guildId: string, categoryRecords: Record<string, Channel>, channelsByCategory: Record<string, Channel[]>, noParentChannels: Channel[]) {
        const layout = getActiveLayout(guildId);
        if (!layout) return;

        try {
            const channels = new Map<string, Channel>();
            for (const list of Object.values(channelsByCategory))
                for (const channel of list) channels.set(channel.id, channel);
            for (const channel of noParentChannels) channels.set(channel.id, channel);

            const used = new Set<string>();
            const folderCategories: Record<string, Channel> = {};
            const folderChannels: Record<string, Channel[]> = {};

            layout.folders.forEach((folder, i) => {
                folderCategories[folder.id] = createChannelRecordFromServer({
                    id: folder.id,
                    type: 4,
                    name: folder.name || "Без названия",
                    guild_id: guildId,
                    position: -1000 + i,
                    permission_overwrites: []
                });
                folderChannels[folder.id] = folder.channelIds.flatMap(id => {
                    const channel = channels.get(id);
                    if (!channel) return [];
                    used.add(id);
                    return [channel];
                });
            });

            if (layout.hideOtherChannels) {
                for (const id in channelsByCategory) delete channelsByCategory[id];
                for (const id in categoryRecords) delete categoryRecords[id];
                noParentChannels.length = 0;
            } else {
                for (const id in channelsByCategory)
                    channelsByCategory[id] = channelsByCategory[id].filter(c => !used.has(c.id));

                const rest = noParentChannels.filter(c => !used.has(c.id));
                noParentChannels.splice(0, noParentChannels.length, ...rest);
            }

            Object.assign(categoryRecords, folderCategories);
            Object.assign(channelsByCategory, folderChannels);
        } catch (e) {
            console.error("[ChannelFolders] Failed to apply layout", e);
        }
    },

    getFolderIdForChannel(guildId: string, channelId: string) {
        return getActiveLayout(guildId)?.folders.find(f => f.channelIds.includes(channelId))?.id;
    },

    getSectionRows(model: Record<"id" | "guildActionSection" | "favoritesCategory" | "recentsCategory" | "voiceChannelsCategory", any>, section: { getRows(): unknown[]; }) {
        const layout = getActiveLayout(model.id);
        if (!layout) return section.getRows();

        const hidden = [
            ...(layout.hideServerItems ? [model.guildActionSection, model.favoritesCategory, model.recentsCategory] : []),
            // active voice channels list of servers with channel opt-in, it shows channels outside of the folders
            ...(layout.hideOtherChannels ? [model.voiceChannelsCategory] : [])
        ];
        if (hidden.includes(section)) return [];

        return section.getRows();
    },

    getChannelSortKey(category: ChannelLike, record: Channel) {
        const folder = findFolder(category.id)?.folder;
        if (folder) return folder.channelIds.indexOf(record.id);

        return record.isGuildVocal() ? record.position + 1e4 : record.position;
    },

    isFolderChannel(channel: { category: { id?: string; }; }) {
        return channel.category.id != null && findFolder(channel.category.id) != null;
    },

    isCollapsedFolderChannel(channel: { category: { id?: string; isCollapsed: boolean; }; }) {
        return channel.category.isCollapsed && this.isFolderChannel(channel);
    },

    getGuildIdForFolder(id: string) {
        return findFolder(id)?.guildId;
    },

    renderHeaderButton(guild: Guild | undefined, chevron: ReactNode) {
        if (!guild) return chevron;

        return (
            <div className={cl("header-children")}>
                <HeaderButton guildId={guild.id} />
                {chevron}
            </div>
        );
    }
});
