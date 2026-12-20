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
import { EmojiStore, Menu } from "@webpack/common";

import { EmojiItem, hasEmoji, settings, toggleEmoji } from "./data";
import { FolderTabs, FolderTabsProps, FolderView, FolderViewProps } from "./FolderView";
import { openFolderModal } from "./modals";

function getPickerEmoji(dataset: DOMStringMap): EmojiItem | null {
    const { id, name } = dataset;
    if (!name) return null;
    if (!id) return { name };

    const emoji = EmojiStore.getCustomEmojiById(id);
    return { id, name: emoji?.name ?? name.replace(/~\d+$/, ""), animated: emoji?.animated ?? false };
}

const expressionPickerMenuPatch: NavContextMenuPatchCallback = (children, { target }: { target?: HTMLElement; }) => {
    if (target?.dataset.type !== "emoji") return;

    const emoji = getPickerEmoji(target.dataset);
    if (!emoji) return;

    const emojiFolders = settings.store.folders.filter(f => f.type === "emoji");

    children.push(
        <Menu.MenuGroup key="vc-expfolders-group">
            <Menu.MenuItem
                id="vc-expfolders-emoji"
                label="Папки"
                leadingAccessory={{ type: "icon", icon: FolderIcon }}
            >
                {emojiFolders.map(folder => (
                    <Menu.MenuItem
                        key={folder.id}
                        id={`vc-expfolders-emoji-${folder.id}`}
                        label={hasEmoji(folder, emoji) ? `Убрать из «${folder.name}»` : `Добавить в «${folder.name}»`}
                        action={() => toggleEmoji(folder, emoji)}
                    />
                ))}
                {emojiFolders.length > 0 && <Menu.MenuSeparator />}
                <Menu.MenuItem
                    id="vc-expfolders-emoji-new"
                    label="Новая папка…"
                    action={() => openFolderModal({ initialType: "emoji", initialEmoji: emoji })}
                />
            </Menu.MenuItem>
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
                // Renders the content of the selected folder next to the built-in tab panels
                {
                    match: /(?<=,)(?=(\i)===\i\.\i\.STICKER&&\i\?\(0,\i\.jsx\)\(\i,\{isLoading:\i,channel:\i,.{0,300}?onSelectGIF:(\i),.{0,600}?onSelectEmoji:(\i),)/g,
                    replace: "$self.renderFolderView({activeView:$1,onSelectGIF:$2,onSelectEmoji:$3}),"
                }
            ]
        }
    ],

    contextMenus: {
        "expression-picker": expressionPickerMenuPatch
    },

    renderFolderTabs: ErrorBoundary.wrap((props: FolderTabsProps) => <FolderTabs {...props} />, { noop: true }),
    renderFolderView: ErrorBoundary.wrap((props: FolderViewProps) => <FolderView {...props} />, { noop: true })
});
