/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { Button } from "@components/Button";
import { Heading } from "@components/Heading";
import { Margins } from "@components/margins";
import { Paragraph } from "@components/Paragraph";
import { classNameFactory } from "@utils/css";
import { confirmAction } from "@utils/discord";
import { RenderModalProps } from "@vencord/discord-types";
import { Clickable, Modal, openModal, TextInput, UserSettingsActionCreators, useState } from "@webpack/common";

import { createFolder, deleteFolder, EmojiItem, Folder, FolderType, GifItem, toggleEmoji } from "./data";
import { GifPreview } from "./GifPreview";

export const cl = classNameFactory("vc-expfolders-");

interface FolderModalProps {
    modalProps: RenderModalProps;
    folder?: Folder;
    initialType?: FolderType;
    initialEmoji?: EmojiItem;
    forReactions?: boolean;
}

function FolderModal({ modalProps, folder, initialType = "gif", initialEmoji, forReactions }: FolderModalProps) {
    const [name, setName] = useState(folder?.name ?? "");
    const [type, setType] = useState<FolderType>(folder?.type ?? initialType);

    const onSave = () => {
        const trimmed = name.trim();
        if (!trimmed) return;

        modalProps.onClose();

        if (folder) {
            folder.name = trimmed;
            return;
        }

        const created = createFolder(trimmed, type, forReactions);
        if (initialEmoji) toggleEmoji(created, initialEmoji);
        if (type === "gif") openGifSelectModal(created);
    };

    return (
        <Modal
            {...modalProps}
            title={folder ? "Переименовать папку" : "Новая папка"}
            actions={[{
                text: folder ? "Сохранить" : "Создать",
                variant: "primary",
                onClick: onSave,
                disabled: !name.trim()
            }]}
        >
            <form
                className={cl("form")}
                onSubmit={e => {
                    e.preventDefault();
                    onSave();
                }}
            >
                <section>
                    <Heading className={Margins.bottom8}>Название</Heading>
                    <TextInput value={name} onChange={setName} maxLength={32} autoFocus />
                </section>
                {!folder && !initialEmoji && !forReactions && (
                    <section>
                        <Heading className={Margins.bottom8}>Что хранить в папке</Heading>
                        <div className={cl("type-buttons")}>
                            <Button type="button" variant={type === "gif" ? "primary" : "secondary"} onClick={() => setType("gif")}>
                                Гифки
                            </Button>
                            <Button type="button" variant={type === "emoji" ? "primary" : "secondary"} onClick={() => setType("emoji")}>
                                Эмодзи
                            </Button>
                        </div>
                    </section>
                )}
            </form>
        </Modal>
    );
}

function getFavoriteGifs(): GifItem[] {
    const gifs: Record<string, Omit<GifItem, "url"> & { order: number; }> =
        UserSettingsActionCreators.FrecencyUserSettingsActionCreators.getCurrentValue()?.favoriteGifs?.gifs ?? {};

    return Object.entries(gifs)
        .sort(([, a], [, b]) => b.order - a.order)
        .map(([url, { src, width, height, format }]) => ({ url, src, width, height, format }));
}

function GifSelectModal({ modalProps, folder }: { modalProps: RenderModalProps; folder: Folder; }) {
    const [favorites] = useState(getFavoriteGifs);
    const [selected, setSelected] = useState(() => new Set(folder.gifs.map(g => g.url)));

    const toggle = (url: string) => {
        const next = new Set(selected);
        if (!next.delete(url)) next.add(url);
        setSelected(next);
    };

    const onSave = () => {
        // keeps gifs that were added before but are no longer favorited
        const kept = folder.gifs.filter(g => selected.has(g.url));
        const added = favorites.filter(g => selected.has(g.url) && !kept.some(k => k.url === g.url));
        folder.gifs = [...kept, ...added];
        modalProps.onClose();
    };

    return (
        <Modal
            {...modalProps}
            size="lg"
            title={`Гифки в папке «${folder.name}»`}
            subtitle="Выбери гифки из избранного, которые будут в этой папке"
            actions={[{ text: `Сохранить (${selected.size})`, variant: "primary", onClick: onSave }]}
        >
            {favorites.length === 0
                ? <Paragraph>В избранном пока нет гифок. Добавь их звёздочкой в окне гифок.</Paragraph>
                : (
                    <div className={cl("gif-grid")}>
                        {favorites.map(gif => (
                            <Clickable
                                key={gif.url}
                                className={cl("gif", { "gif-selected": selected.has(gif.url) })}
                                onClick={() => toggle(gif.url)}
                            >
                                <GifPreview gif={gif} />
                            </Clickable>
                        ))}
                    </div>
                )
            }
        </Modal>
    );
}

export const openFolderModal = (props: Omit<FolderModalProps, "modalProps"> = {}) =>
    openModal(modalProps => <FolderModal modalProps={modalProps} {...props} />);

export const openGifSelectModal = (folder: Folder) =>
    openModal(modalProps => <GifSelectModal modalProps={modalProps} folder={folder} />);

export async function confirmDeleteFolder(folder: Folder) {
    const confirmed = await confirmAction({
        title: "Удалить папку",
        subtitle: `Папка «${folder.name}» будет удалена. Сами гифки и эмодзи останутся в Discord.`,
        confirmText: "Удалить"
    });

    if (confirmed) deleteFolder(folder);
}
