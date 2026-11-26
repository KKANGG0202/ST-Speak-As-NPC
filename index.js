// Speak As NPC - a quick persona panel that can also send messages as another persona (an NPC)
// while the main persona (and {{user}}) stays the same.
// Everything is reached from the wand menu; there is no extensions-panel drawer.

import { getSpeakAs } from './speak-as-core.js';

const INPUT_ID = 'psa_input_btn';
const FLOAT_ID = 'psa_float_btn';
const SIZE = 46;
const GAP = 12;

let core = null;
const el = {};

const DEFAULTS = Object.freeze({
    buttonMode: 'off',  // 'input' | 'float' | 'off' (wand menu only)
    floatSide: 'right', // 'left' | 'right'
    showChip: true,     // "○○(으)로 말하는 중" above the input box, only when there is no 🎭 button
});

function settings() {
    const s = core.settings();
    for (const [key, value] of Object.entries(DEFAULTS)) {
        if (s[key] === undefined) s[key] = value;
    }
    return s;
}

function save() {
    SillyTavern.getContext().saveSettingsDebounced();
}

function make(tag, props = {}, children = []) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(props)) {
        if (key === 'class') node.className = value;
        else if (key === 'text') node.textContent = value;
        else node.setAttribute(key, value);
    }
    for (const child of children) node.append(child);
    return node;
}

function icon(cls) {
    return make('i', { class: `fa-fw fa-solid ${cls}` });
}

function openPanel() {
    core.pickSpeaker({ onSettings: openSettings });
}

function closeWandMenu() {
    document.getElementById('extensionsMenu')?.classList.remove('openDrawer');
    globalThis.jQuery?.('#extensionsMenu').hide?.();
}

// ---- wand menu

function addMenuItem() {
    const menu = document.getElementById('extensionsMenu');
    if (!menu || document.getElementById('psa_menu_item')) return;
    el.menuLabel = make('span', { text: '페르소나 · NPC' });
    const item = make('div', { id: 'psa_menu_item', class: 'list-group-item flex-container flexGap5 interactable', tabindex: '0', title: '페르소나 바꾸기 · NPC로 말하기' }, [make('div', { class: 'fa-solid fa-masks-theater extensionsMenuExtensionButton' }), el.menuLabel]);
    item.addEventListener('click', () => {
        closeWandMenu();
        openPanel();
    });
    menu.append(item);
}

// ---- chip above the input box while speaking as an NPC

function addChip() {
    const form = document.getElementById('send_form');
    if (!form || document.getElementById('psa_chip')) return;
    el.chipImg = make('img', { class: 'psa_chip_img', alt: '', draggable: 'false' });
    el.chipName = make('span', { class: 'psa_chip_name' });
    const body = make('div', { class: 'psa_chip_body', tabindex: '0', title: '페르소나 · NPC 창 열기' }, [icon('fa-masks-theater'), el.chipImg, el.chipName]);
    body.addEventListener('click', openPanel);
    const off = make('div', { class: 'psa_chip_off', tabindex: '0', title: 'NPC로 말하기 끄기' }, [icon('fa-xmark')]);
    off.addEventListener('click', () => {
        core.set('');
        toastr.info('NPC로 말하기를 껐어요.');
    });
    el.chip = make('div', { id: 'psa_chip', class: 'psa_hidden', 'data-bl-native-ext-colors': '' }, [body, off]);
    form.parentElement.insertBefore(el.chip, form);
}

// ---- button next to the send button, or floating above the input bar

function bindButton(button) {
    button.addEventListener('click', openPanel);
    button.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            openPanel();
        }
    });
}

function syncInput(show) {
    let button = document.getElementById(INPUT_ID);
    if (!show) {
        button?.remove();
        return;
    }
    const host = document.getElementById('rightSendForm') || document.getElementById('leftSendForm');
    if (!host) return;
    if (!button) {
        el.inputImg = make('img', { class: 'psa_btn_face', alt: '', draggable: 'false' });
        el.inputIcon = icon('fa-masks-theater');
        button = make('div', { id: INPUT_ID, class: 'interactable', title: '페르소나 · NPC', tabindex: '0' }, [el.inputImg, el.inputIcon]);
        bindButton(button);
    }
    // just left of the send button
    const send = host.querySelector('#send_but');
    if (send && button.nextElementSibling !== send) host.insertBefore(button, send);
    else if (!send && button.parentElement !== host) host.append(button);
}

/** Keeps the floating button inside the chat column, just above the input bar, never off screen. */
function placeFloat() {
    const button = document.getElementById(FLOAT_ID);
    if (!button) return;
    const side = settings().floatSide === 'left' ? 'left' : 'right';
    const column = (document.getElementById('sheld') || document.body).getBoundingClientRect();
    const form = (document.getElementById('send_form') || document.getElementById('form_sheld'))?.getBoundingClientRect();
    let left = side === 'left' ? column.left + GAP : column.right - SIZE - GAP;
    let base = form && form.height ? form.top : window.innerHeight - 80;
    // stay above the "speaking as" chip too
    const chip = document.getElementById('psa_chip');
    if (chip && !chip.classList.contains('psa_hidden')) {
        const r = chip.getBoundingClientRect();
        if (r.height) base = Math.min(base, r.top);
    }
    let top = base - SIZE - GAP;
    left = Math.min(Math.max(8, left), window.innerWidth - SIZE - 8);
    // another extension's floating button may already sit here: step up above it
    button.style.visibility = 'hidden';
    for (let i = 0; i < 4; i++) {
        const x = left + SIZE / 2;
        const y = top + SIZE / 2;
        const other = document.elementsFromPoint(x, y).find(node => node !== button && !button.contains(node) && isFloatingButton(node));
        if (!other) break;
        top = other.getBoundingClientRect().top - SIZE - GAP;
    }
    button.style.visibility = '';
    top = Math.min(Math.max(8, top), window.innerHeight - SIZE - 8);
    button.style.left = `${Math.round(left)}px`;
    button.style.top = `${Math.round(top)}px`;
}

function isFloatingButton(node) {
    if (!(node instanceof HTMLElement) || node.id === 'chat' || node.closest('#chat')) return false;
    const style = getComputedStyle(node);
    if (style.position !== 'fixed') return false;
    const r = node.getBoundingClientRect();
    return r.width > 0 && r.width <= 80 && r.height <= 80;
}

let watching = false;
function watchLayout() {
    if (watching) return;
    watching = true;
    window.addEventListener('resize', placeFloat);
    window.visualViewport?.addEventListener('resize', placeFloat);
    if (window.ResizeObserver) {
        const observer = new ResizeObserver(placeFloat);
        for (const id of ['sheld', 'send_form', 'form_sheld']) {
            const node = document.getElementById(id);
            if (node) observer.observe(node);
        }
    }
    // themes and panels can move the chat column without resizing it
    setInterval(placeFloat, 2000);
}

function syncFloat(show) {
    let button = document.getElementById(FLOAT_ID);
    if (!show) {
        button?.remove();
        return;
    }
    if (!button) {
        el.floatIcon = icon('fa-masks-theater');
        el.floatImg = make('img', { class: 'psa_btn_face', alt: '', draggable: 'false' });
        button = make('div', { id: FLOAT_ID, title: '페르소나 · NPC', tabindex: '0', 'data-bl-native-ext-colors': '' }, [el.floatIcon, el.floatImg]);
        bindButton(button);
        document.body.append(button);
    }
    watchLayout();
    placeFloat();
}

function syncButtons() {
    const mode = settings().buttonMode;
    syncInput(mode === 'input');
    syncFloat(mode === 'float');
    refresh();
}

// ---- settings (opened from the gear in the panel; never in the extensions panel)

function openSettings() {
    const { openLayer, headRow } = core.ui;
    const { panel, close } = openLayer('psa_settings_layer');
    panel.append(headRow('설정', close));
    const s = settings();

    const box = make('div', { class: 'psa_settings' });
    const modes = [['input', '입력창'], ['float-left', '플로팅 왼쪽'], ['float-right', '플로팅 오른쪽'], ['off', '끄기']];
    const chips = make('div', { class: 'psa_chips' });
    const drawModes = () => {
        const current = s.buttonMode === 'float' ? `float-${s.floatSide === 'left' ? 'left' : 'right'}` : s.buttonMode;
        chips.replaceChildren();
        for (const [key, label] of modes) {
            const chip = make('div', { class: 'psa_tab' + (current === key ? ' psa_on' : ''), tabindex: '0' }, [make('span', { text: label })]);
            chip.addEventListener('click', () => {
                const [mode, side] = key.split('-');
                s.buttonMode = mode;
                if (side) s.floatSide = side;
                save();
                syncButtons();
                drawModes();
            });
            chips.append(chip);
        }
    };
    drawModes();
    box.append(
        make('div', { class: 'psa_set_title' }, [icon('fa-masks-theater'), make('span', { text: '버튼 위치' })]),
        chips,
        make('small', { class: 'psa_set_note', text: '입력창: 보내기 버튼 바로 왼쪽. 플로팅: 채팅 위에 떠 있는 동그란 버튼. 끄기여도 요술봉 메뉴의 "페르소나 · NPC"로 언제든 열 수 있어요.' }),
    );

    const chipToggle = make('input', { type: 'checkbox' });
    chipToggle.checked = !!s.showChip;
    chipToggle.addEventListener('change', () => {
        s.showChip = chipToggle.checked;
        save();
        refresh();
    });
    box.append(
        make('label', { class: 'psa_check' }, [chipToggle, make('span', { text: '버튼이 꺼져 있을 때, NPC로 말하는 동안 입력창 위에 표시하기' })]),
        make('small', { class: 'psa_set_note', text: '"○○(으)로 말하는 중 ✕" 표시예요. 입력창이나 플로팅 버튼을 쓰면 버튼에 NPC 얼굴이 뜨니까 이 표시는 저절로 숨어요.' }),
    );
    box.append(core.buildInjectSettings());
    box.append(core.buildTranslateSettings());
    panel.append(box);
}

// ---- state

/** Shows the persona's picture on a button, or the mask icon when there is no picture. */
function setFace(img, fallback, id) {
    const src = id && core.nameOf(id) ? (core.faceOf ? core.faceOf(id) : core.avatarOf(id)) : '';
    if (!src) {
        img.classList.add('psa_hidden');
        fallback.classList.remove('psa_hidden');
        return;
    }
    if (img.dataset.src !== src) {
        img.dataset.src = src;
        img.onerror = () => {
            img.classList.add('psa_hidden');
            fallback.classList.remove('psa_hidden');
        };
        img.src = src;
    }
    img.classList.remove('psa_hidden');
    fallback.classList.add('psa_hidden');
}

function refresh() {
    const id = core.get();
    const name = core.nameOf(id);
    if (el.chip) {
        // the input-bar / floating button already shows the NPC's face, so the chip is only for 'off'
        el.chip.classList.toggle('psa_hidden', !id || !settings().showChip || settings().buttonMode !== 'off');
        if (id) {
            el.chipImg.src = core.faceOf ? core.faceOf(id) : core.avatarOf(id);
            el.chipName.textContent = `${name}(으)로 말하는 중`;
        }
    }
    if (el.menuLabel) el.menuLabel.textContent = id ? `페르소나 · NPC (🎭 ${name})` : '페르소나 · NPC';
    const speaker = id || core.mainId();
    const label = id ? `페르소나 · NPC (🎭 ${name}(으)로 말하는 중)` : `페르소나 · NPC (${core.nameOf(speaker) || '메인'})`;
    for (const [buttonId, img, fallback] of [[INPUT_ID, el.inputImg, el.inputIcon], [FLOAT_ID, el.floatImg, el.floatIcon]]) {
        const button = document.getElementById(buttonId);
        if (!button || !img) continue;
        button.classList.toggle('psa_speaking', !!id);
        button.title = label;
        setFace(img, fallback, speaker);
    }
    if (document.getElementById(FLOAT_ID)) requestAnimationFrame(placeFloat);
}

async function init() {
    core = await getSpeakAs();
    settings();
    addMenuItem();
    addChip();
    syncButtons();
    // some themes or extensions rebuild the input bar later
    setTimeout(syncButtons, 3000);
    core.onChange(refresh);
    refresh();
}

const { eventSource, event_types } = SillyTavern.getContext();
eventSource.once(event_types.APP_READY, init);
