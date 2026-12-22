/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import "./styles.css";

import { NavContextMenuPatchCallback } from "@api/ContextMenu";
import ErrorBoundary from "@components/ErrorBoundary";
import { FolderIcon } from "@components/Icons";
import { debounce } from "@shared/debounce";
import { Devs } from "@utils/constants";
import definePlugin from "@utils/types";
import { EmojiStore, Menu } from "@webpack/common";
import type { ReactElement } from "react";

import { EmojiItem, Folder, hasEmoji, settings, toggleEmoji } from "./data";
import { FolderTabs, FolderTabsProps, FolderView, FolderViewProps } from "./FolderView";
import { getCachedGifSrc, syncGifCache } from "./gifCache";
import { openFolderModal } from "./modals";
import { ReactionFolders, ReactionFoldersProps } from "./ReactionFolders";

function getPickerEmoji(dataset: DOMStringMap): EmojiItem | null {
    const { id, name } = dataset;
    if (!name) return null;
    if (!id) return { name };

    const emoji = EmojiStore.getCustomEmojiById(id);
    return { id, name: emoji?.name ?? name.replace(/~\d+$/, ""), animated: emoji?.animated ?? false };
}

// FrecencyUserSettings, which contains favorite gifs
const FRECENCY_SETTINGS_TYPE = 2;

const isCompactFavorites = (resultType: string) => settings.store.compactGifs && resultType === "Favorites";

const debouncedSyncGifCache = debounce(syncGifCache, 2000);

function renderEmojiFoldersItem(id: string, label: string, folders: Folder[], emoji: EmojiItem, forReactions: boolean) {
    return (
        <Menu.MenuItem id={id} label={label} leadingAccessory={{ type: "icon", icon: FolderIcon }}>
            {folders.map(folder => (
                <Menu.MenuItem
                    key={folder.id}
                    id={`${id}-${folder.id}`}
                    label={hasEmoji(folder, emoji) ? `Убрать из «${folder.name}»` : `Добавить в «${folder.name}»`}
                    action={() => toggleEmoji(folder, emoji)}
                />
            ))}
            {folders.length > 0 && <Menu.MenuSeparator />}
            <Menu.MenuItem
                id={`${id}-new`}
                label="Новая папка…"
                action={() => openFolderModal({ initialType: "emoji", initialEmoji: emoji, forReactions })}
            />
        </Menu.MenuItem>
    );
}

const expressionPickerMenuPatch: NavContextMenuPatchCallback = (children, { target }: { target?: HTMLElement; }) => {
    if (target?.dataset.type !== "emoji") return;

    const emoji = getPickerEmoji(target.dataset);
    if (!emoji) return;

    const { folders, reactionFolders, syncReactionFolders } = settings.store;

    children.push(
        <Menu.MenuGroup key="vc-expfolders-group">
            {renderEmojiFoldersItem("vc-expfolders-emoji", "Папки", folders.filter(f => f.type === "emoji"), emoji, false)}
            {!syncReactionFolders && renderEmojiFoldersItem("vc-expfolders-reaction", "Папки реакций", reactionFolders, emoji, true)}
        </Menu.MenuGroup>
    );
};

export default definePlugin({
    name: "ExpressionFolders",
    description: "Добавляет в окно гифок и эмодзи свои вкладки-папки, куда можно складывать выбранные гифки или эмодзи",
    tags: ["Emotes", "Organisation"],
    authors: [Devs.evgengoldwar],
    settings,

    patches: [
        {
            find: 'analyticsSource:"expression-picker"',
            replacement: [
                // Adds folder tabs after the built-in tabs. Matches both the old and the new picker layout
                {
                    match: /\(0,\i\.jsx\)\((\i),\{id:\i\.\i,"aria-controls":\i\.\i,"aria-selected":(\i)===\i\.\i\.SOUNDBOARD,[^}]{0,200}\}\)(?=\])/g,
                    replace: "$&,$self.renderFolderTabs({TabComponent:$1,activeView:$2})"
                },
                // Hides the stickers tab
                {
                    match: /(\i)(?=\?\(0,\i\.jsx\)\(\i,\{id:\i\.\i,"aria-controls":\i\.\i,"aria-selected":\i===\i\.\i\.STICKER)/g,
                    replace: "$self.shouldShowStickerTab()&&$1"
                },
                // Renders the content of the selected folder next to the built-in tab panels
                {
                    match: /(?<=,)(?=(\i)===\i\.\i\.STICKER&&\i\?\(0,\i\.jsx\)\(\i,\{isLoading:\i,channel:\i,.{0,300}?onSelectGIF:(\i),.{0,600}?onSelectEmoji:(\i),)/g,
                    replace: "$self.renderFolderView({activeView:$1,onSelectGIF:$2,onSelectEmoji:$3}),"
                }
            ]
        },
        // Adds folders to the reaction picker, above the emoji list. Discord ships two versions of the emoji picker
        {
            find: '"emoji-picker-categories"',
            all: true,
            replacement: {
                match: /(?<=\.Fragment,\{children:\[\i\?\i:null,)(?=\(0,\i\.jsxs\)\("div",\{className:\i\.\i,ref:\i,children:\[.{0,2000}?onEmojiSelect:(\i),)/,
                replace: "$self.renderReactionFolders({pickerProps:arguments[0],onSelect:$1}),"
            }
        },
        // Removes hidden buttons (gift, stickers, apps) from the chat input bar
        {
            find: '"appLauncher")',
            replacement: {
                match: /0===(\i)\.length(?=.{0,25}?\(0,\i\.jsxs?\)\(.{0,75}?children:\1)/,
                replace: "($self.filterChatButtons($1),$&)"
            }
        },
        {
            find: '"GIFPickerContextMenu"',
            replacement: [
                // Plays cached files in the gif picker (favorites, search results) instead of downloading them again
                {
                    match: /(\.oncanplay=this\.handleCanPlay,\i\.src=)(\i)/,
                    replace: "$1$self.getCachedGifSrc($2)"
                },
                {
                    match: /(this\._image\.src=\i\()(\i\.src)\)/,
                    replace: "$1$self.getCachedGifSrc($2))"
                },
                {
                    match: /(renderGIF\(\)\{let\{src:(\i).{0,100}?src:\i\()\2\)/,
                    replace: "$1$self.getCachedGifSrc($2))"
                },
                // Uniform grid for favorites: fixed column count and square items
                {
                    match: /(ref:this\._masonryRef,.{0,80}?columns:)(\i)/,
                    replace: "$1$self.getGifColumns($2,this.props.resultType)"
                },
                {
                    match: /(getItemHeight=\(\i,\i,(\i)\)=>\{.{0,120}?return null==(\i)\?0:)\2\*\(\3\.height\/\3\.width\)/,
                    replace: "$1$self.getGifItemHeight($2,$3,this.props.resultType)"
                },
                // Crops gifs to fill square items instead of stretching them
                {
                    match: /(innerRef:\i=>\{this\.ref=\i\},className:)(\i\.\i)/,
                    replace: "$1$self.getGifItemClass($2)"
                }
            ]
        }
    ],

    flux: {
        USER_SETTINGS_PROTO_UPDATE({ settings }: { settings: { type: number; }; }) {
            if (settings.type === FRECENCY_SETTINGS_TYPE) debouncedSyncGifCache();
        }
    },

    contextMenus: {
        "expression-picker": expressionPickerMenuPatch
    },

    start() {
        // wait for Discord to finish loading before downloading anything
        setTimeout(syncGifCache, 10_000);
    },

    getCachedGifSrc,

    shouldShowStickerTab: () => !settings.store.hideStickerTab,

    filterChatButtons(buttons: ReactElement[]) {
        const { hideGiftButton, hideStickerButton, hideAppsButton } = settings.store;
        const hidden = new Set<unknown>();
        if (hideGiftButton) hidden.add("gift");
        if (hideStickerButton) hidden.add("sticker");
        if (hideAppsButton) hidden.add("appLauncher");

        for (let i = buttons.length - 1; i >= 0; i--)
            if (hidden.has(buttons[i]?.key)) buttons.splice(i, 1);
    },

    getGifColumns(columns: number, resultType: string) {
        return isCompactFavorites(resultType) ? settings.store.compactGifColumns : columns;
    },

    getGifItemHeight(width: number, gif: { width: number; height: number; }, resultType: string) {
        return isCompactFavorites(resultType) ? width : width * (gif.height / gif.width);
    },

    getGifItemClass(className: string) {
        return settings.store.compactGifs ? `${className} vc-expfolders-cover` : className;
    },

    renderFolderTabs: ErrorBoundary.wrap((props: FolderTabsProps) => <FolderTabs {...props} />, { noop: true }),
    renderFolderView: ErrorBoundary.wrap((props: FolderViewProps) => <FolderView {...props} />, { noop: true }),
    renderReactionFolders: ErrorBoundary.wrap((props: ReactionFoldersProps) => <ReactionFolders {...props} />, { noop: true })
});
