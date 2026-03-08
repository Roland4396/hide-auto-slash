import { extension_settings, getContext, loadExtensionSettings } from '../../../extensions.js';
import { eventSource, event_types, saveSettingsDebounced } from '../../../../script.js';
import { executeSlashCommandsWithOptions } from '../../../slash-commands.js';

const EXT = 'hide_auto_slash';
const SOURCE = 'hide-auto-slash';

const DEFAULTS = {
    enabled: true,
    // 保留最后 N 条为可见，前面的自动隐藏
    keep_last_n: 40,
    debounce_ms: 800,
    debug: false,
};

let timer = null;
let running = false;
let queued = false;
let lastAppliedKey = '';

function settings() {
    if (!extension_settings[EXT]) {
        extension_settings[EXT] = structuredClone(DEFAULTS);
    }
    return extension_settings[EXT];
}

function log(...args) {
    if (settings().debug) {
        console.log(`[${SOURCE}]`, ...args);
    }
}

function getChatIdentity(ctx) {
    if (ctx?.groupId) return `g:${ctx.groupId}`;
    if (ctx?.characterId !== undefined && ctx?.characterId !== null) return `c:${ctx.characterId}`;
    return 'unknown';
}

function getApplyKey(ctx, chatLength) {
    const s = settings();
    return `${getChatIdentity(ctx)}|len:${chatLength}|keep:${s.keep_last_n}|en:${s.enabled ? 1 : 0}`;
}

async function runOfficialHideUnhide(reason = 'unknown') {
    const s = settings();
    const ctx = getContext();
    const chat = Array.isArray(ctx?.chat) ? ctx.chat : [];

    if (!s.enabled) {
        log(`skip(${reason}): disabled`);
        return;
    }

    if (chat.length === 0) {
        log(`skip(${reason}): empty chat`);
        return;
    }

    const keep = Math.max(0, Number(s.keep_last_n) || 0);
    const key = getApplyKey(ctx, chat.length);

    if (key === lastAppliedKey && reason !== 'force') {
        log(`skip(${reason}): same key`, key);
        return;
    }

    const end = chat.length - 1;
    const hideEnd = chat.length - keep - 1;

    running = true;
    try {
        // 1) 先全量取消隐藏（官方 /unhide）
        await executeSlashCommandsWithOptions(`/unhide 0-${end}`, {
            handleExecutionErrors: true,
            source: SOURCE,
        });

        // 2) 再按规则隐藏前段（官方 /hide）
        if (hideEnd >= 0) {
            await executeSlashCommandsWithOptions(`/hide 0-${hideEnd}`, {
                handleExecutionErrors: true,
                source: SOURCE,
            });
        }

        lastAppliedKey = key;
        log(`applied(${reason}): len=${chat.length}, keep=${keep}, hide=0-${Math.max(-1, hideEnd)}`);
    } catch (error) {
        console.error(`[${SOURCE}] apply failed`, error);
    } finally {
        running = false;
        if (queued) {
            queued = false;
            scheduleApply('queued');
        }
    }
}

function scheduleApply(reason) {
    if (running) {
        queued = true;
        return;
    }

    const wait = Math.max(0, Number(settings().debounce_ms) || 0);
    clearTimeout(timer);
    timer = setTimeout(() => {
        runOfficialHideUnhide(reason);
    }, wait);
}

function bindEvents() {
    const trigger = (name) => () => scheduleApply(name);

    eventSource.on(event_types.CHAT_CHANGED, trigger('CHAT_CHANGED'));
    eventSource.on(event_types.MESSAGE_SENT, trigger('MESSAGE_SENT'));
    eventSource.on(event_types.MESSAGE_RECEIVED, trigger('MESSAGE_RECEIVED'));
    eventSource.on(event_types.MESSAGE_DELETED, trigger('MESSAGE_DELETED'));
    eventSource.on(event_types.GENERATION_ENDED, trigger('GENERATION_ENDED'));
}

function initSettings() {
    if (!extension_settings[EXT]) {
        extension_settings[EXT] = structuredClone(DEFAULTS);
        saveSettingsDebounced();
    } else {
        const cur = extension_settings[EXT];
        extension_settings[EXT] = { ...DEFAULTS, ...cur };
    }
}

function init() {
    loadExtensionSettings?.();
    initSettings();
    bindEvents();
    scheduleApply('init');
    console.log(`[${SOURCE}] loaded (draft).`);
}

if (eventSource && event_types?.APP_READY) {
    eventSource.on(event_types.APP_READY, init);
} else {
    init();
}
