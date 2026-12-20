/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { Button } from "@components/Button";
import { FormSwitch } from "@components/FormSwitch";
import { Heading } from "@components/Heading";
import { DeleteIcon } from "@components/Icons";
import { Paragraph } from "@components/Paragraph";
import { classNameFactory } from "@utils/css";
import { Channel, RenderModalProps } from "@vencord/discord-types";
import { ChannelType } from "@vencord/discord-types/enums";
import { Clickable, GuildChannelStore, GuildStore, Modal, openModal, SearchableSelect, TextInput, Tooltip, useMemo } from "@webpack/common";
import type { ReactNode } from "react";

import { addChannelToFolder, ChannelFolder, createFolder, deleteFolder, getLayout, GuildLayout, moveChannelInFolder, moveFolder, refreshChannelList, removeChannelFromFolder, settings } from "./data";

export const cl = classNameFactory("vc-channelfolders-");

function getChannelPrefix(channel: Channel) {
    return channel.isGuildVocal() ? "🔊" : channel.type === ChannelType.GUILD_FORUM ? "💬" : "#";
}

// Channels of a guild in the same order as Discord's channel list
function useGuildChannels(guildId: string) {
    return useMemo(() => {
        const store = GuildChannelStore.getChannels(guildId);
        const categories = new Map(store[ChannelType.GUILD_CATEGORY].map(({ channel }) => [channel.id, channel]));
        const channels = [...store.SELECTABLE, ...store.VOCAL].map(c => c.channel as Channel);

        const sortKey = (c: Channel) =>
            (categories.get(c.parent_id)?.position ?? -1) * 1e6 + (c.isGuildVocal() ? 1e4 : 0) + c.position;

        return channels
            .filter(c => !c.isThread())
            .sort((a, b) => sortKey(a) - sortKey(b))
            .map(channel => ({ channel, category: categories.get(channel.parent_id)?.name }));
    }, [guildId]);
}

function IconButton({ text, onClick, children, disabled }: { text: string; onClick(): void; children: ReactNode; disabled?: boolean; }) {
    return (
        <Tooltip text={text}>
            {props => (
                <Clickable {...props} className={cl("icon-button", { "icon-button-disabled": disabled })} onClick={disabled ? undefined : onClick}>
                    {children}
                </Clickable>
            )}
        </Tooltip>
    );
}

interface FolderCardProps {
    guildId: string;
    folder: ChannelFolder;
    index: number;
    folderCount: number;
    channels: ReturnType<typeof useGuildChannels>;
}

function FolderCard({ guildId, folder, index, folderCount, channels }: FolderCardProps) {
    const byId = new Map(channels.map(c => [c.channel.id, c.channel]));
    const options = channels
        .filter(({ channel }) => !folder.channelIds.includes(channel.id))
        .map(({ channel, category }) => ({
            value: channel.id,
            label: `${getChannelPrefix(channel)} ${channel.name}${category ? ` — ${category}` : ""}`
        }));

    return (
        <div className={cl("folder")}>
            <div className={cl("folder-header")}>
                <TextInput
                    value={folder.name}
                    placeholder="Название папки"
                    onChange={name => {
                        folder.name = name;
                        refreshChannelList(guildId);
                    }}
                />
                <IconButton text="Выше" disabled={index === 0} onClick={() => moveFolder(guildId, folder.id, -1)}>▲</IconButton>
                <IconButton text="Ниже" disabled={index === folderCount - 1} onClick={() => moveFolder(guildId, folder.id, 1)}>▼</IconButton>
                <IconButton text="Удалить папку" onClick={() => deleteFolder(guildId, folder.id)}>
                    <DeleteIcon width={18} height={18} />
                </IconButton>
            </div>

            {folder.channelIds.length === 0 && <Paragraph className={cl("muted")}>В папке пока нет каналов</Paragraph>}

            {folder.channelIds.map((channelId, i) => {
                const channel = byId.get(channelId);
                return (
                    <div key={channelId} className={cl("channel")}>
                        <span className={cl("channel-name")}>
                            {channel ? `${getChannelPrefix(channel)} ${channel.name}` : "Удалённый или недоступный канал"}
                        </span>
                        <IconButton text="Выше" disabled={i === 0} onClick={() => moveChannelInFolder(guildId, folder.id, channelId, -1)}>▲</IconButton>
                        <IconButton text="Ниже" disabled={i === folder.channelIds.length - 1} onClick={() => moveChannelInFolder(guildId, folder.id, channelId, 1)}>▼</IconButton>
                        <IconButton text="Убрать из папки" onClick={() => removeChannelFromFolder(guildId, folder.id, channelId)}>✕</IconButton>
                    </div>
                );
            })}

            <SearchableSelect
                placeholder="Добавить канал…"
                options={options}
                value={undefined}
                closeOnSelect
                onChange={channelId => channelId && addChannelToFolder(guildId, folder.id, channelId)}
            />
        </div>
    );
}

function LayoutModal({ modalProps, guildId }: { modalProps: RenderModalProps; guildId: string; }) {
    const { guilds } = settings.use(["guilds"]);
    const layout = guilds[guildId];
    const channels = useGuildChannels(guildId);

    const setOption = (key: keyof Omit<GuildLayout, "folders">, value: boolean) => {
        layout[key] = value;
        refreshChannelList(guildId);
    };

    return (
        <Modal
            {...modalProps}
            size="md"
            title={`Папки каналов — ${GuildStore.getGuild(guildId)?.name ?? "сервер"}`}
            subtitle="Настройки сохраняются отдельно для каждого сервера"
        >
            <div className={cl("content")}>
                <FormSwitch
                    title="Включить свои папки на этом сервере"
                    value={layout.enabled}
                    onChange={v => setOption("enabled", v)}
                />
                <FormSwitch
                    title="Скрыть каналы, которых нет в моих папках"
                    description="Останутся только твои папки, включая голосовые каналы. Список активных голосовых каналов тоже скрывается"
                    value={layout.hideOtherChannels}
                    onChange={v => setOption("hideOtherChannels", v)}
                />
                <FormSwitch
                    title="Скрыть верхние пункты"
                    description="Полоса бустов, «Путеводитель по серверу», «Каналы и роли», избранное и рекомендации"
                    value={layout.hideServerItems}
                    onChange={v => setOption("hideServerItems", v)}
                />

                <Heading className={cl("heading")}>Папки</Heading>
                {layout.folders.map((folder, i) => (
                    <FolderCard key={folder.id} guildId={guildId} folder={folder} index={i} folderCount={layout.folders.length} channels={channels} />
                ))}

                <Button variant="secondary" onClick={() => createFolder(guildId, `Папка ${layout.folders.length + 1}`)}>
                    + Новая папка
                </Button>
            </div>
        </Modal>
    );
}

export function openLayoutModal(guildId: string) {
    getLayout(guildId);
    openModal(modalProps => <LayoutModal modalProps={modalProps} guildId={guildId} />);
}
