/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { DeleteIcon, PencilIcon, PlusIcon } from "@components/Icons";
import { Text } from "@components/Text";
import { insertTextIntoChatInputBox } from "@utils/discord";
import { findByPropsLazy } from "@webpack";
import { Clickable, ContextMenuApi, EmojiStore, ExpressionPickerStore, IconUtils, Menu, Tooltip, useEffect } from "@webpack/common";
import type { ComponentType, MouseEvent, ReactNode } from "react";

import { EmojiItem, Folder, getFolderIdFromView, getFolderView, MAX_GIF_COLUMNS, MIN_GIF_COLUMNS, moveFolder, removeGif, settings, toggleEmoji } from "./data";
import { GifPreview } from "./GifPreview";
import { cl, confirmDeleteFolder, openFolderModal, openGifSelectModal } from "./modals";

const EmojiUtils = findByPropsLazy("getByName", "convertNameToSurrogate");

interface TabProps {
    id: string;
    "aria-selected": boolean;
    isActive: boolean;
    viewType: string;
    activeViewType: string;
    onContextMenu(e: MouseEvent): void;
    children: ReactNode;
}

export interface FolderTabsProps {
    TabComponent: ComponentType<TabProps>;
    activeView: string;
}

export interface FolderViewProps {
    activeView: string;
    onSelectGIF?(gif: any, event: MouseEvent): void;
    onSelectEmoji?(data: { emoji: any; willClose: boolean; }): void;
}

export function openFolderMenu(e: MouseEvent, folder: Folder, visibleFolders: Folder[]) {
    ContextMenuApi.openContextMenu(e, () => (
        <Menu.Menu navId="vc-expfolders-folder" onClose={ContextMenuApi.closeContextMenu} aria-label="Папка">
            {folder.type === "gif" && (
                <Menu.MenuItem
                    id="vc-expfolders-pick-gifs"
                    label="Выбрать гифки из избранного"
                    leadingAccessory={{ type: "icon", icon: PlusIcon }}
                    action={() => openGifSelectModal(folder)}
                />
            )}
            <Menu.MenuItem
                id="vc-expfolders-rename"
                label="Переименовать"
                leadingAccessory={{ type: "icon", icon: PencilIcon }}
                action={() => openFolderModal({ folder })}
            />
            <Menu.MenuItem id="vc-expfolders-move-left" label="Сдвинуть влево" action={() => moveFolder(folder, -1, visibleFolders)} />
            <Menu.MenuItem id="vc-expfolders-move-right" label="Сдвинуть вправо" action={() => moveFolder(folder, 1, visibleFolders)} />
            <Menu.MenuSeparator />
            <Menu.MenuItem
                id="vc-expfolders-delete"
                label="Удалить папку"
                color="danger"
                leadingAccessory={{ type: "icon", icon: DeleteIcon }}
                action={() => confirmDeleteFolder(folder)}
            />
        </Menu.Menu>
    ));
}

export function openItemMenu(e: MouseEvent, onRemove: () => void) {
    ContextMenuApi.openContextMenu(e, () => (
        <Menu.Menu navId="vc-expfolders-item" onClose={ContextMenuApi.closeContextMenu} aria-label="Элемент папки">
            <Menu.MenuItem
                id="vc-expfolders-remove-item"
                label="Убрать из папки"
                color="danger"
                leadingAccessory={{ type: "icon", icon: DeleteIcon }}
                action={onRemove}
            />
        </Menu.Menu>
    ));
}

export function FolderTabs({ TabComponent, activeView }: FolderTabsProps) {
    const { folders } = settings.use(["folders"]);

    return (
        <>
            {folders.map(folder => {
                const view = getFolderView(folder.id);
                const isActive = activeView === view;

                return (
                    <TabComponent
                        key={folder.id}
                        id={`vc-expfolders-tab-${folder.id}`}
                        aria-selected={isActive}
                        isActive={isActive}
                        viewType={view}
                        activeViewType={activeView}
                        onContextMenu={e => openFolderMenu(e, folder, folders)}
                    >
                        {folder.name}
                    </TabComponent>
                );
            })}
            <Tooltip text="Новая папка">
                {tooltipProps => (
                    <Clickable {...tooltipProps} className={cl("add-tab")} onClick={() => openFolderModal()}>
                        <PlusIcon width={18} height={18} />
                    </Clickable>
                )}
            </Tooltip>
        </>
    );
}

export function getEmoji(item: EmojiItem) {
    if (item.id) return EmojiStore.getCustomEmojiById(item.id);
    return EmojiUtils.getByName(item.name) ?? EmojiUtils.getByName(item.name.split("::")[0]);
}

export function getEmojiUrl(item: EmojiItem) {
    if (item.id) return IconUtils.getEmojiURL({ id: item.id, animated: !!item.animated, size: 48 });
    return getEmoji(item)?.url;
}

function EmojiGrid({ folder, onSelectEmoji }: { folder: Folder; onSelectEmoji: FolderViewProps["onSelectEmoji"]; }) {
    const select = (item: EmojiItem, e: MouseEvent) => {
        const emoji = getEmoji(item);
        if (emoji && onSelectEmoji) {
            onSelectEmoji({ emoji, willClose: !e.shiftKey });
            return;
        }

        // emoji from a server you're no longer in
        insertTextIntoChatInputBox(item.id ? `<${item.animated ? "a" : ""}:${item.name}:${item.id}> ` : `:${item.name}: `);
    };

    return (
        <div className={cl("emoji-grid")}>
            {folder.emojis.map(item => (
                <Tooltip key={item.id ?? item.name} text={`:${item.name}:`}>
                    {tooltipProps => (
                        <Clickable
                            {...tooltipProps}
                            className={cl("emoji")}
                            onClick={e => select(item, e)}
                            onContextMenu={e => openItemMenu(e, () => toggleEmoji(folder, item))}
                        >
                            <img src={getEmojiUrl(item)} alt={item.name} loading="lazy" />
                        </Clickable>
                    )}
                </Tooltip>
            ))}
        </div>
    );
}

function GifGrid({ folder, onSelectGIF }: { folder: Folder; onSelectGIF: FolderViewProps["onSelectGIF"]; }) {
    const { compactGifs, compactGifColumns } = settings.use(["compactGifs", "compactGifColumns"]);

    return (
        <div
            className={cl(compactGifs ? "gif-grid-compact" : "gif-grid")}
            style={compactGifs ? { gridTemplateColumns: `repeat(${compactGifColumns}, 1fr)` } : undefined}
        >
            {folder.gifs.map(gif => (
                <Clickable
                    key={gif.url}
                    className={cl("gif")}
                    onClick={e => onSelectGIF?.({ ...gif }, e)}
                    onContextMenu={e => openItemMenu(e, () => removeGif(folder, gif))}
                >
                    <GifPreview gif={gif} square={compactGifs} />
                </Clickable>
            ))}
        </div>
    );
}

function GifLayoutControls() {
    const { compactGifs, compactGifColumns } = settings.use(["compactGifs", "compactGifColumns"]);

    const changeColumns = (offset: number) => {
        settings.store.compactGifColumns = Math.min(MAX_GIF_COLUMNS, Math.max(MIN_GIF_COLUMNS, compactGifColumns + offset));
    };

    return (
        <>
            {compactGifs && (
                <div className={cl("columns")}>
                    <Clickable className={cl("header-button")} onClick={() => changeColumns(-1)}>−</Clickable>
                    <Text tag="span" size="sm" weight="medium" defaultColor={false}>{compactGifColumns} в ряд</Text>
                    <Clickable className={cl("header-button")} onClick={() => changeColumns(1)}>+</Clickable>
                </div>
            )}
            <Clickable
                className={cl("header-button", { "header-button-active": compactGifs })}
                onClick={() => settings.store.compactGifs = !compactGifs}
            >
                <Text tag="span" size="sm" weight="medium" defaultColor={false}>Ровная сетка</Text>
            </Clickable>
        </>
    );
}

function EmptyFolder({ folder }: { folder: Folder; }) {
    return (
        <div className={cl("empty")}>
            <Text size="md" weight="medium">Папка пустая</Text>
            <Text size="sm" className={cl("muted")}>
                {folder.type === "gif"
                    ? "Нажми «Добавить гифки» и выбери гифки из избранного."
                    : "Открой вкладку «Эмодзи», нажми правой кнопкой на эмодзи и выбери «Папки»."}
            </Text>
        </div>
    );
}

export function FolderView({ activeView, onSelectGIF, onSelectEmoji }: FolderViewProps) {
    const { folders } = settings.use(["folders"]);
    const folderId = getFolderIdFromView(activeView);
    const folder = folders.find(f => f.id === folderId);

    // the picker remembers the last opened view, which may be a deleted folder
    useEffect(() => {
        if (folderId && !folder) ExpressionPickerStore.setExpressionPickerView("emoji");
    }, [folderId, folder]);

    if (!folder) return null;

    const isEmpty = folder.type === "gif" ? !folder.gifs.length : !folder.emojis.length;

    return (
        <div className={cl("view")} role="tabpanel">
            <div className={cl("header")}>
                <Text size="md" weight="semibold">{folder.name}</Text>
                {folder.type === "gif" && (
                    <div className={cl("header-actions")}>
                        <GifLayoutControls />
                        <Clickable className={cl("header-button")} onClick={() => openGifSelectModal(folder)}>
                            <PlusIcon width={16} height={16} />
                            <Text tag="span" size="sm" weight="medium" defaultColor={false}>Добавить гифки</Text>
                        </Clickable>
                    </div>
                )}
            </div>
            <div className={cl("scroller")}>
                {isEmpty
                    ? <EmptyFolder folder={folder} />
                    : folder.type === "gif"
                        ? <GifGrid folder={folder} onSelectGIF={onSelectGIF} />
                        : <EmojiGrid folder={folder} onSelectEmoji={onSelectEmoji} />
                }
            </div>
        </div>
    );
}
