/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { PlusIcon } from "@components/Icons";
import { Text } from "@components/Text";
import { Channel } from "@vencord/discord-types";
import { EmojiIntention } from "@vencord/discord-types/enums";
import { findByPropsLazy } from "@webpack";
import { Clickable, ExpressionPickerStore, Tooltip, useEffect, useRef, useState } from "@webpack/common";
import type { MouseEvent } from "react";

import { EmojiItem, Folder, settings, toggleEmoji } from "./data";
import { getEmoji, getEmojiUrl, openFolderMenu, openItemMenu } from "./FolderView";
import { cl, openFolderModal } from "./modals";

const EmojiAvailability = findByPropsLazy("getEmojiUnavailableReason", "isCustomEmoji");

const enum EmojiUnavailableReason {
    PREMIUM_LOCKED = 2,
    ROLE_SUBSCRIPTION_LOCKED = 4
}

export interface ReactionFoldersProps {
    pickerProps: {
        pickerIntention: EmojiIntention;
        hasTabWrapper?: boolean;
        channel?: Channel | null;
    };
    onSelect(descriptor: any, options: { isFinalSelection: boolean; toggleFavorite: boolean; }): void;
}

interface ReactionGridProps {
    folder: Folder;
    channel?: Channel | null;
    onSelect: ReactionFoldersProps["onSelect"];
    closeFolder(): void;
}

function ReactionGrid({ folder, channel, onSelect, closeFolder }: ReactionGridProps) {
    const select = (item: EmojiItem, index: number, e: MouseEvent) => {
        const emoji = getEmoji(item);
        if (!emoji) return;

        const reason = EmojiAvailability.getEmojiUnavailableReason({ emoji, channel, intention: EmojiIntention.REACTION });
        // Discord shows its upsell inside of the emoji list, which is hidden while a folder is open
        if (reason === EmojiUnavailableReason.PREMIUM_LOCKED || reason === EmojiUnavailableReason.ROLE_SUBSCRIPTION_LOCKED) closeFolder();

        onSelect(
            { type: 0, emoji, isDisabled: reason != null, rowIndex: 0, columnIndex: index, visibleRowIndex: 0 },
            { isFinalSelection: !e.shiftKey, toggleFavorite: false }
        );
    };

    return (
        <div className={cl("emoji-grid")}>
            {folder.emojis.map((item, index) => {
                const emoji = getEmoji(item);
                const isAvailable = emoji != null
                    && EmojiAvailability.getEmojiUnavailableReason({ emoji, channel, intention: EmojiIntention.REACTION }) == null;

                return (
                    <Tooltip key={item.id ?? item.name} text={`:${item.name}:`}>
                        {tooltipProps => (
                            <Clickable
                                {...tooltipProps}
                                className={cl("emoji", { "emoji-unavailable": !isAvailable })}
                                onClick={e => select(item, index, e)}
                                onContextMenu={e => openItemMenu(e, () => toggleEmoji(folder, item))}
                            >
                                <img src={getEmojiUrl(item)} alt={item.name} loading="lazy" />
                            </Clickable>
                        )}
                    </Tooltip>
                );
            })}
        </div>
    );
}

export function ReactionFolders({ pickerProps, onSelect }: ReactionFoldersProps) {
    const store = settings.use(["folders", "reactionFolders", "syncReactionFolders"]);
    const searchQuery = ExpressionPickerStore.useExpressionPickerStore(s => s.searchQuery);
    const [activeId, setActiveId] = useState<string | null>(null);
    const tabsRef = useRef<HTMLDivElement>(null);

    const isReactionPicker = pickerProps?.pickerIntention === EmojiIntention.REACTION && !pickerProps.hasTabWrapper;
    const isVisible = isReactionPicker && !searchQuery;

    const folders = store.syncReactionFolders ? store.folders.filter(f => f.type === "emoji") : store.reactionFolders;
    const folder = folders.find(f => f.id === activeId);
    const isFolderOpen = isVisible && folder != null;

    // clicking a category in Discord's sidebar scrolls the emoji list, so it has to be visible again
    useEffect(() => {
        const sidebar = tabsRef.current?.parentElement?.nextElementSibling;
        if (!isFolderOpen || !sidebar) return;

        const closeFolder = () => setActiveId(null);
        sidebar.addEventListener("click", closeFolder);
        return () => sidebar.removeEventListener("click", closeFolder);
    }, [isFolderOpen]);

    if (!isVisible) return null;

    return (
        <>
            <div className={cl("reaction-tabs")} role="tablist" ref={tabsRef}>
                <Clickable
                    className={cl("reaction-tab", { "reaction-tab-active": !folder })}
                    role="tab"
                    aria-selected={!folder}
                    onClick={() => setActiveId(null)}
                >
                    Все
                </Clickable>
                {folders.map(f => (
                    <Clickable
                        key={f.id}
                        className={cl("reaction-tab", { "reaction-tab-active": f.id === folder?.id })}
                        role="tab"
                        aria-selected={f.id === folder?.id}
                        onClick={() => setActiveId(f.id)}
                        onContextMenu={e => openFolderMenu(e, f, folders)}
                    >
                        {f.name}
                    </Clickable>
                ))}
                <Tooltip text="Новая папка">
                    {tooltipProps => (
                        <Clickable
                            {...tooltipProps}
                            className={cl("add-tab")}
                            onClick={() => openFolderModal({ initialType: "emoji", forReactions: true })}
                        >
                            <PlusIcon width={18} height={18} />
                        </Clickable>
                    )}
                </Tooltip>
            </div>
            {folder && (
                <div className={cl("reaction-view")} role="tabpanel">
                    {folder.emojis.length
                        ? <ReactionGrid folder={folder} channel={pickerProps.channel} onSelect={onSelect} closeFolder={() => setActiveId(null)} />
                        : (
                            <div className={cl("empty")}>
                                <Text size="md" weight="medium">Папка пустая</Text>
                                <Text size="sm" className={cl("muted")}>
                                    Открой «Все», нажми правой кнопкой на эмодзи и выбери «{store.syncReactionFolders ? "Папки" : "Папки реакций"}».
                                </Text>
                            </div>
                        )
                    }
                </div>
            )}
        </>
    );
}
